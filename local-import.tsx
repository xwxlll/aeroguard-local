import {useState} from 'react';
import {Upload} from 'lucide-react';

type Summary={newRecords:number,existing:number,newFiles:number,kinds:Record<string,number>};
const labels:Record<string,string>={asset:'资产',issue:'问题',round:'批次',doc:'资料',plan:'计划',check:'检查项'};
export function LocalImport({refresh}:{refresh:()=>Promise<void>}){
  const [file,setFile]=useState<File|null>(null),[summary,setSummary]=useState<Summary|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function submit(selected:File,apply:boolean){
    setBusy(true);setMessage('');
    try{
      if(selected.size>32*1024*1024)throw Error('工作包最大 32 MB');
      const response=await fetch('/api/import/'+(apply?'apply':'preview'),{method:'POST',headers:{'Content-Type':'application/json'},body:selected});
      const data=await response.json();if(!response.ok)throw Error(data.error||'导入失败');
      if(apply){setFile(null);setSummary(null);setMessage('已导入 '+data.newRecords+' 条记录、'+data.newFiles+' 份附件，保留已有记录 '+data.existing+' 条。');await refresh()}
      else{setFile(selected);setSummary(data)}
    }catch(e){setMessage(e instanceof Error?e.message:'请检查工作包格式')}finally{setBusy(false)}
  }
  return <section className="card importbox"><div><h2>本地数据导入</h2><p>选择部门工作包可预览新增数量。重复导入保留本机已编辑的记录。</p></div>
    <label className="btn filepick"><Upload size={15}/>选择工作包<input type="file" disabled={busy} accept=".json,.agpack" onChange={e=>{const f=e.target.files?.[0];e.target.value='';setSummary(null);setFile(null);if(f)submit(f,false)}}/></label>
    {summary&&file&&<div className="importpreview"><strong>{file.name}</strong><p>{Object.entries(summary.kinds).map(([k,n])=>labels[k]+' '+n).join(' · ')||'没有新增记录'} ｜ 附件 {summary.newFiles} 份 ｜ 已有 {summary.existing} 条</p><button className="btn primary" disabled={busy} onClick={()=>submit(file,true)}>确认导入本机</button></div>}
    {message&&<p role="status" className="importpreview">{message}</p>}
  </section>
}
