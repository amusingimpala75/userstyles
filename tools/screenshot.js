#!/usr/bin/env node

import puppeteer from 'puppeteer-core';

const CHROMIUM_PATH = process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium';

async function takeScreenshot(url, outputPath, options = {}) {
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
    
    // Apply custom CSS if provided
    if (options.cssFile) {
      const { readFileSync } = await import('fs');
      const { preprocessUserStyle } = await import('./preprocess-userstyle.js');
      
      console.log(`Applying CSS from: ${options.cssFile}`);
      let cssContent = readFileSync(options.cssFile, 'utf-8');
      
      // Auto-preprocess .user.css files (Stylus user styles)
      if (options.cssFile.endsWith('.user.css')) {
        console.log('  Detected Stylus user style, preprocessing...');
        cssContent = preprocessUserStyle(options.cssFile);
      }
      
      await page.addStyleTag({ content: cssContent });
    }
    
    // Wait for selector if specified
    if (options.waitForSelector) {
      console.log(`Waiting for selector: ${options.waitForSelector}`);
      await page.waitForSelector(options.waitForSelector, { timeout: options.selectorTimeout || 5000 });
    }
    
    // Additional wait time
    if (options.waitTime) {
      console.log(`Waiting ${options.waitTime}ms...`);
      await new Promise(resolve => setTimeout(resolve, options.waitTime));
    }
    
    // Scroll page if requested
    if (options.scrollY !== undefined || options.scrollTo) {
      if (options.scrollTo) {
        const scrollTarget = options.scrollTo.toLowerCase();
        console.log(`Scrolling to: ${scrollTarget}`);
        
        await page.evaluate((target) => {
          if (target === 'top') {
            window.scrollTo(0, 0);
          } else if (target === 'bottom') {
            window.scrollTo(0, document.body.scrollHeight);
          } else if (target === 'middle' || target === 'center') {
            window.scrollTo(0, document.body.scrollHeight / 2);
          }
        }, scrollTarget);
      } else if (options.scrollY !== undefined) {
        console.log(`Scrolling ${options.scrollY}px vertically`);
        await page.evaluate((scrollAmount) => {
          window.scrollBy(0, scrollAmount);
        }, options.scrollY);
      }
      
      // Wait a bit for scroll to complete and any lazy-loaded content
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log(`Taking screenshot: ${outputPath}`);
    
    const screenshotOptions = {
      path: outputPath,
      // Element screenshots can't use fullPage
      fullPage: options.elementSelector ? false : (options.fullPage !== false),
      type: options.type || 'png',
      captureBeyondViewport: options.elementSelector ? false : (options.fullPage !== false)
    };
    
    // Add quality option for jpeg
    if (screenshotOptions.type === 'jpeg') {
      screenshotOptions.quality = options.quality || 90;
    }
    
    // Screenshot specific element if selector provided
    if (options.elementSelector) {
      const element = await page.$(options.elementSelector);
      if (element) {
        await element.screenshot(screenshotOptions);
      } else {
        throw new Error(`Element not found: ${options.elementSelector}`);
      }
    } else {
      await page.screenshot(screenshotOptions);
    }
    
    console.log(`Screenshot saved to: ${outputPath}`);
    
    return { browser, page };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

// CLI interface
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  
  if (args.length < 2 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: screenshot <url> <output-file> [options]

Navigate to a webpage and take a screenshot.

Arguments:
  url                    URL to navigate to
  output-file            Path to save screenshot (e.g., screenshot.png)

Options:
  --width=<n>            Viewport width (default: 1920)
  --height=<n>           Viewport height (default: 1080)
  --full-page=false      Disable full page screenshot (default: true)
  --type=<format>        Image format: png or jpeg (default: png)
  --quality=<n>          JPEG quality 0-100 (default: 90, only for jpeg)
  --css=<file>           Apply CSS from file before screenshot
                         (auto-preprocesses .user.css Stylus files)
  --element=<selector>   Screenshot specific element only
  --wait-for=<selector>  Wait for selector to appear before screenshot
  --wait-time=<ms>       Additional wait time in milliseconds
  --scroll=<n>           Scroll vertically by N pixels before screenshot
  --scroll-to=<pos>      Scroll to position: top, middle/center, or bottom
  --wait-until=<type>    Wait until condition (default: networkidle2)
  --timeout=<ms>         Navigation timeout in milliseconds (default: 30000)
  --headless=false       Run browser in non-headless mode (default: true)
  --help, -h             Show this help message

Examples:
  screenshot https://example.com page.png
  screenshot https://example.com page.jpg --type=jpeg --quality=95
  screenshot https://example.com styled.png --css=custom.css
  screenshot https://example.com element.png --element="main"
  screenshot https://example.com page.png --width=1280 --height=720
  screenshot https://example.com page.png --wait-for=".content" --wait-time=1000
  screenshot https://example.com page.png --scroll=500
  screenshot https://example.com page.png --scroll-to=bottom
  screenshot https://example.com page.png --scroll-to=middle --full-page=false
`);
    process.exit(0);
  }
  
  const url = args[0];
  const outputPath = args[1];
  
  const scrollArg = args.find(a => a.startsWith('--scroll='))?.split('=')[1];
  const scrollToArg = args.find(a => a.startsWith('--scroll-to='))?.split('=')[1];
  
  const options = {
    viewport: {
      width: parseInt(args.find(a => a.startsWith('--width='))?.split('=')[1]) || 1920,
      height: parseInt(args.find(a => a.startsWith('--height='))?.split('=')[1]) || 1080
    },
    fullPage: args.find(a => a.startsWith('--full-page='))?.split('=')[1] !== 'false',
    type: args.find(a => a.startsWith('--type='))?.split('=')[1] || 'png',
    quality: parseInt(args.find(a => a.startsWith('--quality='))?.split('=')[1]) || 90,
    cssFile: args.find(a => a.startsWith('--css='))?.split('=')[1],
    elementSelector: args.find(a => a.startsWith('--element='))?.split('=')[1],
    waitForSelector: args.find(a => a.startsWith('--wait-for='))?.split('=')[1],
    waitTime: parseInt(args.find(a => a.startsWith('--wait-time='))?.split('=')[1]) || 0,
    scrollY: scrollArg ? parseInt(scrollArg) : undefined,
    scrollTo: scrollToArg,
    headless: args.find(a => a.startsWith('--headless='))?.split('=')[1] !== 'false',
    waitUntil: args.find(a => a.startsWith('--wait-until='))?.split('=')[1] || 'networkidle2',
    timeout: parseInt(args.find(a => a.startsWith('--timeout='))?.split('=')[1]) || 30000
  };
  
  try {
    const { browser, page } = await takeScreenshot(url, outputPath, options);
    await browser.close();
  } catch (error) {
    console.error('Error:', error.message);
    
    // Provide helpful suggestions for common errors
    if (error.message.includes('Target closed') || error.message.includes('Session closed')) {
      console.error('\nTip: This often happens with very long pages when using --full-page=true.');
      console.error('Try one of these solutions:');
      console.error('  1. Use --full-page=false to capture only the viewport');
      console.error('  2. Use --element="<selector>" to capture a specific element');
      console.error('  3. Use --wait-until=load instead of networkidle2');
      console.error('  4. Increase --timeout=<ms> for slower pages');
    }
    
    process.exit(1);
  }
}

export { takeScreenshot };
