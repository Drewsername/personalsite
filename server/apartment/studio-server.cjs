// Run standalone, or mount familyLayouts(dataDir) at /apartment/api/layouts in Express.
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {validStudioDesign}=require('./studio-catalog.js');

function familyLayouts(directory){
 const idPattern=/^[a-f0-9-]{36}$/;
 let ready;
 return async function(req,res){
  function reply(status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
  try{
   await (ready ||= fs.mkdir(directory,{recursive:true}));
   const endpoint=new URL(req.url,'http://localhost').pathname.replace(/^\/|\/$/g,'');
   if(req.method==='GET' && endpoint===''){
    const names=(await fs.readdir(directory)).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n));
    const records=await Promise.all(names.map(async n=>{const {id,author,title,created,parent}=JSON.parse(await fs.readFile(path.join(directory,n),'utf8'));return {id,author,title,created,parent};}));
    return reply(200,records.sort((a,b)=>b.created.localeCompare(a.created)));
   }
   if(req.method==='GET' && idPattern.test(endpoint))return reply(200,JSON.parse(await fs.readFile(path.join(directory,endpoint+'.json'),'utf8')));
   if(req.method!=='POST'||endpoint!=='')return reply(404,{error:'Unknown layout'});
   if(req.headers.origin && new URL(req.headers.origin).host!==req.headers.host)return reply(403,{error:'Cross-site save'});
   if(!(req.headers['content-type']||'').startsWith('application/json'))return reply(415,{error:'JSON required'});
   let bytes=0,chunks=[];
   for await(const chunk of req){bytes+=chunk.length;if(bytes>48000)return reply(413,{error:'Layout too large'});chunks.push(chunk);}
   let data;try{data=JSON.parse(Buffer.concat(chunks))}catch{return reply(400,{error:'Invalid JSON'});}
   if(typeof data?.author!=='string'||!data.author.trim()||data.author.length>48||typeof data.title!=='string'||!data.title.trim()||data.title.length>80||!validStudioDesign(data.design))return reply(400,{error:'Invalid layout'});
   const record={id:randomUUID(),created:new Date().toISOString(),title:data.title.trim(),author:data.author.trim(),parent:idPattern.test(data.parent)?data.parent:null,design:{version:1,items:data.design.items.map(({type,color,x,z,angle,y,open})=>({type,color,x,z,angle,y,open}))}};
   const dest=path.join(directory,record.id);await fs.writeFile(dest+'.tmp',JSON.stringify(record),{flag:'wx'});await fs.rename(dest+'.tmp',dest+'.json');reply(201,record);
  }catch(e){reply(e.code==='ENOENT'?404:500,{error:e.code==='ENOENT'?'Layout unavailable':'Storage unavailable'});}
 };
}
module.exports={familyLayouts};
if(require.main===module){
 const api=familyLayouts(process.env.LAYOUT_DATA_DIR||path.join(__dirname,'.family-layouts'));
 const files=new Set(['index.html','19B-offline.html','source.html','plan.jpg','layout-plan.png','studio.css','model.js','kitchen-finishes.js','reflector.js','three.min.js','exporter.js','tour-textures.js','gltf-loader.min.js','catalog-assets.js','layout.js','viewer.js','studio-catalog.js','studio-shapes.js','bed-materials.js','studio.js']);
 http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(/^\/api\/layouts(?:\/|$)/.test(url.pathname)){req.url=url.pathname.slice('/api/layouts'.length)||'/';return api(req,res);}
  const file=url.pathname.slice(1)||'index.html';
  if(req.method!=='GET'||!files.has(file)){res.writeHead(404);return res.end();}
  try{const bytes=await fs.readFile(path.join(__dirname,file));res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'})[path.extname(file)]});res.end(bytes);}catch{res.writeHead(404);res.end();}
 }).listen(Number(process.env.PORT||4190),process.env.HOST||'127.0.0.1',()=>console.log('Apartment studio listening on port '+(process.env.PORT||4190)));
}
