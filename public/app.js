import {convert,render,readPDF,saveZip} from './engine.js'
const $=id=>document.getElementById(id)
const groups=['All tools','Convert','Organize','Edit & fill','Sign & protect']
const defs=[
['any','Convert to PDF','Mix documents, images and plain text.',1],
['word','Word to PDF','Convert DOCX text, tables and embedded images.',1],
['excel','Excel to PDF','Print XLSX worksheets as tables.',1],
['slides','PowerPoint to PDF','Rebuild PPTX slides from text and pictures.',1],
['images','Images to PDF','Combine JPG, PNG and WebP images.',1],
['docx','PDF to Word','Convert digital or scanned pages into editable Word text.',1],
['xlsx','PDF to Excel','Group text into rows and columns.',1],
['pptx','PDF to PowerPoint','Create one image slide per page.',1],
['jpg','PDF to JPG','Render pages as JPEG images.',1],
['png','PDF to PNG','Export lossless page images.',1],
['html','HTML to PDF','Convert headings, lists and simple tables.',1],
['txt','TXT to PDF','Paginate a plain text file.',1],
['text','Extract text','Save selectable text to a TXT file.',1],
['ocr','OCR scanned PDF','Create a searchable PDF or extract English text privately.',1],
['merge','Merge PDF','Combine files in your chosen order.',2],
['split','Split PDF','Create a PDF per page or page group.',2],
['compress','Compress PDF','Reduce the size of scans and images.',2],
['rotate','Rotate PDF','Turn any selection of pages.',2],
['delete','Delete pages','Remove pages you no longer need.',2],
['extract','Extract pages','Save only the pages you specify.',2],
['organize','Organize PDF','Reorder, repeat or omit pages.',2],
['edit','Edit PDF','Replace simple text or add images and marks.',3],
['redact','Redact PDF','Permanently remove selected content by rebuilding pages as images.',3],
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
let group=0,id='',mode='',files=[],marks=[],page=1,pages=0,version=0,renderId=0,urls=[],busy=false,pending=null,fields=[],drag=null
let selectedText=null,selectedExisting=null,existingRuns=[]
let workspaceCurrent=null,workspaceUndo=[],workspaceRedo=[],workspaceDownloadURL=null,workspaceChanged=false,workspaceExportPending=false,workspaceStatus=''
const multi=['merge','images'], visual=['edit','fill','form','redact'],security=['protect','unlock','cert']
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3200)}
function cards(){
 const c=$('cards');c.replaceChildren()
 const icons=['','M5 8h14l-4-4m4 12H5l4 4','M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5','M4 16 16 4l4 4L8 20H4zM13 7l4 4','M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-6']
 const specific={
  any:'M5 8h14l-4-4m4 12H5l4 4',word:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',
  excel:'M3 4h18v16H3zM3 10h18M10 4v16M16 4v16',slides:'M3 4h18v12H3zM12 16v4M8 20h8M7 12l4-3 3 2 3-4',
  images:'M3 5h18v14H3zM6 15l4-4 3 3 3-4 3 5M8 8h.1',docx:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',
  xlsx:'M3 4h18v16H3zM3 10h18M10 4v16M16 4v16',pptx:'M3 4h18v12H3zM12 16v4M8 20h8M7 12l4-3 3 2 3-4',
  jpg:'M3 5h18v14H3zM6 15l4-4 3 3 3-4 3 5',png:'M3 5h18v14H3zM6 15l4-4 3 3 3-4 3 5',
  html:'M8 6l-5 6 5 6M16 6l5 6-5 6M14 4l-4 16',txt:'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',text:'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
  ocr:'M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5M6 12h12M9 8h6M9 16h6',
  merge:'M4 4h7v11H4zM13 9h7v11h-7M8 18h3m-1-2 2 2-2 2',split:'M5 3h14v18H5zM5 12h14M9 8l3-3 3 3M9 16l3 3 3-3',
  compress:'M5 5l5 5m0-5v5H5M19 19l-5-5m0 5v-5h5M5 19l5-5m-5 0h5v5M19 5l-5 5m5 0h-5V5',
  rotate:'M20 11a8 8 0 1 1-3-6M20 3v6h-6',delete:'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6M10 10v7M14 10v7',
  extract:'M4 4h11v16H4zM10 12h10m-4-4 4 4-4 4',organize:'M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z',
  redact:'M3 5h18v14H3zM6 10h12v4H6z',fill:'M3 20h18M5 16l9-11 4 3-9 11-4 1z',form:'M5 3h14v18H5zM8 7h8M8 11h3v3H8zM13 12h3M8 17h8',
  water:'M12 3c-4 6-7 9-7 12a7 7 0 0 0 14 0c0-3-3-6-7-12z',numbers:'M5 9h14M4 15h14M10 4 7 20m10-16-3 16',
  meta:'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5',repair:'M4 20l8-8m1-8a5 5 0 0 0-5 6l3 3a5 5 0 0 0 6-5l-3 3-3-3z',
  protect:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',unlock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 7-2M12 14v3',
  cert:'M6 3h12v15H6zM9 7h6M9 10h6M10 18l-2 4 4-2 4 2-2-4'
 }


 defs.filter(d=>(!group||d[3]===group)&&d.join(' ').toLowerCase().includes($('find').value.trim().toLowerCase())).forEach(([key,name,desc,g])=>{
 const b=button('',c,()=>go(key));b.className='card'
 const badge=make('span','',b,'icon');badge.dataset.group=g
 badge.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(specific[key]||icons[g])+'"/></svg>'
 make('b',name,b);make('p',desc,b)
 })
 $('tool-count').textContent=c.children.length+' tools';if(!c.children.length)make('p','No match. Try “pages” or “Word”.',c)
}
groups.forEach((name,i)=>{const b=button(name,$('filters'),()=>{group=i;$all('#filters button').forEach((e,j)=>{e.classList.toggle('active',i===j);e.setAttribute('aria-pressed',String(i===j))});cards()});b.classList.toggle('active',i===0);b.setAttribute('aria-pressed',String(i===0))})
function setFind(open,focus=true){
 const input=$('find'),toggle=$('find-toggle')
 input.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close find':'Find a tool')
 if(open){if(focus)input.focus()}
 else{input.value='';cards();if(focus)toggle.focus()}
}
$('find-toggle').onclick=()=>setFind($('find').hidden)
$('find').oninput=cards;cards()
// Store only the versioned privacy acknowledgment, never documents or file names.
const welcomeKey='lios-toolbox:welcome:v1'
let welcomeAccepted=false
try{welcomeAccepted=localStorage.getItem(welcomeKey)==='accepted'}catch{}
function showWelcome(){
 $('welcome-agreement').hidden=welcomeAccepted
 $('welcome-close').hidden=!welcomeAccepted
 $('welcome-input').checked=false
 $('welcome-start').disabled=true
 $('welcome').showModal()
 $('welcome-title').focus()
}
const canStart=()=>$('welcome-input').checked
$('welcome-input').onchange=()=>{$('welcome-start').disabled=!canStart()}
function acceptWelcome(){
 if(!canStart())return
 welcomeAccepted=true
 try{localStorage.setItem(welcomeKey,'accepted')}catch{}
 $('welcome').close()
 $('welcome-input').checked=false
 $('find-toggle').focus()
}
$('welcome-start').onclick=acceptWelcome
$('welcome-close').onclick=()=>$('welcome').close()
$('welcome').oncancel=e=>{if(!welcomeAccepted)e.preventDefault()}
$('privacy').onclick=showWelcome
if(!welcomeAccepted)showWelcome()
function dirty(){return !!(workspaceCurrent||files.length||urls.length||marks.length||busy||$all('#options input[type=file]').some(e=>e.files.length))}
function guard(action,label='Discard & leave',title='Leave this workspace?',removeName=''){
 if($('leave').open)return
 if(!dirty())return action()
 pending=action;$('from').textContent=defsById[id][1].toUpperCase();$('leaveTitle').textContent=title
 $('explain').textContent=busy?'Leaving stops this job. Any unfinished results will be lost.':'This clears your files and edits from this tab. Anything you’ve already downloaded stays on your device.'
 if(label==='Keep document')$('explain').textContent='Your current PDF stays in the workspace. Any unapplied settings or undownloaded export will be cleared.'
 else if(removeName)$('explain').textContent='Only this file will be removed from the list. The other files stay in the workspace.'
 $('filetitle').textContent=removeName||files[0]?.name||'Workspace files'
 $('filedetail').textContent=[files.length+' file'+(files.length===1?'':'s'),marks.length+(marks.length===1?' mark':' marks'),urls.length+(urls.length===1?' result':' results')].join('  ·  ')
 $('discard').textContent=label;$('leave').showModal();$('stay').focus()
}
$('stay').onclick=()=>{pending=null;$('leave').close()}
$('discard').onclick=()=>{const action=pending;pending=null;$('leave').close();action?.()}
$('leave').oncancel=()=>{pending=null}
window.onbeforeunload=e=>{if(dirty()){e.preventDefault();e.returnValue=true}}
let jobCancel=null;
function cleanup(){
 if(jobCancel){jobCancel();jobCancel=null;}
 $("options").inert=false;marks.forEach(m=>{if(m.img)URL.revokeObjectURL(m.img)});version++;renderId++;workspaceChanged=false;workspaceExportPending=false;drag=null;urls.forEach(u=>URL.revokeObjectURL(u));urls=[];files=[];marks=[];fields=[];busy=false;page=1;pages=0
 selectedText=null;selectedExisting=null;existingRuns=[];$('edit-toolbar').replaceChildren();$('edit-toolbar').hidden=true;$('edit-toolbar').inert=false;$('marks').inert=false
 for(const k of ['list','results','options','marks'])$(k).replaceChildren()
 $('tiles')?.remove();$('picker').value='';$('preview').hidden=true;$('page').width=0;$('run').disabled=true;$('msg').textContent=''
}
window.onpagehide=()=>{cleanup();resetWorkspace();pending=null;$('leave').close()}
window.onpageshow=e=>{if(e.persisted)openTool(id,mode)}
function showPage(section){
 $('landing').hidden=section!=='home';$('catalog').hidden=section!=='tools';$('about-page').hidden=section!=='about';$('space').hidden=true
 for(const name of ['tools','workspace','about']){$(name).classList.toggle('active',section===name);if(section===name)$(name).setAttribute('aria-current','page');else $(name).removeAttribute('aria-current')}
 window.scrollTo(0,0)
}
function routePage(section,push=true){guard(()=>{openTool('','');if(push){const path=section==='home'?location.pathname:'#'+section;if(location.hash!==(section==='home'?'':'#'+section))history.pushState({section},'',path)}showPage(section)})}
function go(key='',kind=''){if(!key){routePage('tools');return}guard(()=>{if(!id)history.pushState({workspace:true},'','#workspace');openTool(key,kind)})}
window.onpopstate=()=>{
 if(id&&dirty()){history.pushState({workspace:true},'','#workspace');routePage('tools');return}
 if(location.hash==='#workspace'){openTool('organize','Workspace');return}
 openTool('','');showPage(location.hash==='#about'?'about':location.hash==='#tools'?'tools':'home')
}
$('tools').onclick=$('back').onclick=$('home-tools').onclick=$('about-tools').onclick=()=>routePage('tools')
$('home').onclick=()=>routePage('home')
$('about').onclick=$('home-about').onclick=()=>routePage('about')
$('workspace').onclick=$('home-workspace').onclick=()=>mode==='Workspace'?switchWorkspace('organize'):go('organize','Workspace')
$('batch').onclick=()=>go('any','Batch')
$('clear').onclick=()=>mode==='Workspace'?switchWorkspace('organize'):guard(()=>openTool(id,mode),'Clear files','Clear this workspace?')
$('theme').onclick=()=>document.documentElement.classList.toggle('dark')
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin);toast('Site link copied')}catch{toast(location.origin)}}
window.onkeydown=e=>{
 if($('leave').open||$('welcome').open)return
 if(e.key==='Escape'&&!$('catalog').hidden&&!$('find').hidden){e.preventDefault();setFind(false);return}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();guard(()=>{if($('catalog').hidden){openTool('','');history.pushState({section:'tools'},'','#tools');showPage('tools')}setFind(true)})}
}
function field(k,label,v='',kind='text',parent=$('options')){
 const l=make('label',label,parent);const e=make(Array.isArray(v)?'select':'input',undefined,l);e.id='opt-'+k
 if(Array.isArray(v))v.forEach(x=>make('option',x,e));else{e.type=kind;e.value=v;e.autocomplete='off'}
 if(kind==='password')e.autocomplete='new-password'
 return e
}
const get=k=>$('opt-'+k)?.value??''
const workspaceExports=new Set(['split','extract','protect','docx','xlsx','pptx','jpg','png','text'])
function isWorkspaceExport(tool=id){return workspaceExports.has(tool)||tool==='ocr'&&get('ocrOutput')!=='Searchable PDF'}
function runLabel(){return busy?'Processing…':mode==='Workspace'?(isWorkspaceExport()?'Prepare export':'Apply to document'):id==='cert'?'Sign selected PDFs':multi.includes(id)?'Combine & download':'Process & download'}
const workspaceGroups=[
 ['Pages',['organize','rotate','delete','extract','split']],
 ['Edit & annotate',['edit','fill','form','redact','water','numbers','meta']],
 ['Optimize & secure',['compress','repair','protect','unlock','cert','ocr']],
 ['Export',['docx','xlsx','pptx','jpg','png','text']]
]
const workspaceMax=100*1024*1024,workspaceTotal=250*1024*1024
function resetWorkspace(){
 workspaceCurrent=null;workspaceUndo=[];workspaceRedo=[];workspaceStatus=''
 if(workspaceDownloadURL){URL.revokeObjectURL(workspaceDownloadURL);workspaceDownloadURL=null}
}
function trimHistory(){
 while(workspaceUndo.length>8||[workspaceCurrent,...workspaceUndo,...workspaceRedo].filter(Boolean).reduce((s,f)=>s+f.size,0)>workspaceTotal){
  if(workspaceUndo.length)workspaceUndo.shift();else if(workspaceRedo.length)workspaceRedo.shift();else break
 }
}
function commitWorkspace(file){
 if(file.size>workspaceMax)throw Object.assign(Error(),{user:'Result exceeds the 100 MB workspace limit. Download or split smaller documents.'})
 if(workspaceCurrent)workspaceUndo.push(workspaceCurrent)
 workspaceCurrent=file;workspaceRedo=[];trimHistory()
}
function workspaceConfirm(action){
 if(busy)return
 if(workspaceChanged||marks.length||workspaceExportPending)guard(action,'Keep document','Switch workspace tools?')
 else action()
}
function switchWorkspace(tool){if(tool===id)return;workspaceConfirm(()=>openTool(tool,'Workspace'))}
function moveWorkspaceHistory(direction){
 const from=direction==='undo'?workspaceUndo:workspaceRedo,to=direction==='undo'?workspaceRedo:workspaceUndo
 if(!from.length||busy)return
 workspaceConfirm(()=>{to.push(workspaceCurrent);workspaceCurrent=from.pop();trimHistory();workspaceStatus=direction==='undo'?'Previous version restored.':'Operation restored.';openTool('organize','Workspace')})
}
async function quickWorkspacePage(tool,index,rotation=90){
 if(!workspaceCurrent||busy)return
 const v=version,file=workspaceCurrent
 busy=true;list();$('workspace-status').textContent='Updating page '+index+'…'
 try{
  const [out]=await convert(tool,[file],{range:String(index),degrees:rotation,check(){if(v!==version)throw Error('Cancelled')}})
  if(v!==version)return
  commitWorkspace(new File([out.blob],file.name,{type:'application/pdf'}));workspaceStatus='Page '+index+(tool==='delete'?' removed.':' rotated.')+' Undo is available.';openTool('organize','Workspace')
 }catch(e){if(v===version){workspaceStatus=e.user||'Could not update this page.';$('workspace-status').textContent=workspaceStatus}}
 finally{if(v===version){busy=false;list()}}
}
function workspaceUI(){
 const active=mode==='Workspace',has=!!workspaceCurrent
 $('workspace-shell').hidden=!active;$('workspace-empty').hidden=!active||has;$('workspace-toolrail').hidden=!active||!has
 $('operation-layout').hidden=active&&!has;$('drop').hidden=active;$('list').hidden=active;$('clear').hidden=active
 if(workspaceDownloadURL){URL.revokeObjectURL(workspaceDownloadURL);workspaceDownloadURL=null}
 if(!active)return
 $('workspace-status').textContent=workspaceStatus
 $('workspace-filename').textContent=has?workspaceCurrent.name:'No document open'
 $('workspace-details').textContent=has?Math.max(1,Math.ceil(workspaceCurrent.size/1024))+' KB · Private, in this tab':'Files stay on this device'
 $('workspace-pages').disabled=!has||busy;$('workspace-undo').disabled=!workspaceUndo.length||busy;$('workspace-redo').disabled=!workspaceRedo.length||busy
 $('workspace-close').disabled=!has||busy;$('workspace-download').hidden=!has;$('workspace-add').disabled=busy
 if(has){workspaceDownloadURL=URL.createObjectURL(workspaceCurrent);$('workspace-download').href=workspaceDownloadURL;$('workspace-download').download=workspaceCurrent.name}
 const cat=$('workspace-categories');cat.replaceChildren()
 for(const [label,ids] of workspaceGroups){
  const section=make('section','',cat,'workspace-category');make('h3',label,section)
  for(const tool of ids){const b=button('',section,()=>switchWorkspace(tool));b.dataset.workspaceTool=tool;b.setAttribute('aria-pressed',String(id===tool));b.classList.toggle('active',id===tool);make('span',defsById[tool][1],b);if(workspaceExports.has(tool))make('small','Copy',b).setAttribute('aria-label','Separate result');b.disabled=!has||busy}
 }
}
$('workspace-picker').onchange=e=>{const selected=[...e.target.files];e.target.value='';openWorkspaceFiles(selected)}
$('workspace-add').onclick=()=>workspaceConfirm(()=>$('workspace-picker').click())
$('workspace-pages').onclick=()=>switchWorkspace('organize')
$('workspace-undo').onclick=()=>moveWorkspaceHistory('undo')
$('workspace-redo').onclick=()=>moveWorkspaceHistory('redo')
$('workspace-close').onclick=()=>guard(()=>{resetWorkspace();openTool('organize','Workspace')},'Clear document','Close this document?')
$('workspace-download').onclick=e=>{if(busy||!workspaceCurrent)e.preventDefault()}
$('options').addEventListener('input',()=>{if(mode==='Workspace'){workspaceChanged=true;$('run').textContent=runLabel()}})
$('workspace-empty').ondragover=e=>e.preventDefault()
$('workspace-empty').ondrop=e=>{e.preventDefault();openWorkspaceFiles([...e.dataTransfer.files])}
async function openWorkspaceFiles(arr){
 if(mode!=='Workspace'||busy||!arr.length)return
 const allowed=['.pdf',...types.any.split(',')]
 if(arr.length>100||arr.some(f=>!f.size||f.size>workspaceMax||!allowed.some(ext=>f.name.toLowerCase().endsWith(ext)))||arr.reduce((s,f)=>s+f.size,workspaceCurrent?.size||0)>workspaceTotal){toast('Choose supported files: 100 files, 100 MB each, 250 MB total.');return}
 const v=version,working=workspaceCurrent,opts={size:'Fit image',check(){if(v!==version)throw Error('Cancelled')},progress(t){if(v===version)$('workspace-status').textContent=t}}
 busy=true;$('workspace-picker').disabled=true;workspaceUI();$('workspace-status').textContent='Preparing '+arr.length+' file(s)…'
 try{
  const pdfs=[]
  if(working)pdfs.push(working)
  for(const f of arr){
   opts.check()
   if(f.name.toLowerCase().endsWith('.pdf'))pdfs.push(f)
   else{const [out]=await convert('any',[f],opts);pdfs.push(new File([out.blob],out.name,{type:'application/pdf'}))}
  }
  opts.check()
  let ready=pdfs[0]
  if(pdfs.length>1){let count=0;for(const f of pdfs){opts.check();count+=(await PDFLib.PDFDocument.load(await f.arrayBuffer())).getPageCount();if(count>2000)throw Object.assign(Error(),{user:'The combined file exceeds the 2,000-page limit.'})}
   const [out]=await convert('merge',pdfs,opts);ready=new File([out.blob],working?.name||out.name,{type:'application/pdf'})
  }
  opts.check();commitWorkspace(ready);workspaceStatus=working?'Files added to your current PDF.':'Document opened on your device.';openTool('organize','Workspace')
 }catch(e){if(v===version){workspaceStatus=e.user||'Could not open or combine these files. Check the format or password.';$('workspace-status').textContent=workspaceStatus}}
 finally{if(v===version){busy=false;workspaceUI();list()}$('workspace-picker').disabled=false}
}

