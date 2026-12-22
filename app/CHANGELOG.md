# Changelog

## 4.4.0

- Prepare Quarto Slide Designer for Marketplace distribution with a single version in the package manifest, toolbar and template metadata.
- Keep the existing editor and command identifiers so user keybindings and file associations continue to work.
- Hide the empty-slide hint when a slide already has positioned objects.
- Add an installation guide, an example talk and reproducible packaging with the VS Code extension CLI.
- Require a trusted filesystem workspace for the editing and rendering tools.

Earlier local packages used two version numbers. The last local VSIX was 1.3.9 and displayed 4.3.9. Disable the old extension before installing this build.

## 4.3.9

- Match textbox paragraph spacing in Designer and rendered Reveal.js slides. Run **Setup / Update Talk** to update an existing talk.

## 4.3.8

- Serialize saves across editor switches, preserve drafts and report on-disk save results.

## 4.3.7

- Add built-in card colors in Designer and Slide Cells.
