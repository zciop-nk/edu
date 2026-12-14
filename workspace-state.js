(function(root){
"use strict";
const prefix="ws13:";
function read(store,key,fallback=null){try{return JSON.parse(store.getItem(key)||"null")??fallback;}catch{return fallback;}}
function write(store,key,value){try{store.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
function returnRoute(raw,ch){if(typeof raw!=="string"||raw.length>500)return "";const p=new URLSearchParams(raw.replace(/^#/,""));if(!["chapter","lesson","concepts","map","lab"].includes(p.get("view"))||p.get("ch")!==ch)return "";const out=new URLSearchParams({view:p.get("view"),ch});for(const k of ["step","symbol","concept"])if(p.has(k)&&/^[\w.:-]{1,180}$/.test(p.get(k)))out.set(k,p.get(k));return "#"+out;}
function routeKey(hash){const p=new URLSearchParams(String(hash||"").replace(/^#/,""));p.sort();return p.toString();}
function saveView(store,key,value){return write(store,prefix+key,value);}
function getView(store,key){return read(store,prefix+key,null);}
function missionDone(store,ch,index){if(ch==="ch02"&&index>=0&&index<6){const m=read(store,"edu-mission-v2",{})[ch];if(m?.done&&Object.hasOwn(m.done,index+1))return !!m.done[index+1];}return read(store,"ws-learn-v1",{})[ch+":lesson:"+index]===true;}
function setMission(store,ch,index,done){const a=read(store,"ws-learn-v1",{});a[ch+":lesson:"+index]=!!done;if(ch==="ch02"&&index>=0&&index<6){const all=read(store,"edu-mission-v2",{}),m=all[ch]||{};m.done=m.done||{};m.done[index+1]=done?Date.now():false;all[ch]=m;if(!write(store,"edu-mission-v2",all))return false;}return write(store,"ws-learn-v1",a);}
function camera(v){return Array.isArray(v)&&v.length===4&&v.every(Number.isFinite)&&v[2]>0&&v[3]>0?v.slice():null;}
function courseRegistry(items){const ids=new Set(),out=[];for(const c of items){if(!c||typeof c.id!=="string"||!/^[a-z0-9-]+$/.test(c.id)||ids.has(c.id)||!Array.isArray(c.lessons)||typeof c.title!=="string")throw Error("invalid course");ids.add(c.id);const lessonIds=new Set();for(const l of c.lessons){if(!l||typeof l.id!=="string"||lessonIds.has(l.id)||typeof l.title!=="string"||!Array.isArray(l.tools)||l.tools.some(t=>!["architecture","interactive","reading"].includes(t)))throw Error("invalid lesson");lessonIds.add(l.id);}out.push({...c,lessons:c.lessons.map(l=>({...l,tools:[...l.tools]}))});}return out;}
function courseFromRegistry(chapters){return courseRegistry([{id:"advanced-rag",title:"Advanced RAG",lessons:chapters.map(c=>({id:c.chapter_id,title:c.title,status:c.status,tools:c.status==="PUBLISHED"?["reading","architecture","interactive"]:["reading"]}))}]);}
function figurePolicy(ch,s,topic){
if(!topic)return "official-only";
const id=s.symbol_id||"";
if(["DATA_OBJECT","OBJECT","CALLBACK","REACT_HOOK","UI_ELEMENT"].includes(s.kind)&&!/RAG_PROMPT|ANSWER_PARSER|planner|retriever$|verifier$|ui\.question|ui\.answer|ui\.ask_button/.test(id))return "reference";
if(/embedding_model_name|hash_embed|validate_rows|parse_error_summary|parse_citations|utf8_json|source_view|build_response|\.tokens$|\.avgdl$|\.doc_tokens$|\.doc_concepts$|\.codes$|\.facets$|\.covers$|\.check_chunk_ids$/.test(id))return "reference";
if(topic.type==="screen"&&s.location!=="BROWSER")return "reference";
if(id==="sym.lab.topk")return "topk";
return "concept";
}
const api={read,write,returnRoute,routeKey,saveView,getView,missionDone,setMission,camera,courseRegistry,courseFromRegistry,figurePolicy};if(typeof module==="object"&&module.exports)module.exports=api;else root.WSState=api;
})(typeof window!=="undefined"?window:globalThis);