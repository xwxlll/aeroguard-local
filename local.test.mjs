import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

test('localhost startup, workflow, attachments and persistence',{timeout:30000},async t=>{
 const data=await mkdtemp(join(tmpdir(),'aeroguard-test-'));
 const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');
 const port=probe.address().port;await new Promise(done=>probe.close(done));
 const base='http://127.0.0.1:'+port;
 let child;
 async function start(){
  child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{
   env:{...process.env,PORT:String(port),AEROGUARD_DATA_DIR:data},stdio:['ignore','pipe','pipe']
  });
  for(let i=0;i<100;i++){
   if(child.exitCode!==null)throw Error('服务提前退出');
   try{if((await fetch(base+'/api/records')).ok)return}catch{}
   await new Promise(done=>setTimeout(done,50));
  }
  throw Error('服务未就绪');
 }
 async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const closed=once(child,'exit');child.kill();await closed}}
 t.after(async()=>{await stop();await rm(data,{recursive:true,force:true})});
 const post=row=>fetch(base+'/api/records',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)});
 await start();
 for(const path of ['/','/app.js','/app.css','/aircraft.svg','/favicon.svg'])assert.equal((await fetch(base+path)).status,200);
 const presets=await (await fetch(base+'/api/records')).json();
 assert.equal(presets.filter(r=>r.kind==='check').length,5);
 assert.equal(presets.filter(r=>r.kind==='issue'||r.kind==='asset').length,0);
 const body=new FormData();const content='预览附件内容';
 body.append('file',new Blob([content]),'复测证据.txt');
 const uploaded=await fetch(base+'/api/files',{method:'POST',body});
 assert.equal(uploaded.status,201);const file=await uploaded.json();
 const makeRow=(kind)=>({kind,name:'测试'+kind,rev:0,id:randomUUID()});
 const asset=await (await post(makeRow('asset'))).json();
 const doc=await (await post({...makeRow('doc'),file})).json();
 let row=await (await post({...makeRow('issue'),assetId:asset.id,reportId:doc.id,status:'待复测'})).json();
 assert.equal(row.rev,1);
 assert.equal((await post({...row,status:'已关闭'})).status,400);
 const update=await post({...row,status:'已关闭',history:[{date:'2026-12-02',result:'通过',note:'本地验证',owner:'测试'}]});
 assert.equal(update.status,200);
 assert.equal((await post(row)).status,409);
 assert.equal((await fetch(base+'/api/records',{headers:{Origin:'https://other.invalid'}})).status,403);
 assert.equal((await fetch(base+'/data/aeroguard.sqlite')).status,404);
 await stop();await start();
 const rows=await (await fetch(base+'/api/records')).json();
 assert.equal(rows.find(r=>r.id===row.id).history[0].result,'通过');
 assert.equal(rows.find(r=>r.id===row.id).assetId,asset.id);
 const storedFile=rows.find(r=>r.id===doc.id).file;
 const download=await fetch(base+'/api/files?key='+storedFile.key);
 assert.equal(await download.text(),content);
 assert.ok(download.headers.get('content-disposition').includes(encodeURIComponent(file.name)));
});