function openTool(key,kind=''){
 cleanup();if(kind!=='Workspace')resetWorkspace();id=key;mode=kind;$('landing').hidden=true;$('about-page').hidden=true;$('catalog').hidden=!!key;$('space').hidden=!key;window.scrollTo(0,0)
 for(const n of ['tools','workspace','about']){const active=n===(mode==='Workspace'?'workspace':'tools');$(n).classList.toggle('active',active);if(active)$(n).setAttribute('aria-current','page');else $(n).removeAttribute('aria-current')}
 $('space').classList.toggle('workspace-mode',mode==='Workspace');$('workspace-note').textContent=mode==='Workspace'?'Results are held in this tab only. Download a copy before leaving.':'Save your downloads before leaving. Changes stay in this tool only.'
 if(!key){workspaceUI();return}
 const [_,name,desc]=defsById[id]
 $('heading').textContent=mode==='Workspace'?(workspaceCurrent?'Workspace · '+name:'Workspace'):mode?mode+' · '+name:name
 $('hint').textContent=desc+' '+(types[id]?(id==='images'?'Use the arrows or drag to change file order.':id==='html'?'Headings, paragraphs, lists and simple tables are supported. No scripts, CSS or external media.':id==='txt'?'Use a UTF-8 text file.':'Modern Office formats. Word supports headings, tables and embedded pictures; Excel uses saved values; slides include basic text and pictures. Review the layout.'):id==='compress'?'Image compression flattens pages and removes searchable text and active fields.':id==='repair'?'Recovery is best effort. Keep the original.':id==='edit'?'Overlays do not remove underlying text. Use Redact PDF for permanent removal.':id==='redact'?'This creates a new raster PDF with selected regions blacked out. All searchable text, links, forms and signatures are removed. Keep the original.':id==='ocr'?'English OCR runs locally. Accuracy depends on scan quality; verify the TXT result.':id==='cert'?'Check the output in a signature validator. No timestamp service is used.':'Changing a PDF can invalidate existing digital signatures.')
 $('picker').accept=types[id]||'.pdf';$('picker').multiple=!visual.includes(id)
 $('run').textContent=runLabel()
 if(mode==='Batch'){const choices=defs.filter(d=>!visual.includes(d[0])&&!multi.includes(d[0]));const select=field('tool','Choose operation',choices.map(d=>d[1]));select.value=name;select.onchange=()=>{const next=choices.find(d=>d[1]===select.value)[0];select.value=name;go(next,mode)}}
 if(['rotate','delete','extract','organize','split','jpg','png','water','numbers','ocr'].includes(id))field('range',id==='split'?'Groups, e.g. 1-3; 4-5 (blank splits every page)':'Pages in order, e.g. 3, 1-2 (blank = all)').maxLength=2000
 if(id==='rotate')field('degrees','Clockwise rotation',['90','180','270'])
 if(id==='ocr'){field('ocrOutput','Output format',['Text file','Searchable PDF']);make('p','Searchable PDF rebuilds pages as images with an invisible recognized text layer. Forms, links, and signatures are not preserved.',$('options'),'muted')}
 if(id==='pptx')field('pptxMode','Slide output',['Page images (fidelity)','Editable text (approximate)'])
 if(id==='compress')field('quality','Compression',['Balanced','Smallest','High quality','Lossless rewrite'])
 if(['jpg','png'].includes(id))field('dpi','Resolution',['144','96','216'])
 if(id==='images')field('size','Page size',['Fit image','A4','Letter'])
 if(id==='meta')for(const k of ['Title','Author','Subject','Keywords'])field(k,k)
 if(id==='numbers')field('prefix','Prefix','Page ')
 if(id==='water'){field('stamp','Watermark','DRAFT');field('photo','Optional image','','file').accept='image/png,image/jpeg';field('opacity','Opacity (%)','25','number')}
 if(['water','numbers'].includes(id))field('position','Position',id==='water'?['Center','Top','Bottom']:['Bottom','Top','Center'])
 if(id==='redact'){
 field('mark','Redaction tool',['Redact']);field('width','Width (pt)','125','number');field('height','Height (pt)','32','number');make('p','Click a region to place a black redaction box. Adjust width and height before placing. The entire PDF is flattened.',$('options'),'warning-note')
 }else if(visual.includes(id)){
 const items=id==='form'?['Text field','Checkbox','Dropdown']:id==='fill'?['Text','Date','Signature image']:['Text','Edit text','Highlight','Box','Circle','Line','Whiteout','Image']
 if(id==='edit'){
 const details=make('details','',$('options'));make('summary','Find & replace existing text',details)
 field('findText','Find on all pages','','text',details)
 field('replacement','Replace with','','text',details)
 make('p','For single text runs in standard fonts. Replacement appears in the processed result. Longer text can overlap.',details,'muted')
 }
 const controls=id==='edit'?$('edit-toolbar'):$('options')
 if(id==='edit'){controls.hidden=false;controls.className='edit-toolbar';make('span','On-page editor',controls,'editor-kicker');make('div',undefined,controls,'editor-mode-buttons').id='editor-mode-buttons'}
 const markTool=field('mark',id==='edit'?'Tool':'Click the page to place',items,'text',controls)
 if(id==='edit'){
   markTool.options[0].textContent='Add text';markTool.options[0].value='Text'
   markTool.onchange=()=>{selectedText=null;selectedExisting=null;if(!$('preview').hidden)paint();updateEditorControls()}
   for(const [value,label] of [['Edit text','Edit Text'],['Text','Add Text']]){
    const b=button(label,$('editor-mode-buttons'),()=>{markTool.value=value;markTool.onchange()});b.id=value==='Text'?'editor-add-text':'editor-edit-text';b.setAttribute('aria-pressed','false')
   }
 }else field('label',id==='form'?'Field name':'Text','')
 if(id==='form')field('choices','Dropdown choices','Yes,No')
 else{field('photo','Image or signature','','file',controls).accept='image/png,image/jpeg';field('color','Color',id==='edit'?'#18243a':'#164578','color',controls)}
 if(id==='edit')field('font','Font',['Sans serif','Serif','Monospace'],'text',controls)
 const size=field('sizePt','Size (pt)','14','number',controls);size.min=5;size.max=150
 field('width','Width (pt)','125','number',controls);field('height','Height (pt)','32','number',controls)
 if(id==='edit'){
   const styles=make('div',undefined,controls,'editor-styles')
   for(const [key,label] of [['bold','B'],['italic','I']]){const b=button(label,styles,()=>{if(busy)return;const next=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',next);if(selectedText){selectedText[key]=next;paint()}});b.id='style-'+key;b.title=key==='bold'?'Bold':'Italic';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed','false')}
   $('opt-font').onchange=$('opt-color').oninput=$('opt-sizePt').oninput=()=>{
     if(!selectedText||busy)return
     selectedText.font=get('font');selectedText.color=get('color')
     const size=+get('sizePt');if(Number.isFinite(size)&&size>=5&&size<=150)selectedText.size=size
     paint()
   }
   make('p','',controls,'editor-tip').id='edit-tip'
   updateEditorControls()
 }
 make('div','',$('options')).id='fields'
 }
 if(id==='cert'){field('p12','Digital ID (.p12 or .pfx)','','file').accept='.p12,.pfx';field('photo','Optional signature image on first page','','file').accept='image/png,image/jpeg'}
 if(security.includes(id))field('password',id==='protect'?'New password (12+ characters)':id==='cert'?'Digital ID password':'Known PDF password','','password')
 if(id==='protect')field('confirm','Repeat password','','password')
 if(id==='docx'){field('wordOCR','Text recognition',['Auto (recommended)','OCR every page','Selectable text only']);make('p','Auto extracts existing text, then uses local English OCR on scanned pages. Use OCR every page if a scan has only a small selectable text layer. Review recognition, tables and formatting before sharing.',$('options'),'muted')}
 if(['xlsx','text'].includes(id))make('p','Selectable text only. Verify extracted rows and columns. Scans need OCR.',$('options'),'muted')
 workspaceUI(); if(mode==='Workspace'&&workspaceCurrent)add([workspaceCurrent]);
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
 $('run').disabled=!files.length||busy; $('run').textContent=runLabel();if(mode==='Workspace'){const tiles=$('tiles');if(tiles)tiles.inert=busy;for(const b of $all('#workspace-toolrail button'))b.disabled=busy;$('workspace-undo').disabled=busy||!workspaceUndo.length;$('workspace-redo').disabled=busy||!workspaceRedo.length;$('workspace-pages').disabled=busy||!workspaceCurrent;$('workspace-close').disabled=busy||!workspaceCurrent}
}
async function add(arr){
 if(!arr.length||busy)return
 const allow=$('picker').accept.split(',')
 if(arr.some(f=>!allow.some(ext=>f.name.toLowerCase().endsWith(ext))||!f.size))return toast('Choose a supported file: '+allow.join(', '))
 if(files.length+arr.length>100||[...files,...arr].reduce((sum,f)=>sum+f.size,0)>250*1024*1024||arr.some(f=>f.size>100*1024*1024))return toast('Limit: 100 files, 100 MB each, 250 MB total. Split larger jobs.');
 if(visual.includes(id)&&(files.length||arr.length>1))return toast('Clear this workspace before opening another PDF.')
 files.push(...arr);list()
 if(files.length===1&&(['organize','delete','extract','rotate'].includes(id)||mode==='Workspace'&&!visual.includes(id)))pageTiles(files[0])
 else $('tiles')?.remove()
 if(visual.includes(id)){
 const v=version
 try{
 const pdf=await PDFLib.PDFDocument.load(await files[0].arrayBuffer())
 if(version!==v)return
 pages=pdf.getPageCount();if(mode==='Workspace'&&workspaceCurrent)$('workspace-details').textContent=pages+' page'+(pages===1?'':'s')+' · '+Math.max(1,Math.ceil(workspaceCurrent.size/1024))+' KB · Private, in this tab'
 if(id==='fill')for(const f of pdf.getForm().getFields()){
 let input
 if(f instanceof PDFLib.PDFTextField)input=field('form'+fields.length,f.getName(),f.getText()||'','text',$('fields'))
 if(f instanceof PDFLib.PDFCheckBox){input=field('form'+fields.length,f.getName(),['Unchecked','Checked'],'text',$('fields'));input.selectedIndex=+f.isChecked()}
 if(f instanceof PDFLib.PDFDropdown||f instanceof PDFLib.PDFRadioGroup){input=field('form'+fields.length,f.getName(),f.getOptions(),'text',$('fields'));const selected=f.getSelected();input.value=(Array.isArray(selected)?selected[0]:selected)||f.getOptions()[0]}
 if(input)fields.push({name:f.getName(),input})
 }
 await preview()
 }catch{if(v===version)$('msg').textContent='Cannot preview this PDF. Check for a password.'}
 }
}
$('picker').onchange=e=>{add([...e.target.files]);e.target.value=''}
$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();add([...e.dataTransfer.files])}
let pointWidth=0,pointHeight=0
async function preview(){
 const n=++renderId;const p=page
 $('preview').hidden=true
 const data=await files[0].arrayBuffer(),pdf=await readPDF(id==='edit'?data.slice(0):data)
 try{
 let runs=[]
 if(id==='edit')try{
  const source=await PDFLib.PDFDocument.load(data),{simpleTextCounts}=await import('./replace.js'),counts=simpleTextCounts(source,p)
  const original=await pdf.getPage(p),vp=original.getViewport({scale:1}),tc=await original.getTextContent()
  const shown=new Map();for(const item of tc.items)if(item.str)shown.set(item.str,(shown.get(item.str)||0)+1)
  for(const item of tc.items){
   if(!item.str||counts.get(item.str)!==1||shown.get(item.str)!==1||item.dir==='ttb'||!item.transform)continue
   const [a,b,c,d,e,f]=item.transform,[u,v,w,z,x,y]=vp.transform
   const t=[u*a+w*b,v*a+z*b,u*c+w*d,v*c+z*d,u*e+w*f+x,v*e+z*f+y]
   const angle=Math.atan2(t[1],t[0]),size=Math.hypot(t[2],t[3]),style=tc.styles[item.fontName]||{},ascent=style.ascent??(style.descent?1+style.descent:.8),h=size*1.2
   if(!size||!Number.isFinite(item.width)||item.width<=0)continue
   runs.push({original:item.str,x:t[4]+Math.sin(angle)*size*ascent,y:t[5]-Math.cos(angle)*size*ascent,w:item.width,h,size,angle,font:style.fontFamily||'Arial'})
  }
 }catch{runs=[]}
 const {canvas,width,height}=await render(pdf,p,1.5)
 if(n!==renderId)return
 existingRuns=runs;pointWidth=width;pointHeight=height;const c=$('page');c.width=canvas.width;c.height=canvas.height;c.getContext('2d').drawImage(canvas,0,0)
 $('preview').hidden=false;$('counter').textContent=p+' of '+pages;$('prev').disabled=p===1;$('next').disabled=p===pages
 paint();if(id==='edit')updateEditorControls()
 }finally{await pdf.destroy()}
}
for(const [k,delta] of [['prev',-1],['next',1]])$(k).onclick=()=>{selectedText=null;selectedExisting=null;page+=delta;preview().catch(()=>toast('Unable to preview this page.'))}
$('undo').onclick=()=>{const i=marks.findLastIndex(x=>x.page===page);if(i>=0){if(marks[i].img)URL.revokeObjectURL(marks[i].img);if(selectedText===marks[i])selectedText=null;selectedExisting=null;marks.splice(i,1)}paint()}
const editorFonts={'Sans serif':'Arial, sans-serif',Serif:'Times New Roman, serif',Monospace:'Courier New, monospace'}
function updateEditorControls(){
 if(id!=='edit'||!$('opt-mark'))return
 const type=get('mark'),textMode=type==='Text',existing=type==='Edit text'
 for(const key of ['font','sizePt','color','width','height','photo']){
   const el=$('opt-'+key);el.parentElement.hidden=existing||(key==='photo'?!type.includes('Image'):['font','sizePt'].includes(key)?!textMode:['width','height'].includes(key)?textMode:false)
 }
 $('editor-add-text').setAttribute('aria-pressed',String(textMode));$('editor-edit-text').setAttribute('aria-pressed',String(existing))
 $('style-bold').parentElement.hidden=!textMode
 $('edit-tip').textContent=existing?(!$('preview').hidden&&!existingRuns.length?'No directly editable text on this page. Scans, repeated text and unsupported fonts need another approach.':'Click highlighted existing text to replace it in place. Original font and position are retained on Apply. Simple unique text runs only; longer text can overlap.'):textMode?'Click the page and type. Select text to change style; drag its move handle to reposition.':'Click the page to place the selected mark.'
}
function selectTextMark(m){
 selectedExisting=null;selectedText=m;$('opt-mark').value='Text';$('opt-font').value=m.font||'Sans serif';$('opt-sizePt').value=m.size;$('opt-color').value=m.color
 for(const key of ['bold','italic'])$('style-'+key).setAttribute('aria-pressed',String(!!m[key]))
 for(const n of $all('#marks .inline-text'))n.classList.toggle('selected',n.mark===m)
 updateEditorControls()
}
function textOverlay(m,box,scale){
 const el=make('div',undefined,box,'inline-text');el.mark=m;el.classList.toggle('selected',m===selectedText)
 const input=make('input',undefined,el,'inline-value');input.type='text';input.value=m.value;input.placeholder='Type here';input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label','Text on page');input.maxLength=2000
 Object.assign(input.style,{fontSize:m.size*scale+'px',color:m.color,fontFamily:editorFonts[m.font]||editorFonts['Sans serif'],fontWeight:m.bold?'700':'400',fontStyle:m.italic?'italic':'normal'})
 function position(){
   el.style.left=m.x*scale+'px';el.style.top=m.y*scale+'px'
   const ctx=$('page').getContext('2d');ctx.save();ctx.font=(m.italic?'italic ':'')+(m.bold?'700 ':'400 ')+m.size*scale+'px '+(editorFonts[m.font]||editorFonts['Sans serif']);const width=ctx.measureText(m.value||'Type here').width;ctx.restore()
   input.style.width=Math.max(20,Math.min(Math.max(20,(pointWidth-m.x)*scale),width+8))+'px';input.style.height=Math.max(12,m.size*scale*1.2)+'px'
   el.classList.toggle('handle-below',m.y*scale<30)
 }
 el.onclick=e=>e.stopPropagation();input.onfocus=()=>selectTextMark(m);input.oninput=()=>{m.value=input.value;position()}
 input.onkeydown=e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();input.blur()}}
 const actions=make('div',undefined,el,'inline-actions')
 const move=button('↔ Move',actions,e=>e.stopPropagation());move.className='inline-move';move.setAttribute('aria-label','Move text')
 move.onpointerdown=e=>{if(busy||e.button!==0)return;e.preventDefault();e.stopPropagation();selectTextMark(m);move.setPointerCapture(e.pointerId);const x=e.clientX,y=e.clientY,ox=m.x,oy=m.y
   move.onpointermove=ev=>{m.x=Math.max(0,Math.min(pointWidth-Math.min(pointWidth,input.offsetWidth/scale),ox+(ev.clientX-x)/scale));m.y=Math.max(0,Math.min(Math.max(0,pointHeight-m.size*1.2),oy+(ev.clientY-y)/scale));position()}
   move.onlostpointercapture=()=>{move.onpointermove=null}
 }
 move.onkeydown=e=>{if(busy||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();selectTextMark(m);const d=e.shiftKey?10:1;m.x=Math.max(0,Math.min(pointWidth-Math.min(pointWidth,input.offsetWidth/scale),m.x+(e.key==='ArrowRight'?d:e.key==='ArrowLeft'?-d:0)));m.y=Math.max(0,Math.min(Math.max(0,pointHeight-m.size*1.2),m.y+(e.key==='ArrowDown'?d:e.key==='ArrowUp'?-d:0)));position()}
 const remove=button('×',actions,e=>{e.stopPropagation();if(busy)return;marks.splice(marks.indexOf(m),1);if(selectedText===m)selectedText=null;paint()});remove.setAttribute('aria-label','Remove text')
 position();return input
}
function existingOverlay(run,box,scale){
 const original=run.original,edit=marks.find(m=>m.page===page&&m.type==='Edit existing text'&&m.original===original),active=get('mark')==='Edit text',selected=selectedExisting===original
 if(!active&&!edit)return
 const el=make('div',undefined,box,'existing-run'+(edit?' changed':'')+(selected?' selected':''))
 Object.assign(el.style,{left:run.x*scale+'px',top:run.y*scale+'px',width:Math.max(14,run.w*scale)+'px',height:Math.max(12,run.h*scale)+'px',transform:'rotate('+run.angle+'rad)',fontSize:Math.max(8,run.size*scale)+'px',fontFamily:run.font})
 el.onclick=e=>e.stopPropagation()
 if(selected&&active){
  const input=make('input',undefined,el,'existing-value');input.type='text';input.spellcheck=false;input.autocomplete='off';input.maxLength=2000;input.setAttribute('aria-label','Edit existing text');input.value=edit?.value??original
  const sync=()=>{
    const value=input.value
    let m=marks.find(m=>m.page===page&&m.type==='Edit existing text'&&m.original===original)
    if(value===original){if(m)marks.splice(marks.indexOf(m),1)}else if(m)m.value=value;else marks.push({type:'Edit existing text',page,original,value})
    const ctx=$('page').getContext('2d');ctx.save();ctx.font=run.size*scale+'px '+run.font;const width=ctx.measureText(value||' ').width;ctx.restore();input.style.width=Math.max(22,run.w*scale+4,width+8)+'px'
  }
  sync();input.oninput=sync;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();selectedExisting=null;paint()}else if(e.key==='Escape'){e.preventDefault();selectedExisting=null;paint()}}
  return input
 }
 if(active){
  const hit=button(edit?.value??'',el,e=>{e.stopPropagation();if(busy)return;selectedExisting=original;selectedText=null;paint();const input=$('marks').querySelector('.existing-value');input?.focus();input?.select()});hit.className='existing-hit';if(edit)hit.style.minWidth='max-content';hit.setAttribute('aria-label','Edit existing: '+original);hit.title='Edit existing text: '+original
 }else make('span',edit.value,el,'existing-pending')
}
function paint(){
 const box=$('marks');box.replaceChildren();if(!pointWidth||!box.clientWidth)return;const scale=box.clientWidth/pointWidth
 if(id==='edit')for(const run of existingRuns)existingOverlay(run,box,scale)
 for(const m of marks.filter(m=>m.page===page)){
 if(m.type==='Edit existing text')continue
 if(id==='edit'&&m.type==='Text'){textOverlay(m,box,scale);continue}
 const el=make(m.img?'img':'span',m.img?undefined:m.value,box)
 Object.assign(el.style,{left:m.x*scale+'px',top:m.y*scale+'px',fontSize:m.size*scale+'px',color:m.color,fontFamily:'Arial'})
 if(m.img)el.src=m.img
 if(!['Text','Date'].includes(m.type)){
 el.style.width=m.w*scale+'px';el.style.height=m.h*scale+'px'
 if(m.type==='Redact')el.style.background='black'
 else if(m.type==='Whiteout')el.style.background='white'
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
 if(id==='edit'&&type==='Edit text'){selectedExisting=null;paint();return toast('Select a highlighted text run to edit it.')}
 const m={type,page,x:(e.clientX-rect.left)*s,y:(e.clientY-rect.top)*s,size:Math.max(5,Math.min(150,+get('sizePt'))),color:get('color')||'#1860bc',w:Math.max(5,+get('width')),h:Math.max(5,+get('height')),value:'',choices:get('choices')}
 if(type==='Text'&&id==='edit'){m.font=get('font');m.bold=$('style-bold').getAttribute('aria-pressed')==='true';m.italic=$('style-italic').getAttribute('aria-pressed')==='true';selectedText=m}
 else if(type==='Text'||id==='form'){m.value=get('label').trim();if(!m.value)return toast('Enter text or a field name first.')}
 else if(id==='edit')selectedText=null
 if(type==='Date')m.value=new Date().toLocaleDateString('en-PH')
 if(type==='Checkbox')m.w=m.h
 if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||!Number.isFinite(m.w)||!Number.isFinite(m.h)||!Number.isFinite(m.size))return toast('Enter valid mark dimensions.');
 m.x=Math.max(0,Math.min(pointWidth-1,m.x));m.y=Math.max(0,Math.min(pointHeight-1,m.y));m.w=Math.min(m.w,pointWidth-m.x);m.h=Math.min(m.h,pointHeight-m.y)
 if(type.toLowerCase().includes('image')){
 const f=$('opt-photo').files[0];if(!f)return toast('Choose an image first.')
 m.img=URL.createObjectURL(f);m.file=f
 if(v!==version)return
 }
 marks.push(m);paint();if(id==='edit'&&m.type==='Text'){const el=$all('#marks .inline-text').find(n=>n.mark===m);el?.querySelector('input').focus()}
}
function result(blob,name){
 if(mode==='Workspace'){urls.forEach(u=>URL.revokeObjectURL(u));urls=[];$('results').replaceChildren();make('p','Separate export ready',$('results'),'workspace-result-label');workspaceExportPending=true}
 const url=URL.createObjectURL(blob);urls.push(url)
 const a=make('a','Download '+name,$('results'));a.href=url;a.download=name;if(mode!=='Workspace')a.click();else a.onclick=()=>{workspaceExportPending=false}
}
$('run').onclick=async()=>{
 if(!files.length||busy)return
 const v=version,tool=id,queue=[...files],opts=Object.fromEntries($all('#options input,#options select').map(e=>[e.id.slice(4),e.type==='file'?e.files[0]:e.value]))
 opts.marks=marks.filter(m=>!(tool==='edit'&&m.type==='Text'&&!m.value.trim()));opts.fields=fields.map(f=>[f.name,f.input.value]);opts.check=()=>{if(version!==v)throw Error('Cancelled')};opts.progress=t=>{if(version===v)$('msg').textContent=t};opts.registerCancel=fn=>{if(version===v)jobCancel=fn;else fn()}
 busy=true;list();$('options').inert=true;$('edit-toolbar').inert=true;$('marks').inert=true
 try{
 const output=[],errors=[]
 const jobs=multi.includes(tool)?[queue]:queue.map(f=>[f])
 for(let i=0;i<jobs.length;i++){
 opts.check();$('msg').textContent='Processing '+(i+1)+' of '+jobs.length+'…'
 try{const items=await convert(tool,jobs[i],opts);opts.check();output.push(...items)}
 catch(e){opts.check();errors.push(jobs[i][0].name+' · '+(e.user||'Could not process. Check the file, format or password.'))}
 }
 opts.check()
 if(mode==='Workspace'&&output.length===1&&!isWorkspaceExport(tool)&&output[0].name.endsWith('.pdf')){
  try{const file=new File([output[0].blob],workspaceCurrent?.name||output[0].name,{type:'application/pdf'});commitWorkspace(file);workspaceStatus=defsById[tool][1]+' applied. You can undo it or choose another tool.';openTool('organize','Workspace');return}
  catch(e){$('msg').textContent=e.user||'Could not update the workspace.';return}
 }
 if(output.length===1)result(output[0].blob,output[0].name)
 else if(output.length){const zip=await saveZip(output);opts.check();result(zip,'toolbox-'+tool+'.zip')}
 $('msg').textContent=(output.length?output.length+(output.length===1?' file ready. ':' files ready. '):'')+errors.join(' ')
 }finally{if(v===version){jobCancel=null;busy=false;$('options').inert=false;$('edit-toolbar').inert=false;$('marks').inert=false;list()}}
}
if(location.hash==='#workspace')openTool('organize','Workspace');else{openTool('','');showPage(location.hash==='#about'?'about':location.hash==='#tools'?'tools':'home')}

async function pageTiles(file){
 const v=version,k=id
 const panel=make('div','',$('drop').parentElement);panel.id='tiles'
 const range=$('opt-range'),readOnly=mode==='Workspace'&&!range
 let doc
 try{
 doc=await readPDF(await file.arrayBuffer())
 if(v!==version||!panel.isConnected)return
 const n=doc.numPages
 if(mode==='Workspace'&&workspaceCurrent)$('workspace-details').textContent=n+' page'+(n===1?'':'s')+' · '+Math.max(1,Math.ceil(workspaceCurrent.size/1024))+' KB · Private, in this tab'
 make('p',readOnly?'Document preview':k==='organize'?'Drag pages or use the arrows to reorder.':k==='delete'?'Select pages to remove.':'Select pages or enter a range.',panel,'muted')
 if(n>80){make('p',n+' pages. '+(readOnly?'Thumbnails are limited to smaller documents.':'Use the range box for large documents.'),panel);return}
 const controls=make('div','',panel,'tiles-controls');const grid=make('div','',panel,'tiles')
 if(readOnly)controls.hidden=true
 else if(k!=='organize'){button('Select all',controls,()=>{for(const tile of grid.children)tile.classList.add('selected');sync()});button('Clear selection',controls,()=>{for(const tile of grid.children)tile.classList.remove('selected');sync()})}
 else make('span','You can also type repeated or omitted page numbers in the range box.',controls,'muted')
 let dragging=null;grid.inert=true
 function sync(){
 if(mode==='Workspace')workspaceChanged=true
 const tiles=[...grid.children]
 range.value=tiles.filter(b=>k==='organize'||b.classList.contains('selected')).map(b=>b.dataset.page).join(', ')
 }
 function move(el,other){if(!other)return;const order=[...grid.children];if(order.indexOf(el)<order.indexOf(other))other.after(el);else other.before(el);sync()}
 for(let i=1;i<=n;i++){
 if(v!==version||!panel.isConnected)return
 const tile=make('div','',grid,'tile');tile.dataset.page=i
 const thumb=readOnly?make('div','',tile,'readonly-thumb'):button('',tile,()=>{if(k!=='organize'){tile.classList.toggle('selected');sync()}})
 thumb.setAttribute('aria-label','Page '+i)
 const img=make('div','',thumb);make('b','Page '+i,thumb)
 if(k==='organize'){
 tile.draggable=true;tile.ondragstart=e=>{dragging=tile;e.dataTransfer.setData('text/plain',String(i))};tile.ondragover=e=>e.preventDefault()
 tile.ondrop=e=>{e.preventDefault();if(dragging)move(dragging,tile);dragging=null};tile.ondragend=()=>dragging=null
 button('←',tile,()=>move(tile,tile.previousElementSibling));button('→',tile,()=>move(tile,tile.nextElementSibling))
 if(mode==='Workspace'){
 const actions=make('div','',tile,'page-quick-actions')
 for(const [label,key,angle,description] of [['↶','rotate',270,'Rotate left'],['↷','rotate',90,'Rotate right'],['×','delete',0,'Remove']]){
  const b=button(label,actions,()=>workspaceConfirm(()=>quickWorkspacePage(key,i,angle)));b.title=description+' page '+i;b.setAttribute('aria-label',description+' page '+i);if(key==='delete'&&n===1)b.disabled=true
 }
 }
 }
 const p=await doc.getPage(i),view=p.getViewport({scale:1})
 const {canvas}=await render(doc,i,160/Math.max(view.width,view.height));img.append(canvas)

 }
 grid.inert=false;if(k==='organize'){const wasChanged=workspaceChanged;sync();workspaceChanged=wasChanged}if(range)range.oninput=()=>{for(const tile of grid.children)tile.classList.remove('selected')}
 }catch{if(v===version&&panel.isConnected)panel.textContent='Preview unavailable. Check your PDF.'}finally{await doc?.destroy()}
}
