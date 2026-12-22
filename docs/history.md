# V4.3.9 — Tight textboxes in Reveal.js

Run **Setup / Update Talk** once for an existing presentation, then render again. Runtime 4.1.3 removes the extra space before and after paragraphs at the edges of a QSD textbox and matches Designer's default line height. Ordinary slide text keeps its theme settings. Different fonts can still change where a line wraps.

# V4.3.8 — Saving when switching between Designer, Slide Cells and Markdown

Use VS Code’s **Reopen Editor With** menu to switch views on the same `.qmd`. No changes to your talk or its runtime files are required.

- Designer sends edits to the extension host immediately. The host groups rapid typing into one save and finishes pending writes when you leave the editor.
- Slide Cells keeps the latest text, title or table edit in the extension host until you apply it, leave the field or switch editors. **Discard** clears the pending edit.
- **Unsaved changes in VS Code** means the shared document has edits waiting for a disk save. With no pending Designer changes, **Save Now** saves that document as written, preserving its Markdown formatting.
- **Save failed** lets you retry with **Save Now**. **Resolve Conflict** is for overlapping edits or an unresolved recovery draft. If a view closes with a conflicting draft, the extension opens it in a separate untitled editor so you can review both versions.

# V4.3.7 — Built-in card color palette (no custom.css required)

- Restores the named color list for **Card background** and **Card heading** in Designer Properties, with named swatches and hex codes. Keeps **Template default** and **Custom color…**.
- The same color choices are now available for cards in **Slide Cells → Properties**, including an explicit heading-color field.
- QSD's original red/blue/green/teal/purple/etc. colors and several light backgrounds are bundled with the extension. Optional presentation styles may supply additional colors.
- Preset selections serialize as normal CSS color values on individual cards. No custom presentation stylesheet is required.
- For existing presentations, run **Quarto Slide Designer V4.3.7: Setup / Update Talk** to install the upgraded `.qsd/qsd.css`, including the fallback text-color classes. No talk migration is needed.

# V4.3.6 — Template-independent classic card styling

Fix: Basic QSD cards no longer depend on a presentation template's `custom.css`. Their minimum rendering rules are in the bundled `.qsd/qsd.css` runtime. Named card templates retain their existing styles, and ordinary Quarto cards are unaffected.

For existing talks, install this extension and run **Quarto Slide Designer V4.3.6: Setup / Update Talk** to refresh `.qsd/qsd.css`. If you remove `custom.css`, remove its entry from `_quarto.yml` too; leave `.qsd/qsd.css` present. There are no changes to document source or assets.

# V4.3.5 — Independent image cells and reliable multi-view editing

- **Independent image objects:** Standalone Markdown images no longer collapse into a single generic Markdown cell. New image cells use unique editable `.qsd-image` fenced blocks and distinct image placeholders under `figures/`. Existing adjacent images are recognized separately without migrating the talk.
- **Stable cell identities:** Cells that carry `data-qsd-id` retain their editing identity after unrelated objects are inserted elsewhere.
- **Cross-view source reconciliation:** Designer uses a base QMD snapshot and merges independent non-overlapping changes made by Cell Editor or native Markdown rather than entering a permanent save-blocked state. Overlapping changes are never silently overwritten.
- **Targeted source edits:** Designer applies changed source ranges rather than replacing the entire document whenever possible.
- **Save Now:** An explicit click saves the active VS Code TextDocument even if no new Designer edits are pending, with confirmation. Cell edits are saved on Apply/blur, not every keystroke.
- **Resolve Conflict:** When a genuine overlap requires manual intervention, use `Resolve Conflict…` to save the Designer draft to a separate recovery file and reload the latest shared source. `Save Draft As…` remains available.
- Original Quarto source, Designer, charts, CSVs, Draw.io, math, tables, notes, TODOs and MCP workflows remain supported.

**Important:** Merge works conservatively at changed source-range granularity; modifications to the same source line cannot be reconciled automatically. Do not edit the same cell simultaneously in two views. Quarto CLI rendering and a live VS Code session should be tested on your own project before relying on the change for an important presentation.

# V4.3.4 — Math rendering and editable tables in Slide Cells

The Slide Cells view now uses the MathJax SVG renderer bundled with Slide Designer. Display equations render as mathematical typesetting and have an Edit LaTeX toggle, while inline equations appear typeset in rich-text cells and can be edited by double-clicking. The original LaTeX is stored in the `.qmd` source, not the rendered SVG.

Simple native Markdown pipe tables display as editable cell grids. Edit headers and values, add/remove rows, add/remove columns, choose each column alignment, and click Apply or leave the grid to save. Cells stay in the original Quarto source, and the standard VS Code undo workflow is preserved. Choose **+ Cell → Table** to start a new table. Complex tables, multi-line Quarto grid tables, HTML tables, and unsupported constructs remain editable in Source rather than being lossy-converted.

Existing chart CSV editing, asset pickers, sticky Overview, sections, and Designer visual layout are unchanged.

## V4.3.3 — Presentation blueprint workflow: editable CSV data, sections, and rich cells

The Slide Cells editor is the primary **content blueprint** interface; use Designer afterward for object placement, font sizes, and fine layout. The toolbar is sticky while scrolling and **Cmd+Option+O** (macOS) / **Ctrl+Alt+O** opens Overview directly from Slide Cells.

