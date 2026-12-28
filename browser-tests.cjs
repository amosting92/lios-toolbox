const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{execFileSync}=require('node:child_process');
const {PDFDocument,StandardFonts,degrees}=require('./node_modules/pdf-lib'),JSZip=require('jszip');
const exe=process.env.CHROMIUM_PATH||chromium.executablePath(),qa=fs.mkdtempSync(path.join(os.tmpdir(),'toolbox-synthetic-')),out=name=>path.join(qa,name);
let origin=process.env.TEST_ORIGIN,server;
async function startServer(){
 if(origin)return;
 const root=path.resolve(__dirname,'public'),csp=fs.readFileSync(path.join(root,'_headers'),'utf8').split('Content-Security-Policy: ')[1].split('\n')[0]
 server=http.createServer((req,res)=>{if(req.method!=='GET'){res.writeHead(405);return res.end()}
  const pathname=new URL(req.url,'http://localhost').pathname,f=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
  const ext=path.extname(f),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.gz':'application/octet-stream','.json':'application/json'}
  res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Content-Security-Policy':csp,'Cache-Control':'no-store'});fs.createReadStream(f).pipe(res)
 })
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));origin='http://127.0.0.1:'+server.address().port
}

(async()=>{
 await startServer()
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-keyout',out('test.key'),'-out',out('test.crt'),'-days','1','-nodes','-subj','/CN=Toolbox Synthetic QA'],{stdio:'ignore'})
 execFileSync('openssl',['pkcs12','-export','-out',out('test.p12'),'-inkey',out('test.key'),'-in',out('test.crt'),'-passout','pass:synthetic-test-only'],{stdio:'ignore'})
 const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox'],headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});const errors=[],violations=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||m.text().includes('Content Security Policy'))violations.push(m.text())});page.on('request',r=>requests.push([r.method(),r.url()]));
 await page.goto(origin);await page.locator('#landing').waitFor();
 const welcome=page.locator('#welcome'),agree=page.locator('#welcome-input'),start=page.locator('#welcome-start');
 assert(await welcome.isVisible());assert(await start.isDisabled());await page.keyboard.press('Escape');assert(await welcome.isVisible());
 assert(!(await agree.isChecked()));assert(await start.isDisabled());
 for(const width of [320,390,768,1366]){await page.setViewportSize({width,height:640});assert(await welcome.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'welcome horizontal overflow '+width);assert(await welcome.evaluate(e=>e.getBoundingClientRect().height<=innerHeight))}
 await page.setViewportSize({width:1366,height:768});await page.screenshot({path:out('welcome-desktop.png')});await page.setViewportSize({width:390,height:700});await page.screenshot({path:out('welcome-mobile.png')});await agree.check();assert(await start.isEnabled());await agree.uncheck();assert(await start.isDisabled());await agree.check();assert(await start.isEnabled());await start.click();assert(!(await welcome.isVisible()));
 await page.reload();assert(!(await welcome.isVisible()));await page.locator('#privacy').click();assert(await welcome.isVisible());assert(!(await agree.isVisible()));await page.locator('#welcome-close').click();
 assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),JSON.stringify({'lios-toolbox:welcome:v1':'accepted'}));
 const fresh=await browser.newPage({viewport:{width:390,height:640}});await fresh.goto(origin);assert(await fresh.locator('#welcome').isVisible());await fresh.close();
 await page.setViewportSize({width:1366,height:768});
 console.log('PASS Welcome: first visit, unchecked acknowledgment, Escape guard, responsive, remembered acknowledgment, privacy revisit, new browser');
 assert(await page.locator('#landing').isVisible());assert(!(await page.locator('#catalog').isVisible()));assert.equal(await page.locator('header nav button').allTextContents().then(x=>x.join(',')),'Tools,Workspace,About');
 for(const width of [320,390,768,1366]){await page.setViewportSize({width,height:768});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'landing overflow '+width)}
 await page.screenshot({path:out('homepage.png'),fullPage:false});
 await page.locator('#home-about').click();assert(await page.locator('#about-page').isVisible());assert(!(await page.locator('#catalog').isVisible()));await page.locator('#home').click();assert(await page.locator('#landing').isVisible());
 await page.locator('#home-tools').click();assert(await page.locator('#catalog').isVisible());assert(await page.locator('#batch').isVisible());assert(!(await page.locator('#landing').isVisible()));assert.equal(await page.locator('header #batch').count(),0);
 await page.reload();assert(await page.locator('#catalog').isVisible());
 console.log('PASS navigation: hero homepage, brand return, About, Tools catalog, Batch inside Tools, refresh routing');
 assert.equal(await page.locator('.card').count(),32);
 const find=page.locator('#find'),toggle=page.locator('#find-toggle');
 assert(!(await find.isVisible()));assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await page.locator('kbd').count(),0);
 for(const width of [320,390,768,1366]){
  await page.setViewportSize({width,height:768});await toggle.click();assert(await find.isVisible());assert(await find.evaluate(e=>document.activeElement===e));assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await find.fill('ocr');assert(await page.locator('.card').count()>0);assert(await page.locator('.card').count()<32);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'expanded Find bar overflow '+width);
  await page.keyboard.press('Escape');assert(!(await find.isVisible()));assert.equal(await page.locator('.card').count(),32);
 }
 await page.keyboard.press('Control+k');assert(await find.isVisible());await find.fill('no-such-tool');assert.equal(await page.locator('.card').count(),0);await toggle.click();assert(!(await find.isVisible()));assert.equal(await page.locator('.card').count(),32);
 console.log('PASS Find icon: compact, expandable, focus, filtering, keyboard, mobile and desktop');
 for(const width of [320,390,768,1366]){await page.setViewportSize({width,height:768});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width)}
 await page.screenshot({path:out('catalog.png'),fullPage:true});
 const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);
 for(let i=0;i<3;i++){const p=doc.addPage([440,560]);p.drawText('Toolbox test page '+(i+1),{x:35,y:470,size:22,font});p.drawText('PRIVATE SECRET TOKEN',{x:35,y:380,size:17,font});}
 doc.getPage(1).setRotation(degrees(90));
 const form=doc.getForm();form.createTextField('Name').addToPage(doc.getPage(0),{x:35,y:250,width:140,height:28});const drop=form.createDropdown('Choice');drop.addOptions(['A','B']);drop.addToPage(doc.getPage(0),{x:35,y:180,width:100,height:30});
 const bytes=Buffer.from(await doc.save()),pdfFixture={name:'demo.pdf',mimeType:'application/pdf',buffer:bytes};
 // Full browser path: select, preview, place mark on a rotated page, preserve on cancel, export.
 await page.getByRole('button',{name:/^Edit PDF /}).click();await page.locator('#picker').setInputFiles(pdfFixture);await page.locator('#preview').waitFor();
 await page.locator('#next').click();await page.waitForFunction(()=>document.querySelector('#counter').textContent==='2 of 3'&&!document.querySelector('#preview').hidden);
 assert.equal(await page.locator('#opt-label').count(),0);await page.locator('#sheet').click({position:{x:50,y:60}});
 const inline=page.locator('#marks .inline-value');await inline.fill('ROTATED MARK');await page.locator('#opt-sizePt').fill('24');await page.locator('#opt-color').fill('#c42552');await page.locator('#opt-font').selectOption('Serif');await page.locator('#style-bold').click();await page.locator('#style-italic').click();
 assert.equal(await inline.inputValue(),'ROTATED MARK');assert.equal(await inline.evaluate(e=>getComputedStyle(e).color),'rgb(196, 37, 82)');assert.equal(await inline.evaluate(e=>getComputedStyle(e).fontWeight),'700');
 const moving=page.locator('.inline-move'),before=await inline.boundingBox(),h=await moving.boundingBox();await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(h.x+h.width/2+32,h.y+h.height/2+19,{steps:6});await page.mouse.up();
 const after=await inline.boundingBox();assert(after.x>before.x+20&&after.y>before.y+10,'move text');
 await inline.fill('ROTATED MARK EDITED');await page.screenshot({path:out('direct-editor.png'),fullPage:false});
 await page.locator('#sheet').click({position:{x:160,y:160}});await page.locator('#marks .inline-value').last().fill('DELETE ME');await page.locator('#marks .inline-actions button[aria-label="Remove text"]').last().click();assert.equal(await inline.count(),1);
 await inline.focus();assert.equal(await page.locator('#opt-sizePt').inputValue(),'24');
 await page.locator('#back').click();await page.locator('#leave').waitFor();await page.locator('#stay').click();assert.equal(await page.locator('#marks .inline-value').count(),1);
 const editedPromise=page.waitForEvent('download');await page.locator('#run').click();const edited=await editedPromise;await edited.saveAs(out('edited.pdf'));
 const actual=await page.evaluate(async bytes=>{const {readPDF}=await import('/engine.js'),pdf=await readPDF(new Uint8Array(bytes));try{const p=await pdf.getPage(2),items=(await p.getTextContent()).items;return items.find(x=>x.str==='ROTATED MARK EDITED')}finally{await pdf.destroy()}},[...fs.readFileSync(out('edited.pdf'))]);assert(actual);assert(Math.abs(Math.hypot(actual.transform[0],actual.transform[1])-24)<.1);assert(!JSON.stringify(actual).includes('DELETE ME'));console.log('PASS Direct text: type, edit, size, color, font style, drag, delete, rotated PDF export');
 await page.locator('#back').click();await page.locator('#discard').click();
 await page.getByRole('button',{name:/^Edit PDF /}).click();await page.locator('#picker').setInputFiles(pdfFixture);await page.locator('#preview').waitFor();await page.getByRole('button',{name:'Edit Text',exact:true}).click();assert.equal(await page.locator('#opt-mark').inputValue(),'Edit text');
 const originalText=page.getByRole('button',{name:'Edit existing: PRIVATE SECRET TOKEN',exact:true});
 await originalText.click();await page.getByRole('textbox',{name:'Edit existing text'}).fill('REVISED TOKEN');await page.screenshot({path:out('existing-editor.png')});await page.getByRole('textbox',{name:'Edit existing text'}).press('Enter');
 const directPromise=page.waitForEvent('download');await page.locator('#run').click();await (await directPromise).saveAs(out('direct-replacement.pdf'));
 const oldAndNew=await page.evaluate(async bytes=>{const {readPDF}=await import('/engine.js'),pdf=await readPDF(new Uint8Array(bytes));try{const out=[];for(let i=1;i<=3;i++)out.push((await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '));return out}finally{await pdf.destroy()}},[...fs.readFileSync(out('direct-replacement.pdf'))]);
 assert(oldAndNew[0].includes('REVISED TOKEN'));assert(!oldAndNew[0].includes('PRIVATE SECRET TOKEN'));assert(oldAndNew[1].includes('PRIVATE SECRET TOKEN'));assert(oldAndNew[2].includes('PRIVATE SECRET TOKEN'));
 console.log('PASS existing text: selected single run rewritten, other pages unchanged');
 await page.locator('#back').click();await page.locator('#discard').click();
 // OCR fixture is a pure scanned image, not selectable text. No upload.
 const fixture=await page.evaluate(async()=>{const pdf=await PDFLib.PDFDocument.create(),c=document.createElement('canvas');c.width=1200;c.height=700;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='bold 60px sans-serif';x.fillText('LOCAL OCR TEST',75,140);x.font='42px sans-serif';x.fillText('Document privacy stays on device.',75,260);const png=await new Promise(ok=>c.toBlob(ok,'image/png'));const im=await pdf.embedPng(await png.arrayBuffer());pdf.addPage([600,350]).drawImage(im,{x:0,y:0,width:600,height:350});return {scan:Array.from(await pdf.save()),png:Array.from(new Uint8Array(await png.arrayBuffer()))}})
 const scan=Buffer.from(fixture.scan);fs.writeFileSync(out('scan.pdf'),scan);
 await page.getByRole('button',{name:/^OCR scanned PDF/}).click();await page.locator('#picker').setInputFiles({name:'scan.pdf',mimeType:'application/pdf',buffer:scan});const ocrPromise=page.waitForEvent('download',{timeout:90000});await page.locator('#run').click();const ocr=await ocrPromise;await ocr.saveAs(out('ocr.txt'));assert.match(fs.readFileSync(out('ocr.txt'),'utf8'),/LOCAL OCR TEST/i);
 await page.locator('#opt-ocrOutput').selectOption('Searchable PDF');const sdl=page.waitForEvent('download',{timeout:90000});await page.locator('#run').click();const searchable=await sdl;await searchable.saveAs(out('searchable.pdf'));
 const recognized=await page.evaluate(async bytes=>{const {readPDF}=await import('/engine.js'),pdf=await readPDF(new Uint8Array(bytes));try{return (await (await pdf.getPage(1)).getTextContent()).items.map(x=>x.str).join(' ')}finally{await pdf.destroy()}},[...fs.readFileSync(out('searchable.pdf'))]);assert.match(recognized.replace(/\s+/g,' '),/LOCAL OCR TEST/i);

 await page.locator('#back').click();await page.locator('#discard').click();
 // PDF-to-Word auto mode must retain digital text and OCR the scanned page, in order.
 const mixed=await PDFDocument.create(),digital=mixed.addPage([600,350]);const mixedFont=await mixed.embedFont(StandardFonts.Helvetica)
 digital.drawText('DIGITAL PAGE FIRST',{x:32,y:270,size:22,font:mixedFont})
 const scanned=await PDFDocument.load(scan);mixed.addPage((await mixed.copyPages(scanned,[0]))[0])
 await page.getByRole('button',{name:/^PDF to Word /}).click()
 assert.equal(await page.locator('#opt-wordOCR').inputValue(),'Auto (recommended)')
 await page.locator('#picker').setInputFiles({name:'mixed.pdf',mimeType:'application/pdf',buffer:Buffer.from(await mixed.save())})
 async function wordOutput(mode,name){
  await page.locator('#opt-wordOCR').selectOption(mode);const downloading=page.waitForEvent('download',{timeout:90000})
  await page.locator('#run').click();const download=await downloading;await download.saveAs(out(name))
  return (await JSZip.loadAsync(fs.readFileSync(out(name)))).file('word/document.xml').async('string')
 }
 const automatic=await wordOutput('Auto (recommended)','mixed-auto.docx')
 assert.match(automatic,/DIGITAL PAGE FIRST/);assert.match(automatic,/LOCAL OCR TEST/);assert(automatic.indexOf('DIGITAL PAGE FIRST')<automatic.indexOf('LOCAL OCR TEST'))
 assert.equal((automatic.match(/DIGITAL PAGE FIRST/g)||[]).length,1)
 assert(!automatic.includes('[No readable text detected'))
 const digitalOnly=await wordOutput('Selectable text only','mixed-text.docx')
 assert.match(digitalOnly,/DIGITAL PAGE FIRST/);assert.match(digitalOnly,/No selectable text on page 2/);assert(!digitalOnly.includes('LOCAL OCR TEST'))
 const forced=await wordOutput('OCR every page','mixed-forced.docx')
 assert.match(forced,/LOCAL OCR TEST/);assert.match(forced,/DIGITAL PAGE FIRST/)
 await page.locator('#back').click();await page.locator('#discard').click();
 console.log('PASS PDF to Word: automatic mixed digital/scanned conversion, editable DOCX text, forced OCR, and selectable-only mode')
 // Redaction via UI; all original objects are discarded.
 await page.getByRole('button',{name:/^Redact PDF/}).click();await page.locator('#picker').setInputFiles(pdfFixture);await page.locator('#preview').waitFor();
 await page.locator('#opt-width').fill('300');await page.locator('#opt-height').fill('80');const rect=await page.locator('#sheet').boundingBox();await page.locator('#sheet').click({position:{x:Math.round(rect.width*32/440),y:Math.round(rect.height*150/560)}});
 const redPromise=page.waitForEvent('download');await page.locator('#run').click();const red=await redPromise;await red.saveAs(out('redacted.pdf'));
 const rdoc=await PDFDocument.load(fs.readFileSync(out('redacted.pdf')));assert.equal(rdoc.getPageCount(),3);assert.equal(rdoc.getForm().getFields().length,0);
 await page.locator('#back').click();await page.locator('#discard').click();
 // Engine coverage tests real generated outputs for every operation.
 const p12=fs.readFileSync(out('test.p12'));
 const result=await page.evaluate(async({bytes,png,p12})=>{
  const {convert}=await import('/engine.js'),make=(s,name)=>new File([new Uint8Array(s)],name),f=make(bytes,'demo.pdf'),pic=make(png,'image.png'),key=make(p12,'id.p12'),opts={check(){},marks:[],fields:[],range:'',degrees:90,stamp:'DRAFT',prefix:'Page ',opacity:30,position:'Center',Title:'QA',Author:'Tester',Subject:'Test',Keywords:'Test',password:'synthetic-test-only',confirm:'synthetic-test-only',size:'A4',quality:'Lossless rewrite',dpi:'96'};
  const z=new JSZip();z.file('word/document.xml','<w:document xmlns:w="urn:w"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Heading test</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Alpha</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Beta</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>');
  const word=new File([await z.generateAsync({type:'blob'})],'test.docx');
  const x=new JSZip();x.file('xl/worksheets/sheet1.xml','<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>One</t></is></c><c r="B1"><v>123</v></c></row></sheetData></worksheet>');const excel=new File([await x.generateAsync({type:'blob'})],'test.xlsx');
  const y=new JSZip();y.file('ppt/presentation.xml','<presentation><sldSz cx="12192000" cy="6858000"/></presentation>');y.file('ppt/slides/slide1.xml','<sld><spTree><sp><p><t>Slide text</t></p></sp></spTree></sld>');const slide=new File([await y.generateAsync({type:'blob'})],'test.pptx');
  const c=document.createElement('canvas');c.width=1100;c.height=1400;const ctx=c.getContext('2d'),pixels=ctx.createImageData(c.width,c.height);
  let seed=123;for(let i=0;i<pixels.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;pixels.data[i]=seed&255;pixels.data[i+1]=(seed>>>8)&255;pixels.data[i+2]=(seed>>>16)&255;pixels.data[i+3]=255;}ctx.putImageData(pixels,0,0);const dense=await new Promise(ok=>c.toBlob(ok,'image/png')),dp=await PDFLib.PDFDocument.create(),im=await dp.embedPng(await dense.arrayBuffer());dp.addPage([550,700]).drawImage(im,{x:0,y:0,width:550,height:700});const scanFile=new File([await dp.save()],'dense.pdf');
  const marked={page:2,x:35,y:35,w:90,h:30,type:'Text',value:'Rotated QA',color:'#123456',size:12,choices:'A,B'};
  const txt=new File(['Synthetic text here'],'test.txt'),html=new File(['<h1>Title</h1><p>Body</p><table><tr><td>One</td><td>Two</td></tr></table><img src="https://example.invalid/private">'],'test.html');
  const cases=[['any',[word]],['word',[word]],['excel',[excel]],['slides',[slide]],['images',[pic,pic]],['html',[html]],['txt',[txt]],['docx',[f]],['xlsx',[f]],['pptx',[f]],['pptx',[f],{pptxMode:'Editable text (approximate)'}],['jpg',[f],{range:'1'}],['png',[f],{range:'1'}],['text',[f]],['merge',[f,f]],['split',[f]],['compress',[scanFile],{quality:'Smallest'}],['rotate',[f],{range:'2'}],['delete',[f],{range:'1'}],['extract',[f],{range:'1'}],['organize',[f],{range:'3,1,1'}],['edit',[f],{marks:[marked],findText:'Toolbox test page',replacement:'Replaced page'}],['fill',[f],{fields:[['Name','Synthetic'],['Choice','B']]}],['form',[f],{marks:[{...marked,type:'Text field',value:'New Field'}]}],['water',[f]],['numbers',[f]],['meta',[f]],['repair',[f]],['protect',[f]],['cert',[f],{p12:key}]];
  const results=[];let locked,signature;
  for(const [tool,files,extra] of cases){try{const items=await convert(tool,files,{...opts,...extra});if(!items.length||items.some(i=>i.blob.size===0))throw Error('Empty result');if(tool==='protect')locked=new File([items[0].blob],'locked.pdf');if(tool==='cert')signature=Array.from(new Uint8Array(await items[0].blob.arrayBuffer()));if(items[0].name.endsWith('.pdf')&&!['protect','cert'].includes(tool))await PDFLib.PDFDocument.load(await items[0].blob.arrayBuffer());if(/\.(docx|xlsx|pptx)$/.test(items[0].name)){const zip=await JSZip.loadAsync(await items[0].blob.arrayBuffer());if(!zip.file('[Content_Types].xml'))throw Error('Invalid Office package');}results.push([tool,'PASS',items.length]);}catch(e){results.push([tool,'FAIL',e.message])}}
  try{await convert('unlock',[locked],opts);results.push(['unlock','PASS']);try{await convert('unlock',[locked],{...opts,password:'wrong'});results.push(['wrong-password','FAIL']);}catch{results.push(['wrong-password','PASS'])}}catch(e){results.push(['unlock','FAIL',e.message])}
  try{const bomb=new JSZip();bomb.file('word/document.xml','A'.repeat(4000000));await convert('word',[new File([await bomb.generateAsync({type:'blob',compression:'DEFLATE'})],'bomb.docx')],opts);results.push(['zip-guard','FAIL']);}catch(e){results.push(['zip-guard','PASS',e.message])}
  try{await convert('delete',[f],opts);results.push(['empty-delete','FAIL']);}catch{results.push(['empty-delete','PASS'])}
  return {results,signature};
 },{bytes:[...bytes],png:fixture.png,p12:[...p12]});
 // Reference-inspired, original file-first Workspace: categorized sidebar, current PDF, apply, undo/redo, separate exports.
 await page.locator('#workspace').click();assert(await page.locator('#workspace-empty').isVisible());assert(!(await page.locator('#operation-layout').isVisible()));
 await page.locator('#workspace-picker').setInputFiles(pdfFixture);await page.locator('#workspace-toolrail').waitFor();await page.locator('#tiles .tile').first().waitFor();
 await page.waitForFunction(()=>document.querySelector('#workspace-details').textContent.includes('3 pages'));assert.equal(await page.locator('[data-workspace-tool]').count(),24);assert.equal(await page.locator('#opt-tool').count(),0);
 for(const width of [320,390,768,1366]){await page.setViewportSize({width,height:768});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Workspace overflow '+width)}
 await page.screenshot({path:out('workspace-overview.png'),fullPage:false});
 const tool=key=>page.locator('[data-workspace-tool="'+key+'"]');
 await tool('edit').click();await page.locator('#preview').waitFor();
 await page.locator('#opt-mark').selectOption('Text');await page.locator('#sheet').click({position:{x:40,y:40}});await page.locator('#marks .inline-value').fill('Workspace edit');
 await tool('rotate').click();await page.locator('#leave').waitFor();await page.locator('#stay').click();assert.equal(await page.locator('#marks .inline-value').count(),1);
 let autoDownloads=0;const countDownload=()=>autoDownloads++;page.on('download',countDownload);
 assert.equal(await page.locator('#run').innerText(),'Apply to document');await page.locator('#run').click();await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Edit PDF applied'));
 assert.equal(autoDownloads,0);assert(await page.locator('#workspace-undo').isEnabled());
 await tool('rotate').click();await page.locator('#opt-range').fill('1');await page.locator('#run').click();await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Rotate PDF applied'));assert.equal(autoDownloads,0);
 async function workingPDF(name){const downloading=page.waitForEvent('download');await page.locator('#workspace-download').click();const d=await downloading;await d.saveAs(out(name));return PDFDocument.load(fs.readFileSync(out(name)))}
 let finalDoc=await workingPDF('workspace-final.pdf');assert.equal(finalDoc.getPage(0).getRotation().angle,90);assert.equal(finalDoc.getPageCount(),3);
 await page.locator('#workspace-undo').click();await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Previous version'));assert.equal((await workingPDF('workspace-undo.pdf')).getPage(0).getRotation().angle,0);
 await page.locator('#workspace-redo').click();await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Operation restored'));assert.equal((await workingPDF('workspace-redo.pdf')).getPage(0).getRotation().angle,90);
 await tool('docx').click();await page.locator('#tiles .readonly-thumb').first().waitFor();assert.equal(await page.locator('#run').innerText(),'Prepare export');await page.locator('#run').click();await page.locator('#results a[download]').waitFor();assert.equal(autoDownloads,3);
 const exported=page.waitForEvent('download');await page.locator('#results a[download]').click();const wordExport=await exported;await wordExport.saveAs(out('workspace-export.docx'));assert.equal(autoDownloads,4);assert((await JSZip.loadAsync(fs.readFileSync(out('workspace-export.docx')))).file('word/document.xml'));
 await page.locator('#workspace-pages').click();assert.equal((await workingPDF('workspace-after-export.pdf')).getPage(0).getRotation().angle,90);assert.equal(autoDownloads,5);
 await page.locator('#workspace-picker').setInputFiles({name:'append.txt',mimeType:'text/plain',buffer:Buffer.from('Locally appended text')});await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Files added'));await page.waitForFunction(()=>document.querySelector('#workspace-details').textContent.includes('4 pages'));assert.equal((await workingPDF('workspace-combined.pdf')).getPageCount(),4);
 await page.locator('#workspace-undo').click();assert.equal((await workingPDF('workspace-append-undo.pdf')).getPageCount(),3);
 await page.getByRole('button',{name:'Rotate left page 1',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Page 1 rotated'));assert.equal((await workingPDF('workspace-quick-rotate.pdf')).getPage(0).getRotation().angle,0);
 await page.getByRole('button',{name:'Remove page 3',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('Page 3 removed'));assert.equal((await workingPDF('workspace-quick-remove.pdf')).getPageCount(),2);await page.locator('#workspace-undo').click();assert.equal((await workingPDF('workspace-quick-undo.pdf')).getPageCount(),3);
 page.off('download',countDownload);await page.locator('#workspace-close').click();await page.locator('#discard').click();assert(await page.locator('#workspace-empty').isVisible());assert(!(await page.locator('#workspace-download').isVisible()));assert(!(await page.locator('#workspace-undo').isEnabled()));
 console.log('PASS Workspace: all 24 categorized tools, responsive sidebar, initial import, edit, rotate, undo/redo, export copy, append TXT, explicit download and clear');
 await page.locator('#back').click();
 // Batch partial failure: archive contains successful result, invalid input reported.
 await page.locator('#batch').click();await page.locator('#picker').setInputFiles([{name:'good.txt',mimeType:'text/plain',buffer:Buffer.from('Batch text')},{name:'bad.docx',mimeType:'application/octet-stream',buffer:Buffer.from('bad archive')}]);
 const batch=page.waitForEvent('download');await page.locator('#run').click();await batch;await page.waitForFunction(()=>document.querySelector('#msg').textContent.includes('bad.docx'));assert.match(await page.locator('#msg').innerText(),/1 file ready/);
 // Native history navigation within app: keep working cancels the styled dialog. Escape also dismisses.
 await page.goBack();await page.locator('#leave').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('#list .row').count(),2);
 await page.locator('#back').click();await page.locator('#discard').click();assert.equal(await page.locator('#list .row').count(),0);
 console.log(JSON.stringify(result.results));if(result.signature)fs.writeFileSync(out('signed.pdf'),Buffer.from(result.signature));
 assert(result.results.every(r=>r[1]==='PASS'),JSON.stringify(result.results.filter(r=>r[1]!=='PASS')));
 assert(!requests.some(([m,u])=>m!=='GET'||!u.startsWith(origin)),JSON.stringify(requests.filter(([m,u])=>m!=='GET'||!u.startsWith(origin))));
 assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),JSON.stringify({'lios-toolbox:welcome:v1':'accepted'}));assert.equal(await page.evaluate(()=>sessionStorage.length),0);assert(!violations.some(x=>x.includes('violates')||x.includes('Content Security Policy')),violations.join('\n'));
 try{const text=execFileSync('pdftotext',[out('redacted.pdf'),'-'],{encoding:'utf8'});assert.equal(text.trim(),'');const sig=execFileSync('pdfsig',[out('signed.pdf')],{encoding:'utf8'});assert.match(sig,/Signature Validation: Signature is Valid/);console.log('PASS independent Poppler: redacted PDF has no text; synthetic signature integrity valid (self-signed certificate not trusted).')}catch(e){if(e.code!=='ENOENT')throw e;console.log('Optional Poppler checks unavailable.')}
 console.log('PASS UI: 32 tools; OCR TXT and searchable PDF, rotated edit, redaction, responsive layout, cancel guard, no document upload or external requests');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server?.close();if(!process.env.KEEP_QA)fs.rmSync(qa,{recursive:true,force:true});else console.log('Synthetic test output:',qa)})
