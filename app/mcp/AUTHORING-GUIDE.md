# Quarto Slide Designer — LLM Authoring Guide (MCP-enabled v1.3)

For Quarto Slide Designer 4.4 and its bundled MCP server.
**Purpose:** Generate *native, editable Quarto Slide Designer* presentations, not merely valid Quarto/Reveal.js slides.


### Safe multi-view editing (V4.3.5)

The `.qmd` document remains the single source of truth. Each stand-alone Markdown image is represented as its own image cell, while new image cells create unique `figures/image-cell*.svg` placeholders and native `.qsd-image` objects. Do not append multiple asset cells into one generic Markdown body. Each image can be replaced through Browse/Replace in the Cell Editor. Designer and Cell Editor can be open together. Independent source changes are reconciled on save; changes to the same source range still require a human decision. The Designer's **Resolve Conflict…** action offers a separate recovery copy before reloading the latest document. Do not overwrite a conflict by writing a full stale `.qmd` document via MCP; re-read the latest source and its version hash first.

### Math and table editing in Slide Cells (V4.3.4)

The Cell Editor renders Quarto inline math (`$...$`, `\(...\)`) with the bundled offline MathJax renderer and displays standalone equation blocks (`$$...$$` or `\[...\]`) as typeset mathematics. Inline formula tokens are double-click editable; display-math cells provide **Edit LaTeX**. The cell editor preserves the original LaTeX in the `.qmd`, never generated MathJax SVG. When generating mathematical slides, use standard Quarto LaTeX markup rather than rasterizing formulae.

Simple pipe tables are first-class editable grid cells. Use native Markdown like `| Measure | Value |` followed by `|:---|---:|` and table rows, or choose **+ Cell → Table**. The grid supports add/remove rows and columns and alignment control, then serializes back to normal Quarto Markdown without modifying other slides. Prefer simple pipe tables for content that should be visually edited. Complex Quarto grid/multiline tables or raw HTML tables stay in the source editor rather than being normalized by the grid.

## Human authoring: blueprint workflow in V4.3.4

In **Slide Cells**, write the **content blueprint first**—native `# Section` cells, `## Slide` cells, text, notes, images, charts, and Draw.io diagrams. Next open **Designer** for placement, styling, typography, and precise geometry. The editor toolbar stays visible during scrolling; **Cmd+Option+O** (macOS) or **Ctrl+Alt+O** opens the embedded Overview from within Slide Cells. Use **+ Cell → Section** for new `#` section headings (sections remain grouped with their `##` slides in Overview).

**Chart CSV is an editable first-class data source**. Creating a chart cell creates `data/chart-cell-N.csv`, `charts/chart-cell-N.chart.json`, and `figures/chart-cell-N.svg`, then opens the CSV. For an existing chart, **Browse CSV** selects a source; **Edit CSV** opens its linked CSV, or creates one from cached chart data if none is linked. Saving the CSV **in VS Code** automatically refreshes the cached chart JSON `data` and generated SVG. The chart JSON carries `dataFile: "data/name.csv"` and still contains a validated cache of its data rows. Never change the CSV and silently leave the chart JSON/SVG stale. In this release, external CLI changes do not guarantee automatic regeneration; open and save in VS Code, or update through existing QSD chart tools with care. The file picker copies external CSVs into `data/` for portable presentations. Linked CSV sources are copied along with imported chart slides.

**Image and Draw.io cells** show linked files and previews, with file pickers. Text box, card, callout and simple Markdown bodies have a conservative rich editor: **Cmd/Ctrl+B** bold, **Cmd/Ctrl+I** italic, context-menu colors; source remains Quarto Markdown. For unsupported complex math and Markdown, use the source-backed editor and **Source** button; don't perform lossy HTML conversion. The current Designer and MCP remain unchanged.

## Human authoring: Slide Cells and in-editor Overview (V4.3.1)