- **New chart cell:** creates a `data/<chart>.csv` alongside editable `charts/<chart>.chart.json` and generated `figures/<chart>.svg`; opens the CSV in VS Code automatically. Each chart cell has **Browse CSV** and **Edit CSV** buttons. Edit generates a file from existing chart data if the chart has no CSV. Saving the CSV inside VS Code regenerates chart JSON and SVG from numeric/categorical CSV columns. A CSV from outside the talk folder is copied into `data/` to keep the deck portable; the chart stores `dataFile` in JSON. For complex schemas, use the existing chart JSON/Designer controls to refine column mapping.
- **Section cells:** create a section from **+ Cell → Section**. Section headings are native Quarto `#` headings, ordinary slides remain `##`, and Overview moves entire sections with their slides.
- **Image/Draw.io cells:** display linked file path and preview, Browse/Replace, and Open/Edit actions. Paths are local to the talk.
- **Rich text:** simple text box, card, callout and Markdown cells use a Markdown-backed rich editor with Cmd/Ctrl+B/I, and a context-menu color palette for selected text. Complex Quarto markup stays in the source textarea as a safe fallback. **Source** remains available on every cell. All edits use the original `.qmd` document; never store a separate notebook file.
- **Import:** linked CSV sources are copied with chart JSON/SVG during slide import.

**Caveat:** CSV edits regenerate charts when the CSV document is **saved through VS Code**. External command-line modifications may require opening and saving the CSV in VS Code. Inspect the final slide in Designer or Quarto; the Cell Editor is not a pixel-accurate rendering.

## V4.3.2 — Fractional chart values and adaptive numeric axes

- **Small values remain visible:** Chart axis tick labels now use a precision derived from tick spacing. Bar labels, stacked segments, and heatmap cells preserve meaningful numeric digits, including values below 0.001. Very small scales use scientific notation rather than displaying all zeros.
- **Automatic horizontal-bar ranges:** A maximum measurement of 0.028889 now produces an X axis from 0 to 0.03 with ticks 0, 0.01, 0.02, 0.03, rather than a hard-coded 0-to-10 axis. Explicit numeric `xMin` and `xMax` continue to take priority.
- **Source compatibility:** All data remain in the editable `.chart.json`; the SVG is regenerated on chart save or `qsd_update_chart` without touching `.qmd`. Previously generated charts from renderer v3 remain valid and are not incorrectly marked stale until regenerated.
- **Preserves existing features:** The Markdown slash commands, Overview, Cell Editor, Designer, chart typography/layout/limits, Draw.io and MCP workflows remain available.
- **Verification:** Automated tests include an exact five-row hardware comparison with measurements from 0.000044 to 0.028889. Interactive VS Code verification remains outstanding.

## V4.3.1 — Source-preserving Slide Cells editor and in-editor Overview overlay

- **New optional Cell Editor:** Command Palette → **Quarto Slide Designer V4.3.1: Open Cell Editor** on an open `.qmd`. The Notebook-style webview displays each slide and native object as a cell, showing editable text rather than repeating verbose `:::` classes and `style="..."` attributes. Cards have separate Title and Body fields; connectors/shapes appear as compact entries; chart and Draw.io entries link to their native editable asset files.
- **Cell properties:** Use each cell's ⚙ Properties button or **Cmd/Ctrl+Alt+P** with its content focused. The dialog edits position, dimensions, font size, colors, opacity, layer order, fragment order, and advanced raw header attributes. A **Source** button jumps to the exact `.qmd` source range for unsupported Quarto markup. Source remains authoritative.
- **Overview overlay:** Clicking Overview inside Cell Editor opens the existing full thumbnail organizer as an overlay *inside that editor*, not a side editor; click a slide to close the overlay and scroll/focus that slide's cells. `Overview` remains the **first** item in the native Markdown `/` menu, but now opens the Cell Editor with its overlay. Keyboard shortcut **Cmd+Option+O** (Mac) / **Ctrl+Alt+O** (Windows/Linux) does the same. If the custom view cannot open, the standalone v4.3.0 Overview remains as a fallback.
- **Insert cells:** Click `+ Cell` at a slide, or type `/` in an empty cell, to create text boxes, cards, ordinary Markdown, equations, notes, TODOs, images, new slides, charts, or Draw.io diagrams. New native assets use the established QSD chart and Draw.io formats.
- **Synchronization:** All cell text/property mutations use VS Code's live `TextDocument` and `WorkspaceEdit`, retaining normal undo, save and external-change notifications, not a parallel document. Edits are source-range-local, preserving existing metadata, notes, TODOs, object IDs, and unknown Quarto attributes. If source changes while a cell edit is pending, the editor avoids overwriting it; review or discard the pending edit. Save `.qmd` before running file-level MCP actions.
- **VS Code limitation:** Arbitrary rich overlays are not supported over the *native* Markdown editor. The new Overview overlay is inside the optional custom Cell Editor. The original native Markdown editor and visual Designer remain available and unchanged.
- **Not yet validated in live VS Code:** Automated tests and packaging are run; a real extension-host interaction pass is still required. Complicated nested Quarto constructs may be presented as a single Markdown cell; use Source for precise control.

## V4.3.0 — Markdown-first slash commands and Slide Overview

