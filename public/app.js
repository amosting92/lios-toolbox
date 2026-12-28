import {convert,render,readPDF,saveZip} from './engine.js'
const $=id=>document.getElementById(id)
const groups=['All tools','Convert','Organize','Edit & fill','Sign & protect']
const defs=[
['any','Convert to PDF','Mix documents, images and plain text.',1],
['word','Word to PDF','Reflow DOCX paragraphs into pages.',1],
['excel','Excel to PDF','Print XLSX worksheets as tables.',1],
['slides','PowerPoint to PDF','Rebuild PPTX slides from text and pictures.',1],
['images','Images to PDF','Combine JPG, PNG and WebP images.',1],
['docx','PDF to Word','Export selectable text to editable DOCX.',1],
['xlsx','PDF to Excel','Group text into rows and columns.',1],
['pptx','PDF to PowerPoint','Create one image slide per page.',1],
['jpg','PDF to JPG','Render pages as JPEG images.',1],
['png','PDF to PNG','Export lossless page images.',1],
['html','HTML to PDF','Create a PDF from readable HTML text.',1],
['txt','TXT to PDF','Paginate a plain text file.',1],
['text','Extract text','Save selectable text to a TXT file.',1],
['merge','Merge PDF','Combine files in your chosen order.',2],
['split','Split PDF','Create a PDF per page or page group.',2],
['compress','Compress PDF','Reduce the size of scans and images.',2],
['rotate','Rotate PDF','Turn any selection of pages.',2],
['delete','Delete pages','Remove pages you no longer need.',2],
['extract','Extract pages','Save only the pages you specify.',2],
['organize','Organize PDF','Reorder, repeat or omit pages.',2],
['edit','Edit PDF','Replace simple text or add images and marks.',3],
['fill','Fill & Sign','Fill fields or place a signature image.',3],
['form','Prepare form','Place interactive fields on a page.',3],
['water','Watermark PDF','Stamp pages with a label or image.',3],
['numbers','Page numbers','Number pages with a custom prefix.',3],
['meta','Edit metadata','Change title, author, subject and keywords.',3],
['repair','Repair PDF','Try rebuilding a damaged PDF.',3],
['protect','Protect PDF','Set a password using AES-256.',4],
['unlock','Unlock PDF','Remove protection with a known password.',4],
['cert','Certificates','Digitally sign with a P12 or PFX file.',4]]
const types={word:'.docx',excel:'.xlsx',slides:'.pptx',html:'.html,.htm',txt:'.txt',images:'.jpg,.jpeg,.png,.webp'}
types.any=Object.values(types).join(',')
const defsById=Object.fromEntries(defs.map(d=>[d[0],d]))
const $all=s=>[...document.querySelectorAll(s)]
function make(tag,text,parent,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;if(parent)parent.append(e);return e}
function button(label,parent,fn){const b=make('button',label,parent);b.onclick=fn;return b}
let group=0,id='',mode='',files=[],marks=[],page=1,pages=0,version=0,renderId=0,urls=[],busy=false,pending=null,fields=[],draft=null,drag=null
const multi=['merge','images'], visual=['edit','fill','form'],security=['protect','unlock','cert']
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3200)}
function cards(){
 const c=$('cards');c.replaceChildren()
 const icons=['','M5 8h14l-4-4m4 12H5l4 4','M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5','M4 16 16 4l4 4L8 20H4zM13 7l4 4','M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-6']
 const colors=['',['#e2edff','#225eb3'],['#d6f5ea','#096e5c'],['#f0e7ff','#7943b7'],['#ffebda','#ad501e']]
 defs.filter(d=>(!group||d[3]===group)&&d.join(' ').toLowerCase().includes($('find').value.trim().toLowerCase())).forEach(([key,name,desc,g])=>{
 const b=button('',c,()=>go(key));b.className='card'
 const badge=make('span','',b,'icon');badge.style.cssText='--chip:'+colors[g][0]+';--tone:'+colors[g][1]
 badge.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[g]+'"/></svg>'
 make('b',name,b);make('p',desc,b)
 })
 if(!c.children.length)make('p','No match. Try “pages” or “Word”.',c)
}
groups.forEach((name,i)=>{const b=button(name,$('filters'),()=>{group=i;$all('#filters button').forEach((e,j)=>e.classList.toggle('active',i===j));cards()});b.classList.toggle('active',i===0)})
$('find').oninput=cards;cards()
function dirty(){return !!(files.length||urls.length||marks.length||busy||$all('#options input[type=file]').some(e=>e.files.length))}
function guard(action,label='Discard & leave',title='Leave this workspace?',removeName=''){
 if($('leave').open)return
 if(!dirty())return action()
 pending=action;$('from').textContent=defsById[id][1].toUpperCase();$('leaveTitle').textContent=title
 $('explain').textContent=busy?'Leaving stops this job. Any unfinished results will be lost.':'This clears your files and edits from this tab. Anything you’ve already downloaded stays on your device.'
 if(label==='Continue')$('explain').textContent='The latest PDF result will move to the next operation. Other files and unsaved changes will be cleared.'
 else if(removeName)$('explain').textContent='Only this file will be removed from the list. The other files stay in the workspace.'
 $('filetitle').textContent=removeName||files[0]?.name||'Workspace files'
 $('filedetail').textContent=[files.length+' file'+(files.length===1?'':'s'),marks.length+(marks.length===1?' mark':' marks'),urls.length+(urls.length===1?' result':' results')].join('  ·  ')
 $('discard').textContent=label;$('leave').showModal();$('stay').focus()
}
$('stay').onclick=()=>$('leave').close()
$('discard').onclick=()=>{const action=pending;pending=null;$('leave').close();action?.()}
$('leave').oncancel=()=>{pending=null}
window.onbeforeunload=e=>{if(dirty()){e.preventDefault();e.returnValue=true}}
function cleanup(){
 $("options").inert=false;marks.forEach(m=>{if(m.img)URL.revokeObjectURL(m.img)});version++;renderId++;draft=null;drag=null;urls.forEach(u=>URL.revokeObjectURL(u));urls=[];files=[];marks=[];fields=[];busy=false;page=1;pages=0
 for(const k of ['list','results','options','marks'])$(k).replaceChildren()
 $('tiles')?.remove();$('picker').value='';$('preview').hidden=true;$('page').width=0;$('run').disabled=true;$('msg').textContent=''
}
window.onpagehide=()=>{cleanup();pending=null;$('leave').close()}
window.onpageshow=e=>{if(e.persisted)openTool(id,mode)}
function go(key='',kind=''){guard(()=>{if(key&&!id)history.pushState({workspace:true},'','#workspace');else if(!key)history.replaceState(null,'',location.pathname);openTool(key,kind)})}
window.onpopstate=()=>{if(id&&dirty()){history.pushState({workspace:true},'','#workspace');go()}else openTool('','')}
$('tools').onclick=$('back').onclick=$('home').onclick=()=>go()
$('desk').onclick=()=>go('edit','Desk');$('batch').onclick=()=>go('any','Batch')
$('clear').onclick=()=>guard(()=>openTool(id,mode),'Clear files','Clear this workspace?')
$('theme').onclick=()=>document.documentElement.classList.toggle('dark')
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin);toast('Site link copied')}catch{toast(location.origin)}}
window.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!$('leave').open){e.preventDefault();guard(()=>{openTool('','');$('find').focus()})}}
function field(k,label,v='',kind='text',parent=$('options')){
 const l=make('label',label,parent);const e=make(Array.isArray(v)?'select':'input',undefined,l);e.id='opt-'+k
 if(Array.isArray(v))v.forEach(x=>make('option',x,e));else{e.type=kind;e.value=v;e.autocomplete='off'}
 if(kind==='password')e.autocomplete='new-password'
 return e
}
const get=k=>$('opt-'+k)?.value??''
function openTool(key,kind=''){
 cleanup();id=key;mode=kind;$('catalog').hidden=!!key;$('space').hidden=!key;window.scrollTo(0,0)
 for(const n of ['tools','desk','batch'])$(n).classList.toggle('active',n===(mode.toLowerCase()||'tools'))
 if(!key)return
 const [_,name,desc]=defsById[id]
 $('heading').textContent=mode?mode+' · '+name:name
 $('hint').textContent=desc+' '+(types[id]?(id==='images'?'Use the arrows or drag to change file order.':id==='html'?'Text only. Styles, scripts and embedded media are omitted.':id==='txt'?'Use a UTF-8 text file.':'Basic conversion only. Modern Office formats only. Word imports text, Excel uses saved values, and slides include basic text and pictures. Check the layout.'):id==='compress'?'Image compression flattens pages and removes searchable text and active fields.':id==='repair'?'Recovery is best effort. Keep the original.':id==='edit'?'Overlays do not remove underlying text. Do not use them for redaction.':id==='cert'?'Check the output in a signature validator. No timestamp service is used.':'Changing a PDF can invalidate existing digital signatures.')
 $('picker').accept=types[id]||'.pdf';$('picker').multiple=!visual.includes(id)
 $('run').textContent=id==='cert'?'Sign selected PDFs':multi.includes(id)?'Combine & download':'Process & download'
 if(mode){const choices=defs.filter(d=>mode==='Desk'?!types[d[0]]:!visual.includes(d[0])&&!multi.includes(d[0]));const select=field('tool','Choose operation',choices.map(d=>d[1]));select.value=name;select.onchange=()=>{const next=choices.find(d=>d[1]===select.value)[0];select.value=name;go(next,mode)}}
 if(['rotate','delete','extract','organize','split','jpg','png','water','numbers'].includes(id))field('range',id==='split'?'Groups, e.g. 1-3; 4-5 (blank splits every page)':'Pages in order, e.g. 3, 1-2 (blank = all)').maxLength=2000
 if(id==='rotate')field('degrees','Clockwise rotation',['90','180','270'])
 if(id==='compress')field('quality','Compression',['Balanced','Smallest','High quality','Lossless rewrite'])
 if(['jpg','png'].includes(id))field('dpi','Resolution',['144','96','216'])
 if(id==='images')field('size','Page size',['Fit image','A4','Letter'])
 if(id==='meta')for(const k of ['Title','Author','Subject','Keywords'])field(k,k)
 if(id==='numbers')field('prefix','Prefix','Page ')
 if(id==='water'){field('stamp','Watermark','DRAFT');field('photo','Optional image','','file').accept='image/png,image/jpeg';field('opacity','Opacity (%)','25','number')}
 if(['water','numbers'].includes(id))field('position','Position',id==='water'?['Center','Top','Bottom']:['Bottom','Top','Center'])
 if(visual.includes(id)){
 const items=id==='form'?['Text field','Checkbox','Dropdown']:id==='fill'?['Text','Date','Signature image']:['Text','Highlight','Box','Circle','Line','Whiteout','Image']
 if(id==='edit'){
 const details=make('details','',$('options'));make('summary','Find & replace existing text',details)
 field('findText','Find on all pages','','text',details)
 field('replacement','Replace with','','text',details)
 make('p','For single text runs in standard fonts. Replacement appears in the download. Longer text can overlap.',details,'muted')
 }
 field('mark','Click the page to place',items)
 field('label',id==='form'?'Field name':'Text','')
 if(id==='form')field('choices','Dropdown choices','Yes,No')
 else{field('photo','Image or signature','','file').accept='image/png,image/jpeg';field('color','Ink','#164578','color')}
 field('sizePt','Text size (pt)','14','number');field('width','Width (pt)','125','number');field('height','Height (pt)','32','number')
 make('div','',$('options')).id='fields'
 }
 if(id==='cert'){field('p12','Digital ID (.p12 or .pfx)','','file').accept='.p12,.pfx';field('photo','Optional signature image on first page','','file').accept='image/png,image/jpeg'}
 if(security.includes(id))field('password',id==='protect'?'New password (12+ characters)':id==='cert'?'Digital ID password':'Known PDF password','','password')
 if(id==='protect')field('confirm','Repeat password','','password')
 if(['docx','xlsx','text'].includes(id))make('p','Selectable text only. Verify extracted rows and columns. Scans need OCR.',$('options'),'muted')
}
function list(){
 $('list').replaceChildren();$('list').inert=busy
 files.forEach((f,i)=>{
 const r=make('div','',$('list'),'row');make('span',f.name+' · '+Math.ceil(f.size/1024)+' KB',r)
 if(files.length>1){
 r.draggable=true
 r.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',String(i))}
 r.ondragend=()=>drag=null
 r.ondragover=e=>e.preventDefault()
 r.ondrop=e=>{e.preventDefault();if(drag===null||busy)return;files.splice(i,0,...files.splice(drag,1));drag=null;list()}
 for(const n of [-1,1])button(n<0?'↑':'↓',r,()=>{files.splice(i+n,0,...files.splice(i,1));list()}).disabled=!files[i+n]}
 button('×',r,()=>guard(()=>{if(files.length===1)openTool(id,mode);else{files.splice(i,1);list()}},'Clear file','Remove selected file?')).hidden=files.length>1
 if(files.length>1)button('Remove',r,()=>guard(()=>{files.splice(i,1);list()},'Remove file','Remove this file?',f.name))
 })
 $('run').disabled=!files.length||busy; $('run').textContent=busy?'Processing…':id==='cert'?'Sign selected PDFs':multi.includes(id)?'Combine & download':'Process & download'
}
async function add(arr){
 if(!arr.length||busy)return
 const allow=$('picker').accept.split(',')
 if(arr.some(f=>!allow.some(ext=>f.name.toLowerCase().endsWith(ext))||!f.size))return toast('Choose a supported file: '+allow.join(', '))
 if(visual.includes(id)&&(files.length||arr.length>1))return toast('Clear this workspace before opening another PDF.')
 files.push(...arr);list()
 if(files.length===1&&['organize','delete','extract','rotate'].includes(id))pageTiles(files[0])
 else $('tiles')?.remove()
 if(visual.includes(id)){
 const v=version
 try{
 const pdf=await PDFLib.PDFDocument.load(await files[0].arrayBuffer())
 if(version!==v)return
 pages=pdf.getPageCount()
 if(id==='fill')for(const f of pdf.getForm().getFields()){
 let input
 if(f instanceof PDFLib.PDFTextField)input=field('form'+fields.length,f.getName(),f.getText()||'','text',$('fields'))
 if(f instanceof PDFLib.PDFCheckBox){input=field('form'+fields.length,f.getName(),['Unchecked','Checked'],'text',$('fields'));input.selectedIndex=+f.isChecked()}
 if(input)fields.push({name:f.getName(),input})
 }
 await preview()
 }catch{if(v===version)$('msg').textContent='Cannot preview this PDF. Check for a password.'}
 }
}
$('picker').onchange=e=>{add([...e.target.files]);e.target.value=''}
$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();add([...e.dataTransfer.files])}
let pointWidth=0
async function preview(){
 const n=++renderId;const p=page
 $('preview').hidden=true
 const pdf=await readPDF(await files[0].arrayBuffer())
 try{
 const {canvas,width,rotation}=await render(pdf,p,1.5)
 if(n!==renderId)return
 if(rotation){$('msg').textContent='Use Rotate PDF to set this page to 0° before placing marks.';return}
 pointWidth=width;const c=$('page');c.width=canvas.width;c.height=canvas.height;c.getContext('2d').drawImage(canvas,0,0)
 $('preview').hidden=false;$('counter').textContent=p+' of '+pages;$('prev').disabled=p===1;$('next').disabled=p===pages
 paint()
 }finally{await pdf.destroy()}
}
for(const [k,delta] of [['prev',-1],['next',1]])$(k).onclick=()=>{page+=delta;preview().catch(()=>toast('Page needs zero rotation to place marks.'))}
$('undo').onclick=()=>{const i=marks.findLastIndex(x=>x.page===page);if(i>=0){if(marks[i].img)URL.revokeObjectURL(marks[i].img);marks.splice(i,1)}paint()}
function paint(){
 const box=$('marks');box.replaceChildren();const scale=box.clientWidth/pointWidth
 for(const m of marks.filter(m=>m.page===page)){
 const el=make(m.img?'img':'span',m.img?undefined:m.value,box)
 Object.assign(el.style,{left:m.x*scale+'px',top:m.y*scale+'px',fontSize:m.size*scale+'px',color:m.color,fontFamily:'Arial'})
 if(m.img)el.src=m.img
 if(!['Text','Date'].includes(m.type)){
 el.style.width=m.w*scale+'px';el.style.height=m.h*scale+'px'
 if(m.type==='Whiteout')el.style.background='white'
 else if(m.type==='Highlight')el.style.background='#ffda0066'
 else if(m.type==='Line')el.style.borderTop='2px solid '+m.color
 else if(!m.img){el.style.border='1px solid '+m.color;if(m.type==='Circle')el.style.borderRadius='50%'}
 }
 }
}
window.onresize=()=>{if(!$('preview').hidden)paint()}
$('sheet').onclick=async e=>{
 if(busy)return
 const rect=$('sheet').getBoundingClientRect(),s=pointWidth/rect.width,type=get('mark'),v=version
 const m={type,page,x:(e.clientX-rect.left)*s,y:(e.clientY-rect.top)*s,size:Math.max(5,Math.min(150,+get('sizePt'))),color:get('color')||'#1860bc',w:Math.max(5,+get('width')),h:Math.max(5,+get('height')),value:'',choices:get('choices')}
 if(type==='Text'||id==='form'){m.value=get('label').trim();if(!m.value)return toast('Enter text or a field name first.')}
 if(type==='Date')m.value=new Date().toLocaleDateString('en-PH')
 if(type==='Checkbox')m.w=m.h
 if(type.toLowerCase().includes('image')){
 const f=$('opt-photo').files[0];if(!f)return toast('Choose an image first.')
 m.img=URL.createObjectURL(f);m.file=f
 if(v!==version)return
 }
 marks.push(m);paint()
}
function result(blob,name){
 const url=URL.createObjectURL(blob);urls.push(url)
 const a=make('a','Download '+name,$('results'));a.href=url;a.download=name;a.click()
}
$('run').onclick=async()=>{
 if(!files.length||busy)return
 const v=version,tool=id,queue=[...files],opts=Object.fromEntries($all('#options input,#options select').map(e=>[e.id.slice(4),e.type==='file'?e.files[0]:e.value]))
 opts.marks=marks.slice();opts.fields=fields.map(f=>[f.name,f.input.value]);opts.check=()=>{if(version!==v)throw Error('Cancelled')}
 busy=true;list();$('options').inert=true
 try{
 const output=[],errors=[]
 const jobs=multi.includes(tool)?[queue]:queue.map(f=>[f])
 for(let i=0;i<jobs.length;i++){
 opts.check();$('msg').textContent='Processing '+(i+1)+' of '+jobs.length+'…'
 try{const items=await convert(tool,jobs[i],opts);opts.check();output.push(...items)}
 catch(e){opts.check();errors.push(jobs[i][0].name+' · '+(e.user||'Could not process. Check the file, format or password.'))}
 }
 opts.check()
 if(output.length===1){
 result(output[0].blob,output[0].name)
 if(mode==='Desk'&&output[0].name.endsWith('.pdf')){
 draft=new File([output[0].blob],output[0].name,{type:'application/pdf'})
 $('continue')?.remove()
 const wrap=make('div','',$('results'));wrap.id='continue'
 const choices=defs.filter(d=>!types[d[0]]&&d[0]!=='merge')
 const dest=field('next','Use this result in',choices.map(d=>d[1]),'text',wrap)
 button('Continue with PDF',wrap,()=>{const file=draft,next=choices[dest.selectedIndex][0];guard(()=>{openTool(next,'Desk');add([file])},'Continue','Continue with this result?',file.name)})
 }
 }
 else if(output.length){const zip=await saveZip(output);opts.check();result(zip,'toolbox-'+tool+'.zip')}
 $('msg').textContent=(output.length?output.length+(output.length===1?' file ready. ':' files ready. '):'')+errors.join(' ')
 }finally{if(v===version){busy=false;$('options').inert=false;list()}}
}
openTool('','')