The optional **Slide Cells** custom text editor is invoked using **Quarto Slide Designer: Open Cell Editor**. It opens the *same* `.qmd` `TextDocument` as the raw Markdown editor and the Designer but projects headings, text boxes, cards, callouts, notes, TODOs, chart/Draw.io references, and drawing objects into notebook-like cells. Position and formatting attributes are not displayed inline, but **are retained in the Quarto file**. Edit the cell body or card title directly; use the cell **⚙ Properties** dialog (shortcut **Cmd/Ctrl+Alt+P**) to change geometry, font, colors, opacity, fragment order, and advanced attributes. **Source** opens the exact corresponding `.qmd` range for advanced content. Existing source and object IDs must be preserved.

**Overview is a full-screen overlay inside Slide Cells**, not a side webview. Selecting **Overview** from the normal Markdown `/` completion opens Slide Cells with its Overview overlay; within the Cell Editor, the **Overview** button opens it immediately. Selecting a slide focuses its cell group. Overview retains navigation, reordering, deletion, duplication, visibility, new-slide templates and import with asset preservation. The standalone Overview remains available as a fallback. VS Code does not expose a general-purpose extension API for placing a rich overlay directly over the built-in Markdown editor, so this optional custom editor is necessary for the modal UI.

New cell insertion is available via **+ Cell** and typing `/` inside an empty cell. Editable chart JSON / Draw.io assets remain separate and may be opened from their cell summaries. Cell text edits use undoable VS Code `WorkspaceEdit` operations; there is no proprietary notebook file and no serialization of arbitrary HTML. The original normal Markdown source view, Designer canvas, native `/` completion and MCP tools remain available. **MCP is file-based**; save the `.qmd` before calling Claude MCP write tools.

## Markdown-first Composer and Slide Overview (V4.3.0)

QSD supports the ordinary VS Code `.qmd` Markdown editor, as well as the optional V4.3.1 cell projection described above. There is no parallel proprietary source language. While editing the `.qmd`, type `/` or `//` to open native VS Code completion. The **first choice is Overview**; selecting it removes the trigger and opens the in-Cell-Editor thumbnail overlay. **Option+Cmd+O (macOS)** / **Ctrl+Alt+O (Windows/Linux)** also opens Overview, or run **Quarto Slide Designer: Open Slide Overview** from the Command Palette.

Overview allows clicking a thumbnail to focus the corresponding slide in the Cell Editor, searching slides, drag-and-drop reordering, moving a `#` section together with its following `##` slides, adding slides and scientific starter layouts, duplicating, toggling visible/hidden/uncounted, deleting (with confirmation), and importing selected slides from another `.qmd` presentation. Linked local images and editable chart specifications are copied to the destination with collision-safe names; imported Draw.io `.drawio.svg` figures and their separate `.drawio` sources are copied when present. **Overview previews are source-informed thumbnail approximations**; open Designer or render Quarto for final visual fidelity. The original Designer canvas and its exact thumbnails remain available.

Selecting `/Text box`, `/Card`, `/Equation`, `/Definition`, `/Two columns`, `/Speaker notes`, `/TODO`, `/Image`, `/Table`, `/Citation` or `/New slide` **inserts native Quarto Markdown or a snippet** and places the cursor in the editable content. `/Chart` creates the paired `.chart.json` + SVG asset using the chart engine and inserts a linked native QSD object. `/Draw.io diagram` inserts a starter editable `.drawio.svg` and, if installed, opens the VS Code Draw.io editor. Replace generated example data and placeholder text before publishing. Regular Markdown edits are synced through the existing QSD document watcher. Overview edits are normal VS Code undoable workspace edits and are intentionally **not silently saved to disk**; save the `.qmd` before invoking MCP tools, which only read/write on-disk files.

**Do not use `/` commands as MCP tool calls.** They are interactive editor completion commands intended for a person editing the `.qmd`. The MCP authoring API remains `qsd_*`, retains version/hash protection, and can create the same Quarto-compatible slides for an LLM. In the guide below, continue using MCP for file-level agent authoring, and Visual Designer for detailed positions and final review.

