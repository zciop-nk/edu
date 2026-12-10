const test=require("node:test"),a=require("node:assert/strict"),s=require("../study.js");
function fixture(){return {chapter:"ch02",release:{title:"Chapter 02",release_id:"r1"},pipeline:{pipeline_id:"query",label:"Query"},mode:"FIXTURE",scenario:{label:"정상",edge_ids:["e"]},step:1,occurrences:{a:{label:"질문"},b:{label:"모델",symbol_id:"b"}},symbols:{b:{description:"설명",input:"질문",output:"답"}},blocks:{},edges:{e:{from:"a",to:"b",label:"전달"}},scenarios:[{pipeline_id:"query",scenario_key:"normal",modes:["FIXTURE"],edge_ids:["e"],external_calls:{chat_api:0},outcome:{result:"답변"}}],missions:[]};}
test("current and bounds",()=>{const c=fixture();a.equal(s.context(c).to.label,"모델");c.step=99;a.equal(s.context(c).n,1);c.step=0;a.equal(s.context(c).edge,null);});
test("grounded prompt",()=>{const p=s.prompt(fixture(),"catchup");a.match(p,/Chapter 02/);a.match(p,/질문 → 모델/);a.match(p,/추측하지/);});
test("mode metrics",()=>a.deepEqual(s.modeRows(fixture()),[{mode:"FIXTURE",steps:1,calls:0,result:"답변"}]));
test("source allowlist",()=>{a.equal(s.source({source:{status:"NOT_PUBLIC",url:"https://example.com"}}),"");a.equal(s.source({source:{status:"PUBLIC_VERIFIED",url:"javascript:alert(1)"}}),"");});
test("validate context",()=>{a.equal(s.valid(null),false);a.equal(s.valid(fixture()),true);});

test("missing source metadata is safe",()=>{a.equal(s.source({description:"no source"}),"");a.doesNotThrow(()=>s.prompt(fixture(),"easy"));});
