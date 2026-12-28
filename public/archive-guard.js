// Check central directory before decompression. No archive content is sent anywhere.
import {fail} from './engine.js'
const MiB=1024*1024
export async function safeOfficeZip(file){
 if(file.size>80*MiB)fail('Office files must be under 80 MB.')
 const bytes=await file.arrayBuffer(),view=new DataView(bytes)
 let end=-1
 for(let i=view.byteLength-22;i>=Math.max(0,view.byteLength-65557);i--)
  if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===view.byteLength){end=i;break}
 if(end<0)fail('This is not a valid modern Office document.')
 const count=view.getUint16(end+10,true),size=view.getUint32(end+12,true),start=view.getUint32(end+16,true)
 if(view.getUint16(end+4,true)||view.getUint16(end+6,true)||view.getUint16(end+8,true)!==count||count>2000||start+size!==end)fail('Unsupported or oversized Office archive.')
 let pos=start,total=0;const names=new Set(),decoder=new TextDecoder()
 for(let j=0;j<count;j++){
  if(pos+46>end||view.getUint32(pos,true)!==0x02014b50)fail('Invalid Office archive directory.')
  const flags=view.getUint16(pos+8,true),method=view.getUint16(pos+10,true),compressed=view.getUint32(pos+20,true),expanded=view.getUint32(pos+24,true),len=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true)
  const next=pos+46+len+extra+comment
  if(next>end||flags&1||![0,8].includes(method)||expanded>32*MiB||compressed>file.size||expanded>Math.max(compressed*250,MiB))fail('Unsafe or unsupported Office archive entry.')
  const name=decoder.decode(bytes.slice(pos+46,pos+46+len))
  if(!name||name.includes('\\')||name.startsWith('/')||name.split('/').includes('..')||names.has(name))fail('Invalid Office archive path.')
  names.add(name);total+=expanded;if(total>120*MiB)fail('Office archive expands beyond the 120 MB safety limit.')
  pos=next
 }
 if(pos!==end)fail('Invalid Office archive directory size.')
 return JSZip.loadAsync(bytes)
}
// Stream entries rather than trusting declared lengths; stop before a decompression bomb
// can allocate a full uncompressed document.
export function boundedEntry(entry,max=32*MiB){
 return new Promise((resolve,reject)=>{
  let length=0,done=false;const chunks=[],stream=entry.internalStream('uint8array')
  function stop(err){if(done)return;done=true;stream.pause();chunks.length=0;reject(err)}
  stream.on('data',chunk=>{if(done)return;length+=chunk.length;if(length>max){stop(Object.assign(Error('Office entry expands beyond the safety limit.'),{user:'Office entry expands beyond the safety limit.'}));return}chunks.push(chunk)})
  stream.on('error',stop)
  stream.on('end',()=>{if(done)return;done=true;const result=new Uint8Array(length);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length}resolve(result)})
  stream.resume()
 })
}
