/* 화면으로 보기: 사용자에게 보이는 상태와 내부 처리를 구분한다.
   ch02 공개 실행 흐름 + 고정 완료 코드 src.jsx 기준. 정적 설명이며 실제 실행하지 않는다. */
(function(root){
"use strict";
var groups=[
["e-render-question","질문 입력칸이 만들어져요.","아직 질문을 보내지 않았어요."],
["e-render-ask","질문 버튼이 화면에 나타나요.","질문을 입력하고 실행할 준비가 됐어요."],
["e-submit","질문 버튼을 누르면 ask()가 실행돼요.","버튼이 비활성화되고 요청 처리 중 표시가 시작돼요."],
["e-ask-call e-post","입력한 질문과 선택한 모드를 서버에 전달해요.","사용자는 답을 기다려요. 아직 검색 결과는 보이지 않아요."],
["e-validated","서버가 질문 형식을 확인하고 요청을 받아들여요.","입력이 올바르면 처리가 계속돼요."],
["e-mode","어떤 실행 모드로 처리할지 결정해요.","선택한 MOCK·FIXTURE·LIVE에 따라 답변을 만드는 과정이 달라져요."],
["e-mode-live e-live-slot-call e-live-slot-ok e-live-ok","LIVE를 실행할 권한과 호출 한도를 확인해요.","실제 외부 서비스를 사용하기 전에 허용된 요청인지 확인해요."],
["e-recorder","모델 호출 정보를 기록할 준비를 해요.","나중에 화면에서 외부 호출 수를 확인하는 데 연결돼요."],
["e-route-call e-isreg-call e-isreg-ret e-route-ret","질문이 법령인지 예방인지 분류해요.","최종 답변의 라우트 표시와 연결돼요."],
["e-retrieve-call e-retrieve-mode","질문에 답할 근거를 찾기 위해 검색 경로를 선택해요.","화면은 아직 처리 중이에요. 모델 답변이 만들어진 것은 아니에요."],
["e-retrieve-mock-ret","MOCK에서는 검색하지 않고 빈 목록을 반환해요.","정상적으로 연결되어도 근거가 없어서 답변이 보류될 수 있어요."],
["e-retrieve-fixture-call e-retrieve-fixture-ret","준비된 합성 근거를 검색 결과로 사용해요.","실제 문서를 검색하지 않고도 근거가 붙는 답변 흐름을 공부할 수 있어요."],
["e-retrieve-live-call e-load-db-call e-load-db-ret e-emb-name-call","LIVE 검색을 위해 DB 설정과 임베딩 모델을 확인해요.","아직 근거가 화면에 나타나지 않아요."],
["e-connect-call e-db-connect e-db-connect-ret e-verify-call e-identity-q e-identity-r e-setlocal-q e-connect-ret","DB에 연결하고 계정·스키마 및 실행 조건을 확인해요.","내 자료를 올바른 저장소에서 찾기 위한 단계예요. 연결 자체가 검색 성공을 뜻하지는 않아요."],
["e-embed-call e-embed-lib e-emb-req","질문을 숫자 벡터로 바꾸도록 임베딩 서비스에 요청해요.","질문의 단어가 달라도 의미가 비슷한 자료를 찾기 위한 준비예요."],
["e-emb-resp e-embed-ret","질문의 벡터를 받아 올바른 형식인지 확인해요.","아직 답변이나 근거가 보이지 않아요. 이제 유사한 문서를 찾을 수 있어요."],
["e-search-call e-schema-obj e-search-q","질문 벡터와 유사한 문서를 개인 스키마에서 검색해요.","답변 아래에 표시될 근거 후보를 찾는 과정이에요."],
["e-search-r e-validate-rows-call e-validate-rows-ret e-retrieve-live-ret e-retrieve-ret","검색 후보를 받아 형식을 검증하고 근거 목록을 정리해요.","검색 후보가 있다는 것과 실제 답변에서 인용됐다는 것은 달라요."],
["e-evidence-check","찾은 근거가 있는지 확인해요.","근거가 없다면 답변을 지어내지 않고 보류하는 경로로 이어져요."],
["e-select-call e-create-openai e-select-ret","답변을 만들 모델을 선택해요.","FIXTURE는 가짜 모델, LIVE는 실제 모델을 사용하는 경로예요."],
["e-gen-call","질문과 검색 근거를 이용해 답변 생성 단계에 들어가요.","지금은 아직 결과가 도착하지 않았어요."],
["e-gen-noev-ret","근거가 없어서 모델을 부르지 않고 답변을 보류해요.","나중에 HTTP 200이더라도 답변 보류와 근거 없음이 표시될 수 있어요."],
["e-build-chain-call e-build-chain-ret e-invoke-call","프롬프트·모델·출력 처리를 연결하고 체인을 실행해요.","답변이 만들어지는 처리 순서예요. 화면에는 아직 결과가 표시되지 않아요."],
["e-prompt-input","질문과 라우트, 검색 근거를 모델 입력에 맞게 묶어요.","모델이 어떤 자료를 보고 답해야 할지 정해 주는 준비예요."],
["e-prompt-value","묶은 데이터를 프롬프트 메시지 형태로 바꿔요.","사용자가 입력한 질문만 모델에 전달하는 것이 아니라 근거도 함께 전달하는 흐름이에요."],
["e-prompt-to-fixture","합성 모델에 프롬프트를 전달해요.","실제 LLM을 호출하지 않아도 답변 형식을 연습할 수 있어요."],
["e-fixture-to-parser","합성 모델의 응답을 출력 처리 단계로 전달해요.","가짜 모델의 결과가 화면에 바로 표시되는 것이 아니에요."],
["e-prompt-to-chat e-cb-start e-chat-req","실제 모델에 프롬프트를 전달하고 호출 정보를 기록해요.","답변 생성에 필요한 외부 요청이에요. 이 탐색기에서 실제 호출하지는 않아요."],
["e-chat-resp e-cb-end e-chat-to-parser","모델 응답과 사용량을 받아 출력 처리로 넘겨요.","모델이 답했다고 해서 화면에 그대로 보이는 것은 아니에요."],
["e-parser-schema e-parser-ret","모델 응답이 약속한 구조를 지켰는지 검증해요.","잘못된 응답 형식이 그대로 화면에 나타나는 것을 막기 위한 단계예요."],
["e-parser-err e-err-summary-call e-err-summary-ret","출력 구조가 잘못된 경우 오류 위치와 종류를 정리해요.","답변 대신 보류나 검증 오류 정보가 전달될 수 있어요."],
["e-validate-call e-citations-call e-citations-ret e-validate-ret","답변에 사용된 인용 표시와 검색 후보 ID를 대조해요.","화면에는 검색 후보 전체와 실제 인용된 근거가 구분돼요. 답변의 사실 정확성까지 보장하는 검사는 아니에요."],
["e-validate-err-unknown e-validate-err-contract","검색되지 않은 출처 또는 인용 형식 위반을 발견해요.","답변이 보류되고 검증 위반 정보가 표시될 수 있어요."],
["e-gen-ret e-build-resp-call e-resp-to-mw","답변·근거·검증·사용량을 화면이 읽을 수 있는 응답으로 묶어요.","서버에서 결과를 준비했지만 브라우저에는 아직 표시되지 않았어요."],
["e-http-200 e-http-error","서버의 HTTP 응답이 브라우저에 도착해요.","응답을 받는 것과 화면에 결과를 그리는 것은 서로 다른 단계예요."],
["e-body-read-fail","HTTP 상태와 헤더는 받았지만 본문을 끝까지 읽지 못했어요.","부분 응답을 답변으로 해석하지 않아요. 이후 전송 오류 상태가 표시돼요."],
["e-err-network","서버 응답을 받지 못하고 연결 요청이 실패했어요.","이후 HTTP 응답 없음이라는 네트워크 오류가 표시돼요."],
["e-err-422","요청 형식이 올바르지 않아 서버가 거부해요.","이후 HTTP 422와 오류 상세가 표시돼요."],
["e-err-403","LIVE 실행 권한 또는 설정을 통과하지 못했어요.","이후 HTTP 403이 표시돼요. 검색이나 모델을 진행하지 않아요."],
["e-live-slot-full e-err-429","허용된 LIVE 호출 한도를 넘겼어요.","이후 HTTP 429가 표시돼요."],
["e-err-identity","DB 계정이나 스키마 검증에 실패했어요.","잘못된 데이터에 접근하지 않도록 처리를 중단하는 경로예요."],
["e-err-chat","모델 호출 중 오류가 발생했어요.","정상 답변이 아니라 서버 오류 경로로 이어져요."],
["e-err-503","서버가 실행 실패 응답과 추적 ID를 준비해요.","이후 HTTP 503과 제공된 추적 정보로 실패 여부를 확인할 수 있어요."],
["e-resp-to-set e-set-state","브라우저가 받은 결과를 React 상태에 저장해요.","화면을 다시 그릴 준비를 해요. 아직 최종 답변 표시 단계와 구분해요."],
["e-status-line","응답 상태를 사용자에게 보여 줄 문장으로 바꿔요.","HTTP 성공·오류, 연결 실패, 본문 수신 실패를 구분해요."],
["e-status-ui","상태 줄을 화면에 표시해요.","HTTP 상태나 전송 오류를 직접 확인할 수 있어요."],
["e-answer-render","AnswerView가 응답 본문에 따라 표시할 내용을 구성해요.","답변과 근거가 있는지, 오류 상세가 있는지에 따라 표시 내용이 달라져요."],
["e-answer-ui","답변·검색 후보·인용·검증 정보 또는 오류 상세를 화면에 표시해요.","검색 후보와 실제 인용을 구분할 수 있어요. 본문이 없다면 답변 영역이 표시되지 않아요."],
["e-x-render e-x-render-btn","실행 방식 비교 영역과 실행 버튼이 나타나요.","질문 답변 화면이 아니라 LCEL 실행 방식 비교 실습이에요."],
["e-x-click e-x-post e-x-call","비교 실행 버튼을 누르고 서버에 실습을 요청해요.","실행 중 상태에서 결과 표가 돌아오기를 기다려요."],
["e-x-inv","invoke는 합성 입력을 하나씩 실행해요.","비교 표의 기준 실행 방식이에요."],
["e-x-bat","batch는 여러 합성 입력을 묶어서 실행해요.","나중에 출력 수·시간·invoke와 동일한 결과인지 비교할 수 있어요."],
["e-x-ainv","ainvoke는 비동기 방식으로 합성 입력을 처리해요.","여러 입력의 처리 방식 차이를 결과 표에서 확인해요."],
["e-x-str","stream은 결과를 조각 단위로 반환하는 방식을 실습해요.","비교 표에서 첫 조각과 전체 시간을 확인해요. 이 실습 화면에 실제 채팅 스트리밍이 표시되는 것은 아니에요."],
["e-x-ret e-x-to-mw e-x-200 e-x-set e-x-rerender","실행 방식별 비교 결과를 브라우저에 전달하고 상태를 갱신해요.","아직 비교 표 표시 단계와 구분해요."],
["e-x-table","실행 방식별 출력 수·시간·동일 여부가 표로 표시돼요.","이 탐색기는 실제 시간 수치를 실행하거나 측정하지 않아요."],
["e-o-ctx e-o-inv","승인된 별도 스크립트에서 합성 체인을 실행하고 기록을 준비해요.","질문 화면에서 발생하는 동작이 아니에요."],
["e-o-send","합성 실행 기록을 LangSmith로 전송하는 경로예요.","승인된 실습에서 운영 기록을 확인하는 용도예요. 이 탐색기는 전송하지 않아요."],
["e-o-read e-o-read-req e-o-read-resp","저장된 실행 기록을 다시 읽고 상태와 하위 단계를 확인해요.","실행을 추적하는 별도 실습이며 답변 화면의 변화는 아니에요."],
["e-i-read","문서를 읽어 작은 청크로 나눠요.","질문하기 전에 검색할 자료를 준비하는 과정이에요."],
["e-i-emb-req e-i-emb-resp","문서 청크를 숫자 벡터로 바꾸는 과정이에요.","나중에 비슷한 의미의 질문으로 자료를 찾기 위한 준비예요."],
["e-i-db-connect e-i-db-insert e-i-store","문서 청크와 벡터를 DB에 저장해요.","아직 질문 답변 화면을 사용하는 단계가 아니에요."],
["e-i-handoff","저장한 자료를 Chapter 02 검색에서 활용해요.","나중에 질문과 관련된 근거를 찾을 수 있도록 연결되는 과정이에요."]
];
var table={};groups.forEach(function(g){g[0].split(" ").forEach(function(id){table[id]=g.slice(1);});});
function build(c){
 var sc=c.scenario,ids=sc.edge_ids||[],n=Math.max(0,Math.min(ids.length,Number(c.step)||0)),id=ids[n-1],seen=ids.slice(0,n),has=function(k){return seen.indexOf(k)!==-1;};
 var edge=c.edges[id]||null,from=edge&&c.occurrences[edge.from],to=edge&&c.occurrences[edge.to],s=to&&c.symbols[to.symbol_id];
 var is3=c.chapter==="ch03",known=c.chapter==="ch02"||is3,p=sc.pipeline_id,specific=c.chapter==="ch02"&&table[id],query=known&&p==="query",lab=c.chapter==="ch02"&&p==="exec-compare";
 if(is3&&id){
   var topic=(edge?edge.from+" "+edge.to:"");
   var why=[
     [/build-context/,"검색 후보와 실제로 모델에 전달되는 근거는 다를 수 있어요. 정책과 예산에 따라 제외된 이유를 확인할 수 있어요."],
     [/row-to-document|document-to-row|rows-retriever|retriever-invoke|get-relevant/,"관련 문서를 일관된 검색 인터페이스로 받아 이후 처리에 사용할 수 있게 해요."],
     [/search-v2|db-ext-match|v2-corpus/,"활성 상태인 문서 청크에서 근거를 찾아요. 검색 후보가 반드시 정답이라는 뜻은 아니에요."],
     [/i-split|i-rcts|i-page-doc/,"질문에 관련된 작은 문서 부분을 검색할 수 있게 준비해요. 아직 사용자 질문 화면이 실행되는 것은 아니에요."],
     [/i-gate|i-doc-quality|i-ready-decision|i-check-budget/,"품질이나 예산 조건을 통과하지 못한 자료는 적재하지 않도록 해요."],
     [/i-register|i-index-doc|i-activate|i-v2-corpus/,"적재 상태를 관리해 완료되지 않은 자료가 검색 결과에 섞이지 않도록 해요."],
     [/validate-sources|parse-citations/,"검색 후보가 아니라 실제 Context 근거 안의 인용을 검증해요. 사실 정확성 전체를 검사하지는 않아요."],
     [/evidence-decision/,"근거가 없다면 모델을 호출하지 않고 답변을 보류하는 흐름이에요."]
   ].find(function(x){return x[0].test(topic);});
   specific=[(s&&s.description)||(edge&&edge.label)||"공개 연결 정보를 확인해 보세요.",why?why[1]:p==="indexing"?"질문 전에 검색할 자료를 준비하는 별도 적재 단계예요.": "현재 공식 실행 단계의 내부 처리예요. 답변 화면 표시 여부와 구분해 보세요."];
 }
 var phase="other",visible="이 경로의 사용자 화면 상태는 공식 데이터에서 확인되지 않아요.",badge="화면 상태 미확인",result="",fields=[];
 if(query){
   phase="input";badge="질문 입력";visible=is3?"질문과 실행 모드를 선택해요. FIXTURE에서는 근거 묶음과 Context 정책을 선택할 수 있어요.":"질문 입력칸과 질문 버튼이 있는 화면이에요.";
   if(has("e-submit")||(is3&&has("e-ask"))){phase="busy";badge="요청 처리 중";visible=is3?"질문을 보내고 결과를 기다리는 단계예요.":"질문 버튼이 비활성화되고 요청 처리 중… 표시가 나와요.";}
   if(has("e-status-ui")){phase="status";badge="응답 상태 표시";visible="응답 상태 줄이 표시되는 단계예요.";}
   if(has("e-answer-ui")||(is3&&has("e-answer-render"))){phase="result";badge="결과 표시";visible="응답 본문에 따라 답변·근거·검증 또는 오류 상세가 표시돼요.";}
   if(phase==="status"||phase==="result"){
     var o=sc.outcome||{},bodyFail=has("e-body-read-fail"),net=has("e-err-network");
     result=net?"네트워크 오류 · HTTP 응답 없음":bodyFail?"HTTP "+(o.http_status==null?"상태 수신":o.http_status)+" · 응답 본문 수신 실패":(o.http_status==null?"응답 상태 미명시":"HTTP "+o.http_status);
     if(phase==="result"&&!bodyFail&&!net){
       if(o.http_status===200){fields=["답변 또는 답변 보류","검색 후보와 실제 인용","검증 정보 및 외부 호출 수"];if(is3)fields.push("Retriever 호출 및 Context 선택·제외 요약");result+=" · "+(o.result||"");}
       else if(o.http_status!=null&&o.http_status>=400)fields=["서버가 제공한 오류 상세 (있는 경우)"];
     }
     if(net||bodyFail)visible="응답 본문을 사용할 수 없어 답변과 근거가 표시되지 않아요.";
   }
 }else if(lab){
   phase=has("e-x-table")?"lab-result":has("e-x-click")?"lab-busy":"lab-input";
   badge=phase==="lab-result"?"비교 결과 표":phase==="lab-busy"?"실행 중":"실행 방식 비교";
   visible=phase==="lab-result"?"invoke · batch · ainvoke · stream 비교 표가 표시돼요.":phase==="lab-busy"?"비교 실행이 진행 중이에요.":"실행 방식 비교 버튼이 있어요.";
   if(phase==="lab-result")fields=["출력 수","시간(ms)","invoke와 동일 여부"];
 }else if(known&&(p==="indexing"||p==="observability")){badge="별도 실습 · 화면 변화 없음";visible="질문 답변 화면의 동작이 아닌 별도 처리 경로예요.";}
 return {n:n,total:ids.length,id:id||"",phase:phase,badge:badge,visible:visible,result:result,fields:fields,
 work:!n?"시작 전이에요. 실행 단계를 선택해 보세요.":specific?specific[0]:(s&&s.description)||"공개 연결 정보를 확인해 보세요.",
 meaning:specific?specific[1]:!n?"각 단계마다 실제 화면과 내부 처리를 구분해 볼 수 있어요.":"이 단계에서 사용자 화면이 어떻게 달라지는지는 확인된 내용만 표시해요.",
 connection:edge?(from?from.label:edge.from)+" → "+(to?to.label:edge.to):"",data:edge?edge.label||"":"",known:known};
}
if(typeof module==="object"&&module.exports){module.exports={build:build,table:table};return;}
root.EduScreenLearning={build:build};
})(typeof window!=="undefined"?window:globalThis);
