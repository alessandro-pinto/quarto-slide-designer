# Working on a presentation

Start with the [first-slide example](../app/README.md) or the [four templates](../templates/README.md).

## Open an existing deck

1. Open the local folder in VS Code. Trust the project only if you are comfortable running its code. Make a commit or keep a backup of the original deck.
2. Open the `.qmd` source. Look in `_quarto.yml`, `_quarto.yaml` or the document header for the Reveal.js options. Use the nested form below for automatic setup. Expand a one-line `format: revealjs` if necessary. Keep your existing options.
3. Run **Quarto Slide Designer → Setup / Update Talk** from the Command Palette and save. This installs files under `.qsd/` and updates the project configuration when present, or the document header for a standalone file. Check the CSS and HTML entries if you use custom YAML structures.

```yaml
format:
  revealjs:
    width: 1280
    height: 720
    margin: 0
    center: false
    css:
      - .qsd/qsd.css
    include-after-body:
      - .qsd/qsd-after-body.html
```

To apply a template, add its `custom.css` before `.qsd/qsd.css` in the CSS list. Keep both files. See [template instructions](../templates/README.md) for the cover artwork and gallery.

## Draft and arrange slides

Use **Reopen Editor With…** on a `.qmd` tab to change views. You can also use the Command Palette and search for **Quarto Slide Designer**.

| Goal | Method |
| --- | --- |
| Outline a talk | Use a single `#` for sections and `##` for slides. In Slide Cells choose **+ Cell** or type `/` in an empty cell. |
| Change slide order | Use **Open Slide Overview**. Moving a section also moves its slides. |
| Move an object | In Designer, select and drag it. Use **Properties** for exact coordinates, dimensions and Markdown. |
| Add a figure | Use **Draw**, then choose the object type. Keep linked files in the talk folder. |
| Update a linked chart | Edit its CSV and save in VS Code so the cached data and SVG are regenerated. External CSV writes do not trigger this action. |
| Edit complex syntax | Use the text editor and preserve existing `data-qsd-id` values. |
| Preview or export | **Live Preview** watches the project. **Render Once** stops the extension's preview watcher and builds the HTML. |

The template slide canvas is 1280 × 720. Check the final HTML for font substitutions, line wrapping and oversize figures. Quarto renders the title page separately from the editable slides.

## Saving and recovery

All three editors use the same VS Code text document. After an edit, choose **Save Now** in Designer and check the status indicator. If it says that changes are unsaved in VS Code, save the shared document. For failed saves, check file permissions and retry.

If another editor changes the same passage, use **Save Draft As…** to preserve your work, then **Resolve Conflict…** and compare the recovery draft against the current file. Save the merged document before continuing. Make a disk save before using another application or the optional [MCP tools](../app/mcp/AUTHORING-GUIDE.md).

## Move a talk to another computer

Copy the source, YAML, `.qsd/` runtime, custom CSS, bibliography and any linked images, charts or data together. Regenerate machine-specific MCP settings on the destination if needed. To update an older presentation after upgrading the extension, run **Setup / Update Talk** and render again.
