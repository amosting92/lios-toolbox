# Lio's Toolbox

[Open the free PDF tools](https://tools.liospov.com)

Rotate every page 90� clockwise or extract selectable text into a TXT file. Select one unlocked PDF of up to 20 MB and 500 pages. Scans need OCR, which is not included. Check forms, signatures and text order before sharing results.

## Privacy

The two tools process files in the browser. The app does not upload documents or keep a file history. Switching tools, leaving or reloading clears the selection. Downloads remain on your device. The host still receives ordinary web requests for the site and its assets.

## Local development

Use a current Node.js LTS release and Python 3 for the local server.

    npm install
    npm run build
    node smoke.mjs
    python -m http.server 8080 --bind 127.0.0.1 --directory public

Open http://127.0.0.1:8080 in a modern browser. The build copies pdf-lib and PDF.js and their license files into public. The smoke test checks rotation and extraction on a generated PDF.

## Hosting

Serve public as static assets. For Cloudflare Workers, change the Worker name and domain in wrangler.toml to your own before deploying. The production site was deployed manually. Commits do not trigger a release.

Please use synthetic examples for bug reports. Never attach confidential documents.
