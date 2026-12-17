# CSV Share Preview

**[Try the live demo](https://moyo2.github.io/csv-share-preview/)**

Make a separate CSV that leaves out internal-only columns. This dependency-free command runs locally and never uploads your data.

## Quick start

Requires Node.js 20 or later. Run from this repository:

```sh
node csv-share-preview.mjs examples/stock.csv stock-share.csv --drop internal_tag
node --test
```

Use a new output filename. Repeat `--drop` for more columns, quoting names with spaces. Names are case-sensitive. Input must be comma-separated UTF-8 CSV with a header (20 MB maximum). The command prints a JSON summary of record and column counts, not the row contents. It exits with status 1 on invalid input or failed output; an existing file is never replaced.

All cells are quoted in the output and formula-like values are prefixed with an apostrophe as a precaution. This may turn legitimate negatives into text. Spreadsheet applications can reinterpret values or strip the prefix on re-export; import retained columns as text when appropriate. Dropping columns is not anonymization. Review retained free-text fields, identifiers and metadata before sharing.
