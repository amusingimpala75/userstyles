#!/usr/bin/env node

import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'fs';

const CHROMIUM_PATH = process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium';

async function readDomAndStyles(url, options = {}) {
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
    
    console.log(`Reading DOM and styles...`);
    
    // Extract DOM structure and styles
    const domData = await page.evaluate((selector) => {
      const getComputedStylesForElement = (element) => {
        const computed = window.getComputedStyle(element);
        const styles = {};
        
        // Get all computed styles
        for (let i = 0; i < computed.length; i++) {
          const prop = computed[i];
          styles[prop] = computed.getPropertyValue(prop);
        }
        
        return styles;
      };
      
      const getInlineStyles = (element) => {
        const styles = {};
        if (element.style && element.style.length > 0) {
          for (let i = 0; i < element.style.length; i++) {
            const prop = element.style[i];
            styles[prop] = element.style.getPropertyValue(prop);
          }
        }
        return styles;
      };
      
      const extractElementData = (element, depth = 0, maxDepth = 10) => {
        if (depth > maxDepth) return null;
        
        return {
          tagName: element.tagName,
          id: element.id || null,
          classes: Array.from(element.classList),
          attributes: Array.from(element.attributes).reduce((acc, attr) => {
            acc[attr.name] = attr.value;
            return acc;
          }, {}),
          inlineStyles: getInlineStyles(element),
          computedStyles: getComputedStylesForElement(element),
          children: Array.from(element.children).map(child => 
            extractElementData(child, depth + 1, maxDepth)
          ).filter(Boolean),
          textContent: element.childNodes.length === 1 && 
                       element.childNodes[0].nodeType === 3 ? 
                       element.childNodes[0].textContent.trim() : null
        };
      };
      
      const root = selector ? document.querySelector(selector) : document.documentElement;
      
      if (!root) {
        throw new Error(`Selector not found: ${selector}`);
      }
      
      return {
        title: document.title,
        url: window.location.href,
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight
        },
        stylesheets: Array.from(document.styleSheets).map(sheet => {
          try {
            return {
              href: sheet.href,
              rules: Array.from(sheet.cssRules || []).map(rule => rule.cssText)
            };
          } catch (e) {
            // Cross-origin stylesheets may throw errors
            return { href: sheet.href, rules: [], error: 'CORS blocked' };
          }
        }),
        dom: extractElementData(root)
      };
    }, options.selector);
    
    return { browser, page, domData };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

// CLI interface
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: read-dom <url> [options]

Navigate to a webpage and extract DOM structure and CSS styles.

Arguments:
  url                 URL to navigate to

Options:
  --selector=<sel>    CSS selector to start from (default: html)
  --depth=<n>         Maximum depth to traverse (default: 10)
  --output=<file>     Save output to JSON file
  --pretty            Pretty-print JSON output
  --headless=false    Run browser in non-headless mode (default: true)
  --width=<n>         Viewport width (default: 1920)
  --height=<n>        Viewport height (default: 1080)
  --wait-until=<type> Wait until condition (default: networkidle2)
  --timeout=<ms>      Navigation timeout in milliseconds (default: 30000)
  --help, -h          Show this help message

Examples:
  read-dom https://example.com
  read-dom https://example.com --selector="main" --output=dom.json
  read-dom https://example.com --pretty --depth=5
`);
    process.exit(0);
  }
  
  const url = args[0];
  const options = {
    selector: args.find(a => a.startsWith('--selector='))?.split('=')[1] || null,
    maxDepth: parseInt(args.find(a => a.startsWith('--depth='))?.split('=')[1]) || 10,
    viewport: {
      width: parseInt(args.find(a => a.startsWith('--width='))?.split('=')[1]) || 1920,
      height: parseInt(args.find(a => a.startsWith('--height='))?.split('=')[1]) || 1080
    },
    headless: args.find(a => a.startsWith('--headless='))?.split('=')[1] !== 'false',
    waitUntil: args.find(a => a.startsWith('--wait-until='))?.split('=')[1] || 'networkidle2',
    timeout: parseInt(args.find(a => a.startsWith('--timeout='))?.split('=')[1]) || 30000
  };
  
  const outputFile = args.find(a => a.startsWith('--output='))?.split('=')[1];
  const pretty = args.includes('--pretty');
  
  try {
    const { browser, page, domData } = await readDomAndStyles(url, options);
    
    const jsonOutput = pretty ? JSON.stringify(domData, null, 2) : JSON.stringify(domData);
    
    if (outputFile) {
      writeFileSync(outputFile, jsonOutput);
      console.log(`DOM data saved to: ${outputFile}`);
    } else {
      console.log(jsonOutput);
    }
    
    await browser.close();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

export { readDomAndStyles };
