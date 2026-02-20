#!/usr/bin/env node

import puppeteer from 'puppeteer-core';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { createHash } from 'crypto';
import prettier from 'prettier';

const CHROMIUM_PATH = process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium';

async function readPageAndStyles(url, options = {}) {
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM_PATH,
    headless: options.headless !== false,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    
    if (options.viewport) {
      await page.setViewport(options.viewport);
    }
    
    console.log(`Navigating to: ${url}`);
    await page.goto(url, { 
      waitUntil: options.waitUntil || 'networkidle2',
      timeout: options.timeout || 30000
    });
    
    console.log(`Reading page HTML and CSS files...`);
    
    // Get the full HTML content after page load
    const html = await page.content();
    
    // Extract all CSS resources (both linked and inline)
    const cssResources = await page.evaluate(() => {
      const resources = [];
      
      // Get linked stylesheets
      const linkElements = document.querySelectorAll('link[rel="stylesheet"]');
      linkElements.forEach((link, index) => {
        resources.push({
          type: 'link',
          href: link.href,
          index,
          media: link.media || '',
          disabled: link.disabled || false
        });
      });
      
      // Get inline style tags
      const styleElements = document.querySelectorAll('style');
      styleElements.forEach((style, index) => {
        resources.push({
          type: 'inline',
          content: style.textContent,
          index,
          media: style.media || '',
          id: style.id || '',
          className: style.className || ''
        });
      });
      
      return resources;
    });
    
    // Fetch content for linked stylesheets
    const cssFiles = [];
    
    for (const resource of cssResources) {
      if (resource.type === 'link') {
        try {
          const response = await page.goto(resource.href, { 
            waitUntil: 'networkidle2',
            timeout: 10000 
          });
          const cssContent = await response.text();
          
          cssFiles.push({
            type: 'external',
            url: resource.href,
            content: cssContent,
            media: resource.media,
            disabled: resource.disabled,
            index: resource.index
          });
          
          console.log(`✓ Fetched: ${resource.href}`);
        } catch (error) {
          console.log(`✗ Failed to fetch: ${resource.href} (${error.message})`);
          cssFiles.push({
            type: 'external',
            url: resource.href,
            content: '',
            error: error.message,
            media: resource.media,
            disabled: resource.disabled,
            index: resource.index
          });
        }
      } else if (resource.type === 'inline') {
        cssFiles.push({
          type: 'inline',
          content: resource.content,
          media: resource.media,
          id: resource.id,
          className: resource.className,
          index: resource.index
        });
      }
    }
    
    // Navigate back to original page
    await page.goto(url, { waitUntil: 'networkidle2' });
    
    return { 
      browser, 
      page, 
      result: {
        title: await page.title(),
        url: page.url(),
        html,
        cssFiles
      }
    };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

// Format CSS using prettier
async function formatCSS(css) {
  try {
    return await prettier.format(css, { 
      parser: 'css',
      printWidth: 100,
      tabWidth: 2
    });
  } catch (error) {
    console.warn(`Warning: CSS formatting failed: ${error.message}`);
    return css; // Return unformatted CSS if formatting fails
  }
}

// Generate a safe filename from a URL
function urlToFilename(url, index) {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    const filename = pathname.split('/').filter(Boolean).pop() || 'stylesheet';
    
    // Clean up the filename
    const cleaned = filename.replace(/[^a-zA-Z0-9.-]/g, '_');
    
    // If filename is too generic or empty, create one from hash
    if (!cleaned || cleaned === '_' || cleaned.length < 3) {
      const hash = createHash('md5').update(url).digest('hex').substring(0, 8);
      return `${index}-${hash}.css`;
    }
    
    // Ensure it has .css extension
    if (!cleaned.endsWith('.css')) {
      return `${index}-${cleaned}.css`;
    }
    
    return `${index}-${cleaned}`;
  } catch {
    // If URL parsing fails, use hash
    const hash = createHash('md5').update(url).digest('hex').substring(0, 8);
    return `${index}-${hash}.css`;
  }
}

// CLI interface
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: read-dom <url> [options]

Navigate to a webpage and save the rendered HTML and all CSS files.

Arguments:
  url                 URL to navigate to

