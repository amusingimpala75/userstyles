---
name: styler
description: Use this skill when making user styles
---

# Styler
Use this skill when asked to make or configure a user style for a webpage.

## Steps
1. Determine if the user is asking for a content change, such as floating elements,
   moving them around, etc. or if they want the page themed into some color scheme.
2. Check and see if the user script already exists. The tree layout is as follows:
   ```
   userstyles
   |- <website>
   |   |- <theme>-<website>.user.css
   |   |- floating-titlebar-<website>.user.css
   ```
3. If the style already exists, ask the user if they want to iterate on the previous
   one or replace the old one.
4. Make the changes or creation as requested by the user, making sure to bump the
   user style version when you finish creating it.

## Details
- When a change has been made and you return control to the user, there is no need to
  summarize what changes have been made.
- This flake provides a set of tools to verify your work. If you run `nix build`, you
  will be able to access a tool:
  `result/bin/screenshot [url] [screenshot.png] --css=[page/style.user.css] --full-page=false --scroll=[n_pixels]`
  This will help you verify that the style is in fact working correctly.
