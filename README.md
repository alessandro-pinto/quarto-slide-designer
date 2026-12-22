# Quarto Slide Designer

Build a Reveal.js presentation in VS Code. Draft the story in Markdown, edit the content in **Slide Cells**, then drag text, cards and figures into place in **Designer**. All three editors work with the same Quarto `.qmd` file.

![Quarto Slide Designer with an editable metric card selected in the Canopy template](docs/designer.png)

## Install

Install [Quarto Slide Designer from the Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=alessandro-pinto.quarto-slide-designer) in VS Code 1.95 or newer. You can also install from a terminal.

```sh
code --install-extension alessandro-pinto.quarto-slide-designer
```

If you used an earlier local build, disable or uninstall `local.quarto-slide-designer-v3` and reload VS Code. Both extensions register the same editors. Open your existing talk and run **Setup / Update Talk** to refresh its support files.

## Try a presentation

1. Install [Quarto](https://quarto.org/docs/get-started/) for HTML rendering and live preview.
2. [Download the repository ZIP](https://github.com/alessandro-pinto/quarto-slide-designer/archive/refs/heads/main.zip) and extract it, or use a local clone.
3. Run **Quarto Slide Designer → Add Template Folder** from the Command Palette. Select the extracted [templates](templates/) directory.
4. Run **Create Quarto Talk**. Choose a style, a parent folder and a new folder name. VS Code opens the new talk in its own window.
5. Open `index.qmd`, choose **Reopen Editor With… → Quarto Slide Designer**, and select a card. Change its content, select **Save Now**, then **Render Once**.

For an existing deck, follow [the setup and editing guide](docs/guide.md).

## Templates

[**Folio**](templates/folio/custom.css) uses fine rules and serif headings. [**Signal**](templates/signal/custom.css) pairs cobalt with yellow. [**Orbit**](templates/orbit/custom.css) uses a dark background and cyan accents. [**Canopy**](templates/canopy/custom.css) combines green with botanical shapes.

Open [templates/preview.html](templates/preview.html) locally to compare the same six slides in all four styles. Each style lives in a single `custom.css`. See [template instructions](templates/README.md) for applying one to an existing talk.

## Build and test

The extension lives in [app/](app/). It uses JavaScript directly. Use Node.js 22 and npm to run the tests and the pinned VS Code packaging tool.

```sh
cd app
npm ci
npm test
npm run package
```

The package appears in `app/` as `quarto-slide-designer-<version>.vsix`. Packaging also runs the tests. Open the repository in VS Code and press **F5** to launch an Extension Development Host with the example deck.

To test a local package or an unzipped [GitHub build artifact](https://github.com/alessandro-pinto/quarto-slide-designer/actions/workflows/build.yml), choose **Extensions → … → Install from VSIX…** in VS Code.

| Directory | Contents |
| --- | --- |
| [app](app/) | Extension manifest, entry point, document synchronization, editing and chart helpers |
| [app/media](app/media/) | Designer, Slide Cells and Overview webviews, MathJax and the IEEE citation style |
| [app/runtime](app/runtime/) | CSS, JavaScript and HTML installed into a talk's `.qsd/` folder |
| [app/mcp](app/mcp/) | Optional local authoring server and [tool guide](app/mcp/AUTHORING-GUIDE.md) |
| [app/tests](app/tests/) | Automated tests |
| [templates](templates/) | Standalone example decks and CSS themes |

[User guide](docs/guide.md) · [Release checklist](docs/releasing.md) · [Changelog](app/CHANGELOG.md) · [Earlier development notes](docs/history.md)

## Authors

| Author | Role |
| --- | --- |
| Alessandro Pinto | Chief Architect |
| GPT (AI assistant) | Software Engineer |

The project uses the [MIT license](LICENSE). Bundled content is listed in [third-party notices](app/THIRD_PARTY_NOTICES.md).