- **Existing VS Code `.qmd` editor**: type `/` or `//` for native completion. Overview is first. Type `/Text box`, `/Card`, `/Equation`, `/Speaker notes`, `/TODO`, `/Table`, `/Two columns`, `/New slide`, etc., to insert editable native Quarto source with tab-stop placeholders and no properties-panel clicks.
- `/Chart` generates a paired editable chart JSON/SVG and linked `.qsd-chart`; `/Draw.io diagram` generates an editable `.drawio.svg` and links a `.qsd-drawio` object, opening the Draw.io VS Code editor when installed.
- **Slide Overview**: rendered/source-informed thumbnail cards (not a substitute for final Quarto rendering); select to jump to the corresponding heading in Markdown. Search, reorder by drag or move buttons, add slides/layout templates, duplicate, cycle slide visibility, delete with confirmation, or import several slides with linked charts and figures from another `.qmd`. Move a `#` section together with its `##` children. Keyboard shortcut **Cmd+Option+O** on macOS, **Ctrl+Alt+O** on Windows/Linux; also available in the Command Palette.
- Uses `vscode.workspace.applyEdit` on the **same live text document**, so the regular Markdown editor supports undo/redo and save. Existing designer listens to source updates and maintains stale-draft protection. No new private source representation, no Setup / Update Talk required.
- Source spans preserve formatting, TODO comments, speaker notes, other slide contents, and existing linked figure files. Imports copy local referenced images and chart JSON/SVG; source paths and filename collisions are checked. Advanced Quarto extensions and fonts still require final inspection in Designer or Quarto.

## V4.2.4 — Draw.io CLI export instructions in the MCP authoring guide

- The bundled guide now documents the tested macOS Draw.io Desktop CLI export: full application-bundle executable, `-x -f svg -e -o`, and preservation of editable diagram data.
- Instructions explain how to keep source `.drawio` and linked `.drawio.svg` synchronized, including replacing the *exact* asset referenced by the slide, validating output, and avoiding a GUI-launching shell alias.
- `qsd_get_authoring_guide` and the MCP authoring prompt direct LLMs to these steps. **No automatic CLI execution has been added to QSD**; the external agent must use its permitted terminal tools.
- No changes to the slide rendering, chart engine, or existing talk runtime; no Setup / Update Talk required.

## V4.2.3 — Automatic chart layout and manual overrides

- Horizontal bar/box/heatmap category columns now grow to fit labels, wrapping exceptionally long category names instead of clipping them at the SVG edge.
- Legends use width-aware, non-overlapping placement. Long legends can wrap to additional rows, and the plot is moved down accordingly.
- The Chart Editor offers optional **Category label width** and **Legend columns**. The same options can be passed through MCP as `spec.layout.categoryLabelWidth` (120–480) and `spec.layout.legendColumns` (1–8); leave them unset for Auto.
- Existing chart specs remain compatible. Older rendered SVGs are not mistaken for stale files; saving or updating a chart regenerates it with the new layout.

# Quarto Slide Designer V4.2.3

Adds independent numeric axis bounds (`xMin`, `xMax`, `yMin`, `yMax`) to scientific charts. Chart Editor and MCP both support these fields; histogram bin count controls resolution, not axis limits. Older chart specs without limits retain automatic bounds.

# Quarto Slide Designer V4.2.1 — Chart Typography

V4.2.0 introduced a **Chart Gallery** and **Scientific Layouts** under the **Draw** tab. Native editable chart specifications live in `charts/*.chart.json`; vector graphics generated from the same data live in `figures/*.svg` and appear as draggable/resizable `.qsd-chart` objects. Supported charts: line, scatter, horizontal bars, grouped bars, stacked bars, histogram, box plot, heatmap. V4.2.1 adds independent SVG font sizes for title, subtitle, axes, ticks/categories, legends and data labels, editable in Chart Editor and through the MCP chart tools. Chart forms now include more breathing room.

Open **Draw → Chart Gallery**, pick a chart, then select or double-click the chart and use **Edit chart data…**. The chart editor accepts a CSV table or the complete JSON specification. When an on-disk chart JSON file is saved in VS Code, Slide Designer regenerates the SVG. Invalid JSON does not overwrite the previous SVG. **Scientific Layouts** inserts chart-and-metric, dual diagnostic, or outcome-and-evidence arrangements with explicitly labeled sample data to replace.

The MCP server now includes `qsd_add_chart`, `qsd_get_chart`, `qsd_update_chart`, `qsd_add_scientific_slide`. Read the bundled `qsd_get_authoring_guide` before using the new tools. MCP changes to an existing `.qmd` require a current SHA-256, and chart updates require both the file and chart hashes. Chart assets remain separate from slide Markdown and are not deleted when objects are removed.

The chart renderer is deterministic and dependency-free; it generates static SVG suitable for Reveal.js/PDF, not an interactive JavaScript chart. Source content and prior features—including notes, TODOs, citations, cards, mathematical blocks, table editor, Draw.io, sync, and recovery controls—remain available.

## Known limits

- Chart data editing uses CSV / JSON, not yet a cell-by-cell spreadsheet grid.
- Statistical calculations such as confidence intervals and regression are not inferred automatically; supply measured or computed values.
- A chart change updates the linked SVG in the designer and rendered HTML after re-render; separate browser previews may need a reload.
- Large datasets (more than 5,000 rows), 3D charts, interactivity and multi-panel statistical charts are not supported by this initial renderer.
- Scientific layouts use sample data and placeholder evidence until replaced; manually review layout around title/footer for your custom theme.

---

# Quarto Slide Designer V4.1.9 — LLM / MCP authoring