async function pageTiles(file){
 const v=version,k=id
 const panel=make('div','',$('drop').parentElement);panel.id='tiles'
 const range=$('opt-range')
 let doc
 try{
 doc=await readPDF(await file.arrayBuffer())
 if(v!==version||!panel.isConnected)return
 const n=doc.numPages
 make('p',k==='organize'?'Drag pages or use the arrows to reorder.':k==='delete'?'Select pages to remove.':'Select pages or enter a range.',panel,'muted')
 if(n>80){make('p',n+' pages. Use the range box for large documents.',panel);return}
 const grid=make('div','',panel,'tiles')
 let dragging=null;grid.inert=true
 function sync(){
 const tiles=[...grid.children]
 range.value=tiles.filter(b=>k==='organize'||b.classList.contains('selected')).map(b=>b.dataset.page).join(', ')
 }
 function move(el,other){if(!other)return;const order=[...grid.children];if(order.indexOf(el)<order.indexOf(other))other.after(el);else other.before(el);sync()}
 for(let i=1;i<=n;i++){
 if(v!==version||!panel.isConnected)return
 const tile=make('div','',grid,'tile');tile.dataset.page=i
 const thumb=button('',tile,()=>{if(k!=='organize'){tile.classList.toggle('selected');sync()}})
 thumb.setAttribute('aria-label','Page '+i)
 const img=make('div','',thumb);make('b','Page '+i,thumb)
 if(k==='organize'){
 tile.draggable=true;tile.ondragstart=e=>{dragging=tile;e.dataTransfer.setData('text/plain',String(i))};tile.ondragover=e=>e.preventDefault()
 tile.ondrop=e=>{e.preventDefault();if(dragging)move(dragging,tile);dragging=null};tile.ondragend=()=>dragging=null
 button('←',tile,()=>move(tile,tile.previousElementSibling));button('→',tile,()=>move(tile,tile.nextElementSibling))
 }
 const p=await doc.getPage(i),view=p.getViewport({scale:1})
 const {canvas}=await render(doc,i,160/Math.max(view.width,view.height));img.append(canvas)
 
 }
 grid.inert=false;range.oninput=()=>{for(const tile of grid.children)tile.classList.remove('selected')}
 }catch{if(v===version&&panel.isConnected)panel.textContent='Preview unavailable. Check your PDF.'}finally{await doc?.destroy()}
}