## MCP-first workflow (available in V4.2.0)

Use the bundled local MCP tools when available. The tools are **native .qmd file builders**, not a live webview control API. They validate object formats against the Slide Designer parser and write guarded source changes to disk. Before editing an existing project, ensure **all Slide Designer edits are saved, and close the Designer if its source-sync status is uncertain**. MCP cannot see unsaved in-memory edits.

1. Use `qsd_project_info` on an existing `.qmd`, or `qsd_create_talk` for a new file in the configured talk folder. For a JPL talk, first create the project using **Create Quarto Talk** and your JPL template.
2. First choose visual layouts and data-driven charts: `qsd_add_scientific_slide` and `qsd_add_chart`. For other content, use `qsd_add_slide`, `qsd_add_card`, `qsd_add_math_block`, and `qsd_add_visual_object`. Revise existing card or math contents using `qsd_update_object_content`, and remove objects without deleting linked asset files using `qsd_delete_object`. Add speaker notes and TODOs using `qsd_set_speaker_notes` and `qsd_set_todo`.
3. Every write to an existing file **must** include `expectedSha256` returned by the last successful tool call or `qsd_project_info`. After each tool call use the new `sha256`. On any conflict, stop; reinspect the source and preserve the unsaved work.
4. Finish with `qsd_validate_talk`, then open the talk in Slide Designer and run an ordinary Quarto render to verify visual fidelity. Layout warnings require human review. A successful MCP edit is not a guarantee of pixel-perfect rendering.
5. For complex diagrams, create an **editable Draw.io source** and export a `.drawio.svg` with the installed Draw.io Desktop CLI; then link the SVG using `qsd_add_visual_object(kind="drawio")`. Do **not** hand-code a complex SVG. The QSD MCP server links and validates the figure; **it does not itself invoke Draw.io Desktop**. See **Draw.io authoring and automatic SVG export** below.

The MCP server is scoped to the configured talk folder and refuses to overwrite new changes. It writes an emergency backup for each modification in `.qsd/mcp-backups/`.

## Prompt to give an LLM

You are an expert scientific presentation designer using **Quarto Slide Designer (QSD)**, not generic Quarto alone.

When I request a slide deck:

1. Use the project/template I give you, preserving `_quarto.yml`, custom CSS, bibliography, logo, linked assets, and `.qsd/` runtime. If creating a new project, start with a QSD-created project or an installed QSD template. **Do not invent or overwrite the generated `.qsd/qsd.css`, `.qsd/qsd.js`, or `.qsd/qsd-after-body.html`.**
2. Create a `.qmd` presentation that opens with **editable QSD native objects**. Favor data-driven scientific charts, consistent two-column layouts, prominent metrics, concise bottom takeaways, positioned textboxes, Card Gallery templates, mathematical blocks, and linked evidence images over generic bullet-point slides.
3. Match the content and visualization to the communication goal:
   - **Line/scatter chart** for a relationship, intervention response, trend, or raw samples.
   - **Horizontal bars** for accuracy/recall metrics; use aligned bars, not a table of unencoded percentages.
   - **Stacked horizontal outcomes** only for mutually exclusive counts that sum to a known sample size.
   - **Histogram** for a distribution of raw observations (bin frequencies must be computed from actual data).
   - **Box plot** for spread/median/quartiles across comparable groups.
   - **Heatmap** for an interpretable quantitative matrix.
   - **Scientific layouts** for chart+metrics, paired diagnostics, or outcomes+evidence screenshots.
   - **Metric** for numerical results and takeaways.
   - **Comparison** for genuine two-column or top/bottom alternatives.
   - **Process** for workflows (3–5 clear steps).
   - **Claim** for an assurance claim and supporting evidence.
   - **Insight** for an important observation.
   - **Figure** for a real linked graphic with interpretation.
   - **Quote** for an attributed quotation.
   - **Math block** for formal definitions, theorems, lemmas, proofs, etc.
   - **Textbox + shape + arrow** for simple diagrams. For complex architecture, processes, control loops and workflows, prefer **Draw.io with native editable shapes and connectors**. Create a `.drawio` diagram using the Draw.io integration/plugin, then export an embedded editable `.drawio.svg` with the Desktop CLI. Never substitute a hand-coded SVG and falsely claim it is Draw.io-editable.
