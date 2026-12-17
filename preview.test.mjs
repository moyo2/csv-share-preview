import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cli=fileURLToPath(new URL('./csv-share-preview.mjs',import.meta.url));
function fixture(t,body){
 const dir=mkdtempSync(join(tmpdir(),'csv-share-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const src=join(dir,'in.csv'), dest=join(dir,'out.csv');
 writeFileSync(src,body);
 const run=(headers=['internal'],to=dest)=>spawnSync(process.execPath,[cli,src,to,...headers.flatMap(h=>['--drop',h])],{encoding:'utf8'});
 return {src,dest,run};
}
test('BOM, quoted fields, newline, formulas and source preservation',t=>{
 const input='\uFEFFitem,internal,note\r\n"Silver, ""short""\nrod",QA," =SUM(1,2)"\r\n';
 const {src,dest,run}=fixture(t,input), out=run();
 assert.equal(out.status,0,out.stderr); const result=JSON.parse(out.stdout);
 assert.deepEqual(result,{records:1,columnsKept:2,columnsDropped:1,formulaLikeCellsPrefixed:1});
 assert.equal(readFileSync(src,'utf8'),input);
 assert.equal(readFileSync(dest,'utf8'),'"item","note"\r\n"Silver, ""short""\nrod","\' =SUM(1,2)"\r\n');
 assert.equal(run().status,1);assert.equal(run(['internal'],src).status,1);
});
test('invalid records and missing columns do not write output',t=>{
 for(const body of ['x,internal\nonly\n','x,x,internal\n1,2,3','x,internal\n"broken','x,INTERNAL\na,b']){
   const {dest,run}=fixture(t,body); assert.equal(run().status,1); assert.equal(existsSync(dest),false);
 }
});
test('all-drop and invalid UTF-8 are rejected',t=>{
 const x=fixture(t,'internal\nvalue');assert.equal(x.run().status,1);
 const y=fixture(t,Buffer.from([255,254]));assert.equal(y.run().status,1);
});
