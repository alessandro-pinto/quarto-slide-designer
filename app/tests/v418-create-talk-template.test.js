'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const host = fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
const pkg = require('../package.json');
assert.ok(pkg.version.localeCompare('1.1.8', undefined, {numeric:true}) >= 0);
assert.match(host,/const QSD_VERSION = require\('\.\/package\.json'\)\.version/);
const start=host.indexOf('async function createQuartoTalk(context) {');
const end=host.indexOf('\nfunction sanitizeFolderName',start);
assert(start>=0 && end>start,'actual Create Quarto Talk implementation found');
const impl=host.slice(start,end);
assert.match(impl,/forceNewWindow:\s*true/,'opens project in new VS Code window');
assert.doesNotMatch(impl,/\b'Open Talk'\b|'Open Folder'/, 'no blocking post-create choice');

const entries = new Map();
const dirs = new Set(['/templates','/presentations']);
const mkUri = fsPath => ({fsPath,scheme:'file',toString(){return `file://${fsPath}`;}});
const qy='_quarto.yml';
entries.set('/presentations/jpl-test/_quarto.yml', Buffer.from('format:\n  revealjs:\n    css:\n      - custom.css\n'));
const openCalls=[];
const notifications=[];
let copyCount=0, installCount=0;
let failOpen=false;
const vscode={
  Uri:{joinPath:(a,...parts)=>mkUri(path.posix.join(a.fsPath,...parts))},
  window:{
    async showQuickPick(items){return items[0];},
    async showOpenDialog(){return [mkUri('/presentations')];},
    async showInputBox(){return 'jpl-test';},
    showErrorMessage(s){notifications.push(s);},
    showInformationMessage(){throw new Error('No post-creation prompt expected');}
  },
  commands:{async executeCommand(name,...args){openCalls.push({name,args});if(failOpen)throw new Error('New window unavailable');}},
  workspace:{fs:{
    async createDirectory(uri){dirs.add(uri.fsPath);},
    async readDirectory(uri){return [...dirs].filter(x=>path.posix.dirname(x)===uri.fsPath).map(x=>[path.posix.basename(x),2]);},
    async readFile(uri){if(!entries.has(uri.fsPath))throw new Error('Missing file '+uri.fsPath);return entries.get(uri.fsPath);},
    async writeFile(uri,contents){entries.set(uri.fsPath,contents);}
  }}
};
const template={id:'jpl',name:'JPL',description:'Example',version:'1.1.0',folder:mkUri('/templates'),defaultFile:'talk.qmd'};
const runner=new Function('vscode','discoverTemplates','sanitizeFolderName','uriExists','copyTemplateContents','installRuntimeFiles','firstExisting','ensureRuntimeProjectYaml','QSD_VERSION','Buffer',`${impl}\nreturn createQuartoTalk;`)(
  vscode,
  async()=>[template],
  x=>x.trim().replace(/\s+/g,'-'),
  async uri=>dirs.has(uri.fsPath)||entries.has(uri.fsPath),
  async(source,target)=>{copyCount++;entries.set(path.posix.join(target.fsPath,'talk.qmd'),Buffer.from('## First slide\n'));},
  async(target)=>{installCount++;dirs.add(path.posix.join(target.fsPath,'.qsd'));},
  async uris=>uris.find(x=>entries.has(x.fsPath))||null,
  text=>text,
  '4.1.9',Buffer
);
(async()=>{
 await runner({});
 assert.equal(copyCount,1);
 assert.equal(installCount,1);
 assert.equal(openCalls.length,1);
 assert.equal(openCalls[0].name,'vscode.openFolder');
 assert.equal(openCalls[0].args[0].fsPath,'/presentations/jpl-test');
 assert.deepEqual(openCalls[0].args[1],{forceNewWindow:true});
 assert(entries.has('/presentations/jpl-test/.qsd/template.json'),'records template provenance');
 const provenance=JSON.parse(entries.get('/presentations/jpl-test/.qsd/template.json'));
 assert.equal(provenance.qsdVersion,'4.1.9');
 assert.equal(provenance.templateVersion,'1.1.0');
 // Opening may fail independently of talk creation. Keep files and report path.
 dirs.delete('/presentations/jpl-test');
 failOpen=true;
 await runner({});
 assert(entries.has('/presentations/jpl-test/talk.qmd'),'opening error must not delete created talk');
 assert.match(notifications.at(-1),/could not open a new VS Code window/);
 console.log('V4.1.8 new window opening, template files, provenance and error fallback passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
