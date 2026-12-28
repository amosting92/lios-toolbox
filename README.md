# Lio’s Toolbox

[Open the toolbox](https://tools.liospov.com) in a modern browser. No account is needed.

## Tools

- Convert images, UTF-8 text, HTML text, DOCX, XLSX and PPTX into PDFs individually or in a mixed batch.
- Export PDFs to Word, Excel, PowerPoint, JPG, PNG or plain text.
- Merge, split, compress, rotate, delete, extract and reorder pages.
- Edit simple text, add overlays, fill forms, place signature images and prepare interactive fields. Add watermarks or page numbers, edit metadata or attempt a PDF rewrite.
- Protect with AES-256, remove protection using the known password or sign using a P12/PFX digital ID.
- Use Desk to carry a downloaded result into a new operation. Batch runs each input separately and packs multiple outputs in a ZIP. Search with Ctrl/Cmd + K.

## What to expect

This is a browser utility. Keep originals and review the output before sharing it.

- DOCX imports paragraph text, XLSX imports saved values, and PPTX imports basic slide text and pictures. Legacy binary Office files, charts, complex layouts and full HTML styling are unsupported.
- PDF to Word and Excel infer paragraphs and cells from text positions. Scans need OCR. PowerPoint slides use page images.
- Text replacement works on single ASCII text runs with standard fonts. Review line lengths. Overlays and white boxes are not secure redaction.
- Image compression flattens pages, losing searchable text, links and forms. Repair is a best-effort rewrite. Page edits and reassembly may change bookmarks, forms or invalidate signatures.
- Certificate signing uses a local digital ID without external timestamping. Check signatures in a trusted viewer. An image alone is a visual mark.
- Processing consumes browser memory. Use smaller batches on mobile.

## Privacy

Files stay in the active tab. The site requests web assets from its host and does not upload documents, passwords or signing keys. No app file history. Leaving a tool clears the selection and generated links. A custom confirmation protects in-app navigation. Browsers control their own reload and close warnings. Downloads remain on your device.

## Development

With Node.js 22.18+ or 24+, npm and Python 3 installed:

    npm install
    npm run build
    npm test
    python -m http.server 8080 --bind 127.0.0.1 --directory public

Open http://127.0.0.1:8080. Only serve the public folder. Do not place sample files or certificates in that directory. The build copies bundled libraries and license notices and builds the local security module.

For Cloudflare Workers, set your own Worker name and domain in wrangler.toml before deploying. This site uses manual deployment. Pushing a commit runs checks, not a production release.

Use synthetic files for bug reports. Never share private documents, digital IDs or passwords in issues.