V4.1.9 adds a **local MCP server** packaged with the VSIX. Agent tools create **native, editable Slide Designer objects** (cards, math blocks, text, tables, arrows/shapes, linked images, speaker notes and TODOs) rather than generating ordinary text-only Quarto slides. The editor's existing parsing, source sync, CSS and features are unchanged.

### Setup for VS Code Copilot / other local MCP clients

1. Install this VSIX. Ensure **Node.js** is available on your system PATH (run `node --version` in a terminal).
2. Open the talk **folder** in its own VS Code window. For the JPL template, use **Quarto Slide Designer: Create Quarto Talk** first.
3. Run **Command Palette → Quarto Slide Designer V4.1.9: Configure LLM Authoring (MCP)**. This adds only a `quarto-slide-designer` server entry to the talk's workspace-root **`.mcp.json`** with native `mcpServers` format. Existing entries remain untouched. The command does not start the server silently; review the file and approve the server in your LLM client.
4. In VS Code, open **Chat: Open Customizations → MCP Servers** and enable the server. Verify an actual call to `qsd_project_info` before generating slides. Other MCP-capable clients can use the server's `node` command, file path, and `QSD_PROJECT_ROOT` from `.mcp.json` using their own configuration format.
5. Ask your agent: **"Create a native Quarto Slide Designer technical presentation with the existing JPL template. Use the QSD authoring guide and the QSD MCP tools for comparison/metric/claim cards, theorem blocks, diagrams, and speaker notes. Validate the output."**

The server provides `qsd_get_authoring_guide`, `qsd_project_info`, `qsd_create_talk`, `qsd_add_slide`, `qsd_add_card`, `qsd_add_math_block`, `qsd_add_visual_object`, `qsd_update_object_content`, `qsd_delete_object`, `qsd_set_speaker_notes`, `qsd_set_todo`, and `qsd_validate_talk`. Each edit requires the latest SHA-256 for the on-disk `.qmd` file, and creates a recoverable backup in `.qsd/mcp-backups/`. This protects against unintended external overwrites, but MCP tools **cannot see unsaved webview/VS Code buffer changes**: save your work and preferably close the visual editor before running an agent that writes source files. Never force-apply an MCP draft over a conflicting source file.

The MCP server is a **file-level authoring API**, not yet a live command interface for manipulating the open canvas. It uses a native QSD object builder validated against the editor's existing parser. It does not invent source image assets, citations, or executable Draw.io graphs. The editor still owns interactive diagram editing and final layout review. MCP registration is opt-in and scoped to the selected local workspace. Node runtime is not bundled.

> **Note on MCP configuration:** Current VS Code Copilot uses workspace-root `.mcp.json` with top-level `mcpServers`; the older `.vscode/mcp.json` and `servers` format are deprecated in the Copilot harness. After a future extension update, rerun Configure LLM Authoring to refresh the path to the installed server.

---

# Quarto Slide Designer V4.1.8 — New talk opens in separate VS Code window

- **Create Quarto Talk** now opens the newly generated talk folder automatically in a **new VS Code window** (`forceNewWindow: true`), leaving your original workspace open. It no longer asks whether to open the talk or folder after creation.
- New talks continue to copy all external template contents, install the current `.qsd` runtime, update the project YAML, and preserve template provenance.
- If VS Code cannot open a new window, the extension reports the project path; it never deletes the generated talk.
- Existing slide editing functionality, verified saves, notes, TODOs, citations, cards, theorem blocks, Draw.io support and source synchronization remain unchanged.

---

# Quarto Slide Designer V4.1.7 — Linked Draw.io objects

- **Draw → Draw.io** creates a unique editable `figures/diagram.drawio.svg` (or `diagram-2.drawio.svg`, etc.), inserts a positioned `.qsd-drawio` figure, and opens its editor in a second VS Code tab/group. Requires the third-party **Draw.io Integration** VS Code extension (`hediet.vscode-drawio`); the button offers a route to its VS Code Marketplace entry if absent.
- **Double-click** a Draw.io object or use **Edit in Draw.io…** in Properties to open that drawing in the native Draw.io custom editor. Editing and saving the SVG triggers the existing linked-image watcher, refreshing the canvas and thumbnails with no `.qmd` modification.
- **Delete** a Draw.io object to choose **Move unused drawing to Trash** (the default first option), **Remove object only**, or **Cancel**. Only Draw.io objects created by Slide Designer (`data-qsd-managed="true"`) are eligible for file cleanup; references in other slides or project `.qmd` files prevent deletion. The `.qmd` edit must be acknowledged and saved first. The file goes to your operating system Trash, not permanent deletion.
- Linked ordinary `.drawio.svg` images are unaffected by these ownership rules. Deleting a slide does not automatically remove its Draw.io asset; to clean one up use object deletion explicitly.
- Draw.io objects are encoded as native Markdown images inside positioned divs with both `.qsd-drawio` and `.qsd-image` classes. Existing `.qsd/qsd.css` already supports their rendered appearance; **no Setup / Update Talk is required** for this release.
- Notes, TODO comments, slide ordering, citations, tables, cards, math blocks, diagram auto-refresh, and version-checked source synchronization remain intact.

---

## V4.1.5 — Cleaner comparison, process and mathematics styling

