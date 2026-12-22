'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const support = require('../citationSupport');
const root = path.resolve(__dirname,'..');
const host = fs.readFileSync(path.join(root,'extension.js'),'utf8');
const webview = fs.readFileSync(path.join(root,'media','designer.js'),'utf8');
const css = fs.readFileSync(path.join(root,'media','designer.css'),'utf8');
const pkg = require('../package.json');
assert(pkg.version.localeCompare('1.1.4', undefined, {numeric:true}) >= 0);

const bib = `
@article{jones2025,
  author = {Jones, B. and Doe, R.},
  title = {Verified {Autonomy} for Space Systems},
  year = {2025},
  journal = {Journal of Space Engineering},
  doi = {10.1000/a}
}
@inproceedings{smith2024,
  title={Compositional Assurance for Agents},
  author={Smith, Alice},
  booktitle={IEEE Aerospace},
  year={2024}
}
@article{lopez2023,
  title={Third Paper}, author={Lopez, C.}, year={2023}
}
`;
const parsed = support.parseBibtex(bib,'references.bib');
assert.equal(parsed.length,3);
assert.equal(parsed[0].title,'Verified Autonomy for Space Systems');
assert.equal(parsed[0].author,'Jones, B. and Doe, R.');
const indexed = support.indexBibliography([{name:'references.bib',content:bib},{name:'extra.json',content:JSON.stringify([{id:'csl2026',title:'CSL Paper',author:[{family:'Wang',given:'Y.'}],issued:{'date-parts':[[2026]]}}])}]);
assert.deepEqual(indexed.entries.map(x=>x.key),['csl2026','jones2025','lopez2023','smith2024']);
assert.deepEqual(indexed.duplicates,[]);
assert.equal(indexed.entries.find(x=>x.key==='csl2026').year,'2026');
assert.deepEqual(support.indexBibliography([{name:'one.bib',content:bib},{name:'two.bib',content:bib}]).duplicates,['jones2025','smith2024','lopez2023']);

const source = `---\nbibliography: references.bib\ncsl: ieee\n---
## First
See [@jones2025] and @smith2024.

## Second
Again [@jones2025; @lopez2023].

\`inline @bad\`
\`\`\`python
# [@inCode]
\`\`\`
<!-- @inComment -->
[@thm-invariance]
`;
const occurrences = support.citationOccurrences(source);
assert.deepEqual(occurrences.map(x=>x.raw),['[@jones2025]','@smith2024','[@jones2025; @lopez2023]','[@thm-invariance]']);
assert.equal(source.slice(occurrences[1].offset,occurrences[1].offset+'@smith2024'.length),'@smith2024');
// The displayed numbering is calculated by actual Pandoc citeproc in source
// order, NOT guessed from the number of distinct regex matches.
const ieee=path.join(root,'media/csl/ieee.csl');
assert(fs.existsSync(ieee));
const pandoc=spawnSync('pandoc',['--version'],{encoding:'utf8'});
if (pandoc.error?.code !== 'ENOENT') {
  const tmp=fs.mkdtempSync('/tmp/qsd-citations-');
  const file=path.join(tmp,'refs.bib');fs.writeFileSync(file,bib);
  const input=['QSDCITE0START [@jones2025] QSDCITE0END','QSDCITE1START [@smith2024] QSDCITE1END','QSDCITE2START [@jones2025; @lopez2023] QSDCITE2END'].join('\n\n');
  const markdown=path.join(tmp,'citations.md');
  fs.writeFileSync(markdown,input);
  const run=spawnSync('pandoc',['--from=markdown','--to=plain','--citeproc','--bibliography='+file,'--csl='+ieee,markdown],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/QSDCITE0START \[1\] QSDCITE0END/);
  assert.match(run.stdout,/QSDCITE1START \[2\] QSDCITE1END/);
  assert.match(run.stdout,/QSDCITE2START \[1\], \[3\] QSDCITE2END/);
  fs.rmSync(tmp,{recursive:true,force:true});
}
assert.match(host,/citationOccurrences\(source\)/);
assert.match(host,/runPandocCitationPreview/);
assert(host.includes("citation occurrences in document order"));
assert.match(host,/citationData/);
assert.match(host,/require\('\.\/citationSupport'\)/); // importer wired
assert.match(host,/id="citationOverlay"/);
assert.match(host,/id="insertCitationFlowBtn"/);
assert.match(host,/id="insertCitationObjectBtn"/);
assert.match(webview,/function openCitationPicker\(/);
assert.match(webview,/function insertPickedCitations\(/);
assert.match(webview,/citationCitedKeys/);
assert.match(webview,/sourceConflict/);
assert.match(webview,/speakerNotesInput/);
assert.match(webview,/slideCommentInput/);
assert.match(css,/\.qsd-citation-overlay/);
console.log('V4.1.4 CSL citeproc preview, searchable index, picker and parity checks passed');