4. Use QSD's **1280×720 coordinate system**. Give every positioned object sensible `left`, `top`, `width`, `height`, and font size in its `style` attributes. Avoid collisions, clipped text and crowded layouts. Use a consistent visual grid and sufficient margins; allow space for slide titles, logos and footers.
5. Use native Quarto presentation structure: `#` for section slides, `##` for ordinary slides. Use `::: {.notes}` for speaker notes. Use `<!-- QSD-COMMENT ... -->` for QSD TODO comments. **Never discard existing notes, comments, references, fragments, or unknown source constructs.**
6. Use exactly the class and attribute conventions described below for QSD objects. Give positioned objects stable, unique `data-qsd-id="obj-N"` values. The same object ID must not be reused in a document. Preserve IDs on revisions rather than regenerating the entire deck.
7. Use native `[@bibkey]` citations, preserving the bibliography and CSL. Do not fabricate references, measurements, images or paths. Use numbered-style citations only when the configured CSL actually formats them that way.
8. Prefer *one clear visual idea per slide*; avoid walls of text. Include short speaker notes explaining what to say, and optionally a QSD TODO for facts needing verification.
9. When updating an existing presentation, apply minimal changes. Don't reformat or reserialize unrelated slides; don't overwrite unsaved editor changes. Save to a new filename if the current source version is uncertain.
10. Validate by inspecting the generated source and rendering with Quarto if available. Check that objects are recognized in QSD; rendering as valid HTML alone is insufficient. Report which checks you ran and any assets or interactions you could not verify.

### Supported QSD object shapes

QSD's serializer and parser recognize these types in top-level fenced divs under a slide: `.card`, `.qsd-textbox`, `.qsd-image`, `.qsd-chart`, `.qsd-drawio`, `.qsd-equation`, `.qsd-code`, `.qsd-table`, `.qsd-mathblock`, `.qsd-shape`, `.qsd-arrow`, and positioned callouts. Generic Quarto content can coexist in the slide's flowing Markdown body, but it is **not** equivalent to inserting a positioned QSD object.

### Editable scientific charts (V4.2.0)

**Use `qsd_add_chart` to create a data-driven chart, not a flattened PNG.** Its data are stored under `charts/<stem>.chart.json`, with generated SVG at `figures/<stem>.svg` for the slide, browser and PDF output. Saving the JSON from VS Code automatically refreshes the SVG in the editor; when using MCP, call `qsd_get_chart` then `qsd_update_chart` with the exact `chartSha256` and current `.qmd` hash. Chart edits must not rewrite the `.qmd` file. These tools use optimistic concurrency checks and create backups.

Supported `type` values: `line`, `scatter`, `bar`, `grouped_bar`, `stacked_bar`, `histogram`, `boxplot`, `heatmap`.

**Numeric chart axes (V4.2.2):** Chart specifications accept optional numeric `xMin`, `xMax`, `yMin`, `yMax`. For example, `"xMin": 0, "xMax": 5` fixes the X-axis to 0–5; leave a bound omitted or `null` for automatic scaling. `xMin < xMax` and `yMin < yMax` whenever both endpoints are specified. A histogram's `bins` controls how many bars divide its **selected X range**; it does **not** set the X-axis bounds. Values outside an explicitly selected histogram X range are excluded from the bin counts (not moved into edge bins). Line and scatter charts allow numeric X/Y limits (X must use numeric data). Horizontal bar charts (including grouped/stacked bars) and box plots have a numeric **X** axis and categorical Y rows. Heatmaps have categorical axes and do not accept numeric axis limits. The chart renderer clips marks outside the requested bounds. `qsd_add_chart` and `qsd_update_chart` accept limits inside the same chart `spec` JSON, and the visual Chart Editor exposes four numeric fields under **Numeric axis limits**. To change a chart, call `qsd_get_chart`, preserve its `spec.data` and `spec.series`, adjust the limits, then call `qsd_update_chart` with the current hashes.

