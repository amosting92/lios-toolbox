import {render,imageBlob,output,fail} from './engine.js'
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
 o.check();const {canvas,width,height}=await render(reader,i,1.6),w=Math.min(10*ratio,10*width/height),h=w*height/width
 ppt.addSlide().addImage({data:canvas.toDataURL('image/jpeg',.9),x:(10*ratio-w)/2,y:(10-h)/2,w,h});canvas.width=0
 }
 return output(base+'.pptx',await ppt.write({outputType:'blob'}))
 }
 for(let i=1;i<=reader.numPages;i++){
 o.check();const p=await reader.getPage(i);sheets.push(lines((await p.getTextContent()).items));p.cleanup()
 }
 if(!sheets.some(s=>s.length))fail('No selectable text found. This PDF may require OCR.')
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
 const font=await pdf.embedFont(PDFLib.StandardFonts.Helvetica)
 let p,y
 function start(){p=pdf.addPage([595,842]);y=794}
 start()
 for(const line of rows){
 o.check()
 const text=line.replace(/\t/g,'     ')
 const chunks=text.match(/.{1,88}(?:\s|$)|.{1,88}/gu)||['']
 for(const chunk of chunks){
 if(y<40)start()
 if(chunk){
 try{p.drawText(chunk,{x:36,y,size:Math.min(11,518/font.widthOfTextAtSize(chunk,1)),font})}
 catch{
 const c=document.createElement('canvas');c.width=1200;c.height=36;const ctx=c.getContext('2d');ctx.font='24px sans-serif';ctx.fillText(chunk,0,26,1160)
 p.drawImage(await pdf.embedPng(await (await imageBlob(c,'png')).arrayBuffer()),{x:36,y:y-4,width:525,height:16})
 }
 }
 y-=16
 }
 }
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
 if(img&&/\.(png|jpe?g)$/i.test(target)){const bytes=await img.async('uint8array'),im=await (/png$/i.test(target)?pdf.embedPng(bytes):pdf.embedJpg(bytes));p.drawImage(im,{x,y:H-top-h,width:w,height:h})}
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
 frag.content.querySelectorAll('p,div,h1,h2,h3,h4,li,br,tr,section').forEach(n=>n.after('\n'))
 t=frag.content.textContent.trim()
 }
 await textPages(pdf,t.split(/\r?\n/),o)
 }else{
 const z=await JSZip.loadAsync(file)
 const read=async name=>z.file(name)?new DOMParser().parseFromString(await z.file(name).async('string'),'application/xml'):null
 if(tool==='word'){
 const doc=await read('word/document.xml')
 const rows=all(doc,'p').map(p=>all(p,'t').map(t=>t.textContent).join(''))
 if(!rows.join('').trim())fail('No readable paragraphs found.')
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
