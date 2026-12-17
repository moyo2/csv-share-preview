export const MAX_BYTES = 2_000_000;
export const SAMPLE = 'Item,Internal tag,Quantity,Notes\r\n"Sample gizmo, assorted",QA-only,3,"Synthetic, not client data"\r\nSample widget,Review,2,"Two lines:\r\nsecond line"\r\nDemonstration item,Keep internal,1,"+Potential spreadsheet formula"\r\n';

export function inspectCsv(source) {
  if (source.length > MAX_BYTES || new TextEncoder().encode(source).length > MAX_BYTES) {
    throw new Error('Paste a CSV no larger than 2 MB.');
  }
  const value = source.replace(/^\uFEFF/u, '');
  if (value.includes('\0')) throw new Error('The CSV contains an unexpected NUL byte.');
  const rows = []; let row = [], cell = '', state = 'start', touched = false;
  const bad = () => { throw new Error('Malformed CSV at record ' + (rows.length + 1) + '.'); };
  const endCell = () => { row.push(cell); cell = ''; state = 'start'; };
  const endRow = () => { endCell(); rows.push(row); row = []; touched = false; };
  for (let i = 0; i < value.length; i++) {
    const c = value[i]; touched = true;
    if (state === 'quoted') {
      if (c !== '"') cell += c;
      else if (value[i+1] === '"') { cell += '"'; i++; }
      else state = 'closed';
    } else if (c === ',') endCell();
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && value[i+1] === '\n') i++;
      endRow();
    } else if (c === '"') {
      if (state !== 'start') bad();
      state = 'quoted';
    } else {
      if (state === 'closed') bad();
      cell += c; state = 'plain';
    }
  }
  if (state === 'quoted') bad();
  if (touched) endRow();
  const header = rows[0];
  if (!header || header.some(v => !v.trim()) || new Set(header).size !== header.length) {
    throw new Error('Use a header row with nonempty, unique column names.');
  }
  if (header.length > 200) throw new Error('The web demo supports up to 200 columns. Use the command-line tool for wider files.');
  const wrong = rows.findIndex(row => row.length !== header.length);
  if (wrong >= 0) throw new Error('Column count mismatch at record ' + (wrong+1) + '.');
  return rows;
}

const formulaLike = /^(?:[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|[\s\p{Cf}]*[\t\r\n])/u;
export function sharePreview(rows, dropped) {
  const keep = rows[0].map((_, i) => i).filter(i => !dropped.has(i));
  if (!keep.length) throw new Error('Keep at least one column to create a CSV.');
  let prefixed = 0;
  const preview = [];
  const csv = rows.map((row, i) => {
    const filtered = keep.map(j => {
      const value = row[j];
      if (!formulaLike.test(value)) return value;
      prefixed++;
      return "'" + value;
    });
    if (i <= 10) preview.push(filtered);
    return filtered.map(value => '"' + value.replaceAll('"', '""') + '"').join(',');
  }).join('\r\n') + '\r\n';
  return { csv, preview, records:rows.length-1, kept:keep.length, dropped:rows[0].length-keep.length, prefixed };
}
