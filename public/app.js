const $=id=>document.getElementById(id), msg=$('msg'),run=$('run'),file=$('file')
let tool='rotate', selected=null, version=0, docTask=null
const urls=new Set()
function reset(next=tool){
 version++;selected=null;file.value='';run.disabled=true;tool=next
 docTask?.destroy().catch(()=>{}); docTask=null
 urls.forEach(url=>URL.revokeObjectURL(url));urls.clear()
 $('nameplate').textContent='Drop a PDF here or choose a file'
 for(const t of ['rotate','text'])$(t).setAttribute('aria-pressed',String(t===tool))
 run.textContent=tool==='rotate'?'Rotate & download':'Download text'
 msg.textContent=tool==='rotate'?'Rotate every page 90� clockwise.':'Extract selectable text. Scans require OCR.'
}
for(const t of ['rotate','text'])$(t).onclick=()=>{if(t!==tool)reset(t)}
$('clear').onclick=()=>reset()
window.addEventListener('pagehide',()=>reset())
function choose(f){
 if(!f)return
 reset()
 if(!f.size||f.size>20971520||!f.name.toLowerCase().endsWith('.pdf')){msg.textContent='Choose a PDF up to 20 MB.';return}
 selected=f;$('nameplate').textContent=f.name;run.disabled=false
}
file.onchange=()=>choose(file.files[0])
$('zone').ondragover=e=>e.preventDefault()
$('zone').ondrop=e=>{e.preventDefault();choose(e.dataTransfer.files[0])}
run.onclick=async()=>{
 const g=version,mode=tool
 run.disabled=true;msg.textContent='Processing.'
 let task
 try{
 const bytes=new Uint8Array(await selected.arrayBuffer())
 if(g!==version)return
 let blob
 if(mode==='rotate'){
 const pdf=await PDFLib.PDFDocument.load(bytes)
 if(g!==version)return
 if(pdf.getPageCount()>500)throw Error()
 for(const page of pdf.getPages())page.setRotation(PDFLib.degrees((page.getRotation().angle+90)%360))
 blob=new Blob([await pdf.save()],{type:'application/pdf'})
 }else{
 const lib=await import('./pdf.mjs')
 if(g!==version)return
 lib.GlobalWorkerOptions.workerSrc='/pdf.worker.mjs'
 task=docTask=lib.getDocument({data:bytes,isEvalSupported:false})
 const pdf=await task.promise
 if(pdf.numPages>500)throw Error()
 const pages=[]
 for(let i=1;i<=pdf.numPages;i++){
 if(g!==version)return
 const page=await pdf.getPage(i)
 const {items}=await page.getTextContent()
 pages.push(items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join(''))
 page.cleanup()
 }
 if(g!==version)return
 if(!pages.join('').trim()){msg.textContent='No selectable text found. Scans need OCR.';return}
 blob=new Blob([pages.join('\n\n')],{type:'text/plain;charset=utf-8'})
 }
 if(g!==version)return
 const link=document.createElement('a'),url=URL.createObjectURL(blob)
 urls.add(url);link.href=url;link.download=mode==='rotate'?'rotated.pdf':'extracted.txt'
 link.click();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url)},5000)
 msg.textContent='Download requested. You can process the original again.'
 }catch{if(g===version)msg.textContent='Unable to process. Try a valid, unlocked PDF of up to 500 pages.'}
 finally{if(g===version){run.disabled=false;docTask=null;task?.destroy().catch(()=>{})}}
}
reset()
