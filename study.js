/* Student learning support. Official JSON is read-only; no AI requests. */
(function(root){
"use strict";
var txt=function(v){return v==null?"":String(v);};
function context(c){
 var ids=c.scenario.edge_ids,n=Math.max(0,Math.min(ids.length,c.step||0)),e=c.edges[ids[n-1]]||null;
 var from=e&&c.occurrences[e.from],to=e&&c.occurrences[e.to],node=c.occurrences[c.node]||to||null;
 return {n:n,total:ids.length,edge:e,from:from,to:to,node:node,symbol:node&&c.symbols[node.symbol_id],block:c.blocks[c.block]||null,prev:c.edges[ids[n-2]]||null,next:c.edges[ids[n]]||null};
}
function modeRows(c){
 return ["MOCK","FIXTURE","LIVE"].map(function(m){
  var s=c.scenarios.find(function(x){return x.pipeline_id===c.pipeline.pipeline_id&&x.scenario_key==="normal"&&x.modes.indexOf(m)!==-1;});
  if(!s)return null;
  return {mode:m,steps:s.edge_ids.length,calls:Object.values(s.external_calls||{}).reduce(function(a,b){return a+(Number(b)||0);},0),result:txt((s.outcome||{}).result)};
 }).filter(Boolean);
}
function source(s){
 var u=s&&s.source&&s.source.url;
 return s&&s.source&&s.source.status==="PUBLIC_VERIFIED"&&typeof u==="string"&&/^https:\/\/github\.com\/GilbertMoon\/ai-agent-practice\/blob\/[a-f0-9]{40}\//i.test(u)?u:"";
}
var intents={
 easy:["더 쉽게","초보자가 이해할 수 있는 쉬운 말과 작은 예제로 설명해 줘. 전문 용어도 함께 알려 줘."],
 why:["왜 필요한지","이 단계가 왜 필요하고 앞뒤 단계와 어떻게 연결되는지, 빼거나 변경하면 무엇이 달라지는지 설명해 줘."],
 catchup:["놓친 내용","강의에서 이 부분을 놓쳤어. 선행 개념부터 현재 단계까지 순서대로 설명하고 확인 질문 하나를 내 줘."],
 debug:["오류 진단","실습 중 막혔어. 입력·처리·출력·실패 가능성을 나누어 점검 순서를 알려 줘. 코드와 오류를 보기 전 원인을 단정하지 마."],
 quiz:["이해 확인","실행 흐름, 기술 역할, 다음 단계 예측을 확인하는 질문을 한 번에 하나씩 내 줘. 내가 답하기 전 정답을 말하지 마."]
};
function label(o){return txt(o&&o.label)||"공개 설명 없음";}
function edgeText(c,e){return e?label(c.occurrences[e.from])+" → "+label(c.occurrences[e.to])+(e.label?" · "+e.label:""):"";}
function prompt(c,k){
 var x=context(c),s=x.symbol||{},b=x.block;
 return ["나는 Advanced RAG 수강생이야. "+(intents[k]||intents.easy)[1],
 "공식 강의 맥락 (정적 시각화, 실제 API 실행 기록 아님)",
 "챕터: "+txt(c.release.title||c.chapter)+" / 릴리스: "+txt(c.release.release_id),
 "경로: "+label(c.pipeline)+" / 모드: "+c.mode+" / 시나리오: "+label(c.scenario),
 "단계: "+x.n+"/"+x.total,x.edge&&"현재 연결: "+edgeText(c,x.edge),x.prev&&"직전 연결: "+edgeText(c,x.prev),x.next&&"다음 연결: "+edgeText(c,x.next),
 b&&"선택한 Building Block: "+b.label+" — "+txt(b.implementation_note),
 !b&&x.node&&"선택한 노드: "+label(x.node),!b&&s.description&&"공식 설명: "+s.description,
 !b&&s.input&&"입력: "+s.input,!b&&s.output&&"출력: "+s.output,!b&&source(s)&&"공개 소스: "+source(s),
 "공식 데이터와 일반적인 교육용 설명을 구분해 줘. 실제 코드를 확인할 수 없으면 추측하지 말고 필요한 코드를 요청해 줘. API 키나 개인 DB 정보를 요구하지 마."].filter(Boolean).join("\n");
}
function valid(c){return !!(c&&c.release&&c.pipeline&&c.scenario&&Array.isArray(c.scenario.edge_ids)&&c.edges&&c.occurrences&&c.symbols&&c.blocks&&Array.isArray(c.scenarios)&&Array.isArray(c.missions));}
var core={context:context,modeRows:modeRows,source:source,prompt:prompt,valid:valid};
if(typeof module==="object"&&module.exports){module.exports=core;return;}
var doc=root.document,entry=doc.getElementById("study-entry"),dialog=doc.getElementById("study-dialog");if(!entry||!dialog)return;
var current=null,view="catchup",intent="catchup",opener=null;
function add(p,tag,cls,value){var e=doc.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=txt(value);p.appendChild(e);return e;}
function btn(p,t,fn,primary){var b=add(p,"button","study-btn"+(primary?" study-primary":""),t);b.type="button";b.addEventListener("click",fn);return b;}
function link(p,t,url){var a=add(p,"a","study-link",t);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;}
function section(p,t){var s=add(p,"section","study-section");add(s,"h3","study-label",t);return s;}
function close(){if(dialog.open)dialog.close();}
function open(v,e){if(!current)return;opener=e.currentTarget;view=v;intent=v==="ai"?"easy":"catchup";current.pause();render();if(!dialog.open)dialog.showModal();dialog.querySelector(".study-close").focus();}
var line=add(entry,"div","study-line");add(line,"strong","","학습 지원");add(line,"span","study-meta","강의 중에도, 혼자 공부할 때도");
var actions=add(entry,"div","study-actions");
[["catchup","방금 놓쳤어요"],["guide","처음부터 따라 배우기"],["ai","AI에게 질문"],["overview","현재 흐름 한눈에"]].forEach(function(v,i){btn(actions,v[1],function(e){open(v[0],e);},i===0);});
var dock=doc.getElementById("h-flow"),quick=null;
if(dock){quick=doc.createElement("button");quick.className="study-btn study-quick";quick.type="button";quick.textContent="현재 단계 도움";quick.hidden=true;quick.addEventListener("click",function(e){open("catchup",e);});dock.insertAdjacentElement("afterend",quick);}
function bar(p,now,total){var b=add(p,"div","study-progress");b.setAttribute("role","progressbar");b.setAttribute("aria-label","단계 수");b.setAttribute("aria-valuemin","0");b.setAttribute("aria-valuemax",String(total||1));b.setAttribute("aria-valuenow",String(now));add(b,"span","").style.width=(total?now/total*100:0)+"%";}
function flow(p,c,x){
 var s=section(p,"흐름 속 현재 위치"),stat=add(s,"div","study-stat");add(stat,"strong","study-number",x.n+" / "+x.total);add(stat,"span","study-meta",c.mode+" · "+label(c.scenario));bar(s,x.n,x.total);
 var grid=add(s,"div","study-flow");
 [["직전",x.prev,x.n-1],["현재",x.edge,x.n],["다음",x.next,x.n+1]].forEach(function(v,i){var b=add(grid,"div","study-cell"+(i===1?" study-current":""));add(b,"span","study-meta",v[0]);add(b,"p","",edgeText(c,v[1])||(i===1?"실행 시작 전":"해당 단계 없음"));if(v[1])btn(b,v[2]+"단계 보기",function(){close();c.navigate(v[2]);});});
 var target=x.block||x.symbol;
 if(target){var d=section(p,x.block?"선택한 Building Block":"선택한 함수 · 노드");add(d,"h4","study-heading",x.block?x.block.label:label(x.node));add(d,"p","",txt(x.block?target.implementation_note:target.description)||"공개 설명 없음");
 if(!x.block){var io=add(d,"div","study-io");[["입력",target.input],["출력",target.output]].forEach(function(v){var box=add(io,"div","study-cell");add(box,"span","study-meta",v[0]);add(box,"p","",txt(v[1])||"공개 데이터에 명시되지 않음");});
 var u=source(target);if(u)link(d,"공식 GitHub 소스 ↗",u);var bs=add(d,"div","study-actions");(target.block_ids||[]).forEach(function(id){if(c.blocks[id])btn(bs,c.blocks[id].label+" 보기",function(){close();c.selectBlock(id);});});}}
 var a=add(s,"div","study-actions");btn(a,"쉽게 설명 보면서 따라가기",function(){close();c.easy();},true);if(x.n>0)btn(a,"직전 단계부터 보기",function(){close();c.navigate(x.n-1);});
 add(s,"p","study-meta","공식 연결을 보여 줍니다. 실제 API나 DB는 호출하지 않아요.");
}
function guide(p,c){
 if(c.chapter!=="ch02"){var g=section(p,"강의별 학습 순서"),a=link(g,"현재 강의 학습 공간","index.html#view=chapter&ch="+encodeURIComponent(c.chapter));a.target="_self";add(g,"p","","챕터에 맞는 학습 순서를 이용하세요.");return;}
 var s=section(p,"튜터님 권장 순서"),done=((typeof c.missionState==="function"?c.missionState():c.missionState)||{}).done||{},next=c.missions.find(function(m){return !done[m.n];});
 add(s,"p","","결석했거나 처음 배우는 경우 전체 흐름부터 시작해요. 기존 미션과 확인 질문으로 연결됩니다.");
 var rows=add(s,"ol","study-list");
 c.missions.forEach(function(m,i){var li=add(rows,"li","study-guide-row");add(li,"span","study-index",String(i+1).padStart(2,"0"));var t=add(li,"div","study-guide-text");add(t,"strong","",m.t);add(t,"span","study-meta",done[m.n]?"완료 표시함":"아직 완료 표시 없음");btn(li,"열기",function(){close();c.mission(m.n);});});
 var a=add(s,"div","study-actions");if(next)btn(a,"이어서 배우기 · "+next.t,function(){close();c.mission(next.n);},true);if(c.missions.length)btn(a,"첫 미션부터 보기",function(){close();c.mission(c.missions[0].n);});
 if(c.chapter==="ch02"){var r=section(p,"강의 자료");link(r,"Chapter 02 강의 블로그 ↗","https://blog.naver.com/dev-dog/224509489270");link(r,"튜터님 원본 탐색기 ↗","https://gilbertmoon.github.io/ai-agent-practice/architecture/chapter02/");add(r,"p","study-meta","구두 강의 전체를 대체하지 않아요. 공식 강의안 및 코드와 함께 학습하세요.");}
}
function modes(p,c){
 var s=section(p,"모드별 정상 시나리오 비교"),rows=modeRows(c);
 if(!rows.length){add(s,"p","","이 경로에는 비교할 정상 시나리오가 없어요.");return;}
 var max=Math.max.apply(null,rows.map(function(r){return r.steps;}))||1;
 rows.forEach(function(r){var row=add(s,"div","study-mode-row"),top=add(row,"div","study-stat");add(top,"strong","",r.mode);add(top,"span","study-meta",r.steps+"단계");bar(row,r.steps,max);add(row,"p","study-meta",r.result+" · 경로상 외부 호출 "+r.calls+"회");});
 add(s,"p","study-meta","공식 경로의 단계 수와 예정 호출 수입니다. 속도·비용·성능 실측이 아니에요.");
}
function ai(p,c){
 var s=section(p,"AI에게 물어보기");add(s,"p","","현재 학습 맥락이 포함된 질문이에요. 자동 전송하지 않아요.");
 var opts=add(s,"div","study-actions"),area=add(s,"textarea","study-prompt");area.rows=7;area.readOnly=true;area.setAttribute("aria-label","AI 질문 프롬프트");
 var status=add(s,"p","study-meta");status.setAttribute("role","status");var buttons={};
 function refresh(){area.value=prompt(c,intent);Object.keys(buttons).forEach(function(k){buttons[k].setAttribute("aria-pressed",String(k===intent));});status.textContent="";}
 Object.keys(intents).forEach(function(k){buttons[k]=btn(opts,intents[k][0],function(){intent=k;refresh();});});refresh();
 var a=add(s,"div","study-actions");
 function manual(){area.focus();area.select();status.textContent="텍스트를 선택했어요. 직접 복사해 주세요.";}
 btn(a,"프롬프트 복사",function(){if(root.navigator.clipboard&&root.isSecureContext)root.navigator.clipboard.writeText(area.value).then(function(){status.textContent="복사했어요. 원하는 AI에 붙여넣으세요.";},manual);else manual();},true);
 link(a,"ChatGPT 열기 ↗","https://chatgpt.com/");link(a,"Gemini 열기 ↗","https://gemini.google.com/");
 add(s,"p","study-meta","AI 답변은 공식 코드와 대조하세요. API 키·개인 DB 정보·비공개 소스는 붙여넣지 마세요.");
}
function render(){
 var c=current;if(!c)return;dialog.replaceChildren();
 var h=add(dialog,"header","study-head"),copy=add(h,"div","study-head-copy");add(copy,"span","study-meta","학습 지원 · "+txt(c.release.title||c.chapter));var title=add(copy,"h2","study-title",{catchup:"놓친 부분부터 이해하기",guide:"처음부터 따라 배우기",ai:"AI에게 질문하기",overview:"현재 실행 흐름 한눈에"}[view]);title.id="study-title";var b=btn(h,"닫기",close);b.classList.add("study-close");
 var p=add(dialog,"div","study-content");if(view==="guide")guide(p,c);else if(view==="ai")ai(p,c);else{flow(p,c,context(c));if(view==="overview")modes(p,c);else ai(p,c);}
 var f=add(dialog,"footer","study-foot");add(f,"span","study-meta","공식 데이터 "+txt(c.release.release_id)+" · 학습 안내는 별도 교육용 해석");btn(f,"탐색기로 돌아가기",close);
}
dialog.addEventListener("close",function(){if(opener&&opener.isConnected)opener.focus();});
root.EduStudy={update:function(c){current=valid(c)?c:null;entry.hidden=!current;if(quick)quick.hidden=!current;if(!current)close();}};
})(typeof window!=="undefined"?window:globalThis);