- Comparison cards now use an ordinary **two-column Markdown pipe table** for a real Before/After layout. The Properties panel offers **Left / right** or **Top / bottom** presentation, stored as `data-qsd-compare-layout` without changing table content. Older freeform comparison text is preserved; to use the new aligned panels, edit it into a two-column Markdown table.
- Process cards use neutral slate/blue numbered steps rather than the earlier mint-green blocks.
- Mathematical blocks use a restrained **Beamer-style** title band and light neutral body in both the canvas and Quarto's HTML. Quarto retains native theorem semantics and authoritative numbering/cross references; the canvas displays the type and optional title, not a guessed Quarto number.
- After installing, use **Setup / Update Talk** to deploy the revised `.qsd/qsd.css` to existing presentations and re-render the talk.
- Speaker notes, TODOs, source synchronization, table editing, citations, and previous slide operations are unchanged.

# Quarto Slide Designer V4.1.4

## Citation rendering and bibliography picker

- The slide canvas previews citations with Pandoc citeproc, honoring the document's CSL style and bibliography sources when available. IEEE via `csl: ieee` or `csl: https://www.zotero.org/styles/ieee` works offline with the bundled IEEE CSL file. Other local and remote styles are passed to Pandoc. Actual Quarto rendering remains authoritative.
- Citations are formatted in document order so repeated citations retain the same numeric IDs. The `.qmd` still stores native Pandoc citations (`[@key]`, `[@key1; @key2]`).
- Searchable **Cite…** button in slide Markdown properties and **Insert citation…** in object Markdown properties; search by key, title, author, year, venue, or DOI. Select multiple references before inserting. Shortcut **Ctrl/Cmd+Shift+C** when the Markdown field has focus.
- Indexes local `.bib`, `.bibtex`, and CSL `.json` bibliography files declared in the QMD or `_quarto.yml`, with unresolved-key and duplicate-key warnings. The picker does not edit the bibliography.
- Previews fall back to original source tokens rather than displaying incorrect fabricated formatting when the CSL style, bibliography, or Pandoc is unavailable.
- The bundled `media/csl/ieee.csl` is the IEEE CSL style from the Citation Style Language collection (CC BY-SA 3.0, author and contributor credits retained inside the file).

## Compatibility

All existing slide, source synchronization, TODO, speaker note, diagram, table, and visual-editing features are preserved.

# Quarto Slide Designer V4.1.3

## Updated: live-linked image refresh

When an SVG (including an editable `.drawio.svg` diagram), PNG, JPG, GIF, or WebP file is saved in the project, the VS Code webview refreshes every visible reference to that asset, including slide thumbnails and objects. The `.qmd` remains untouched; existing source edits, speaker notes and TODOs are preserved. Images remain linked to their original files.

Create `figures/architecture.drawio.svg` in Draw.io and reference it in the slide as an ordinary image. Save changes from the Draw.io editor to see the updated image in Slide Designer.

**Note:** This updates Slide Designer's visual canvas. External Quarto browser previews are managed by Quarto's own rebuild/reload cycle.

---

## V4.1.2 — Inline Markdown soft wrapping

The Properties-panel Markdown editors now soft-wrap long lines at the editor width, including when resizing the right panel. Visual wrapping does **not** add newlines to the Quarto `.qmd` document; existing Markdown source, indentation, TODOs, speaker notes, and other object behavior are unchanged.

# V4.1.1 — Selection-aware Properties and inline Markdown editing

- Slide heading/title/TODO fields appear only when no object is selected.
- Selecting one object shows its properties followed by a directly editable Markdown content field. Multiple selected objects continue to show common properties.
- The slide body has a direct Markdown editor inside Properties. The floating editor and Edit content buttons are no longer shown. Double-clicking a text-bearing object focuses its Properties editor.
- Right-click a selection in a colorable Markdown field to apply a template color or choose a custom color. A collapsed alternate color control remains for accessibility and compatibility.
- Existing speaker notes, TODOs, and source synchronization remain unchanged.

# Quarto Slide Designer V4.1.0

This release adds a visual **Card Gallery** (Classic, Insight, Metric, Claim/Evidence, Comparison, Process, Figure/Caption, Quote) and **Mathematical Blocks** (Theorem, Lemma, Proposition, Corollary, Definition, Conjecture, Example, Exercise, Remark, Solution, and Proof).

Open the **Draw** tab, click **Card Gallery** or **Math Blocks**, choose a template, then edit content or properties in the existing floating editor and inspector. Card templates serialize as `.card` with `data-qsd-card-template`; mathematical blocks keep **native Quarto `#thm-`, `#lem-`, `#def-`, ... and `.proof` semantics**, inside a QSD-positioned fenced div. Quarto remains responsible for final theorem numbering and references. A proof is unnumbered. IDs must be unique across a presentation.

After installing the V4.1.0 VSIX, run **Setup / Update Talk** in each existing presentation to install the updated `.qsd/qsd.css` runtime styles. The designer itself requires no content migration.

Open `examples/cards-math-demo.qmd` for a sample deck.

All V4.0.1 controls—including TODOs, speaker notes, the Table Editor, DOT/Mermaid, import/copy/paste, and conflict-safe source editing—are preserved.

---

# Quarto Slide Designer V4.1.0

V4.1.0 refines the V4.0 interface without changing the Quarto document format.

