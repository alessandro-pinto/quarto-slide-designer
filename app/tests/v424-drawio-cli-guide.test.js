'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root=path.resolve(__dirname,'..');
const guide=fs.readFileSync(path.join(root,'mcp/AUTHORING-GUIDE.md'),'utf8');
const server=fs.readFileSync(path.join(root,'mcp/server.js'),'utf8');
const pkg=require('../package.json');
assert.ok(pkg.version.localeCompare('1.3.7',undefined,{numeric:true})>=0);
assert.match(guide,/LLM Authoring Guide \(MCP-enabled v1\.3\)/);
for(const token of ['figures/architecture.drawio.svg','figures/architecture.drawio','/Applications/draw.io.app/Contents/MacOS/draw.io','-x -f svg -e','-o "figures/architecture.drawio.svg"','test -s','qsd_add_visual_object','kind="drawio"','open -a draw.io','qsd_validate_talk']) {
 assert(guide.includes(token), `missing Draw.io CLI guidance: ${token}`);
}
assert.match(guide,/exact SVG path referenced by the slide/i);
assert.match(guide,/not.*automatically exports the SVG/i);
assert.match(server,/editable Draw\.io Desktop CLI SVG export guidance/);
assert.match(server,/version:'1\.3\.5'/);
console.log('V4.2.4 Draw.io native source + tested CLI export + MCP guidance checks passed');
