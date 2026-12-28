import {copyFileSync,writeFileSync,readFileSync,readdirSync,mkdirSync} from 'node:fs'
import {build} from 'esbuild'
const deps='node_modules'
for(const [from,to] of [
 ['pdf-lib/dist/pdf-lib.min.js','pdf-lib.js'],['pdfjs-dist/build/pdf.min.mjs','pdf.mjs'],['pdfjs-dist/build/pdf.worker.min.mjs','pdf.worker.mjs'],['pdf-lib/LICENSE.md','pdf-lib-license.txt'],['pdfjs-dist/LICENSE','pdfjs-license.txt'],
 ['docx/dist/index.iife.js','word.js'],['docx/LICENSE','word-license.txt'],['jszip/dist/jszip.min.js','zip.js'],['jszip/LICENSE.markdown','zip-license.txt'],['pptxgenjs/dist/pptxgen.min.js','slides.js'],['pptxgenjs/LICENSE','slides-license.txt']
])copyFileSync(deps+'/'+from,'public/'+to)
const result=await build({stdin:{contents:"export { PDF, P12Signer } from '@libpdf/core'",resolveDir:process.cwd()},bundle:true,minify:true,platform:'browser',format:'esm',outfile:'public/security.mjs',metafile:true})
const paths=new Set()
for(const path of Object.keys(result.metafile.inputs)){
 const match=path.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)
 if(match)paths.add(match[0])
}
let notices=''
for(const dir of paths)for(const f of readdirSync(dir).filter(f=>/^license/i.test(f)))notices+=dir+'/'+f+'\n'+readFileSync(dir+'/'+f,'utf8')+'\n'
writeFileSync('public/notices.txt',notices)

// Browser OCR assets, fetched only as static same-origin resources.
mkdirSync('public/ocr',{recursive:true})
for(const [from,to] of [
 ['tesseract.js/dist/tesseract.min.js','tesseract.min.js'],
 ['tesseract.js/dist/worker.min.js','worker.min.js'],
 ['tesseract.js-core/tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],
 ['tesseract.js-core/tesseract-core-lstm.wasm','tesseract-core-lstm.wasm'],
 ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
 ['tesseract.js/LICENSE.md','tesseract-license.txt'],
 ['@tesseract.js-data/eng/package.json','language-package.json'],['tesseract.js-core/LICENSE','core-license.txt'],
 ['tesseract.js/dist/worker.min.js.LICENSE.txt','worker-notices.txt'],
 ['tesseract.js/dist/tesseract.min.js.LICENSE.txt','runtime-notices.txt']
])copyFileSync(deps+'/'+from,'public/ocr/'+to)