- Each slide card retains hide/uncounted, move up/down, duplicate, delete and drag reorder; the navigator toolbar displays only **Import Slides**.
- Navigator thumbnails now render the same Markdown, objects, typography, figures, shapes, tables and DOT/Mermaid preview content at native 1280 × 720 slide coordinates, and then uniformly scale the entire surface to thumbnail width. No independent fixed-size thumbnail text.
- Left slide/TODO navigator and right properties/draw/notes inspector can be resized by dragging the thin divider; widths persist in VS Code webview UI state, can be adjusted with keyboard arrows on the dividers, and reset with double-click.
- All established TODO comments, speaker notes, Markdown source synchronization and conflict guards, table editor, cross-talk slide import and copy/paste, drawing and render actions remain.

The slide thumbnails are read-only canvas previews, not browser screenshots of the fully compiled Reveal deck. Verify unusual raw Quarto constructs in Quarto's own renderer.

# Quarto Slide Designer V4.0

V4.0 modernizes the VS Code webview **without migrating or replacing the Quarto authoring engine**. Existing `.qmd` presentations, extension commands, IDs, preferences, and `.qsd/` runtime conventions remain compatible. Installing V4.0 over V3.13.0 upgrades the *same* extension ID (`local.quarto-slide-designer-v3`).

## V4.0 — What's new

- **Slide navigator:** every slide now has a clear preview card with its own visibility, move up, move down, duplicate, and delete buttons. A section has an independent expand/collapse control. Native slide drag/drop now moves ordinary slides or entire section groups, preserving all slide metadata.
- **Richer thumbnails:** text, image objects, positioned elements and connector paths are represented in their approximate positions, with section styling and distinct hidden/uncounted indicators.
- **Notes and TODO badges:** a slide card displays separate badges for its non-rendered slide TODO comment and its native Quarto speaker notes. Existing Notes and TODOs tabs, content fields, source syntax and storage remain intact.
- **Cleaner workspace:** restyled global toolbar, stage title/action bar, right inspector, tabs, forms, buttons, and slide canvas surround. The actual Quarto-themed slide canvas is not restyled by this UI theme.
- **New shortcut:** Edit content above the slide opens the existing resizable Markdown editor (same code path as Edit slide content).

## Feature preservation, verified

V4.0 preserves the existing parsers and serializers for ordinary slide content, sections, positioned text, images, drawing/shapes, callouts, tables, code, DOT/Mermaid, Reveal fragments, inline formatting, citations, source preservation, hidden/uncounted slides, TODO comments (`<!-- QSD-COMMENT ... -->`) and speaker notes (`::: {.notes} ... :::`). The source-version handshake, conflict protection, and cross-talk slide import/copy-paste logic remain in place.

Automated tests include native TODO + speaker note parse/serialize round trips, hidden-slide and content retention, normal/section reordering, and a guard that all 176 existing V3.13 DOM element IDs remain present. Run them with `node tests/<test-name>.test.js`, or iterate over all files in `tests/`.

### Manual VS Code smoke checklist

1. Open an existing talk with both TODO comments and speaker notes; verify both badges, the TODOs tab, and the Notes tab. Edit a note and comment, save, reopen, confirm they survive.
2. Hide/unhide a slide, duplicate one with notes, move sections up/down, drag an ordinary slide to another section, save and reopen.
3. Check that opening another `.qmd` and copying/pasting or importing a slide still transfers local image assets.
4. Edit a native Markdown table, DOT and Mermaid source, and test source synchronization against the external Markdown editor.
5. Verify drawing tools, alignment, fragments, fitting, preview, render, template styling and the modeless content editor.

**Note:** The new thumbnails are fast authored-content previews, not guaranteed pixel-identical Reveal renders. This release has not been interactively exercised inside VS Code in the packaging environment. Retain a backup of important talks when upgrading.

---

## Previous releases (historical notes)

# Quarto Slide Designer V3.11.0

## V3.11.0 quick fix

- The floating Content editor is now modeless: the slide and Properties controls remain active while it is open, so selected Markdown can be colored with **Apply to selection**.
- The editor still closes with **Escape** or ×.

## V3.10.0 additions

- Native Pandoc/Quarto pipe tables now render in normal slide content, text-bearing objects, and a new positioned/resizable **Table** object.
- Use **Table** in the normal-content quick insert row for a flowing table, or **Draw → Table** for a freely positioned table.
- The live Markdown Content editor is now a large floating, resizable dialog. Open it with the existing double-click or **Edit content…** controls; close it with **Escape**, ×, or a click outside.

## V3.9.2 quick fix

- Fixed double-click editing for cards, textboxes, callouts, equations, and code objects. Selection re-renders object DOM nodes, so QSD now detects double activation at the model level instead of relying solely on a browser `dblclick` event attached to a node that may be replaced after the first click.
- The **Edit content…** button remains available in Properties.
- No parser, serializer, opacity, or project-runtime behavior changed in this patch.


## V3.9.2 quick fix

- **Render Once** now stops any QSD-managed Live Preview watcher before saving/rendering.
- Live Preview autosaves are debounced (900 ms idle) instead of saving on every small edit.
- Live Preview uses a process group on macOS/Linux so stopping it also terminates watcher/server children.
- This patch does not change the talk runtime format; V3.9.0 `.qsd/` runtime files remain compatible and Setup is not required.

A visual VS Code custom editor for Quarto Reveal.js presentations. The `.qmd` remains the source of truth.


## V3.9.2 additions

V3.9.2 is a fidelity and authoring-workflow release. Persistent semantic grouping is still deliberately deferred.

### Larger collapsible Content editor

Markdown/content editing is no longer relegated to a small sidebar textarea. Double-click the slide body, textbox, card, callout, code object, or equation object to open a larger editor below the canvas. Close it with `×`; if left open, it follows the current text-bearing selection automatically. The Properties pane keeps an **Edit content…** action for discoverability.

