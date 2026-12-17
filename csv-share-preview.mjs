#!/usr/bin/env node
import { open, stat, unlink } from 'node:fs/promises';
import { TextDecoder } from 'node:util';

const help = 'Usage: node csv-share-preview.mjs INPUT.csv OUTPUT.csv --drop HEADER [--drop HEADER ...]';
class InputError extends Error {}
function parseCsv(s) {
  const rows=[]; let row=[], cell='', state='start', touched=false;
  const endCell=()=>{row.push(cell);cell='';state='start';};
  const endRow=()=>{endCell();rows.push(row);row=[];touched=false;};
  const bad=()=>{throw new InputError('Malformed CSV at record '+(rows.length+1)+'.');};
  for(let i=0;i<s.length;i++){
    const c=s[i];touched=true;
    if(state==='quoted'){
      if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else state='closed';}
      else cell+=c;
    }else if(c===',') endCell();
    else if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n') i++;endRow();}
    else if(c==='"'){if(state!=='start')bad();state='quoted';}
    else {if(state==='closed')bad();cell+=c;state='plain';}
  }
  if(state==='quoted')bad();
  if(touched)endRow();
  return rows;
}
const risky=/^(?:[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|[\s\p{Cf}]*[\t\r\n])/u;
async function main(args){
  if(args.length===1&&args[0]==='--help'){console.log(help);return;}
  const [input,output,...opts]=args;
  if(!input||!output||opts.length<2||opts.length%2||opts.some((v,i)=>i%2===0?v!=='--drop':v===''))throw new InputError(help);
  const dropped=opts.filter((_,i)=>i%2===1), drop=new Set(dropped);
  if(drop.size!==dropped.length) throw new InputError('Duplicate --drop option.');
  const file=await open(input,'r');let data;
  try {
    const info=await file.stat();
    if(!info.isFile()||info.size>20_000_000)throw new InputError('Input must be a regular file no larger than 20 MB.');
    // Read at most one extra byte, even if the input grew after opening.
    const buffer=Buffer.alloc(info.size+1);let offset=0;
    while(offset<buffer.length){const {bytesRead}=await file.read(buffer,offset,buffer.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
    if(offset!==info.size)throw new InputError('Input size changed while reading. Try again with a stable copy.');
    data=buffer.subarray(0,offset);
  }finally{await file.close();}
  let decoded;try{decoded=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{throw new InputError('Expected a UTF-8 CSV.');}
  if(decoded.includes('\0'))throw new InputError('Unexpected NUL byte in CSV.');
  const rows=parseCsv(decoded),header=rows[0];
  if(!header||header.some(v=>!v.trim())||new Set(header).size!==header.length)throw new InputError('CSV needs nonempty, unique column names.');
  if(dropped.some(v=>!header.includes(v)))throw new InputError('A requested header was not found (exact, case-sensitive match).');
  const keep=header.map((v,i)=>drop.has(v)?-1:i).filter(i=>i>=0);
  if(!keep.length)throw new InputError('Refusing to drop all columns.');
  let neutralized=0;
  const csv=rows.map((row,i)=>{
    if(row.length!==header.length)throw new InputError('Column count mismatch at record '+(i+1)+'.');
    return keep.map(j=>{let v=row[j];if(risky.test(v)){v="'"+v;neutralized++;}return '"'+v.replaceAll('"','""')+'"';}).join(',');
  }).join('\r\n')+'\r\n';
  const target=await open(output,'wx',0o600);
  let identity;
  try{identity=await target.stat();await target.writeFile(csv,'utf8');await target.close();}
  catch(error){await target.close().catch(()=>{});const current=await stat(output).catch(()=>null);if(identity&&current&&current.dev===identity.dev&&current.ino===identity.ino)await unlink(output).catch(()=>{});throw error;}
  console.log(JSON.stringify({records:rows.length-1,columnsKept:keep.length,columnsDropped:drop.size,formulaLikeCellsPrefixed:neutralized}));
}
try{await main(process.argv.slice(2));}
catch(error){
  const messages={EEXIST:'Output already exists; no files replaced.',ENOENT:'Input or output directory not found.',EACCES:'File access denied.',EISDIR:'Expected a file path.'};
  console.error(error instanceof InputError?error.message:messages[error.code]??'File operation failed.');
  process.exitCode=1;
}
