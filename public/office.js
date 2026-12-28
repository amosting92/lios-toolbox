import {render,imageBlob,output,fail} from './engine.js'
import {safeOfficeZip,boundedEntry} from './archive-guard.js'
const all=(el,k)=>Array.from(el?.getElementsByTagNameNS('*',k)||[])
const first=(el,k)=>all(el,k)[0]
const attr=(el,k)=>el?.getAttribute(k)
const clean=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
function column(i){return i>25?column(Math.floor(i/26)-1)+String.fromCharCode(i%26+65):String.fromCharCode(i+65)}
async function workbook(sheets){
 const zip=new JSZip(),ns='http://schemas.openxmlformats.org/',rels=ns+'officeDocument/2006/relationships',main=ns+'spreadsheetml/2006/main'
 const put=(file,body)=>zip.file(file,xml+body)
 const wrap=body=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+body+'</Relationships>'
 put('_rels/.rels',wrap('<Relationship Id="rId1" Type="'+rels+'/officeDocument" Target="xl/workbook.xml"/>'))
 let types='',links='',names=''
 sheets.forEach((rows,i)=>{
 const n=i+1,path='worksheets/sheet'+n+'.xml'
 types+='<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
 links+='<Relationship Id="rId'+n+'" Type="'+rels+'/worksheet" Target="'+path+'"/>'
 names+='<sheet name="Page '+n+'" sheetId="'+n+'" r:id="rId'+n+'"/>'
 put('xl/'+path,'<worksheet xmlns="'+main+'"><cols><col min="1" max="100" width="25" customWidth="1"/></cols><sheetData>'+rows.map((r,y)=>'<row r="'+(y+1)+'">'+r.map((s,x)=>'<c r="'+column(x)+(y+1)+'" t="inlineStr"><is><t xml:space="preserve">'+clean(s)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>')
 })
 put('[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+types+'</Types>')
 put('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rels+'"><sheets>'+names+'</sheets></workbook>')
 put('xl/_rels/workbook.xml.rels',wrap(links))
 return zip.generateAsync({type:'blob',compression:'DEFLATE'})
}
async function load(file,global){
 if(window[global])return window[global]
 await new Promise((ok,no)=>{const s=document.createElement('script');s.onload=ok;s.onerror=no;s.src='/'+file+'.js';document.head.append(s)})
 return window[global]
}
function lines(items){
 const rows=[]
 for(const t of items.filter(x=>x.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
 let row=rows.at(-1);if(!row||Math.abs(row.y-t.transform[5])>3){row={y:t.transform[5],parts:[]};rows.push(row)}
 row.parts.push(t)
 }
 return rows.map(row=>{
 const cells=[];let end=-Infinity
 for(const t of row.parts.sort((a,b)=>a.transform[4]-b.transform[4])){
 const x=t.transform[4]
 if(x-end>Math.max(9,t.height*.85))cells.push(t.str.trim())
 else cells[cells.length-1]+=(x-end>1?' ':'')+t.str.trim()
 end=x+t.width
 }
 return cells
 })
}
export async function fromPDF(tool,reader,base,o){
 const sheets=[]
 if(tool==='pptx'){
 const Slides=await load('slides','PptxGenJS'),ppt=new Slides()
 const v=(await reader.getPage(1)).getViewport({scale:1}),ratio=v.width/v.height
 ppt.defineLayout({name:'Page',width:10*ratio,height:10});ppt.layout='Page'
 for(let i=1;i<=reader.numPages;i++){
 o.check();
 if(o.pptxMode==='Editable text (approximate)'){
  const page=await reader.getPage(i),view=page.getViewport({scale:1}),slide=ppt.addSlide(),s=Math.min(10*ratio/view.width,10/view.height),ox=(10*ratio-view.width*s)/2,oy=(10-view.height*s)/2
  const items=(await page.getTextContent()).items
  for(const t of items.filter(x=>x.str?.trim())){
   const pt=view.convertToViewportPoint(t.transform[4],t.transform[5]),h=Math.max(.15,t.height*s*1.25),w=Math.max(.2,Math.min(view.width*s-pt[0]*s,(t.width||t.str.length*t.height*.55)*s+.15))
   slide.addText(t.str,{x:Math.max(0,ox+pt[0]*s),y:Math.max(0,oy+pt[1]*s-h),w,h,fontSize:Math.max(5,Math.min(72,t.height*s*72)),margin:0,breakLine:false,color:'263242'})
  }
  if(!items.some(t=>t.str?.trim()))slide.addText('No selectable text. Use page image mode or OCR.',{x:.4,y:.4,w:10*ratio-.8,h:.5,fontSize:14})
  page.cleanup()
 }else{
  const {canvas,width,height}=await render(reader,i,1.6),w=Math.min(10*ratio,10*width/height),h=w*height/width
  ppt.addSlide().addImage({data:canvas.toDataURL('image/jpeg',.9),x:(10*ratio-w)/2,y:(10-h)/2,w,h});canvas.width=0
 }
 }
 return output(base+'.pptx',await ppt.write({outputType:'blob'}))
 }
 // Automatic OCR only on pages without selectable text; force mode can handle
 // image-heavy pages that happen to contain a small digital text layer.
 const mode=tool==='docx'?(o.wordOCR||'Auto (recommended)'):'Selectable text only'
 let worker=null,ocrPages=0,readablePages=0
 try{
  for(let i=1;i<=reader.numPages;i++){
   o.check();const p=await reader.getPage(i),text=(await p.getTextContent()).items
   const rows=lines(text);p.cleanup()
   const hasText=rows.some(r=>r.some(v=>v.trim()))
   const force=mode==='OCR every page'
   if(tool==='docx'&&mode!=='Selectable text only'&&(force||!hasText)){
    if(++ocrPages>50)fail('OCR is limited to 50 scanned pages per Word conversion. Split the PDF and retry.')
    if(!worker)worker=await (await import('./ocr.js')).createOCRWorker(o)
    o.check();o.progress?.('OCR: page '+i+' of '+reader.numPages+'…')
    const {canvas}=await render(reader,i,2.5)
    let recognized
    try{const {data}=await worker.recognize(canvas,{}, {text:true});o.check();recognized=String(data.text||'').trim()}
    finally{canvas.width=0}
    if(recognized){readablePages++;sheets.push(recognized.split(/\r?\n/).filter(v=>v.trim()).map(v=>[v.trim()]));continue}
    if(hasText){readablePages++;sheets.push(rows);continue}
    sheets.push([['[No readable text detected on page '+i+'.]']]);continue
   }
   if(hasText)readablePages++
   sheets.push(tool==='docx'&&!hasText?[['[No selectable text on page '+i+'. Enable OCR to convert scanned content.]']]:rows)
  }
 }finally{try{await worker?.terminate()}catch{}}
 if(!readablePages)fail(tool==='docx'&&mode!=='Selectable text only'?'No readable text detected. Try a sharper scan.':'No selectable text found. Enable OCR for scanned PDFs.')
 if(tool==='xlsx')return output(base+'.xlsx',await workbook(sheets))
 if(tool==='text')return output(base+'.txt',sheets.map(rows=>rows.map(r=>r.join('\t')).join('\n')).join('\n\n'),'text/plain')
 const d=await load('word','docx')
 const sections=sheets.map(rows=>{
 const children=[]
 for(let i=0;i<rows.length;){
 const row=rows[i]
 if(row.length<2){children.push(new d.Paragraph(row[0]));i++;continue}
 const table=[]
 while(i<rows.length&&rows[i].length===row.length)table.push(new d.TableRow({children:rows[i++].map(s=>new d.TableCell({children:[new d.Paragraph(s)]}))}))
 children.push(new d.Table({rows:table,width:{size:100,type:d.WidthType.PERCENTAGE}}))
 }
 return {children}
 })
 return output(base+'.docx',await d.Packer.toBlob(new d.Document({sections})))
}
async function textPages(pdf,rows,o){
 const fonts={plain:await pdf.embedFont(PDFLib.StandardFonts.Helvetica),bold:await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold),italic:await pdf.embedFont(PDFLib.StandardFonts.HelveticaOblique)}
 let p,y
 function start(){p=pdf.addPage([595,842]);y=794}
 function ensure(h){if(y-h<40)start()}
 function wrap(text,font,size,max){
  const words=String(text).replace(/\t/g,'     ').split(/\s+/),out=[];let line=''
  const width=t=>{try{return font.widthOfTextAtSize(t,size)}catch{return t.length*size*.58}}
  for(const word of words){if(width(word)>max){if(line){out.push(line);line=''}let chunk='';for(const ch of word){if(width(chunk+ch)>max){out.push(chunk);chunk=''}chunk+=ch}line=chunk;continue}
   const next=line?line+' '+word:word;if(width(next)>max){out.push(line);line=word}else line=next}
  return [...out,line]
 }
 async function draw(text,font,size,x,y,max){
  if(!text)return
  try{p.drawText(text,{x,y,size,font})}
  catch{const c=document.createElement('canvas');c.width=Math.ceil(max*2);c.height=Math.ceil(size*2.9);const ctx=c.getContext('2d');ctx.font=size*2+'px sans-serif';ctx.fillText(text,0,c.height*.75,c.width);p.drawImage(await pdf.embedPng(await (await imageBlob(c,'png')).arrayBuffer()),{x,y:y-size*.35,width:max,height:size*1.45});c.width=0}
 }
 start()
 for(const row of rows){
  o.check();const r=typeof row==='string'?{text:row}:row
  if(r.break&&y<790)start()
  if(r.image){const im=await (r.imageType==='png'?pdf.embedPng(r.image):pdf.embedJpg(r.image));const fit=im.scaleToFit(Math.min(523,r.width||523),Math.min(360,r.height||360));ensure(fit.height+12);p.drawImage(im,{x:36,y:y-fit.height,...fit});y-=fit.height+12;continue}
  if(r.cells){
   const cells=r.cells.slice(0,12),w=523/Math.max(1,cells.length),size=9,font=fonts.plain,wrapped=cells.map(c=>wrap(c,font,size,w-10)),count=Math.max(1,...wrapped.map(c=>c.length))
   for(let n=0;n<count;n++){ensure(16);for(let i=0;i<cells.length;i++){const x=36+i*w;p.drawRectangle({x,y:y-4,width:w,height:16,borderWidth:.5,borderColor:PDFLib.rgb(.75,.79,.81)});await draw(wrapped[i][n]||'',font,size,x+4,y,w-8)}y-=16}
   continue
  }
  const size=r.heading?Math.max(15,24-(r.heading-1)*2):11,font=r.heading||r.bold?fonts.bold:r.italic?fonts.italic:fonts.plain,step=size*1.4
  if(r.heading)y-=8
  for(const line of wrap(r.text||'',font,size,523)){
   ensure(step);let x=36
   try{const width=font.widthOfTextAtSize(line,size);if(r.align==='center')x+=(523-width)/2;if(r.align==='right')x+=523-width}catch{}
   await draw(line,font,size,x,y,523);y-=step
  }
  y-=r.heading?4:3
 }
}
function paragraphInfo(p){
 const type=attr(first(p,'pStyle'),'w:val')||attr(first(p,'pStyle'),'val')||'',level=/heading\s*([1-6])/i.exec(type)
 const text=all(p,'t').map(t=>t.textContent).join('')
 const align=attr(first(p,'jc'),'w:val')||attr(first(p,'jc'),'val')
 return {text,heading:level?+level[1]:/^Title$/i.test(type)?1:0,bold:!!first(p,'b'),italic:!!first(p,'i'),align,break:all(p,'br').some(b=>(attr(b,'w:type')||attr(b,'type'))==='page')||!!first(p,'pageBreakBefore')}
}
async function wordRows(z,doc,rel,o){
 const rows=[],body=first(doc,'body');if(!body)fail('No readable Word document body.')
 for(const node of body.children){
  o.check()
  if(node.localName==='p'){
   const info=paragraphInfo(node);if(info.text||info.break)rows.push(info)
   for(const blip of all(node,'blip')){
    const id=attr(blip,'r:embed'),target=attr(all(rel,'Relationship').find(x=>attr(x,'Id')===id),'Target')
    if(!target||!/^media\/[^/]+\.(png|jpe?g)$/i.test(target))continue
    const entry=z.file('word/'+target);if(!entry)continue
    const extent=first(node,'extent');rows.push({image:await boundedEntry(entry),imageType:/png$/i.test(target)?'png':'jpg',width:+attr(extent,'cx')/12700||undefined,height:+attr(extent,'cy')/12700||undefined})
   }
  }else if(node.localName==='tbl')for(const tr of Array.from(node.children).filter(x=>x.localName==='tr')){
   const cells=Array.from(tr.children).filter(x=>x.localName==='tc').map(tc=>all(tc,'p').map(p=>paragraphInfo(p).text).join(' '))
   if(cells.length)rows.push({cells})
  }
 }
 return rows
}
async function sheetPDF(pdf,doc,shared,o){
 const rows=all(doc,'row').map(r=>{
 const cells=[]
 for(const c of all(r,'c')){
 const col=attr(c,'r')?.match(/^[A-Z]+/)?.[0],index=col?[...col].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1:cells.length
 const t=attr(c,'t'),v=first(c,'v')?.textContent||''
 if(index<16384)cells[index]=t==='s'?shared[+v]||'':t==='inlineStr'?first(c,'is')?.textContent||'':v
 }
 return cells
 })
 const cols=rows.reduce((n,r)=>Math.max(n,r.length),1)
 if(cols>120||rows.length>15000||cols*rows.length>400000)fail('Worksheet is too large for the browser converter. Split it into smaller sheets.')
 for(let start=0;start<cols;start+=6){
 let p,y
 for(const row of rows){
 o.check()
 const cells=Array.from({length:Math.min(6,cols-start)},(_,i)=>row[i+start]||'')
 const lines=Math.max(1,...cells.map(s=>Math.ceil(s.length/21)))
 for(let j=0;j<lines;j++){
 if(!p||y<35){p=pdf.addPage([842,595]);y=550}
 cells.forEach((s,i)=>{
 const x=28+131*i
 p.drawRectangle({x,y:y-4,width:131,height:15,borderColor:PDFLib.rgb(.82,.85,.9),borderWidth:.45})
 const t=s.slice(j*21,j*21+21)
 try{p.drawText(t,{x:x+3,y,size:8})}catch{fail('This sheet uses a font this converter cannot render.')}
 })
 y-=15
 }
 }
 }
}
async function slidePDF(pdf,z,doc,path,read,W,H){
 const p=pdf.addPage([W,H]),rel=await read(path.replace('slides/','slides/_rels/')+'.rels')
 let fallback=30
 for(const node of all(doc,'spTree')[0]?.children||[]){
 const tr=first(node,'xfrm'),off=first(tr,'off'),ext=first(tr,'ext')
 const x=off?+attr(off,'x')/12700:34,top=off?+attr(off,'y')/12700:fallback,w=ext?+attr(ext,'cx')/12700:W-70,h=ext?+attr(ext,'cy')/12700:65
 if(node.localName==='pic'){
 const id=attr(first(node,'blip'),'r:embed'),target=attr(all(rel,'Relationship').find(r=>attr(r,'Id')===id),'Target')||''
 const img=z.file('ppt/'+target.replace(/^\.\.\//,''))
 if(img&&/\.(png|jpe?g)$/i.test(target)){const bytes=await boundedEntry(img),im=await (/png$/i.test(target)?pdf.embedPng(bytes):pdf.embedJpg(bytes));p.drawImage(im,{x,y:H-top-h,width:w,height:h})}
 }else if(node.localName==='sp'){
 const rows=all(node,'p').map(s=>all(s,'t').map(t=>t.textContent).join('')).filter(Boolean)
 if(!rows.length)continue
 const c=document.createElement('canvas');c.width=Math.max(1,Math.min(4096,w*2));c.height=Math.max(1,Math.min(4096,h*2))
 const ctx=c.getContext('2d'),size=Math.min(56,c.height/rows.length*.8);ctx.font=size+'px sans-serif'
 rows.forEach((s,i)=>ctx.fillText(s,1,(i+1)*size*1.15,c.width-2))
 p.drawImage(await pdf.embedPng(await (await imageBlob(c,'png')).arrayBuffer()),{x,y:H-top-h,width:w,height:h});fallback+=h+10
 }
 }
}
export async function toPDF(tool,file,o){
 const pdf=await PDFLib.PDFDocument.create()
 if(tool==='txt'||tool==='html'){
 let t=await file.text()
 if(tool==='html'){
 const frag=document.createElement('template');frag.innerHTML=t
 frag.content.querySelectorAll('script,style,head,title,iframe,object,svg,template').forEach(n=>n.remove())
 const rows=[]
 const walk=node=>{if(node.nodeType===3){const text=node.textContent.trim();if(text)rows.push({text});return}if(node.nodeType!==1&&node.nodeType!==11)return
  const tag=node.localName||'';if(/^h[1-6]$/.test(tag))rows.push({text:node.textContent.trim(),heading:+tag[1]})
  else if(tag==='p'||tag==='li'||tag==='pre'||tag==='blockquote')rows.push({text:(tag==='li'?'• ':'')+node.textContent.trim()})
  else if(tag==='tr')rows.push({cells:Array.from(node.children).filter(x=>['th','td'].includes(x.localName)).map(x=>x.textContent.trim())})
  else for(const child of node.childNodes)walk(child)
 }
 walk(frag.content);await textPages(pdf,rows,o);return pdf.save()
 }
 await textPages(pdf,t.split(/\r?\n/),o)
 }else{
 const z=await safeOfficeZip(file)
 const read=async name=>{const entry=z.file(name);if(!entry)return null;const text=new TextDecoder().decode(await boundedEntry(entry,10000000));const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))fail('Office XML is malformed.');return doc}
 if(tool==='word'){
 const doc=await read('word/document.xml'),rel=await read('word/_rels/document.xml.rels')
 const rows=await wordRows(z,doc,rel,o)
 if(!rows.some(r=>r.text||r.cells||r.image))fail('No readable document content found.')
 await textPages(pdf,rows,o)
 }else if(tool==='excel'){
 const shared=all(await read('xl/sharedStrings.xml'),'si').map(n=>n.textContent)
 for(const path of Object.keys(z.files).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})))await sheetPDF(pdf,await read(path),shared,o)
 }else{
 const pres=await read('ppt/presentation.xml'),size=first(pres,'sldSz')
 for(const path of Object.keys(z.files).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))){
 o.check();await slidePDF(pdf,z,await read(path),path,read,+attr(size,'cx')/12700||960,+attr(size,'cy')/12700||540)
 }
 }
 }
 if(!pdf.getPageCount())fail('No pages found.')
 return pdf.save()
}
