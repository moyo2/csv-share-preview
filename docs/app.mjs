import { inspectCsv, SAMPLE, sharePreview } from './core.mjs';

const el = id => document.getElementById(id);
const [input, inspect, sample, clear, error, choices, columns, result, counts, wrap, preview, download, notice] =
  ['input','inspect','sample','clear','error','choices','columns','result','counts','table-wrap','preview','download','download-status'].map(el);
let parsed, current;
let revision = 0;
const number = new Intl.NumberFormat();
const plural = (n, word) => number.format(n) + ' ' + word + (n === 1 ? '' : 's');
function node(tag, title) {
  const out = document.createElement(tag);
  if (title !== undefined) out.textContent = title;
  return out;
}
function resetResult() {
  parsed = current = null;
  choices.hidden = result.hidden = wrap.hidden = download.disabled = true;
  columns.replaceChildren();
  preview.replaceChildren();
  error.hidden = true; error.textContent = notice.textContent = counts.textContent = '';
}
function renderPreview() {
  if (!parsed) return;
  current = null;
  const dropped = new Set([...columns.querySelectorAll('input:checked')].map(box => Number(box.value)));
  notice.textContent = '';
  download.disabled = true;
  preview.replaceChildren();
  wrap.hidden = true;
  try { current = sharePreview(parsed, dropped); }
  catch (err) { counts.textContent = err.message; return; }
  const { preview: rows, records, kept, dropped: count, prefixed } = current;
  counts.textContent = plural(records, 'record') + ' · ' + plural(kept, 'column') + ' kept · ' +
    plural(count,'column') + ' dropped · ' + plural(prefixed,'formula-like cell') + ' prefixed';
  preview.append(node('caption', records ? 'Showing ' + Math.min(10, records) + ' of ' + number.format(records) + ' records' : 'Header only. No data records.'));
  const head = node('thead'); const heading = node('tr');
  for (const label of rows[0]) { const cell = node('th', label); cell.scope = 'col'; heading.append(cell); }
  head.append(heading); preview.append(head);
  const body = node('tbody');
  for (const row of rows.slice(1)) {
    const tr = node('tr');
    for (const v of row) tr.append(node('td', v));
    body.append(tr);
  }
  preview.append(body); wrap.hidden = false;
  download.disabled = dropped.size === 0;
  if (!dropped.size) notice.textContent = 'Choose at least one column to drop before downloading.';
}
function run(useSample = false) {
  revision++;
  resetResult();
  try { parsed = inspectCsv(input.value); }
  catch (err) { error.hidden = false; error.textContent = err.message; return; }
  for (const [i, name] of parsed[0].entries()) {
    const label = node('label'); label.className = 'column';
    const box = node('input'); box.type = 'checkbox'; box.value = String(i);
    box.checked = useSample && name === 'Internal tag';
    const visibleName = node('span', name);
    label.append(box, visibleName); columns.append(label);
  }
  choices.hidden = result.hidden = false;
  renderPreview();
}
input.addEventListener('input', () => { revision++; resetResult(); });
inspect.addEventListener('click', () => run());
sample.addEventListener('click', () => { input.value = SAMPLE; run(true); });
clear.addEventListener('click', () => { revision++; input.value = ''; resetResult(); input.focus(); });
columns.addEventListener('change', renderPreview);
download.addEventListener('click', () => {
  if (!current || download.disabled) return;
  const madeFrom = revision;
  const url = URL.createObjectURL(new Blob([current.csv], {type:'text/csv;charset=utf-8'}));
  const a = node('a');
  a.href = url; a.download = 'share-preview.csv';
  document.body.append(a);
  a.click();
  a.remove();
  if (madeFrom === revision) notice.textContent = 'Download requested. Import columns as text before opening in a spreadsheet.';
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
