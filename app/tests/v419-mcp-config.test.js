'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const pkg=require('../package.json');
const host=fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
const start=host.indexOf('async function configureQsdMcp(context) {');
const end=host.indexOf('function activate(context) {',start);
assert(start>0 && end>start,'QSD MCP setup function missing');
assert(pkg.contributes.commands.some(c=>c.command==='quartoSlideDesigner.v3.configureMcp'));
const mkUri=fsPath=>({fsPath,scheme:'file'});
const files=new Map();
const configPath='/presentations/my-talk/.mcp.json';
const messages=[];
let trusted=true;
const vscode={
  Uri:{joinPath:(a,...parts)=>mkUri(path.posix.join(a.fsPath,...parts))},
  workspace:{
    get isTrusted(){return trusted;},
    workspaceFolders:[{uri:mkUri('/presentations/my-talk'),name:'my-talk'}],
    fs:{
      async readFile(uri){return Buffer.from(files.get(uri.fsPath));},
      async writeFile(uri,buffer){files.set(uri.fsPath,Buffer.from(buffer).toString('utf8'));}
    }
  },
  window:{activeTextEditor:null,
    async showWarningMessage(){return 'Update QSD MCP';},
    async showInformationMessage(message){messages.push(message);return null;},
    async showTextDocument(){}
  }
};
const setup=new Function('vscode','path','Buffer','uriExists',host.slice(start,end)+'\nreturn configureQsdMcp;')(
  vscode,path.posix,Buffer,async u=>files.has(u.fsPath)
);
(async()=>{
  files.set(configPath,JSON.stringify({mcpServers:{other:{command:'my-server',args:['--arg']}},settings:{preserveMe:true}}));
  await setup({extensionPath:'/extensions/qsd-1.1.9'});
  let config=JSON.parse(files.get(configPath));
  assert.equal(config.settings.preserveMe,true);
  assert.equal(config.mcpServers.other.command,'my-server');
  const own=config.mcpServers['quarto-slide-designer'];
  assert.equal(own.command,'node');
  assert.equal(own.type,'stdio');
  assert.equal(own.env.QSD_PROJECT_ROOT,'/presentations/my-talk');
  assert.match(own.args[0],/qsd-1\.1\.9\/mcp\/server\.js$/);
  assert.deepEqual(own.tools,['*']);
  assert(messages.at(-1).includes('MCP'));
  const old=files.get(configPath);
  trusted=false;
  await assert.rejects(setup({extensionPath:'/extensions/qsd-1.1.9'}),/Trust/);
  assert.equal(files.get(configPath),old);
  trusted=true;
  files.set(configPath,'{broken json');
  await assert.rejects(setup({extensionPath:'/extensions/qsd-1.1.9'}),/invalid JSON/);
  assert.equal(files.get(configPath),'{broken json');
  console.log('V4.1.9 native .mcp.json registration, existing-server preservation, trust and invalid-config safeguards passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
