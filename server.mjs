import {importPack} from './import-pack.mjs';
import {createRoundReport} from './round-report.mjs';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {initial, mergeRows, dateNow} from './model.ts';

const root=dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.PORT ?? 3000);
if(!Number.isInteger(port) || port<1 || port>65535) throw Error('PORT 应为 1 至 65535 的整数。');
const address='http://localhost:'+port;
const hosts=new Set(['localhost:'+port,'127.0.0.1:'+port]);
const directory=resolve(root,process.env.AEROGUARD_DATA_DIR || 'data');
mkdirSync(directory,{recursive:true});
const db=new DatabaseSync(join(directory,'aeroguard.sqlite'));
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA busy_timeout=3000;
  CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, kind TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS attachments(id TEXT PRIMARY KEY, name TEXT NOT NULL, content BLOB NOT NULL);
`);
const getRecords=db.prepare('SELECT payload FROM records ORDER BY rowid DESC');
const insertRecord=db.prepare('INSERT INTO records VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING');
const updateRecord=db.prepare('UPDATE records SET revision=?, payload=? WHERE id=? AND kind=? AND revision=?');
const addFile=db.prepare('INSERT INTO attachments VALUES(?,?,?)');
const getFile=db.prepare('SELECT name, content FROM attachments WHERE id=?');
const kinds=new Set(['asset','issue','check','plan','doc','round']);
const uuid=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const fileLimit=20*1024*1024;
const staticFiles=new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/app.js',['app.js','text/javascript; charset=utf-8']],
  ['/app.css',['app.css','text/css; charset=utf-8']],
  ['/favicon.svg',['favicon.svg','image/svg+xml']],
  ['/aircraft.svg',['aircraft.svg','image/svg+xml']]
]);
function reject(status,message){throw Object.assign(new Error(message),{status})}
async function readBody(req,limit){
  if(Number(req.headers['content-length'])>limit) reject(413,'内容超过大小限制');
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>limit)reject(413,'内容超过大小限制');chunks.push(chunk)}
  return Buffer.concat(chunks);
}
function json(res,status,value){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(value));
}
async function saveRecord(req,res){
  if(!req.headers['content-type']?.startsWith('application/json'))reject(415,'请提交 JSON 记录');
  const bytes=await readBody(req,256*1024);
  let row;try{row=JSON.parse(bytes)}catch{reject(400,'记录格式错误')}
  const preset=initial.find(x=>x.id===row?.id);
  if(!row || !kinds.has(row.kind) || !(uuid.test(row.id)||preset?.kind===row.kind) ||
    typeof row.name!=='string'||!row.name.trim()||row.name.length>200||
    !Number.isSafeInteger(row.rev)||row.rev<0)reject(400,'请检查名称、类型和记录版本');
  if(row.history!==undefined && (!Array.isArray(row.history)||row.history.some(h=>!h||typeof h.note!=='string'||typeof h.result!=='string')))reject(400,'复测历史格式错误');
  if(row.kind==='issue' && row.status==='已关闭' && row.history?.at(-1)?.result!=='通过')reject(400,'关闭问题前请记录通过的复测结论');
  if(row.kind==='round'){
    for(const [id,obs] of Object.entries(row.observations||{})){
      if(!uuid.test(id)||!obs||!['待核查','本轮确认','本轮未发现','无法验证','超出范围'].includes(obs.result)||
        typeof obs.note!=='string'||(obs.result!=='待核查'&&!obs.note.trim())||(obs.result==='本轮确认'&&!String(obs.evidence||'').trim()))reject(400,'请填写核查结果、说明与确认证据');
    }
  }
  const next={...row,name:row.name.trim(),date:row.date||dateNow(),updated:dateNow(),rev:row.rev+1};
  const payload=JSON.stringify(next);
  const change=row.rev===0 ? insertRecord.run(row.id,row.kind,1,payload) : updateRecord.run(next.rev,payload,row.id,row.kind,row.rev);
  if(!change.changes)reject(409,'记录已发生变更，请刷新后再编辑');
  json(res,200,next);
}
async function receiveFile(req,res){
  const type=req.headers['content-type']||'';
  if(!type.startsWith('multipart/form-data'))reject(415,'请选择文件');
  const body=await readBody(req,fileLimit+64*1024);
  let form;try{form=await new Response(body,{headers:{'Content-Type':type}}).formData()}catch{reject(400,'文件格式错误')}
  const file=form.get('file');
  if(!file || typeof file==='string'||!file.size||file.size>fileLimit)reject(400,'请选择 20 MB 以内的非空文件');
  const key=randomUUID();
  addFile.run(key,file.name,Buffer.from(await file.arrayBuffer()));
  json(res,201,{key,name:file.name});
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try{
    const host=req.headers.host;
    if(!hosts.has(host))reject(403,'仅接受本机访问');
    if(req.headers.origin && req.headers.origin!=='http://'+host)reject(403,'请求来源不匹配');
    const url=new URL(req.url,'http://'+host);
    if(req.method==='POST'&&['/api/import/preview','/api/import/apply'].includes(url.pathname)){
      if(!req.headers['content-type']?.startsWith('application/json'))reject(415,'需要 JSON 工作包');
      const bytes=await readBody(req,32*1024*1024);
      let pack;try{pack=JSON.parse(bytes)}catch{reject(400,'工作包 JSON 格式错误')}
      return json(res,200,importPack(db,pack,url.pathname.endsWith('/apply')));
    }
    if(req.method==='GET'&&url.pathname==='/api/round-report'){
      const rows=mergeRows(getRecords.all().map(r=>JSON.parse(r.payload)));
      const round=rows.find(r=>r.kind==='round'&&r.id===url.searchParams.get('id'));
      if(!round)reject(404,'未找到自查批次');
      const file=createRoundReport(round,rows);
      res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(round.name+'-自查报告.docx')});
      return res.end(file);
    }
    if(url.pathname==='/api/records'){
      if(req.method==='GET')return json(res,200,mergeRows(getRecords.all().map(r=>JSON.parse(r.payload))));
      if(req.method==='POST')return await saveRecord(req,res);
    }
    if(url.pathname==='/api/files'){
      if(req.method==='POST')return await receiveFile(req,res);
      if(req.method==='GET'){
        const key=url.searchParams.get('key');
        const file=uuid.test(key)&&getFile.get(key);
        if(!file)reject(404,'未找到附件');
        res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name)});
        return res.end(file.content);
      }
    }
    if(!['GET','HEAD'].includes(req.method))reject(405,'不支持此请求方式');
    const asset=staticFiles.get(url.pathname);
    if(!asset)reject(404,'未找到该资源');
    const bytes=readFileSync(join(root,asset[0]));
    res.writeHead(200,{'Content-Type':asset[1],'Content-Length':bytes.length});
    res.end(req.method==='HEAD'?undefined:bytes);
  }catch(error){
    if(!error.status)console.error(error.message);
    if(!res.headersSent)json(res,error.status||500,{error:error.status?error.message:'读取或保存失败，请检查本地数据目录。'});
  }
});
function openBrowser(){
  const command={win32:'rundll32.exe',darwin:'open',linux:'xdg-open'}[process.platform];
  if(!command)return;
  const args=process.platform==='win32'?['url.dll,FileProtocolHandler',address]:[address];
  const child=spawn(command,args,{detached:true,stdio:'ignore'});
  child.on('error',()=>console.log('请在浏览器打开 '+address));
  child.unref();
}
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE'?'端口 '+port+' 已占用。请关闭已有实例或更换 PORT。':error.message);
  db.close();process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{
  console.log('巡安工作台 '+address+'\n数据目录 '+directory+'\n按 Ctrl+C 停止。');
  if(process.argv.includes('--open'))openBrowser();
});
function stop(){server.close(()=>{db.close();process.exit(0)});server.closeIdleConnections()}
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
