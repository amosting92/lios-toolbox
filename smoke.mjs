import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const lib=require('./public/pdf-lib.js')
const doc=await lib.PDFDocument.create()
const page=doc.addPage()
page.drawText('Toolbox smoke test')
page.setRotation(lib.degrees(90))
const data=await doc.save()
if((await lib.PDFDocument.load(data)).getPage(0).getRotation().angle!==90) throw Error()
globalThis.DOMMatrix=class {};globalThis.ImageData=class {};globalThis.Path2D=class {}
const pdf=await import('./public/pdf.mjs')
pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.mjs'
const reader=await pdf.getDocument({data,isEvalSupported:false}).promise
console.log((await (await reader.getPage(1)).getTextContent()).items[0].str)