### Selection / Properties refresh fix

Direct object-to-object selection now blurs stale property editors and refreshes the Properties pane from the canonical selection state. This covers single selection, additive selection, marquee changes, and direct card/textbox/shape/arrow transitions.

### Slide-body font size

Normal Markdown under a `#`/`##` heading now has **Inherit / Default** and explicit pixel font-size controls. QSD stores an explicit override as a standard slide heading `style="font-size: ..."` attribute so Reveal inherits it for the slide body without rewriting each paragraph or list item.

### Slides can cross section boundaries

Move Up / Move Down now allows ordinary `##` slides to cross `#` section headings. Moving the first slide of Section B upward places it at the end of Section A; moving the last slide of Section A downward places it at the start of Section B. Moving a section heading itself still moves the whole section block.

### Code-object typography fidelity

Positioned Code objects now use the Reveal/Quarto code-size model instead of displaying the configured object size directly. The default preview multiplier is **0.55×** with line-height **1.2** and 5px code padding. QSD reads `$code-block-font-size` from `custom.scss` when it is available (em, percent, or px forms).

### Richer native Quarto flow preview

The designer now recursively previews standard fenced-div layouts, including:

- `.columns` / `.column` layouts, including nested content
- standard Quarto callouts inside columns
- normal-flow `.fragment` blocks
- nested `##` headings inside callouts without incorrectly treating them as new slides
- explicit `<br>` line breaks

The user's “Making the case” pattern (columns + nested callout + DOT + trailing fragment) is included as a regression case.

### Graphviz / DOT preview

Executable `{dot}` blocks in normal slide content are recognized specially. QSD asks the local Graphviz `dot` executable for SVG, caches the result, and displays it in the canvas. If Graphviz is unavailable or the DOT source fails, the block remains visible with an explanatory placeholder; Quarto Render remains authoritative.

### Opacity compatibility is a release gate

V3.9 removes the attempted bulk opacity recovery migration. Existing explicit opacity values—including 0%, 25%, 50%, and 100%—are preserved. Legacy objects with no opacity property are interpreted as 100% in memory **without inventing an opacity field on serialization**. The source package includes an actual open→serialize legacy round-trip test.

### V3.8 functionality retained

V3.9 retains MathJax preview across text-bearing areas, shared multi-object properties, unified template palettes, no-fill/no-line shapes, citations, syntax-highlighted code, TODOs, notes, sections, marquee selection, and Live Preview / Render.

## V3.6.2 patch

V3.6.2 added **positioned native Quarto callouts**. Add a Callout from the Draw pane, then choose Note, Tip, Important, Warning, or Caution; set an optional title; choose Default, Simple, or Minimal appearance; and toggle the standard icon. Callouts drag, resize, align, distribute, duplicate, fragment, fit text, and accept ordinary Markdown like cards/textboxes. They serialize as standard `.callout-*` fenced divs with only QSD positioning metadata added.

V3.6.1 fixed nested Markdown lists in the visual designer. Indentation is preserved for bullet and numbered lists, including mixed nested list types and multiple nesting levels.

## What is new in V3.6

V3.6 focuses on the authoring workflow rather than adding another large batch of object types.

### Live Preview

The toolbar now includes **Live Preview**. It runs Quarto on the current `.qmd` and keeps the process alive while you author the deck.

While live preview is running, QSD automatically saves designer-originated `.qmd` edits so Quarto's file watcher can refresh the browser. Click **Stop Preview** to terminate the process.

Quarto output is written to the VS Code output channel **QSD / Quarto**.

The same operation is available from the Command Palette:

- **Quarto Slide Designer V3.9.2: Toggle Live Preview**

If `quarto` is not available on the extension-host `PATH`, set:

```json
"quartoSlideDesigner.quartoPath": "/absolute/path/to/quarto"
```

### Render

The toolbar **Render** button runs Quarto render for the current presentation file. The destination follows the presentation's own Quarto configuration (for example `project.output-dir: _site`).

Command Palette equivalent:

- **Quarto Slide Designer V3.9.2: Render Current Talk**

### Properties / Draw right pane

The right pane now has two modes:

- **Properties** — edit the selected slide/object.
- **Draw** — insert content objects and native graphics.

Moving insertion tools out of the main toolbar keeps presentation-level actions separate from drawing actions.

The Draw pane includes:

- Text
- Card
- Callout
- Image
- Equation
- Code
- Rectangle
- Rounded rectangle
- Ellipse / circle
- Line
- Arrow

Choose a native drawing tool, then drag directly on the 1280×720 canvas. Hold **Shift** while drawing/resizing a rectangle or ellipse to constrain it to a square/circle. Drawing is one-shot: after the object is created, QSD returns to Properties.

### Native QSD shapes

Rectangle, rounded rectangle, and ellipse objects are stored compactly in the `.qmd`, for example:

```markdown
::: {.qsd-shape .fragment
      style="position: absolute; left: 160px; top: 220px; width: 300px; height: 180px;"
      data-shape="roundrect"
      data-fill="#ffffff"
      data-stroke="#333333"
      data-stroke-width="2"
      data-opacity="100"
      fragment-index="1"}

:::
```

The QSD runtime turns this into SVG when Reveal loads the presentation. Shapes therefore remain separate slide objects and can be moved, aligned, connected, and animated independently.

