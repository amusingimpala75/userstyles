#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'fs';

/**
 * Preprocess a Stylus user.css file for use with Puppeteer
 * - Removes UserStyle metadata header
 * - Extracts CSS from @-moz-document blocks
 * 
 * @param {string} inputPath - Path to the .user.css file
 * @param {string} outputPath - Optional path to write processed CSS (if not provided, returns string)
 * @returns {string} - Processed CSS content
 */
function preprocessUserStyle(inputPath, outputPath = null) {
  const content = readFileSync(inputPath, 'utf-8');
  
  // Remove UserStyle metadata header
  let processed = content.replace(/\/\* ==UserStyle==[\s\S]*?==\/UserStyle== \*\/\s*/g, '');
  
  // Extract content from @-moz-document blocks
  // Pattern: @-moz-document <condition> { ... }
  const mozDocPattern = /@-moz-document\s+[^{]+\{([\s\S]*)\}\s*$/gm;
  const matches = [...processed.matchAll(mozDocPattern)];
  
  if (matches.length > 0) {
    // Extract all content from @-moz-document blocks
    processed = matches.map(match => {
      // Get the content inside the braces
      let content = match[1];
      
      // Remove one level of indentation (usually 2 spaces)
      content = content.replace(/^  /gm, '');
      
      return content;
    }).join('\n\n');
  }
  
  // Trim any extra whitespace
  processed = processed.trim();
  
  if (outputPath) {
    writeFileSync(outputPath, processed, 'utf-8');
    console.log(`Processed user style written to: ${outputPath}`);
  }
  
  return processed;
}

// CLI interface
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  
  if (args.length < 1 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: preprocess-userstyle <input.user.css> [output.css]

Preprocess a Stylus user.css file for use with Puppeteer.

This tool:
  - Removes the UserStyle metadata header (/* ==UserStyle== ... ==/UserStyle== */)
  - Extracts CSS from @-moz-document blocks (which Chromium doesn't support)
  - Normalizes indentation

Arguments:
  input.user.css    Path to the Stylus .user.css file
  output.css        Optional: Path to write processed CSS (prints to stdout if omitted)

Examples:
  # Process and write to file
  preprocess-userstyle wikipedia/nord-wikipedia.user.css wikipedia/nord-wikipedia.css

  # Process and print to stdout
  preprocess-userstyle wikipedia/nord-wikipedia.user.css

  # Use in a pipeline
  preprocess-userstyle wikipedia/nord-wikipedia.user.css | less
`);
    process.exit(0);
  }
  
  const inputPath = args[0];
  const outputPath = args[1];
  
  try {
    const processed = preprocessUserStyle(inputPath, outputPath);
    
    if (!outputPath) {
      // Print to stdout if no output path specified
      console.log(processed);
    }
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

export { preprocessUserStyle };
