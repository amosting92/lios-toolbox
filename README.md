# Lio’s Toolbox

[Open the toolbox](https://tools.liospov.com) in a modern browser. No account is needed. First-time visitors see a privacy and responsible-use welcome screen; only its acknowledgment is stored locally. Open Privacy & use in the footer to revisit it.

The Homepage introduces the app; Tools includes the full catalog and Batch Processing, Workspace provides document-first editing, and About explains privacy and limitations.

## Tools

- Convert images, UTF-8 text, HTML headings/lists/tables, DOCX, XLSX and PPTX into PDFs individually or in a mixed batch.
- Export PDFs to Word, Excel, PowerPoint, JPG, PNG or plain text.
- Run English OCR locally to extract text or create a searchable raster PDF.
- Permanently redact selected regions with a new image-only PDF (no source text, forms or objects).
- Merge, split, compress, rotate, delete, extract and reorder pages.
- Select and edit uniquely identifiable single-run standard-font PDF text in place (retains original font/position; no scans or fragmented/custom-font text), or use global Find & Replace. Add text directly on the page (click and type; select to adjust font, size, color, bold/italic; drag the move handle; remove pending text), add overlays, fill forms, place signature images and prepare interactive fields. Add watermarks or page numbers, edit metadata or attempt a PDF rewrite.
- Protect with AES-256, remove protection using the known password or sign using a P12/PFX digital ID.
- Workspace opens supported files into one local working PDF. Choose a categorized operation, edit or arrange pages, and apply in place. Undo/redo holds a bounded history in memory (up to eight prior snapshots, max 250 MB including the current PDF). Export tools preserve the working PDF, and Download PDF saves the current version. Add more supported files to append pages. Batch runs each input separately and packs multiple outputs in a ZIP. Click the Find icon to open the tool search; Ctrl/Cmd + K also opens it. Escape or the icon closes it.

## What to expect

This is a browser utility. Keep originals and review the output before sharing it.

- DOCX imports paragraphs, heading levels, basic emphasis, tables and local PNG/JPEG pictures. XLSX imports saved values and PPTX imports basic slide text and pictures. Legacy binary Office files, charts, advanced layout, embedded fonts, full CSS and exact Office-engine fidelity remain unsupported.
- PDF to Word and Excel infer paragraphs and cells from text positions. PDF to Word automatically recognizes scanned pages with English OCR, with forced OCR and text-only options. The limit is 50 OCR pages per Word conversion; review editable text and layout. Extract text and Excel exports need selectable PDF text. PowerPoint exports offer page-image fidelity or approximate editable text. OCR supports English and rebuilt searchable PDFs with recognized text layers; check recognition accuracy.
- Text replacement works on single ASCII text runs with standard fonts. Review line lengths. Overlays and white boxes are not secure redaction. The separate Redact tool rebuilds every page from pixels and discards original objects, including searchable text, links, forms and signatures. Verify visual coverage before sharing.
- Image compression flattens pages, losing searchable text, links and forms. Repair is a best-effort rewrite. Page edits and reassembly may change bookmarks, forms or invalidate signatures.
- Certificate signing uses a local digital ID without external timestamping. Check signatures in a trusted viewer. An image alone is a visual mark.
- Processing consumes browser memory. Input limits: 100 MB per file, 250 MB per workspace, 100 files, and 2,000 PDF pages. OCR is limited to 50 selected pages; redaction to 100 pages. Office ZIP entries and XML are bounded before and during expansion. Use smaller batches on mobile.

## Privacy

Files stay in the active tab. OCR assets and language models are bundled on the same host; recognition runs in a worker without a persistent document cache. The site requests web assets from its host and does not upload documents, passwords or signing keys. No app file history. Leaving a tool clears the selection and generated links. A custom confirmation protects in-app navigation. Browsers control their own reload and close warnings. Downloads remain on your device.

## Development

With Node.js 22.18+ or 24+, npm and Python 3 installed:

    npm ci
    npm run build
    npm test
    python -m http.server 8080 --bind 127.0.0.1 --directory public

Open http://127.0.0.1:8080. For optional synthetic browser QA (requires Chromium and OpenSSL; Poppler is optional):

    npx playwright install chromium
    npm run test:browser

The browser test starts a private local static server with production CSP and removes generated synthetic inputs/results after testing. Only serve the public folder. Do not place sample files or certificates in that directory. The build copies bundled libraries and license notices and builds the local security module.

For Cloudflare Workers, set your own Worker name and domain in wrangler.toml before deploying. This site uses manual deployment. Pushing a commit runs checks, not a production release.

Use synthetic files for bug reports. Never share private documents, digital IDs or passwords in issues.
