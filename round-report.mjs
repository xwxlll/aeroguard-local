// A small, dependency-free OOXML report writer. All source values are escaped.
const clean=v=>String(v||'待确认').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function para(value,style=''){
  const text=String(value||'待确认').split(/\r?\n/).map(v=>'<w:r><w:t xml:space="preserve">'+clean(v)+'</w:t></w:r>').join('<w:r><w:br/></w:r>');
  return '<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+text+'</w:p>';
}
function table(rows){return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+['top','bottom','left','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="C9D6CF"/>').join('')+'</w:tblBorders></w:tblPr>'+rows.map((r,i)=>'<w:tr>'+r.map(c=>'<w:tc><w:tcPr>'+(i?'':'<w:shd w:fill="E6F2EC"/>')+'</w:tcPr>'+para(c)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'}
const crcTable=Array.from({length:256},(_,value)=>{for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0);return value>>>0});
function zip(parts){
  const local=[],central=[];let offset=0;
  for(const [path,xml] of Object.entries(parts)){
    const name=Buffer.from(path),data=Buffer.from(xml);let crc=0xffffffff;
    for(const b of data)crc=crcTable[(crc^b)&255]^(crc>>>8);
    const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(33,12);h.writeUInt32LE((crc^0xffffffff)>>>0,14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(name.length,26);
    const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);h.copy(c,6,4,30);c.writeUInt32LE(offset,42);central.push(c,name);local.push(h,name,data);offset+=h.length+name.length+data.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(central.length/2,8);end.writeUInt16LE(central.length/2,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,directory,end]);
}
export function createRoundReport(round,rows){
  const issues=new Map(rows.filter(r=>r.kind==='issue').map(r=>[r.id,r]));
  const linked=Object.entries(round.observations||{}).map(([id,o])=>[issues.get(id),o]).filter(([r])=>r);
  const confirmed=linked.filter(([,o])=>o.result==='本轮确认');
  const parts=[para('网络安全自查与整改报告','Title'),para(round.name),para('一、批次与测试范围','Heading1'),table([['项目','记录'],['所属系统',round.system],['批次状态',round.status],['测试日期 / 人员',(round.testedOn||'待确认')+' / '+(round.owner||'待确认')],['环境 / 版本',[round.environment,round.version].filter(Boolean).join(' / ')],['测试范围',round.scope],['授权依据与边界',round.authorization],['方法及工具',round.method],['测试限制',round.limits]]),para('二、问题汇总','Heading1'),para('关联 '+linked.length+' 条，本轮确认 '+confirmed.length+' 条。未核查和无法验证的条目不计入本轮确认数。')];
  if(linked.length)parts.push(table([['编号 / 问题','等级','本轮结果','整改状态'],...linked.map(([r,o])=>[r.name,r.level,o.result,r.status])]));
  parts.push(para('三、问题详情与整改','Heading1'));
  if(!linked.length)parts.push(para('本批次尚未关联问题。'));
  for(const [r,o] of linked)parts.push(para(r.name,'Heading2'),table([['项目','记录'],['原始来源',r.sourceRef||r.sourceStatus],['位置 / 接口',[r.code,r.endpoint].filter(Boolean).join(' / ')],['问题说明及修复措施',r.notes],['本轮实际结果',o.result+' · '+(o.note||'待补充记录')],['负责人 / 截止日期',(r.owner||'待确认')+' / '+(r.deadline||'待确认')],['复测历史',(r.history||[]).map(h=>[h.date,h.owner,h.result,h.note,h.evidence].filter(Boolean).join(' · ')).join('\n')||'本台账暂无复测记录']]));
  parts.push(para('四、证据索引','Heading1'));for(const [r,o] of linked){const doc=rows.find(x=>x.id===r.evidenceId);parts.push(para(r.name+' ｜ '+[o.evidence,doc?.name].filter(Boolean).join(' / ')+(o.evidence||doc?'':'待补充本轮证据')))}
  if(!linked.length)parts.push(para('暂无本轮证据。'));
  parts.push(para('五、限制与后续安排','Heading1'),para(round.limits||'限制待确认'),para(round.notes||'整改交付与下一步安排待确认'));
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main', rel='http://schemas.openxmlformats.org/package/2006/relationships',office='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  return zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+office+'officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels':'<Relationships xmlns="'+rel+'"><Relationship Id="r1" Type="'+office+'styles" Target="styles.xml"/></Relationships>',
    'word/styles.xml':'<w:styles xmlns:w="'+ns+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>'+[['Title',34],['Heading1',28],['Heading2',24]].map(([s,n])=>'<w:style w:type="paragraph" w:styleId="'+s+'"><w:name w:val="'+s+'"/><w:pPr><w:keepNext/><w:spacing w:before="180" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="'+n+'"/></w:rPr></w:style>').join('')+'</w:styles>',
    'word/document.xml':'<w:document xmlns:w="'+ns+'"><w:body>'+parts.join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:bottom="1200" w:left="1200" w:right="1200"/></w:sectPr></w:body></w:document>'});
}
