# Quarto Slide Designer

Write a presentation in Quarto Markdown and arrange it visually in VS Code. The three editors share one `.qmd` file, so you can review changes in Git and render your deck with Quarto.

![Designer showing the Canopy sample deck and the properties of a selected metric card](https://raw.githubusercontent.com/alessandro-pinto/quarto-slide-designer/main/docs/designer.png)

| Editor | Use it to |
| --- | --- |
| Markdown | Write slide text, edit YAML and work with advanced Quarto syntax |
| Slide Cells | Edit headings, notes, equations, tables and card text in sequence |
| Designer | Position and resize objects, align figures, change colors and preview layouts |

## Try your first slide

Use **VS Code 1.95 or later** and a local folder you trust. Install the [Quarto CLI](https://quarto.org/docs/get-started/) to preview and render HTML slides.

Save the following as `talk.qmd` in a new folder.

```markdown
---
title: "A cooler walk"
format:
  revealjs:
    width: 1280
    height: 720
    margin: 0
    center: false
---

## How much shade is worth a detour?

The canal path takes two extra minutes.

## Which route would you choose?

- Market Street takes 12 minutes, with 2 in shade.
- The canal path takes 14 minutes, with 10 in shade.
```

1. With the file open in the text editor, run **Quarto Slide Designer → Setup / Update Talk** in the Command Palette. Save the file. Setup installs the presentation support files in `.qsd/` and adds references to the Reveal.js configuration.
2. Use **Reopen Editor With…** on the editor tab to select **Quarto Slide Designer** or **Quarto Slide Designer — Slide Cells**. Choose **Text Editor** to return to Markdown.
3. In Designer, use the **Draw** tab to add a text box or card. Move it, edit its Markdown in **Properties**, then select **Save Now**.
4. Select **Render Once** to build the HTML or **Live Preview** to watch for changes. Quarto generates the cover from the document title. The Designer starts on the first content slide.

## Work with your own deck

- Use `#` for a section and `##` for each slide. Open **Slide Overview** with **Ctrl+Alt+O** or **Cmd+Option+O** to reorder slides, duplicate them or import from another talk.
- Type `/` in a Markdown slide or an empty cell to see insertion options. Add charts from CSV files, equations, images, speaker notes and editable tables.
- To try [Folio, Signal, Orbit or Canopy](https://github.com/alessandro-pinto/quarto-slide-designer/tree/main/templates), [download the repository ZIP](https://github.com/alessandro-pinto/quarto-slide-designer/archive/refs/heads/main.zip) and extract it. Run **Add Template Folder**, select the extracted `templates` folder, then run **Create Quarto Talk**. Each design uses a single `custom.css` and the same editable example deck.
- Keep the `.qsd/` support files and linked figures, data and chart specifications with your talk. The visual canvas approximates the final output. Check the rendered HTML for line breaks, custom CSS and complex Markdown.

## Settings and optional tools

| Setting | Purpose |
| --- | --- |
| `quartoSlideDesigner.quartoPath` | Path to the Quarto executable. Defaults to `quarto`. |
| `quartoSlideDesigner.templateFolders` | Paths searched by **Create Quarto Talk**. The template collection is distributed separately. |

Draw.io editing uses the optional [Draw.io Integration](https://marketplace.visualstudio.com/items?itemName=hediet.vscode-drawio) extension. Graphviz previews use the `dot` executable. **Configure LLM Authoring (MCP)** writes a local server entry in the workspace's `.mcp.json` and requires Node.js. Enable the server only for a client you trust. Its tools can edit the presentation and assets on disk.

## Troubleshooting

- **Upgrading a local build** — Disable or uninstall `local.quarto-slide-designer-v3` before using this extension. Reload VS Code, open the talk and run **Setup / Update Talk**.
- **Save conflict** — Use **Save Draft As…** for a separate copy. **Resolve Conflict…** lets you compare your draft with the latest document. Save the shared document before editing it with an external tool.
- **Quarto cannot start** — Try `quarto --version` in the VS Code terminal. If needed, set `quartoSlideDesigner.quartoPath` to an absolute path.
- **Missing slide styles** — Use the nested `format` and `revealjs` YAML shown above and rerun setup. Keep any existing `custom.css` in your CSS list.

## Authors

- **Alessandro Pinto** — Chief Architect
- **GPT** — Software Engineer (AI assistant)

[User guide](https://github.com/alessandro-pinto/quarto-slide-designer/blob/main/docs/guide.md) · [Report an issue](https://github.com/alessandro-pinto/quarto-slide-designer/issues) · [MIT license](https://github.com/alessandro-pinto/quarto-slide-designer/blob/main/LICENSE) · [Third-party notices](https://github.com/alessandro-pinto/quarto-slide-designer/blob/main/app/THIRD_PARTY_NOTICES.md)
