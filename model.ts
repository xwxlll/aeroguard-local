export type Kind="asset"|"issue"|"check"|"doc"|"plan"|"round";
export type Entry={id:string,kind:Kind,rev:number,name:string,history?:{date:string,result:string,note:string,owner:string,evidence?:string}[],[k:string]:any};
export const unknown="待确认";
export const assetTypes=["业务系统","无人机","地面站","云平台","服务器","数据库","中间件","业务服务","其他"];
export const levels=["严重","高危","中高","中危","低危","信息",unknown];
export const states=["待整改","整改中","待复测","已关闭","历史归档","范围说明","待核实",unknown];
export const checks=["代码审计","依赖检查","敏感信息扫描","容器安全","HTTP 安全"];
export const docTypes=["渗透测试报告","整改通知","月报","工作计划","复测证据","其他资料"];
export const workStates=["待开展","进行中","已完成"];
export const dateNow=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
const checkNames=["Java 代码安全审计","多模块依赖检查","敏感信息扫描","容器配置核查","HTTP 安全检查"];
const scopes=["Java / Spring Cloud","Maven / Vue2","代码与配置文件","容器镜像与部署配置","网关与业务接口"];
const methods=["审阅身份校验、权限注解与服务端授权逻辑，记录模块、文件和行号。","整理 Maven 父子模块与前端依赖清单，核对锁定版本与组件公告。","检查配置及代码中的凭据引用，留存脱敏的路径与修复说明。","核对基础镜像、运行用户、挂载与资源权限。","核对 HTTP 响应头、跨域配置、会话属性和已授权的接口清单。"];
export const initial:Entry[]=[
...checks.map((category,i)=>({id:"check-"+i,kind:"check" as Kind,rev:0,name:checkNames[i],category,scope:scopes[i],notes:methods[i],status:"待开展",system:"无人机巡检系统",owner:unknown})),
...[["确认系统资产与负责人","资产梳理"],["核对测试与授权范围","范围确认"],["梳理巡检业务与技术架构","学习任务"]].map(([name,category],i)=>({id:"plan-"+i,kind:"plan" as Kind,rev:0,name,category,status:"待开展",system:"无人机巡检系统",owner:unknown}))
];
export function mergeRows(rows:Entry[]){const map=new Map(initial.map(r=>[r.id,r]));rows.forEach(r=>map.set(r.id,r));return Array.from(map.values())}
