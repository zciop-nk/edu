(function(root){
"use strict";
const registry=root.WSTopics;
function topic(ch,s){const key=registry.coverage[ch]?.[s.symbol_id];return key?{id:key,...registry.topics[key]}:null;}
function node(p,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;p.append(n);return n;}
function action(p,label,fn){const b=node(p,"button",label,"ws-button");b.type="button";b.onclick=fn;return b;}
function draw(parent,ch,s,d){const t=topic(ch,s),box=node(parent,"section",null,"ws-figure");node(box,"p","학습 포인트 · "+(t?.title||"공식 정보"),"ws-kicker");
 if(!t){node(box,"p","추가 교육 콘텐츠 검토 전이에요. 아래 공식 설명과 입출력을 먼저 확인하세요.");return;}
 node(box,"h3",t.why);
 const flow=node(box,"div",null,"ws-figure-flow");const parts=t.flow.split(/ → | \/ /);parts.forEach((v,i)=>{if(i)node(flow,"span",t.type==="compare"||t.type==="mode"?"·":"→","ws-arrow");node(flow,"div",v,"ws-figure-node");});
 if(t.type==="mode"&&d?.flow){const sc=d.flow.scenarios.filter(x=>x.pipeline_id==="query"&&x.scenario_key==="normal");const grid=node(box,"div",null,"ws-figure-modes");sc.forEach(x=>{const cell=node(grid,"div",null,"ws-cell");node(cell,"strong",x.modes.join(" / "));node(cell,"p",x.edge_ids.length+"개 실행 연결");node(cell,"p",Object.values(x.external_calls||{}).reduce((a,b)=>a+(+b||0),0)+"회 외부 호출 · 공식 경로","ws-meta");});}
 if(t.type==="vector"||t.type==="rank"){const a=node(box,"div",null,"ws-demo");node(a,"p","가상 후보 · 거리 오름차순","ws-meta");[["A",0.12],["B",0.28],["C",0.55],["D",0.8]].forEach(([n,v])=>{const r=node(a,"div",null,"ws-rank-row");node(r,"span",n);const tr=node(r,"div",null,"ws-rank-track"),b=node(tr,"span");b.style.width=v*100+"%";node(r,"span",String(v));});node(a,"p","가상 거리 예시이며 실제 검색 점수·정확도가 아니에요.","ws-meta");}
 if(t.type==="register"){const a=node(box,"div",null,"ws-actions");const o=node(box,"p","등록 결과를 선택해 보세요.","ws-meta");[["NEW_DOCUMENT","누락 청크 임베딩 → 저장 → 활성화"],["DUPLICATE","SKIPPED · 임베딩 0"],["VERSION_CHANGE_DEFERRED","BLOCKED · 임베딩 0"]].forEach(([k,v])=>action(a,k,()=>{o.textContent=v;}));}
 if(t.type==="chunk"||t.type==="context"){const a=node(box,"a","설정 변경을 직접 비교하기 ↗","ws-link");a.href="index.html#view=lab&ch="+encodeURIComponent(ch);}
 if(t.type==="screen"){const a=node(box,"div",null,"ws-screen-example");node(a,"strong","사용자 화면과 내부 처리");node(a,"p",t.impact);}
 const grid=node(box,"div",null,"ws-grid");for(const [k,v] of [["왜 중요한가요?",t.impact],["어떻게 검증하나요?",t.verify]]){const a=node(grid,"div",null,"ws-cell");node(a,"strong",k);node(a,"p",v);}
 node(box,"p","공식 심볼의 실제 역할: "+(s.description||"미명시"),"ws-meta");
 if(t.url){const a=node(box,"a","관련 기술 문서 ↗","ws-link");a.href=t.url;a.target="_blank";a.rel="noopener noreferrer";}
 node(box,"p","학습 보조 설명 · 실제 코드 실행이나 품질 실측이 아니에요.","ws-meta");
}
root.WSVisual={topic,draw};
})(window);