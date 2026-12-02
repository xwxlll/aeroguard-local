import type {Entry} from './model';
export function RoundObservations({round,rows,change}:{round:Entry,rows:Entry[],change:(v:Record<string,any>)=>void}){
 const observations=round.observations||{};
 const candidates=rows.filter(r=>r.kind==='issue'&&(r.system===round.system||observations[r.id]));
 function update(id:string,values:object){change({...observations,[id]:{...observations[id],...values}})}
 return <div className="wide roundissues"><h3>本批次核查清单</h3><p>选择关联问题，逐条记录本轮实际结果与证据编号。</p>{!candidates.length&&<p>请先选择已有问题所属系统，或前往漏洞整改登记问题。</p>}
 {candidates.map(r=>{const obs=observations[r.id];return <div className="observation" key={r.id}><label className="chooseissue"><input type="checkbox" checked={!!obs} onChange={e=>{if(e.target.checked)update(r.id,{result:'待核查',note:'',evidence:''});else{const next={...observations};delete next[r.id];change(next)}}}/>{r.name}</label>
 {obs&&<div className="obsfields"><label>本轮核查结果<select value={obs.result} onChange={e=>update(r.id,{result:e.target.value})}>{['待核查','本轮确认','本轮未发现','无法验证','超出范围'].map(s=><option key={s}>{s}</option>)}</select></label>
 <label>本轮证据编号<input value={obs.evidence||''} onChange={e=>update(r.id,{evidence:e.target.value})} required={obs.result==='本轮确认'}/></label><label className="wide">实际结果或限制<textarea value={obs.note} onChange={e=>update(r.id,{note:e.target.value})} required={obs.result!=='待核查'} maxLength={1500}/></label></div>}</div>})}</div>
}
