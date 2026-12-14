(function(root){
"use strict";
function validate(ch,docs){if(!docs.every(d=>d&&d.chapter_id===ch&&d.release_id===docs[0].release_id))throw Error("공식 데이터 릴리스 불일치");return docs;}
function maps(flow,abstraction,pipe,level,scenario){
 const p=abstraction.pipelines.find(x=>x.pipeline_id===pipe),l=p&&p.levels.find(x=>x.level===level);if(!l)return null;
 const occ=flow.occurrences.filter(x=>x.pipeline_id===pipe),owner=new Map(),groups=l.groups;
 for(const g of groups)for(const id of g.member_occurrence_ids){if(owner.has(id))throw Error("중복 그룹");owner.set(id,g.group_id);}
 if(occ.some(x=>!owner.has(x.occurrence_id))||owner.size!==occ.length)throw Error("그룹 누락");
 const by=new Map(flow.edges.map(e=>[e.edge_id,e])),pairs=new Map(),active=new Set(),internal={};
 scenario.occurrence_ids.forEach(id=>{if(owner.has(id))active.add(owner.get(id));});
 scenario.edge_ids.forEach((id,i)=>{const e=by.get(id);if(!e)throw Error("연결 누락");const a=owner.get(e.from),b=owner.get(e.to);if(!a||!b)throw Error("그룹 연결 누락");if(a===b){(internal[a]||(internal[a]=[])).push({id,step:i+1});return;}const key=JSON.stringify([a,b]);if(!pairs.has(key))pairs.set(key,{from:a,to:b,original:[]});pairs.get(key).original.push({id,step:i+1});});
 return {groups,stages:p.stages,edges:[...pairs.values()],active:[...active],internal};
}
function deep(ch,flow,symbolId){const o=flow.occurrences.find(x=>x.symbol_id===symbolId&&flow.scenarios.some(s=>s.occurrence_ids.includes(x.occurrence_id)));if(!o)return "";const sc=flow.scenarios.find(s=>s.occurrence_ids.includes(o.occurrence_id)&&s.modes.includes("FIXTURE"))||flow.scenarios.find(s=>s.occurrence_ids.includes(o.occurrence_id));const e=flow.edges;const step=sc.edge_ids.findIndex(id=>e.some(x=>x.edge_id===id&&(x.to===o.occurrence_id||x.from===o.occurrence_id)))+1;return "explorer.html#"+new URLSearchParams({view:"explorer",ch,pipeline:o.pipeline_id,mode:sc.modes.includes("FIXTURE")?"FIXTURE":sc.modes[0],scenario:sc.scenario_id,node:o.occurrence_id,step:String(step)});}
function source(s){return s&&s.source&&s.source.status==="PUBLIC_VERIFIED"&&/^https:\/\/github\.com\/GilbertMoon\/ai-agent-practice\/blob\/[0-9a-f]{40}\/.+#L\d+(-L\d+)?$/i.test(s.source.url||"")?s.source.url:"";}
function chunk(len,size,overlap){if(!Number.isInteger(size)||size<=0||overlap<0||overlap>=size)throw Error("Invalid chunk");let out=[];for(let start=0;start<len;start+=size-overlap){const end=Math.min(len,start+size);out.push({start,end});if(end===len)break;}return out;}
function context(rows,policy){let seen=new Set(),used=0,accepted=[],excluded=[];for(const r of rows){let why="";if(policy!=="all"&&seen.has(r.text))why="DUPLICATE_CONTENT";else if(policy==="budget"&&accepted.length>=2)why="BUDGET_ITEMS";else if(policy==="budget"&&used+r.text.length>120)why="BUDGET_CHARS";seen.add(r.text);if(why)excluded.push({id:r.id,why});else{accepted.push(r);used+=r.text.length;}}return {accepted,excluded,used};}
function occLink(ch,flow,id,scenario,mode){const o=flow.occurrences.find(x=>x.occurrence_id===id);if(!o||!scenario||o.pipeline_id!==scenario.pipeline_id||!scenario.modes.includes(mode))return "";const edgeById=new Map(flow.edges.map(e=>[e.edge_id,e]));const step=scenario.edge_ids.findIndex(id=>{const e=edgeById.get(id);return e&&(e.from===o.occurrence_id||e.to===o.occurrence_id);})+1;return "explorer.html#"+new URLSearchParams({view:"explorer",ch,pipeline:o.pipeline_id,mode,scenario:scenario.scenario_id,node:id,step:String(step)});}
function stepRecords(scenario,occurrence){return Array.isArray(scenario?.step_details)?scenario.step_details.filter(x=>x.occurrence_id===occurrence):[];}
function groupFor(data,id){return data.groups.find(g=>g.member_occurrence_ids.includes(id))||null;}
function contextLink(ch,flow,scenario,mode,ids){const set=new Set(ids);const by=new Map(flow.edges.map(e=>[e.edge_id,e]));const occurrence=scenario.occurrence_ids.find(id=>set.has(id));if(!occurrence)return "";return occLink(ch,flow,occurrence,scenario,mode);}
const api={validate,maps,deep,source,chunk,context,occLink,stepRecords,groupFor,contextLink};if(typeof module==="object"&&module.exports)module.exports=api;else root.WSCore=api;
})(typeof window!=="undefined"?window:globalThis);