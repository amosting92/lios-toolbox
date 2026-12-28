import {copyFileSync} from 'node:fs'
for (const [from,to] of [['pdf-lib/dist/pdf-lib.min.js','pdf-lib.js'],['pdfjs-dist/build/pdf.min.mjs','pdf.mjs'],['pdfjs-dist/build/pdf.worker.min.mjs','pdf.worker.mjs'],['pdf-lib/LICENSE.md','pdf-lib-license.txt'],['pdfjs-dist/LICENSE','pdfjs-license.txt']]) copyFileSync((process.env.DEPS||'node_modules')+'/'+from,'public/'+to)

