// Ordinary single-font, single-line Tj operators only. Not a redaction tool.
import {fail} from './engine.js'
const {PDFName,PDFArray,PDFRawStream,decodePDFRawStream,PDFString,PDFHexString}=PDFLib
const name=PDFName.of
const ascii=s=>/^[\x20-\x7e]+$/.test(s)
function bytesToString(data){
 let text=''
 for(let n=0;n<data.length;n+=16384)text+=String.fromCharCode(...data.subarray(n,n+16384))
 return text
}
function walkPage(doc,page,visit,write=false){
 const contents=page.node.Contents()
 if(!contents)return
 const fonts=page.node.Resources()?.lookup(name('Font'))
 const streams=contents instanceof PDFArray?contents.asArray():[contents],parts=[]
 for(const ref of streams){
  const stream=doc.context.lookup(ref)
  if(!(stream instanceof PDFRawStream)){parts.push(ref);continue}
  let text
  try{text=bytesToString(decodePDFRawStream(stream).decode())}catch{parts.push(ref);continue}
  if(/(?:^|\s)BI\s/.test(text)){parts.push(ref);continue}
  let supported=false,changed=false
  const updated=text.replace(/%[^\r\n]*|\/([A-Za-z0-9_.+-]+)\s+[-\d.]+\s+Tf\b|(\((?:\\[\s\S]|[^()\\])*\)|<[0-9a-fA-F]+>)\s*Tj\b/g,(whole,key,token)=>{
   if(key){
    const font=fonts?.lookup(name(key)),base=font?.get(name('BaseFont'))?.toString(),encoding=font?.get(name('Encoding'))?.toString()
    supported=!!base&&/^\/(Helvetica|Times|Courier)(-[A-Za-z]+)?$/.test(base)&&(!encoding||encoding==='/WinAnsiEncoding'||encoding==='/StandardEncoding')
    return whole
   }
   if(!supported||!token)return whole
   const raw=token.slice(1,-1),str=(token[0]==='('?PDFString.of(raw):PDFHexString.of(raw)).decodeText()
   if(!ascii(str))return whole
   const sub=visit(str)
   if(sub===undefined||sub===str)return whole
   changed=true
   const hex=Array.from(sub,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')
   return '<'+hex+'> Tj'
  })
  parts.push(changed&&write?doc.context.register(doc.context.flateStream(Uint8Array.from(updated,c=>c.charCodeAt(0)))):ref)
 }
 if(write)page.node.set(name('Contents'),doc.context.obj(parts))
}
export function simpleTextCounts(doc,pageNumber){
 const counts=new Map()
 walkPage(doc,doc.getPage(pageNumber-1),str=>{counts.set(str,(counts.get(str)||0)+1)})
 return counts
}
export function replaceSelectedRuns(doc,edits){
 // Check every target before changing any content. The exact original run must
 // uniquely identify an editable occurrence on its page.
 const groups=new Map()
 for(const {page,original,value} of edits){
  if(!Number.isInteger(page)||page<1||page>doc.getPageCount()||!ascii(original)||value&&!ascii(value))fail('Use standard Latin letters, numbers and punctuation for existing text.')
  if(!groups.has(page))groups.set(page,new Map())
  if(groups.get(page).has(original))fail('Select each existing text run only once.')
  groups.get(page).set(original,value)
 }
 for(const [page,changes] of groups){
  const counts=simpleTextCounts(doc,page)
  for(const original of changes.keys())if(counts.get(original)!==1)fail('This text is no longer uniquely editable on its page. Reopen the document and select it again.')
 }
 for(const [page,changes] of groups)walkPage(doc,doc.getPage(page-1),str=>changes.has(str)?changes.get(str):undefined,true)
}
export function replaceRuns(doc,find,sub){
 if(!ascii(find)||sub&&!ascii(sub))fail('Use plain English letters, numbers and punctuation for text replacement.')
 let hits=0
 for(const page of doc.getPages())walkPage(doc,page,str=>{
  if(!str.includes(find))return undefined
  hits++;return str.split(find).join(sub)
 },true)
 if(!hits)fail('No matching simple text run. Scans, custom fonts and fragmented text need a different editor.')
}
