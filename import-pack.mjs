// Import a department-prepared package into the local SQLite database.
import {createHash} from 'node:crypto';
const idPattern=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const allowedKinds=new Set(['asset','issue','check','doc','plan','round']);
function invalid(message){throw Object.assign(new Error(message),{status:400})}
export function importPack(db,pack,apply){
  if(pack?.format!=='aeroguard-local/1'||!Array.isArray(pack.records)||!Array.isArray(pack.files)||pack.records.length>5000||pack.files.length>64)invalid('请选择有效的本地工作包');
  const records=new Map(),files=new Map();
  for(const r of pack.records){
    if(!r||!idPattern.test(r.id)||records.has(r.id)||!allowedKinds.has(r.kind)||typeof r.name!=='string'||!r.name.trim()||r.name.length>200||JSON.stringify(r).length>150000)invalid('工作包中的记录编号、名称或类型无效');
    for(const [key,value] of Object.entries(r)){
      if(['file','observations','history'].includes(key))continue;
      if(value!==null&&!['string','number','boolean'].includes(typeof value))invalid('工作包包含无效字段');
    }
    if(r.history!==undefined&&(!Array.isArray(r.history)||r.history.some(h=>!h||['owner','note','date','result'].some(k=>typeof h[k]!=='string')||Object.values(h).some(v=>typeof v!=='string'))))invalid('复测记录格式错误');
    if(r.file&&(!idPattern.test(r.file.key)||typeof r.file.name!=='string'))invalid('附件引用无效');
    if(r.kind==='issue'&&r.status==='已关闭'&&r.history?.at(-1)?.result!=='通过')invalid('缺少关闭所需的复测记录');
    if(r.observations!==undefined&&(!r.observations||typeof r.observations!=='object'||Array.isArray(r.observations)||Object.entries(r.observations).some(([id,v])=>!idPattern.test(id)||!v||typeof v!=='object'||typeof v.result!=='string'||typeof v.note!=='string'||Object.values(v).some(s=>typeof s!=='string'))))invalid('批次核查记录格式错误');
    records.set(r.id,r);
  }
  for(const f of pack.files){
    if(!f||!idPattern.test(f.key)||files.has(f.key)||typeof f.name!=='string'||!f.name||typeof f.base64!=='string')invalid('附件格式错误');
    const content=Buffer.from(f.base64,'base64');
    if(!content.length||content.length>20*1024*1024||createHash('sha256').update(content).digest('hex')!==f.sha256)invalid('附件完整性校验失败');
    files.set(f.key,{name:f.name,content});
  }
  const find=db.prepare('SELECT kind FROM records WHERE id=?');
  const findFile=db.prepare('SELECT name,content FROM attachments WHERE id=?');
  const add=db.prepare('INSERT INTO records(id,kind,revision,payload) VALUES(?,?,1,?)');
  const addFile=db.prepare('INSERT INTO attachments(id,name,content) VALUES(?,?,?)');
  const counts={newRecords:0,existing:0,newFiles:0,kinds:{}};
  db.exec(apply?'BEGIN IMMEDIATE':'BEGIN');
  try{
    for(const [id,f] of files){
      const existing=findFile.get(id);
      if(existing){if(existing.name!==f.name||!f.content.equals(existing.content))invalid('同一附件编号对应不同文件');continue}
      counts.newFiles++;
      if(apply)addFile.run(id,f.name,f.content);
    }
    for(const r of records.values()){
      const old=find.get(r.id);
      if(old&&old.kind!==r.kind)invalid('现有记录与导入类型冲突');
      if(r.file&&!files.has(r.file.key)&&!findFile.get(r.file.key))invalid('缺少关联附件');
      for(const [key,kind] of [['reportId','doc'],['evidenceId','doc'],['assetId','asset']]){
        if(r[key]&&(records.get(r[key])||find.get(r[key]))?.kind!==kind)invalid('缺少关联记录');
      }
      if(old){counts.existing++;continue}
      counts.newRecords++;counts.kinds[r.kind]=(counts.kinds[r.kind]||0)+1;
      if(apply)add.run(r.id,r.kind,JSON.stringify({...r,rev:1}));
    }
    db.exec('COMMIT');return counts;
  }catch(e){db.exec('ROLLBACK');throw e}
}
