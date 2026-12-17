import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectCsv, MAX_BYTES, SAMPLE, sharePreview} from './core.mjs';

test('synthetic demo drops the internal column and protects a formula-like cell', () => {
  const copy = sharePreview(inspectCsv(SAMPLE), new Set([1]));
  assert.deepEqual([copy.records,copy.kept,copy.dropped,copy.prefixed],[3,3,1,1]);
  assert.equal(copy.csv.includes('Internal tag'),false);
  assert.equal(copy.csv.includes('QA-only'),false);
  assert.equal(copy.csv.includes("'+Potential spreadsheet formula"),true);
  assert.equal(copy.preview[2][2],'Two lines:\r\nsecond line');
  assert.deepEqual(inspectCsv(copy.csv),copy.preview);
});
test('BOM, escaped quotes, empty cells, multiline, and commas', () => {
  const rows = inspectCsv('\uFEFFName,Drop,Notes\r\n"demo ""A"", blue",private,"hi\r\nthere"\r\nB,x,');
  assert.deepEqual(rows,[['Name','Drop','Notes'],['demo "A", blue','private','hi\r\nthere'],['B','x','']]);
  assert.equal(sharePreview(rows,new Set([1])).csv,'"Name","Notes"\r\n"demo ""A"", blue","hi\r\nthere"\r\n"B",""\r\n');
});
test('formula-like headers and data are prefixed without changing source', () => {
  const values = ['\tword','\u200b＋word','word','  -5','@word','word,word', '\rline', '=1+1'];
  const rows = [['=header','hidden'],...values.map(v=>[v,'no'])];
  const copy = sharePreview(rows,new Set([1]));
  assert.equal(copy.prefixed,7);
  assert.deepEqual(copy.preview.flat(),["'=header","'\tword","'\u200b＋word",'word',"'  -5","'@word",'word,word',"'\rline","'=1+1"]);
  assert.equal(rows[0][0],'=header');
});
test('malformed quotes, incomplete records, and invalid headers are rejected', () => {
  for (const s of ['a,b\nx,"unfinished','a,b\nx,"closed" z','a,b\na"b,x','a,b\n1','a,a\n1,2','a, \n1,2','\uFEFF','a\n\0']) {
    assert.throws(()=>inspectCsv(s));
  }
  assert.throws(()=>sharePreview(inspectCsv('a\n1'),new Set([0])), /Keep at least one/);
  assert.throws(()=>inspectCsv('é'.repeat(MAX_BYTES/2+1)), /2 MB/);
  assert.throws(()=>inspectCsv(Array.from({length:201},(_,i)=>'v'+i).join(',')), /200 columns/);
});
test('only the first ten records appear in the preview while download retains all rows', () => {
  const records = Array.from({length:12},(_,i)=>'label'+i+',hidden');
  const copy = sharePreview(inspectCsv(['a,b',...records].join('\n')),new Set([1]));
  assert.equal(copy.preview.length,11);
  assert.equal(inspectCsv(copy.csv).length,13);
  assert.equal(copy.csv.includes('"label11"'),true);
});

test('page script connects inspect, sample, selections, download, and clear', async () => {
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.events = {}; this.value = ''; this.hidden = false; }
    addEventListener(type, action) { this.events[type] = action; }
    emit(type) { this.events[type]?.(); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    querySelectorAll(selector) {
      assert.equal(selector,'input:checked');
      return this.children.flatMap(child=>child.children).filter(child=>child.tag==='input'&&child.checked);
    }
    remove() {}
    focus() { this.focused = true; }
    click() { if (this.tag==='a') capture.name = this.download; else this.emit('click'); }
  }
  const nodes = new Map();
  const capture = { name:null, blob:null, count:0 };
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  globalThis.document = {
    body:new Element('body'), createElement:tag=>new Element(tag),
    getElementById(id) { if (!nodes.has(id)) nodes.set(id,new Element('div')); return nodes.get(id); }
  };
  URL.createObjectURL = blob => { capture.blob = blob; capture.count++; return 'blob:test'; };
  URL.revokeObjectURL = () => {};
  try {
    await import('./app.mjs');
    const get = id => nodes.get(id);
    get('sample').click();
    assert.equal(get('result').hidden,false);
    assert.match(get('counts').textContent,/3 records.+3 columns kept.+1 column dropped/);
    assert.equal(get('download').disabled,false);
    get('download').click();
    assert.equal(capture.name,'share-preview.csv');
    assert.equal((await capture.blob.text()).includes('Internal tag'),false);
    const boxes = get('columns').children.map(label=>label.children[0]);
    boxes.forEach(box=>box.checked=true);
    get('columns').emit('change');
    assert.equal(get('download').disabled,true);
    assert.match(get('counts').textContent,/Keep at least one/);
    get('download').click();
    assert.equal(capture.count,1);
    boxes.forEach(box=>box.checked=false);
    get('columns').emit('change');
    assert.equal(get('download').disabled,true);
    get('input').value = 'A,B\n1,"unclosed';
    get('input').emit('input');
    assert.equal(get('result').hidden,true);
    get('inspect').click();
    assert.equal(get('error').hidden,false);
    assert.match(get('error').textContent,/Malformed CSV/);
    get('clear').click();
    assert.equal(get('input').value,'');
    assert.equal(get('input').focused,true);
    assert.equal(get('error').hidden,true);
  } finally {
    URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke;
    delete globalThis.document;
  }
});
