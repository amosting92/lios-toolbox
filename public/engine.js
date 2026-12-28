const {PDFDocument,StandardFonts,degrees,rgb}=PDFLib
export function fail(user){throw Object.assign(Error(user),{user})}
export function output(name,data,type='application/pdf'){return {name,blob:data instanceof Blob?data:new Blob([data],{type})}}
export async function saveZip(items){
 const zip=new JSZip()
 for(const [i,item] of items.entries())zip.file(String(i+1).padStart(3,'0')+'-'+item.name.replace(/[\\/]/g,'_'),item.blob)
 return zip.generateAsync({type:'blob'})
}
export async function readPDF(data){
 const lib=await import('./pdf.mjs');lib.GlobalWorkerOptions.workerSrc='/pdf.worker.mjs'
 return lib.getDocument({data:new Uint8Array(data),isEvalSupported:false}).promise
}
export async function render(pdf,n,scale){
 const page=await pdf.getPage(n),view=page.getViewport({scale:1})
 const viewport=page.getViewport({scale:Math.min(scale,Math.sqrt(14000000/(view.width*view.height)),8192/Math.max(view.width,view.height))})
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
 await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport}).promise;page.cleanup()
 return {canvas,width:view.width,height:view.height,rotation:view.rotation}
}
export function imageBlob(c,type='jpeg',q=.88){return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error()),'image/'+type,q))}
async function image(pdf,f){
 const data=await f.arrayBuffer()
 if(f.type==='image/png')return pdf.embedPng(data)
 if(f.type==='image/jpeg')return pdf.embedJpg(data)
 const bitmap=await createImageBitmap(f),c=document.createElement('canvas');if(bitmap.width*bitmap.height>25000000){bitmap.close();fail('Image exceeds the 25 megapixel limit.')}c.width=bitmap.width;c.height=bitmap.height;c.getContext('2d').drawImage(bitmap,0,0);bitmap.close()
 return pdf.embedPng(await (await imageBlob(c,'png')).arrayBuffer())
}
export function indices(range,n){
 if(n>2000)fail('This PDF exceeds the 2,000-page safety limit.');
 if(!range?.trim())return Array.from({length:n},(_,i)=>i)
 const out=[]
 for(const part of range.split(',')){
 const m=/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part)
 if(!m||+m[1]<1||+m[1]>n||m[2]&&(+m[2]<1||+m[2]>n))fail('Check your page numbers. This PDF has '+n+' pages.')
 const a=+m[1],b=+(m[2]||a)
 for(let i=a;;i+=a<=b?1:-1){if(out.length>=2000)fail('Page selection is too large.');out.push(i-1);if(i===b)break}
 }
 return out
}
function ink(hex){return rgb(...hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255))}
async function annotate(pdf,o){
 const direct=o.marks.filter(m=>m.type==='Edit existing text')
 if(direct.length&&o.findText)fail('Apply on-page edits before using Find & Replace.')
 if(direct.length)(await import('./replace.js')).replaceSelectedRuns(pdf,direct)
 if(o.findText)(await import('./replace.js')).replaceRuns(pdf,o.findText,o.replacement)
 const form=pdf.getForm()
 for(const [k,v] of o.fields){
 const f=form.getField(k)
 if(f instanceof PDFLib.PDFCheckBox)v==='Checked'?f.check():f.uncheck()
 else if(f instanceof PDFLib.PDFDropdown||f instanceof PDFLib.PDFRadioGroup)f.select(v)
 else f.setText(v)
 }
 const embeddedFonts=new Map()
 for(const m of o.marks){
 if(m.type==='Edit existing text')continue
 const p=pdf.getPage(m.page-1),crop=p.getCropBox(),angle=((p.getRotation().angle%360)+360)%360
 const map=(x,y)=>angle===90?{x:crop.x+y,y:crop.y+x}:angle===180?{x:crop.x+crop.width-x,y:crop.y+y}:angle===270?{x:crop.x+crop.width-y,y:crop.y+crop.height-x}:{x:crop.x+x,y:crop.y+crop.height-y}
 const at=map(m.x,m.y+m.h),top=map(m.x,m.y),color=ink(m.color),rotate=degrees(angle),rect={...at,width:m.w,height:m.h,rotate}
 const text=map(m.x,m.y+m.size),center=map(m.x+m.w/2,m.y+m.h/2)

 if(m.file)p.drawImage(await image(pdf,m.file),rect)
 else if(['Text','Date'].includes(m.type)){
  const family=m.font==='Serif'?['TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic']:m.font==='Monospace'?['Courier','CourierBold','CourierOblique','CourierBoldOblique']:['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique']
  const key=family[(m.bold?1:0)+(m.italic?2:0)]
  if(!embeddedFonts.has(key))embeddedFonts.set(key,await pdf.embedFont(StandardFonts[key]))
  const font=embeddedFonts.get(key)
  try{font.encodeText(m.value)}catch{fail('This text contains characters unsupported by the selected PDF font. Use standard Latin characters.')}
  p.drawText(m.value,{...text,font,size:m.size,color,rotate})
 }
 else if(m.type==='Circle')p.drawEllipse({...center,xScale:m.w/2,yScale:m.h/2,rotate,borderColor:color,borderWidth:1})
 else if(m.type==='Line')p.drawLine({start:top,end:map(m.x+m.w,m.y),color,thickness:1.5})
 else if(m.type==='Box')p.drawRectangle({...rect,borderColor:color,borderWidth:1})
 else if(['Highlight','Whiteout'].includes(m.type))p.drawRectangle({...rect,color:m.type==='Whiteout'?rgb(1,1,1):rgb(1,.86,0),opacity:m.type==='Whiteout'?1:.35})
 else{
 if(form.getFieldMaybe(m.value))fail('Use a different name for each field.')
 const f=m.type==='Checkbox'?form.createCheckBox(m.value):m.type==='Dropdown'?form.createDropdown(m.value):form.createTextField(m.value)
 if(m.type==='Dropdown')f.addOptions(m.choices.split(',').map(x=>x.trim()).filter(Boolean))
 f.addToPage(p,rect)
 }
 }
}
async function secure(tool,data,o){
 const {PDF,P12Signer}=await import('./security.mjs')
 if(tool==='protect'&&(o.password.length<12||o.password!==o.confirm))fail('Enter matching passwords with at least 12 characters.')
 if(tool==='unlock'&&!o.password)fail('Enter the current password.')
 if(tool==='cert'&&!o.p12)fail('Select a digital ID first.')
 if(tool==='cert'&&o.photo){
 const base=await PDFDocument.load(data),im=await image(base,o.photo)
 base.getPage(0).drawImage(im,{x:30,y:30,...im.scaleToFit(145,54)});data=await base.save()
 }
 const pdf=await PDF.load(new Uint8Array(data),tool==='unlock'?{credentials:o.password}:{})
 o.check()
 if(pdf.isEncrypted&&!pdf.isAuthenticated)fail('Provide the correct password using Unlock PDF.')
 if(tool==='protect')pdf.setProtection({userPassword:o.password,ownerPassword:o.password,algorithm:'AES-256'})
 if(tool==='unlock'){if(!pdf.isEncrypted)fail('This PDF is not encrypted.');pdf.removeProtection()}
 if(tool==='cert'){
 const signer=await P12Signer.create(new Uint8Array(await o.p12.arrayBuffer()),o.password)
 o.check();return (await pdf.sign({signer,level:'B-B'})).bytes
 }
 return pdf.save()
}
export async function convert(tool,files,o){
 const f=files[0],base=f.name.replace(/\.[^.]+$/,'')||'document',name=base+'-'+tool+'.pdf'
 if(tool==='any')tool=({docx:'word',pptx:'slides',xlsx:'excel',txt:'txt',html:'html',htm:'html'})[f.name.split('.').pop().toLowerCase()]||'images'
 if(['word','slides','excel','txt','html'].includes(tool))return [output(base+'.pdf',await (await import('./office.js')).toPDF(tool,f,o))]
 if(['images','merge'].includes(tool)){
 const dest=await PDFDocument.create()
 for(const file of files){
 o.check()
 if(tool==='merge'){
 const src=await PDFDocument.load(await file.arrayBuffer())
 for(const p of await dest.copyPages(src,src.getPageIndices()))dest.addPage(p)
 }else{
 const im=await image(dest,file),size=o.size==='A4'?[595,842]:o.size==='Letter'?[612,792]:[im.width*.75,im.height*.75],fit=im.scaleToFit(...size)
 dest.addPage(size).drawImage(im,{x:(size[0]-fit.width)/2,y:(size[1]-fit.height)/2,...fit})
 }
 }
 return [output(tool==='merge'?'merged.pdf':base+'.pdf',await dest.save())]
 }
 if(tool==='ocr')return (await import('./ocr.js')).scan(f,tool,o)
 const data=await f.arrayBuffer()
 if(tool==='redact'){
  if(!o.marks?.length)fail('Select an area for redaction first.')
  const reader=await readPDF(data),dest=await PDFDocument.create()
  try{
   if(reader.numPages>100)fail('Redaction is limited to 100 pages per job. Split the document first.')
   for(let i=1;i<=reader.numPages;i++){
    o.check();o.progress?.('Rebuilding page '+i+' of '+reader.numPages+'…')
    const {canvas,width,height}=await render(reader,i,2.5),ctx=canvas.getContext('2d')
    // The new PDF contains only newly rasterized page pixels. Never copy original objects.
    ctx.fillStyle='#000'
    for(const m of o.marks.filter(m=>m.page===i))ctx.fillRect(Math.floor(m.x*canvas.width/width)-2,Math.floor(m.y*canvas.height/height)-2,Math.ceil(m.w*canvas.width/width)+4,Math.ceil(m.h*canvas.height/height)+4)
    const blob=await imageBlob(canvas,'png'),im=await dest.embedPng(await blob.arrayBuffer());canvas.width=0
    dest.addPage([width,height]).drawImage(im,{x:0,y:0,width,height})
   }
   return [output(base+'-redacted.pdf',await dest.save())]
  }finally{await reader.destroy()}
 }
 if(['protect','unlock','cert','repair'].includes(tool))return [output(name,await secure(tool,data,o))]
 if(['docx','xlsx','text','pptx','jpg','png'].includes(tool)||tool==='compress'&&o.quality!=='Lossless rewrite'){
 const reader=await readPDF(data)
 try{
 if(['docx','xlsx','text','pptx'].includes(tool))return [await (await import('./office.js')).fromPDF(tool,reader,base,o)]
 const items=[],dest=await PDFDocument.create()
 for(const i of indices(o.range,reader.numPages)){
 o.check()
 const compress=tool==='compress',scale=compress?({'Balanced':1.4,'Smallest':1,'High quality':2})[o.quality]:+o.dpi/72
 const {canvas,width,height}=await render(reader,i+1,scale)
 const blob=await imageBlob(canvas,tool==='png'?'png':'jpeg',compress?({'Balanced':.68,'Smallest':.48,'High quality':.84})[o.quality]:.92)
 canvas.width=0
 if(!compress)items.push(output(base+'-'+(i+1)+'.'+tool,blob))
 else dest.addPage([width,height]).drawImage(await dest.embedJpg(await blob.arrayBuffer()),{x:0,y:0,width,height})
 }
 if(tool==='compress'){const bytes=await dest.save();if(bytes.length>=f.size)fail('The original is smaller. Keep it or choose stronger compression.');return [output(name,bytes)]}
 return items
 }finally{await reader.destroy()}
 }
 const pdf=await PDFDocument.load(data,{updateMetadata:false}),n=pdf.getPageCount()
 async function copy(selected,label){
 const dest=await PDFDocument.create()
 for(const p of await dest.copyPages(pdf,selected))dest.addPage(p)
 return output(label,await dest.save())
 }
 if(tool==='split'){
 const groups=o.range.trim()?o.range.split(';').map(x=>{if(!x.trim())fail('Remove empty groups.');return indices(x,n)}):indices('',n).map(i=>[i])
 const parts=[];for(const [i,g] of groups.entries()){o.check();parts.push(await copy(g,base+'-part-'+(i+1)+'.pdf'))}return parts
 }
 const selected=indices(o.range,n)
 if(['extract','organize'].includes(tool))return [await copy(selected,name)]
 if(tool==='delete'){if(!o.range?.trim())fail('Select the pages to remove first.');const keep=pdf.getPageIndices().filter(i=>!selected.includes(i));if(!keep.length)fail('Specify pages to remove and leave at least one page.');return [await copy(keep,name)]}
 if(tool==='rotate')for(const i of new Set(selected)){const p=pdf.getPage(i);p.setRotation(degrees((p.getRotation().angle+Number(o.degrees))%360))}
 if(tool==='meta'){pdf.setTitle(o.Title);pdf.setAuthor(o.Author);pdf.setSubject(o.Subject);pdf.setKeywords(o.Keywords.split(','))}
 if(['fill','edit','form'].includes(tool)){if(!o.marks.length&&!o.fields.length&&!o.findText)fail('Click on the page to add a mark first.');await annotate(pdf,o)}
 if(['water','numbers'].includes(tool)){
 const im=o.photo?await image(pdf,o.photo):null,font=await pdf.embedFont(StandardFonts.Helvetica)
 for(const i of selected){
 const p=pdf.getPage(i),{width,height}=p.getSize(),y=o.position==='Center'?height/2:o.position==='Top'?height-38:28
 const opacity=tool==='water'?Math.max(.01,Math.min(1,+o.opacity/100)):1
 if(im){const fit=im.scaleToFit(width*.45,Math.min(height*.25,y*1.8,(height-y)*1.8));p.drawImage(im,{...fit,x:(width-fit.width)/2,y:y-fit.height/2,opacity})}
 else{const t=tool==='water'?o.stamp:o.prefix+(i+1)+' / '+n;if(!t)fail('Enter watermark text.')
 const size=Math.min(tool==='water'?42:11,width*.9/font.widthOfTextAtSize(t,1))
 p.drawText(t,{x:(width-font.widthOfTextAtSize(t,size))/2,y:y-size/3,font,size,opacity,color:rgb(.15,.21,.3)})}
 }
 }
 const bytes=await pdf.save()
 if(tool==='compress'&&bytes.length>=f.size)fail('No size reduction. Try image compression.')
 return [output(name,bytes)]
}
