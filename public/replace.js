// Support ordinary single-font, single-line Tj operators only. Never claim secure redaction.
import {fail} from './engine.js'
const {PDFName,PDFArray,PDFRawStream,decodePDFRawStream,PDFString,PDFHexString}=PDFLib
const name=PDFName.of
const ascii=s=>/^[\x20-\x7e]+$/.test(s)
function bytesToString(data){
 let text=''
 for(let n=0;n<data.length;n+=16384)text+=String.fromCharCode(...data.subarray(n,n+16384))
 return text
}
export function replaceRuns(doc,find,sub){
 if(!ascii(find)||sub&&!ascii(sub))fail('Use plain English letters, numbers and punctuation for text replacement.')
 let hits=0
 for(const page of doc.getPages()){
 const contents=page.node.Contents()
 if(!contents)continue
 const fonts=page.node.Resources()?.lookup(name('Font'))
 const streams=contents instanceof PDFArray?contents.asArray():[contents]
 const parts=[]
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
 const raw=token.slice(1,-1)
 const str=(token[0]==='('?PDFString.of(raw):PDFHexString.of(raw)).decodeText()
 if(!ascii(str)||!str.includes(find))return whole
 hits++;changed=true
 const hex=Array.from(str.split(find).join(sub),c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('')
 return '<'+hex+'> Tj'
 })
 parts.push(changed?doc.context.register(doc.context.flateStream(Uint8Array.from(updated,c=>c.charCodeAt(0)))):ref)
 }
 page.node.set(name('Contents'),doc.context.obj(parts))
 }
 if(!hits)fail('No matching simple text run. Scans, custom fonts and fragmented text need a different editor.')
}
