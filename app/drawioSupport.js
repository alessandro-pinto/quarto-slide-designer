'use strict';

const path = require('path');

// A Draw.io editable SVG keeps its diagram model embedded in the 'content'
// attribute. The SVG itself is a normal image for Quarto and VS Code webviews.
function starterDrawioSvg() {
  const model = `<mxfile host="app.diagrams.net" type="device" version="24.0.0"><diagram id="qsd-starter" name="Page-1"><mxGraphModel dx="600" dy="360" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="600" pageHeight="360" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" value="Start" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#e6f0ff;strokeColor=#7aa8e5;" vertex="1" parent="1"><mxGeometry x="70" y="125" width="170" height="74" as="geometry"/></mxCell><mxCell id="3" value="Next Step" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#e9f5ed;strokeColor=#81bd98;" vertex="1" parent="1"><mxGeometry x="370" y="125" width="170" height="74" as="geometry"/></mxCell><mxCell id="4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#66758b;" edge="1" parent="1" source="2" target="3"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
  const encoded = model.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="600px" height="360px" viewBox="0 0 600 360" version="1.1" content="${encoded}">\n<rect width="600" height="360" fill="#ffffff"/>\n<rect x="70" y="125" width="170" height="74" rx="12" fill="#e6f0ff" stroke="#7aa8e5" stroke-width="2"/>\n<text x="155" y="168" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#244b7e">Start</text>\n<path d="M240 162 H360" stroke="#66758b" stroke-width="3" fill="none"/>\n<path d="M360 162 l-12 -7 v14 z" fill="#66758b"/>\n<rect x="370" y="125" width="170" height="74" rx="12" fill="#e9f5ed" stroke="#81bd98" stroke-width="2"/>\n<text x="455" y="168" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#235f37">Next Step</text>\n</svg>\n`;
}

// Never use untrusted path fragments when deleting a file. Only files created
// by this feature directly inside this talk's figures/ folder are eligible.
function managedDrawioPath(uriPath) {
  const normalized = String(uriPath || '').replace(/\\/g, '/');
  if (!/^figures\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.drawio\.svg$/i.test(normalized)) return null;
  if (normalized.split('/').some(part => part === '..')) return null;
  return normalized;
}

function isDrawioReferenced(source, fileName) {
  // Conservative: a reference anywhere in Markdown (including comments and
  // notes) prevents deletion. Also catch URL-encoded references.
  const content = String(source || '');
  const name = path.posix.basename(String(fileName || ''));
  if (!name) return false;
  return content.includes(name) || content.includes(encodeURIComponent(name));
}

module.exports = { starterDrawioSvg, managedDrawioPath, isDrawioReferenced };
