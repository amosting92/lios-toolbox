import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
globalThis.PDFLib=require('./public/pdf-lib.js')
globalThis.JSZip=require('./public/zip.js')
const {PDFDocument}=PDFLib
const {convert}=await import('./public/engine.js')
const pdf=await PDFDocument.create()
for(let i=0;i<3;i++)pdf.addPage([300,400]).drawText('Test page '+i,{x:35,y:310})
const f=new File([await pdf.save()],'demo.pdf')
const opts={check(){},marks:[],fields:[],range:'',degrees:90,stamp:'DRAFT',prefix:'Page ',opacity:30,position:'Center',Title:'QA',Author:'Tester',Subject:'Test',Keywords:'Test',password:'synthetic-test-only',confirm:'synthetic-test-only'}
const run=async(t,extra={},files=[f])=>convert(t,files,{...opts,...extra})
const load=async item=>PDFDocument.load(await item.blob.arrayBuffer())
for(const [t,r,n] of [['merge','',6],['extract','3,2',2],['delete','2',2],['organize','3-1',3],['rotate','1',3],['water','',3],['numbers','',3],['meta','',3],['repair','',3]]){
 const doc=await load((await run(t,{range:r},t==='merge'?[f,f]:[f]))[0])
 assert.equal(doc.getPageCount(),n)
 if(t==='rotate')assert.equal(doc.getPage(0).getRotation().angle,90)
 console.log(t,'pass')
}
assert.equal((await run('split')).length,3)
const mark={page:1,x:10,y:10,w:120,h:30,type:'Text field',value:'Demo',color:'#123456',size:12,choices:'A,B'}
const form=(await run('form',{marks:[mark,{...mark,type:'Checkbox',value:'Choice',y:70},{...mark,type:'Dropdown',value:'Options',y:120}]}))[0]
const filled=await load((await run('fill',{fields:[['Demo','Hello'],['Choice','Checked']]},[new File([form.blob],'form.pdf')]))[0])
assert.equal(filled.getForm().getTextField('Demo').getText(),'Hello')
await run('edit',{marks:['Text','Line','Box','Circle','Highlight','Whiteout'].map(type=>({...mark,type}))})
console.log('split, form, fill, edit pass')
const locked=new File([(await run('protect'))[0].blob],'locked.pdf')
await assert.rejects(PDFDocument.load(await locked.arrayBuffer()))
await assert.rejects(run('unlock',{password:'wrong'},[locked]))
assert.equal((await load((await run('unlock',{},[locked]))[0])).getPageCount(),3)
console.log('AES password round trip pass')
const text=new File(['Hello'],'sample.txt')
for(const t of ['txt','any'])assert.equal((await load((await run(t,{},[text]))[0])).getPageCount(),1)
if(process.argv[2]){
 const p12=new File([readFileSync(process.argv[2])],'temporary.p12')
 const signed=(await run('cert',{p12}))[0]
 assert.match(Buffer.from(await signed.blob.arrayBuffer()).toString('latin1'),/ByteRange/)
 console.log('test certificate pass')
}
const changed=await load((await run('edit',{findText:'Test page',replacement:'Final page'}))[0])
const stream=changed.context.lookup(changed.getPage(0).node.Contents().get(0))
assert.ok(Buffer.from(PDFLib.decodePDFRawStream(stream).decode()).toString('latin1').includes(Buffer.from('Final page').toString('hex')))
console.log('text replacement pass')

const {replaceSelectedRuns,simpleTextCounts}=await import('./public/replace.js')
const duplicate=await PDFDocument.create(),dp=duplicate.addPage([300,400])
dp.drawText('SAME',{x:20,y:350});dp.drawText('SAME',{x:20,y:300})
const reloaded=await PDFDocument.load(await duplicate.save())
assert.equal(simpleTextCounts(reloaded,1).get('SAME'),2)
assert.throws(()=>replaceSelectedRuns(reloaded,[{page:1,original:'SAME',value:'OTHER'}]),/uniquely editable/)
assert.equal(simpleTextCounts(reloaded,1).get('SAME'),2)
console.log('direct replacement duplicate guard pass')
