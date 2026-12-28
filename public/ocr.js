import {render,output,fail,readPDF,indices,imageBlob} from './engine.js'
let ready
function library(){
 if(window.Tesseract)return Promise.resolve(window.Tesseract)
 if(!ready)ready=new Promise((ok,no)=>{const s=document.createElement('script');s.src='/ocr/tesseract.min.js';s.onload=()=>ok(window.Tesseract);s.onerror=()=>{ready=null;no(Error('OCR library unavailable'))};document.head.append(s)})
 return ready
}
// Shared local recognizer, initialized only when a scan actually needs OCR.
export async function createOCRWorker(o){
 const api=await library();o.check()
 const worker=await api.createWorker('eng',1,{workerPath:'/ocr/worker.min.js',corePath:'/ocr/tesseract-core-lstm.wasm.js',langPath:'/ocr',workerBlobURL:false,cacheMethod:'none',logger:m=>{if(o.progress&&m.status==='recognizing text')o.progress('Recognizing text · '+Math.round(m.progress*100)+'%')}})
 o.registerCancel?.(()=>{worker.terminate().catch(()=>{})})
 try{o.check();return worker}catch(e){await worker.terminate();throw e}
}
export async function scan(file,tool,o){
 // All recognizer assets are self-hosted and document images are processed in memory.
 let worker,reader
 try{
  worker=await createOCRWorker(o);o.check()
  reader=await readPDF(await file.arrayBuffer())
  const selected=indices(o.range,reader.numPages)
  if(selected.length>50)fail('OCR is limited to 50 selected pages per job. Split a large document first.')
  const chunks=[],searchable=o.ocrOutput==='Searchable PDF',dest=searchable?await PDFLib.PDFDocument.create():null,font=dest?await dest.embedFont(PDFLib.StandardFonts.Helvetica):null
  for(const i of selected){
   o.check();o.progress?.('Recognizing page '+(i+1)+' of '+reader.numPages+'…')
   const {canvas,width,height}=await render(reader,i+1,2.5)
   try{
    const {data}=await worker.recognize(canvas,{},searchable?{text:true,blocks:true}:{text:true});o.check();chunks.push('Page '+(i+1)+'\n'+data.text.trim())
    if(dest){
     const im=await dest.embedJpg(await (await imageBlob(canvas,'jpeg',.92)).arrayBuffer()),p=dest.addPage([width,height]),sx=width/canvas.width,sy=height/canvas.height
     p.drawImage(im,{x:0,y:0,width,height})
     p.pushOperators(PDFLib.pushGraphicsState(),PDFLib.setTextRenderingMode(PDFLib.TextRenderingMode.Invisible))
     for(const block of data.blocks||[])for(const para of block.paragraphs||[])for(const line of para.lines||[])for(const word of line.words||[]){
      const b=word.bbox,t=String(word.text||'').replace(/[^\x20-\x7e\u00a0-\u00ff]/g,'')
      if(!b||!t||!Number.isFinite(b.x0)||!Number.isFinite(b.y1))continue
      const h=Math.max(1,(b.y1-b.y0)*sy),w=Math.max(1,(b.x1-b.x0)*sx),size=Math.min(h,w/Math.max(.1,font.widthOfTextAtSize(t,1)))
      if(size>0)p.drawText(t,{x:b.x0*sx,y:height-b.y1*sy,size,font})
     }
     p.pushOperators(PDFLib.popGraphicsState())
    }
   }
   finally{canvas.width=0}
  }
  if(!chunks.some(x=>x.split('\n').slice(1).join('').trim()))fail('No readable text detected. Try a sharper scan.')
  return [dest?output(file.name.replace(/\.pdf$/i,'')+'-searchable.pdf',await dest.save()):output(file.name.replace(/\.pdf$/i,'')+'-ocr.txt',chunks.join('\n\n'),'text/plain')]
 }finally{try{await worker?.terminate()}catch{}await reader?.destroy()}
}