A line is represented using the existing QSD arrow/connector object with no arrowheads, so it inherits straight/elbow/dashed connector behavior.

## External templates remain separate from the extension

No JPL or other organization-specific template is embedded in V3.6.

Use:

- **Quarto Slide Designer V3.9.2: Create Quarto Talk**
- **Quarto Slide Designer V3.9.2: Add Template Folder**
- **Quarto Slide Designer V3.9.2: Reload Templates**

The setting is:

```json
"quartoSlideDesigner.templateFolders": [
  "/Users/you/Documents/qsd-templates"
]
```

A template directory should contain `template.json`, for example:

```text
my-template/
├── template.json
├── _quarto.yml
├── index.qmd              # or another default .qmd
├── custom.css
├── references.bib
├── figures/
└── .qsd/                  # optional; V3.6 installs current runtime on creation
```

Example manifest:

```json
{
  "id": "my-template",
  "name": "My Technical Talk",
  "description": "My presentation style",
  "version": "1.0.0",
  "defaultFile": "index.qmd",
  "slideCss": ["custom.css"]
}
```

## Shared presentation CSS preview

V3.6 retains the V3.5 shared-CSS approach: CSS declared by the presentation is loaded into the designer preview as well as the rendered Reveal deck. This keeps fonts, headings, cards, colors, spacing, and other common presentation styles much closer between authoring and rendering.

`custom.scss` is still supported through QSD's common-theme-value extraction, but plain `custom.css` gives the closest direct sharing because the browser can apply it without an SCSS compilation step.

## Setup / Update Talk

The **Setup** button installs the current runtime into:

```text
.qsd/
├── qsd.css
├── qsd.js
└── qsd-after-body.html
```

and checks that the Quarto configuration references the runtime.

V3.6's runtime remains deliberately non-invasive: it styles only QSD-specific runtime elements. Normal Reveal content, cards, columns, headings, and template CSS remain under the presentation template's control.

## Existing editor features retained

- normal Quarto content under `##` slide titles
- positioned textboxes, cards, native Quarto callouts, images, equations, and code
- image picker, Finder drop, VS Code Explorer drop, clipboard image paste
- canvas-only zoom (25–250% plus Fit)
- independently hideable slide and right panes
- multi-selection, alignment, distribution, group drag/nudge
- straight/elbow arrows, dashed lines, endpoint attachment
- comments/TODOs stored as HTML comments
- selected-text colors
- Reveal fragments and explicit fragment order/effects
- draft grid and 20 px snapping
- fit-text
- direct `.qmd` round-tripping
- external template folders

## Run from source

Open the V3.6 source folder itself in VS Code and press **F5**. The included `.vscode/launch.json` starts an Extension Development Host.

## Package / install

```bash
./build-vsix.sh
code --install-extension quarto-slide-designer-v3-0.5.0.vsix
```


## V3.11.0: source-edit protection

- Designer updates now use a checked document version; stale full-document edits are rejected instead of overwriting edits made in the regular VS Code Markdown editor.
- Only one designer write can be in flight; subsequent edits are coalesced and sent after the acknowledged version is known.
- External source conflicts preserve the designer's unsaved draft in the **Source snapshot** drawer and stop automatic writes. Copy that draft before reopening the editor; conflicts do not silently merge or replace changes.
- Asynchronous theme/source refreshes are sequenced to prevent older refreshes from overtaking newer ones.

## V3.11.0 upgrades

- **Slide visibility:** The slide navigator's Visible button cycles Visible → Hidden → Uncounted, serialized as Reveal slide-heading `data-visibility` attributes. Hidden/uncounted entries are visually marked.
- **Slide import:** Import another local `.qmd`, select its slide number, and copy referenced relative local images into the destination's `figures/` directory with collision-safe naming. Remote images remain linked. Arrow attachments are cleared when moving objects across files.
- **Positioned graph authoring:** Draw → DOT adds a draggable/resizable positioned DOT source object with Graphviz preview where `dot` is available. Draw → Mermaid adds a positioned/resizable Mermaid source block with source preview. Both use existing floating content/source editing and standard Markdown fenced code blocks.
- **Table Grid:** Select a positioned native Markdown Table, then Draw → Table Grid to adjust its dimensions while retaining overlapping cells; limited to 50 rows and 20 columns.
- **Synchronization:** Retains V3.10.2 version-checked source writes; conflicts preserve drafts instead of overwriting external edits.

Limitations: Mermaid is source-preview only inside the designer (Quarto renders the diagram in the presentation); cross-presentation import currently supports choosing one slide at a time and relative local Markdown image references, not all possible Quarto resource declarations or transitive dependencies. The table size control is not yet a spreadsheet-like per-cell WYSIWYG editor.


## V4.1.7 reliability and layout

- Autosynchronization now saves the `.qmd` document to disk and verifies the on-disk text before acknowledging success.
- An explicit **Save Now** button (Cmd/Ctrl+S) and status indicator distinguish pending writes, verified saves, and failed/conflicting writes.
- **Save Draft As…** saves the current in-memory presentation to a separate recovery `.qmd` file even when normal synchronization is blocked.
- The slide navigator preserves its scroll offset across redraws and refreshes only the affected thumbnail while typing text.
- The left navigator can grow beyond 50% of the workspace where remaining panel space permits.

Existing TODOs, notes, speaker notes, citation picker, tables, math blocks, cards, diagrams and Draw.io integration are unchanged.
