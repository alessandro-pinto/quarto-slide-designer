# Quarto Slide Designer templates

Open [the gallery](preview.html) in a browser to compare six slides in four styles. Use the left and right arrow keys to change slides, click a slide to enlarge it, or select **Save CSS** to download the displayed theme. The gallery works offline and stays outside the presentation folders.

| Template | Style | Stylesheet |
| --- | --- | --- |
| Folio | Ivory, serif headings and fine vermilion rules | [custom.css](folio/custom.css) |
| Signal | Cobalt, yellow and bold figures | [custom.css](signal/custom.css) |
| Orbit | Midnight blue with cyan type and orbital linework | [custom.css](orbit/custom.css) |
| Canopy | Forest green, sage and geometric leaves | [custom.css](canopy/custom.css) |

## Start a new talk

1. Open the VS Code Command Palette and run **Quarto Slide Designer → Add Template Folder**. Choose the folder containing all four template directories.
2. Run **Create Quarto Talk** and pick a style. QSD copies the starter and installs its current runtime.
3. Open `index.qmd` in the new project. Change the title, subtitle and author in the front matter. Quarto creates the cover during rendering. The first slide in Designer is the first content slide.
4. Edit the sample slides or replace them with your own. Use **Live Preview** or **Render** to see the finished deck.

## Restyle an existing talk

Back up any existing styles. Copy the chosen `custom.css` into the talk folder. If your project already loads that file, render again. Otherwise, include it in the existing Reveal.js CSS list in `_quarto.yml` or the document header. Preserve the other project options and QSD runtime entries.

```yaml
format:
  revealjs:
    css:
      - custom.css
      - .qsd/qsd.css
```

The layouts use QSD’s 1280 × 720 canvas. Use the variables at the top of each stylesheet to change the palette or reduce `--title-size` for a long title. For a different look, swap just the stylesheet. The geometric decorations use CSS gradients and shapes. Each style uses local fonts and the same Markdown, with no additional slide classes, commands, fonts to install or theme scripts.

All figures in the sample study are illustrative.

## Remove the cover artwork

Each stylesheet has optional rules at the end. Uncomment the first two blocks for a plain cover, or append the equivalent rules below and render again. The cover keeps its background color and the title uses the available width.

```css
.reveal #title-slide::before,
.reveal #title-slide::after {
  display: none;
}
.reveal #title-slide {
  background-image: none;
  padding: 0 6%;
}
```

For plain section dividers too, append the following rules.

```css
.reveal .slides section.level1::before,
.reveal .slides section.level1::after,
.reveal.section-slide .slide-title::before,
.reveal.section-slide .slide-title::after {
  display: none;
}
.reveal .slides section.level1,
.reveal.section-slide .slide-title {
  background-image: none;
  padding: 0 6%;
}
```
