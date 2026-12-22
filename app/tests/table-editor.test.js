const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../media/designer.js'),'utf8');
function extract(name,next){const a=source.indexOf('  function '+name+'(');const b=source.indexOf('  function '+next+'(',a+1);assert(a>=0&&b>a);return source.slice(a,b);}
const context={};
vm.runInNewContext(extract('splitMarkdownTableRow','isMarkdownTableStart')+extract('isMarkdownTableStart','renderMarkdownTableAt')+extract('parseEditableTable','serializeEditableTable')+extract('serializeEditableTable','editTableGrid'),context);
test('roundtrips Markdown table cell text and alignment',()=>{
 const markdown='| Key | Value |\n|:---|---:|\n| a \\| b | 42 |';
 const table=context.parseEditableTable(markdown);
 assert.equal(table.rows[1][0],'a | b');
 assert.deepEqual(Array.from(table.align),['left','right']);
 assert.deepEqual(Array.from(context.parseEditableTable(context.serializeEditableTable(table)).rows[1]),['a | b','42']);
});
test('preserves one-column Markdown tables',()=>{
 const table=context.parseEditableTable('| Heading |\n| :---: |\n| entry |');
 assert.equal(table.align[0],'center');
 assert.equal(context.parseEditableTable(context.serializeEditableTable(table)).rows[1][0],'entry');
});
test('rejects malformed table without changing source',()=>{
 assert.equal(context.parseEditableTable('Plain text'),null);
 assert.equal(context.parseEditableTable('| A | B |\n| nonsense | --- |'),null);
});