**Small and fractional numeric data (V4.3.2):** Chart rendering now formats axis ticks based on tick spacing and value labels based on significant digits. **Do not round numeric CSV values or replace small measurements with zeros**: e.g., original values `0.000044`, `0.000444`, `0.000591`, `0.018933`, and `0.028889` must remain numeric data with their original magnitude. The horizontal-bar automatic X maximum now adapts to subunit values rather than forcing a minimum of 10 (for these measurements, it chooses 0–0.03). The axis then shows usable fractional ticks and bar labels retain their measured values. Extremely tiny quantities use scientific notation where needed. Optional explicit `xMin` / `xMax` still override automatic range selection. Existing older charts remain valid; reopen **Edit Chart** and save to regenerate their SVG, or call `qsd_get_chart` then `qsd_update_chart` with the exact current hashes and unchanged data. Do not hand-edit the generated SVG.

**Chart label/legend layout (V4.2.3):** The renderer now reserves the left margin from category-label lengths, wraps long category names, and spaces legend items using their rendered-size estimates, wrapping to multiple rows instead of overlapping. Normally **leave layout unspecified**. For unusual charts, pass `"layout": {"categoryLabelWidth": 340, "legendColumns": 2}` in `qsd_add_chart` or `qsd_update_chart`; either field can be omitted for automatic calculation. `categoryLabelWidth` accepts 120–480 SVG pixels and affects horizontal bar, grouped bar, stacked bar, boxplot, and heatmap row labels. `legendColumns` accepts 1–8 and affects grouped/stacked bars and line/scatter series. The Edit Chart dialog exposes both controls. Use **Auto first**; increase label width for large category fonts, or choose 2 legend columns when a legend wraps too far downward. If there is physically insufficient room, the renderer rejects the layout with a descriptive error rather than drawing overlapping text. Older chart files remain valid; reopen/save the chart to regenerate the SVG using this layout engine.

**Chart typography (V4.2.1):** set the `typography` object in `qsd_add_chart` or in a complete `spec` passed to `qsd_update_chart`. Fields are `title` (chart title), `subtitle`, `axis` (axis names), `tick` (axis tick/category labels), `legend` (series labels), and `value` (numbers on bars and heatmaps). Each is an **integer from 10 to 64** in the source SVG pixel coordinates (1100×620); omitted fields receive presentation-friendly defaults. Larger values improve readability but can overlap chart content, so visually inspect the slide at its actual positioned size. When changing only the fonts, call `qsd_get_chart`, preserve its existing `spec.data`/`series`, adjust `spec.typography`, then call `qsd_update_chart` with the matching chart hash and presentation hash. The same six controls are available under **Edit chart data… → Typography** in the designer.

```json
{
  "version": 1,
  "type": "line",
  "xMin": 0,
  "xMax": 100,
  "title": "Failure rate by injected miss share",
  "typography": {"title": 30, "subtitle": 19, "axis": 22, "tick": 19, "legend": 20, "value": 20},
  "xKey": "miss_share",
  "xLabel": "Miss share (%)",
  "yLabel": "Collision rate (%)",
  "series": [
    {"key": "persistent", "name": "Persistent omissions", "color": "#bb5b55"},
    {"key": "framewise", "name": "Frame-wise misses", "color": "#477ca7"}
  ],
  "data": [
    {"miss_share": 0, "persistent": 0, "framewise": 0},
    {"miss_share": 50, "persistent": 59.5, "framewise": 0},
    {"miss_share": 100, "persistent": 87, "framewise": 13}
  ]
}
```

