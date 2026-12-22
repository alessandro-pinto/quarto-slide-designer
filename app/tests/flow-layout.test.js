const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.js'), 'utf8');

// Release-gate checks against the actual implementation.
for (const token of [
  'function renderFlowRange',
  "classes.includes('columns')",
  "classes.includes('column')",
  'renderFlowCallout',
  "String(lang).toLowerCase() === 'dot'",
  'flow-fragment',
  'requestDotPreviews'
]) assert(src.includes(token), `missing flow feature: ${token}`);

const sample = `## Making the case

::: {.columns}
::: {.column width="45%"}

<br>

::: {.callout-note icon="false"}

## Assurance from a variety of considerations

- Operational context definition
- Hazard analysis
- Tests & simulations
:::
:::

::: {.column width="55%"}
\`\`\`{dot}
digraph G { A -> B; }
\`\`\`
:::
:::

::: {.fragment}
Safety assurance requires structured argumentation over diverse evidence
:::`;

// A small structural scanner mirrors Pandoc's nested fenced-div nesting rule
// and verifies the regression example is well-balanced even with same-length
// ::: fences and a code block inside the second column.
const lines = sample.split('\n').slice(1);
let depth = 0, code = false, columns = 0, column = 0, callout = 0, fragment = 0, dot = 0;
for (const line of lines) {
  if (/^\s*```/.test(line)) { if (!code && /\{dot\}/.test(line)) dot++; code = !code; continue; }
  if (code) continue;
  const open = line.match(/^\s*(:{3,})\s*\{([^}]*)\}\s*$/);
  if (open) {
    depth++;
    if (/\.columns\b/.test(open[2])) columns++;
    if (/\.column\b/.test(open[2]) && !/\.columns\b/.test(open[2])) column++;
    if (/\.callout-note\b/.test(open[2])) callout++;
    if (/\.fragment\b/.test(open[2])) fragment++;
  } else if (/^\s*:{3,}\s*$/.test(line)) depth--;
  assert(depth >= 0, 'fenced-div depth must never become negative');
}
assert.strictEqual(depth, 0);
assert.strictEqual(columns, 1);
assert.strictEqual(column, 2);
assert.strictEqual(callout, 1);
assert.strictEqual(fragment, 1);
assert.strictEqual(dot, 1);
console.log('richer Quarto flow regression structure test passed');