Options:
  --output=<dir>      Save output to directory (default: current directory)
  --html-file=<file>  Specify HTML output filename (default: index.html)
  --css-dir=<dir>     Specify CSS output directory name (default: css)
  --headless=false    Run browser in non-headless mode (default: true)
  --width=<n>         Viewport width (default: 1920)
  --height=<n>        Viewport height (default: 1080)
  --wait-until=<type> Wait until condition (default: networkidle2)
                      Options: load, domcontentloaded, networkidle0, networkidle2
  --timeout=<ms>      Navigation timeout in milliseconds (default: 30000)
  --help, -h          Show this help message

Examples:
  read-dom https://example.com --output=./example
  read-dom https://example.com --output=./site --html-file=page.html
  read-dom https://example.com --css-dir=stylesheets
`);
    process.exit(0);
  }
  
  const url = args[0];
  const options = {
    viewport: {
      width: parseInt(args.find(a => a.startsWith('--width='))?.split('=')[1]) || 1920,
      height: parseInt(args.find(a => a.startsWith('--height='))?.split('=')[1]) || 1080
    },
    headless: args.find(a => a.startsWith('--headless='))?.split('=')[1] !== 'false',
    waitUntil: args.find(a => a.startsWith('--wait-until='))?.split('=')[1] || 'networkidle2',
    timeout: parseInt(args.find(a => a.startsWith('--timeout='))?.split('=')[1]) || 30000
  };
  
  const outputDir = args.find(a => a.startsWith('--output='))?.split('=')[1] || '.';
  const htmlFilename = args.find(a => a.startsWith('--html-file='))?.split('=')[1] || 'index.html';
  const cssDirName = args.find(a => a.startsWith('--css-dir='))?.split('=')[1] || 'css';
  
  try {
    const { browser, page, result } = await readPageAndStyles(url, options);
    
    // Create output directory if needed
    if (outputDir !== '.') {
      mkdirSync(outputDir, { recursive: true });
    }
    
    // Save HTML file
    const htmlPath = join(outputDir, htmlFilename);
    writeFileSync(htmlPath, result.html);
    console.log(`\n✓ HTML saved to: ${htmlPath}`);
    
    // Save CSS files
    const cssDir = join(outputDir, cssDirName);
    mkdirSync(cssDir, { recursive: true });
    
    let externalCount = 0;
    let inlineCount = 0;
    let errorCount = 0;
    
    for (const [idx, cssFile] of result.cssFiles.entries()) {
      if (cssFile.type === 'external') {
        if (cssFile.error) {
          // Save error info
          const filename = urlToFilename(cssFile.url, idx);
          const errorPath = join(cssDir, filename.replace('.css', '.error.txt'));
          const errorContent = `URL: ${cssFile.url}\nError: ${cssFile.error}\nMedia: ${cssFile.media}\nDisabled: ${cssFile.disabled}`;
          writeFileSync(errorPath, errorContent);
          errorCount++;
        } else if (cssFile.content.trim()) {
          const filename = urlToFilename(cssFile.url, idx);
          const cssPath = join(cssDir, filename);
          
          // Add metadata as CSS comment
          const header = `/*
 * Source: ${cssFile.url}
 * Media: ${cssFile.media || 'all'}
 * Disabled: ${cssFile.disabled}
 */

`;
          const formattedCSS = await formatCSS(cssFile.content);
          writeFileSync(cssPath, header + formattedCSS);
          externalCount++;
        }
      } else if (cssFile.type === 'inline') {
        if (cssFile.content.trim()) {
          const filename = cssFile.id 
            ? `inline-${cssFile.id}.css`
            : `inline-${idx}.css`;
          
          const cssPath = join(cssDir, filename);
          
          // Add metadata as CSS comment
          const header = `/*
 * Type: Inline style tag
 * Index: ${idx}
 * ID: ${cssFile.id || 'none'}
 * Class: ${cssFile.className || 'none'}
 * Media: ${cssFile.media || 'all'}
 */

`;
          const formattedCSS = await formatCSS(cssFile.content);
          writeFileSync(cssPath, header + formattedCSS);
          inlineCount++;
        }
      }
    }
    
    console.log(`\n✓ CSS files saved to: ${cssDir}`);
    console.log(`  - External stylesheets: ${externalCount}`);
    console.log(`  - Inline styles: ${inlineCount}`);
    if (errorCount > 0) {
      console.log(`  - Failed (error files created): ${errorCount}`);
    }
    console.log(`\nTotal: ${result.cssFiles.length} CSS resources found`);
    
    await browser.close();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

export { readPageAndStyles };