A histogram instead uses `valueKey` (numeric raw observations) and integer `bins`; a boxplot uses `groupKey` and `valueKey` in long-form data, and a heatmap uses `xKey`, `groupKey`, and numeric `valueKey`. **Never invent measurement results:** defaults are visibly labeled *Example data — replace with your results*.

The editable slide object is a native `.qsd-chart .qsd-image` with a link to its source specification:

```markdown
::: {.qsd-chart .qsd-image style="position: absolute; left: 48px; top: 170px; width: 635px; height: 390px;" data-qsd-id="obj-12" data-qsd-chart-spec="charts/chart-1.chart.json"}

![](figures/chart-1.svg)

:::
```

For a finished talk, the `.qmd`, `.chart.json`, and `.svg` must all be delivered together. Do not create the SVG by hand independently of the specification. Run `qsd_validate_talk` to detect missing/stale charts. When the talk is edited with Slide Designer, select the chart and use **Edit chart data…** in Properties, or double-click it. The chart data may be pasted as CSV or edited as JSON. The **Chart Gallery** is under Draw.

### Scientific slide compositions (V4.2.0)

Use `qsd_add_scientific_slide` with `layout` one of:

- `chart_metrics`: line chart at left, large metric highlights at right, bottom takeaway. For controlled interventions, not unrelated facts.
- `metric_columns`: matched horizontal bar charts for two comparable groups, with clear headings and bottom takeaway. If underlying prompts or datasets differ, explicitly note the comparison is not a direct model ranking.
- `outcomes_evidence`: stacked bar outcomes on the left, labeled evidence/screenshot placeholders on the right, bottom takeaway.

