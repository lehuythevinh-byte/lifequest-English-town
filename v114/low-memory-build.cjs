'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises');
const CHUNK = 1024 * 1024;
function digest(file, hash = crypto.createHash('sha256')) {
  const fd = fs.openSync(file, 'r'), b = Buffer.alloc(CHUNK);
  try { let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) hash.update(b.subarray(0,n)); } finally { fs.closeSync(fd); }
  return hash;
}
function write(fd, b) { let i=0; while(i<b.length) i+=fs.writeSync(fd,b,i,b.length-i); }
function copyRange(src, dst, start, end, b) {
  while(start<end) { const n=fs.readSync(src,b,0,Math.min(b.length,end-start),start); if(!n) throw Error('Unexpected EOF'); write(dst,b.subarray(0,n)); start+=n; }
}
// Search by byte offsets in bounded chunks, retaining only a boundary overlap.
function spliceFile(src, dst, rules) {
  const rr=rules.map(r=>({...r, from:Buffer.from(r.from,'latin1'), to:Buffer.from(r.to,'latin1'), count:0, pos:-1}));
  const overlap=Math.max(0,...rr.map(r=>r.from.length-1));
  if(rr.some(r=>!r.from.length)) throw Error('Empty patch anchor');
  const fd=fs.openSync(src,'r'), size=fs.fstatSync(fd).size, chunk=Buffer.alloc(CHUNK);
  let carry=Buffer.alloc(0), offset=0;
  try {
    while(offset<size || carry.length) {
      const n=offset<size?fs.readSync(fd,chunk,0,Math.min(chunk.length,size-offset),offset):0;
      if(offset<size && !n) throw Error('Unexpected EOF');
      const base=offset-carry.length; offset+=n;
      const data=Buffer.concat([carry,chunk.subarray(0,n)]);
      const limit=offset===size?data.length:Math.max(0,data.length-overlap);
      for(const r of rr) { let i=-1; while((i=data.indexOf(r.from,i+1))>=0 && i<limit) { r.count++; r.pos=base+i; if(!r.last&&r.count>1) throw Error('Patch anchor not unique: '+r.label); } }
      carry=Buffer.from(data.subarray(limit));
    }
    for(const r of rr) if(!r.count) throw Error('Patch anchor not found: '+r.label);
    rr.sort((a,b)=>a.pos-b.pos);
    const out=fs.openSync(dst,'w');
    try { let cursor=0; for(const r of rr) { if(r.pos<cursor) throw Error('Overlapping patches: '+r.label); copyRange(fd,out,cursor,r.pos,chunk); write(out,r.to); cursor=r.pos+r.from.length; } copyRange(fd,out,cursor,size,chunk); } finally { fs.closeSync(out); }
  } finally { fs.closeSync(fd); }
}
async function build(c) {
  const {ROOT,EXPECTED,V113,V113_PATCHES,V114_HOOKS,verifyParts,replaceOnce,latin,buildEngine,log}=c;
  const parts=verifyParts(); if(process.argv.includes('--check')) {log('check only: inputs OK');return;}
  const dist=path.join(ROOT,'dist');fs.mkdirSync(dist,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(dist,'.build-'));
  const staged=path.join(tmp,'base.html'), out=path.join(tmp,'index.html'), gz=path.join(tmp,'index.html.gz');
  try {
    const fd=fs.openSync(staged,'w'); let nPart=0;
    try { for(let i=0;i<parts.length;i++) {
      const patches=[...(i===0?V113_PATCHES:[]),...(V113.parts[i]||[])];
      if(i!==0)nPart+=patches.length;
      if(!patches.length) {const f=fs.openSync(parts[i],'r');try{copyRange(f,fd,0,fs.fstatSync(f).size,Buffer.alloc(CHUNK));}finally{fs.closeSync(f);}continue;}
      let s=fs.readFileSync(parts[i]).toString('latin1');
      for(const [a,b] of patches)s=replaceOnce(s,latin(a),latin(b),'v113 part '+i+':'+a.slice(0,40));
      write(fd,Buffer.from(s,'latin1'));
    }} finally {fs.closeSync(fd);}
    for(const i of Object.keys(V113.parts))if(!parts[+i])throw Error('Invalid V113 part '+i);
    log('V113 frontend patches applied:',V113_PATCHES.length,'+',nPart);
    const files=[],rollback=process.argv.includes('--v113'); let eng=null;
    if(rollback) {fs.renameSync(staged,out);log('ROLLBACK build: V113 only');}
    else {
      eng=buildEngine(files);
      const rules=V114_HOOKS.map(([label,from,to])=>({label,from,to}));
      const earlyTag=latin('<script id="lqe-early">'+eng.early+'</script>');
      const tail=latin('\n<style id="lqe-style">'+eng.css+'</style>\n<script type="application/json" id="lqe-data">'+eng.json+'</script>\n<script id="lqe-engine">'+eng.js+'</script>\n');
      rules.push({label:'early',from:'<head>',to:'<head><script src="/api/config.js"></script>'+earlyTag});
      rules.push({label:'body tail',from:'</body>',to:tail+'</body>',last:true});
      spliceFile(staged,out,rules);fs.unlinkSync(staged);log('V114 hook points applied:',V114_HOOKS.length);
    }
    // Gzip uses a stream instead of allocating another 155 MiB buffer.
    await pipeline(fs.createReadStream(out,{highWaterMark:CHUNK}),zlib.createGzip({level:6}),fs.createWriteStream(gz));
    const info=(file,name)=>({file:'dist/'+name,bytes:fs.statSync(file).size,sha256:digest(file).digest('hex')});
    const manifest={version:'V114.0',builtAt:new Date().toISOString(),base:{sha256:EXPECTED,bytes:parts.reduce((n,p)=>n+fs.statSync(p).size,0)},v113Patches:V113_PATCHES.length,v114Hooks:V114_HOOKS.map(h=>h[0]),injected:files,output:info(out,'index.html'),gzip:info(gz,'index.html.gz'),engineBytes:eng?Buffer.byteLength(eng.js)+Buffer.byteLength(eng.css)+Buffer.byteLength(eng.json)+Buffer.byteLength(eng.early):0,variant:eng?'V114':'V113-rollback'};
    fs.writeFileSync(path.join(tmp,'build-manifest.json'),JSON.stringify(manifest,null,2));
    for(const f of ['index.html','index.html.gz','build-manifest.json'])fs.renameSync(path.join(tmp,f),path.join(dist,f));
    log('dist/index.html', (manifest.output.bytes/1048576).toFixed(1)+' MiB · sha256 '+manifest.output.sha256);
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
module.exports={build,digest,spliceFile};