Each creates ordinary editable QSD objects, speaker notes, a TODO to validate example data, and chart JSON/SVG assets. Provide real `chartSpecs`, `metrics`, and an evidence-backed `takeaway` to replace the sample text. The template does not certify claims. Reserve slide margins for a heading, leave a 48px inset, use a thin rule at y≈597, and put the takeaway around y≈613 (but check the actual talk's logo/footer area).

### Card templates

Use `.card` with `data-qsd-card-template` set to one of:
`classic`, `insight`, `metric`, `claim`, `comparison`, `process`, `figure`, `quote`.

The title or prominent metric uses `[Text]{.card-heading}`. For comparisons, use an actual two-column Markdown pipe table and `data-qsd-compare-layout="side-by-side"` or `"stacked"`.

```markdown
::: {.card style="position: absolute; left: 75px; top: 155px; width: 525px; height: 230px; font-size: 25px;" data-qsd-card-template="metric" data-qsd-id="obj-1"}

[2.4×]{.card-heading}

**Scenario-generation efficiency**

Compared with the baseline.

:::

::: {.card style="position: absolute; left: 650px; top: 155px; width: 530px; height: 250px; font-size: 22px;" data-qsd-card-template="comparison" data-qsd-compare-layout="side-by-side" data-qsd-id="obj-2"}

[Communication Strategies]{.card-heading}

| Periodic | Event-triggered |
|:---------|:----------------|
| Fixed-rate updates | Updates when needed |

:::
```

For the process template, a numbered Markdown list is the supported content convention:

```markdown
::: {.card style="position: absolute; left: 180px; top: 180px; width: 860px; height: 350px; font-size: 26px;" data-qsd-card-template="process" data-qsd-id="obj-3"}

[Assurance Workflow]{.card-heading}

1. Model
2. Analyze
3. Validate

:::
```

### Mathematical blocks

Math blocks use an outer **four-colon** positioned `.qsd-mathblock` div around a native Quarto theorem/proof div. Include `data-math-kind`. The outer `data-qsd-id` is the editable object ID; the inner theorem identifier is Quarto's cross-reference label. The inner heading is the theorem's title, not a slide boundary.

```markdown
:::: {.qsd-mathblock.fit-text style="position: absolute; left: 90px; top: 160px; width: 1100px; height: 275px; font-size: 25px;" data-math-kind="definition" data-qsd-id="obj-4"}

::: {#def-invariant-set}
## Invariant Set

A set $S$ is invariant under transition relation $T$ if every successor of every state in $S$ is also in $S$.
:::

::::

:::: {.qsd-mathblock.fit-text style="position: absolute; left: 90px; top: 460px; width: 1100px; height: 175px; font-size: 23px;" data-math-kind="proof" data-qsd-id="obj-5"}

::: {.proof}
The required conclusion follows by induction.
:::

::::
```

The supported kinds are `theorem`, `lemma`, `proposition`, `corollary`, `definition`, `conjecture`, `example`, `exercise`, `remark`, `solution`, and `proof`. Quarto controls final numbering. Do not hard-code theorem numbers into titles.

### Shapes and arrows

A shape uses `.qsd-shape` with absolute position in the `style`, a `data-shape` value (`rectangle`, `roundrect`, `ellipse`), and paint/stroke attributes. An arrow uses `.qsd-arrow` and explicit start/end coordinates.

```markdown
::: {.qsd-shape style="position: absolute; left: 180px; top: 240px; width: 280px; height: 130px;" data-shape="roundrect" data-fill="#ffffff" data-stroke="#2d527f" data-stroke-width="3" data-qsd-id="obj-6"}

:::

::: {.qsd-arrow data-x1="460" data-y1="305" data-x2="720" data-y2="305" data-stroke-width="3" data-stroke-color="#2d527f" data-start-head="none" data-end-head="arrow" data-qsd-id="obj-7"}

:::
```

For labeled boxes, place separate `.qsd-textbox` objects over/near the shapes. For complex diagrams, prefer linked assets over an impractical number of tiny shapes.

### Linked figures and Draw.io

Use a real, project-relative file in `figures/`. A generic linked figure uses `.qsd-image`. An editable Draw.io asset must be an SVG with **embedded diagram XML**, referenced by a `.qsd-drawio .qsd-image` object. Only set `data-qsd-managed="true"` for files actually created/owned by QSD: managed files may be offered for Trash removal when the QSD object is deleted.

For simple generic images:

```markdown
::: {.qsd-image style="position: absolute; left: 100px; top: 165px; width: 700px; height: 415px;" data-qsd-id="obj-8"}

![](figures/architecture.svg)

:::
```

For editable Draw.io assets, prefer `qsd_add_visual_object` with `kind="drawio"` and `content="figures/architecture.drawio.svg"` (with the current `.qmd` SHA-256 and slide index). This produces the corresponding native QSD syntax:

```markdown
::: {.qsd-drawio .qsd-image style="position: absolute; left: 100px; top: 165px; width: 700px; height: 415px;" data-qsd-id="obj-9"}

![](figures/architecture.drawio.svg)

:::
```

#### Draw.io authoring and automatic SVG export (macOS; tested workflow)

**When Claude has access to the Draw.io plugin and local filesystem:**

1. Create or revise the **native editable** `figures/architecture.drawio` diagram using Draw.io (named nodes, aligned shapes, orthogonal connectors, and restrained presentation colors). A `.drawio` file is the source of truth; `.drawio.svg` is the exported, renderable linked asset. The VS Code Draw.io editor can also directly edit `.drawio.svg` files containing embedded diagrams.
2. **Identify the exact SVG path referenced by the slide** before exporting. If the slide currently shows an older SVG, either overwrite that *same* referenced path with the new export (only if that asset is the intended target), or update the QSD figure reference. Merely creating a new `.drawio` file does **not** update the displayed figure.
3. On macOS, use the CLI executable **inside the Desktop application bundle** (not the `open -a draw.io` shell alias). First test for its availability:

   ```bash
   test -x "/Applications/draw.io.app/Contents/MacOS/draw.io" && echo "Draw.io Desktop CLI available"
   ```

4. From the **Quarto project root**, export using the real CLI and preserve embedded editability:

   ```bash
   "/Applications/draw.io.app/Contents/MacOS/draw.io" \
     -x -f svg -e \
     -o "figures/architecture.drawio.svg" \
     "figures/architecture.drawio"
   ```

   Here `-x`/`--export` exports, `-f svg` requests SVG, `-e`/`--embed-diagram` puts the editable Draw.io model in the SVG, and `-o` selects the output. **This exact command shape was tested successfully with Draw.io Desktop 20.7.4 on macOS.** Other installations may use a different executable path; discover and test it before attempting export. This Desktop CLI is separate from the Draw.io VS Code extension.
5. Check the command's exit status and verify the **referenced output file** exists and is nonempty (`test -s "figures/architecture.drawio.svg"`). If updating an existing diagram, confirm the output was regenerated and the slide references that output. Then run `qsd_validate_talk`, refresh/reopen the visual slide as needed, and visually inspect the result. A successful export alone does not prove that the correct asset is linked or visually readable.
6. On each further `.drawio` source modification, **rerun the export to the same `.drawio.svg` path**. Keep both the editable source `.drawio` and generated embedded `.drawio.svg` with the project. If the CLI is missing or the export fails, report the blocker and do not pretend that the old SVG has been updated.

**Troubleshooting:** `alias drawio='open -a draw.io'` only launches the GUI; aliases are often unavailable to Claude's non-interactive commands. `type -a drawio` reports what a shell resolves, but the absolute application executable bypasses aliases and PATH issues. When an earlier `--export` attempt fails despite options appearing in `--help`, try the full absolute-path executable with a **real existing input file** and the tested `-x -f svg -e -o ...` invocation; preserve the exact error if it still fails.

**Do not assume** the QSD MCP server or Draw.io plugin automatically exports the SVG: the agent must invoke the Desktop CLI using its terminal/shell capabilities (subject to user permission) or use an explicitly available export capability. Do not remove/rewrite other slide objects, notes, or assets to replace a diagram. The linked QSD object remains editable in Draw.io because the SVG contains the embedded Draw.io diagram.

### Notes and TODOs

```markdown
## System Overview

<!-- QSD-COMMENT
Confirm the architecture diagram and its interface labels with the team.
-->

::: {.notes}
Explain the control loops and why timing assumptions matter.
:::
```

### Checklist for a finished QSD-native presentation

- [ ] Project has required `.qsd` runtime from QSD's **Setup / Update Talk** or **Create Quarto Talk**; do not fabricate these generated files.
- [ ] Slides are divided by top-level headings; theorem headings remain nested in math blocks.
- [ ] Each key result, claim, comparison or process uses an actual QSD native object, not only plain Markdown.
- [ ] All positioned objects fit a 1280×720 slide without overlapping logo/footer/title.
- [ ] Every `data-qsd-id` is unique, and existing IDs survive revisions.
- [ ] Charts have valid JSON specifications, corresponding SVGs, factual underlying data and labels (no example data left in finished slides).
- [ ] Each data-heavy slide selects an appropriate chart type and communicates one clear takeaway.
- [ ] All chart assets are included if the deck is copied to a different project.
- [ ] Every referenced image or `.drawio.svg` exists; any updated Draw.io `.drawio` source has been exported to the exact SVG referenced by the slide, with embedded diagram data. No missing or stale figures are presented as finished graphics.
- [ ] Speaker notes and TODOs are present where useful and preserved in revisions.
- [ ] Bibliography/citation keys are valid against the project `.bib` files; configured CSL remains unchanged.
- [ ] Quarto render succeeds (if Quarto is installed); visual QSD inspection is still recommended.
- [ ] Edits are saved and confirmed on disk; never assume the designer's in-memory state is already written.

## Longer-term integration

The prompt is a starting point, **not** a replacement for a stable machine-facing API. A future QSD authoring library should expose `createTalk`, `addSlide`, `addObject`, `updateObject`, `listAssets`, `validateLayout`, `save`, `render`, and `openInDesigner` with schema validation and source version checks. A small MCP server or VS Code Language Model Tools adapter could then invoke those operations. Keep the model/serializer/validation in one shared library used by both the editor and agent tools, rather than reimplementing QMD syntax in an MCP server.
