// Chapter 02 explorer data (v3).
// Teaching data only: synthetic evidence and Fixture answers. No external calls.
// Shape follows the tutor's explorer: function boxes in three lanes, numbered steps joined by arrows,
// and a building-block map that links back to the functions.

var CHAPTER = {
  links: [
    { label: "튜터님 블로그 · 실습 원문", href: "https://blog.naver.com/dev-dog/224509489270" },
    { label: "튜터님 아키텍처 탐색기", href: "https://gilbertmoon.github.io/ai-agent-practice/architecture/chapter02/" },
    { label: "튜터님 GitHub 저장소", href: "https://github.com/GilbertMoon/ai-agent-practice" },
    { label: "이 탐색기 GitHub 저장소", href: "https://github.com/zciop-nk/edu" }
  ]
};

// Scenario flags: N normal, E no-evidence, F 422, X network error, B body-read failure.
var SCENARIOS = [
  { key: "normal", flag: "N", label: "정상 답변 (합성 근거 + LCEL)" },
  { key: "no-evidence", flag: "E", label: "근거 없음 (보류)" },
  { key: "http-422", flag: "F", label: "입력 오류 (HTTP 422)" },
  { key: "network-error", flag: "X", label: "네트워크 연결 실패" },
  { key: "body-read", flag: "B", label: "응답 본문 읽기 실패" }
];

var LANES = [
  { key: "A", name: "A. 사용자 브라우저 (React)" },
  { key: "B", name: "B. FastAPI 백엔드 (Python · LangChain)" },
  { key: "C", name: "C. 외부 서비스 (네트워크 너머)" }
];

// kind: 함수 | 분기 | 객체 | DOM | HTTP | 외부 | 오류
// flags: which scenarios run this step. err: the failure point for that scenario.
var NODES = [
  { id: "app-render", lane: "A", kind: "객체", name: "App() 최초 렌더링", block: "bb.service.react", flags: "NEFXB", err: "",
    desc: "React 컴포넌트가 화면을 처음 그립니다. 질문 입력창과 버튼이 생깁니다.",
    fn: "화면의 뼈대를 만듭니다.", where: "A. 사용자 브라우저", input: "없음", output: "입력창과 버튼이 있는 화면", cond: "항상" },
  { id: "input", lane: "A", kind: "DOM", name: "textarea#question 질문 입력창", block: "bb.service.react", flags: "NEFXB", err: "",
    desc: "사용자가 질문을 적는 자리입니다. 여기 적힌 문장이 나중에 Human 메시지가 됩니다.",
    fn: "질문 문장을 받습니다.", where: "A. 사용자 브라우저", input: "사용자 키 입력", output: "질문 문자열", cond: "항상" },
  { id: "ask-btn", lane: "A", kind: "DOM", name: "button#ask 질문 버튼", block: "bb.service.react", flags: "NEFXB", err: "",
    desc: "누르면 제출 이벤트가 생깁니다.", fn: "제출을 알립니다.", where: "A. 사용자 브라우저", input: "클릭", output: "submit 이벤트", cond: "항상" },
  { id: "ask-handler", lane: "A", kind: "함수", name: "ask(e) 제출 처리", block: "bb.service.react", flags: "NEFXB", err: "",
    desc: "기본 제출 동작을 막고 요청 함수를 실행합니다.", fn: "제출을 받아 요청을 시작합니다.", where: "A. 사용자 브라우저", input: "submit 이벤트", output: "callQuery() 실행", cond: "항상" },
  { id: "call-query", lane: "A", kind: "HTTP", name: "callQuery() · POST /api/query", block: "bb.service.fastapi", flags: "NEFXB", err: "X",
    desc: "브라우저가 FastAPI 서버에 JSON 요청을 보냅니다. 연결이 끊기면 여기서 실패합니다.",
    fn: "질문을 서버로 보냅니다.", where: "A → B 경계", input: "{question, mode}", output: "HTTP 응답", cond: "항상" },

  { id: "req-model", lane: "B", kind: "분기", name: "Query 요청 검증 (Pydantic)", block: "bb.service.fastapi", flags: "NEFB", err: "F",
    desc: "요청 본문에 필요한 필드가 있고 자료형이 맞는지 봅니다. 맞지 않으면 422로 돌려보냅니다.",
    fn: "들어온 요청이 형식에 맞는지 확인합니다.", where: "B. FastAPI", input: "요청 본문", output: "검증된 요청 객체", cond: "형식이 맞을 때" },
  { id: "mode", lane: "B", kind: "분기", name: "모드 결정 (fixture / live)", block: "bb.service.fastapi", flags: "NEB", err: "",
    desc: "이 페이지는 FIXTURE만 실행합니다. LIVE는 권한과 호출 슬롯을 먼저 확인합니다.",
    fn: "어떤 경로로 갈지 정합니다.", where: "B. FastAPI", input: "body.live, body.fixture", output: "fixture 경로", cond: "mode 분기" },
  { id: "live-check", lane: "B", kind: "함수", name: "check_live_access()", block: "bb.service.fastapi", flags: "", err: "",
    desc: "LIVE 권한을 확인합니다. FIXTURE에서는 건너뜁니다.", fn: "LIVE 권한을 확인합니다.", where: "B. FastAPI", input: "authorization 헤더", output: "허용 여부", cond: "LIVE일 때만" },
  { id: "live-slot", lane: "B", kind: "함수", name: "take_live_slot()", block: "bb.service.fastapi", flags: "", err: "",
    desc: "LIVE 호출 슬롯을 잡습니다. FIXTURE에서는 건너뜁니다.", fn: "LIVE 호출 수를 제한합니다.", where: "B. FastAPI", input: "없음", output: "슬롯", cond: "LIVE일 때만" },
  { id: "recorder", lane: "B", kind: "객체", name: "ModelCallRecorder()", block: "bb.data.langsmith", flags: "NEB", err: "",
    desc: "모델을 몇 번 불렀는지 세는 기록기를 만듭니다. 결과의 model_api_calls=0이 여기서 나옵니다.",
    fn: "모델 호출 횟수를 셉니다.", where: "B. FastAPI", input: "없음", output: "기록기", cond: "항상" },

  { id: "route", lane: "B", kind: "함수", name: "route() · is_regulation()", block: "bb.engine.retriever", flags: "NEB", err: "",
    desc: "질문 유형을 나눕니다. 규정 질문인지부터 확인합니다.", fn: "질문 종류를 나눕니다.", where: "B. FastAPI", input: "질문", output: "질문 유형", cond: "항상" },
  { id: "retrieve", lane: "B", kind: "함수", name: "retrieve(question, mode)", block: "bb.engine.retriever", flags: "NEB", err: "",
    desc: "검색 모드에 따라 합성 자료에서 찾을지, 실제 DB에서 찾을지 나눕니다.",
    fn: "모드별 검색 입구입니다.", where: "B. FastAPI", input: "question, mode", output: "근거 목록", cond: "항상" },
  { id: "retrieve-fixture", lane: "B", kind: "함수", name: "retrieve_fixture(question)", block: "bb.engine.retriever", flags: "NEB", err: "",
    desc: "합성 근거 문서에서 단어가 겹치는 것을 찾습니다. DB나 임베딩 호출은 없습니다.",
    fn: "합성 근거에서 찾습니다.", where: "B. FastAPI", input: "질문", output: "근거 후보", cond: "FIXTURE", trace: "evidence" },
  { id: "evidence-check", lane: "B", kind: "분기", name: "근거가 있나? (if evidence)", block: "bb.engine.retriever", flags: "NEB", err: "",
    desc: "근거가 있으면 답을 만드는 체인으로 가고, 없으면 보류 답변으로 갑니다.",
    fn: "근거 유무로 갈라집니다.", where: "B. FastAPI", input: "근거 목록", output: "체인 또는 보류", cond: "근거 개수" },

  { id: "select-model", lane: "B", kind: "함수", name: "select_chat_model() → fixture", block: "bb.engine.langchain", flags: "N", err: "",
    desc: "FIXTURE용 가상 모델을 고릅니다. 실제 모델 생성 함수는 실행하지 않습니다.",
    fn: "쓸 모델을 고릅니다.", where: "B. FastAPI", input: "kind, http_counts", output: "모델 객체", cond: "FIXTURE" },
  { id: "openai-model", lane: "B", kind: "함수", name: "create_openai_chat_model()", block: "bb.engine.langchain", flags: "", err: "",
    desc: "실제 Chat 모델을 만드는 단계입니다. FIXTURE에서는 건너뜁니다.",
    fn: "실제 모델을 만듭니다.", where: "B. FastAPI", input: "http_counts", output: "ChatOpenAI", cond: "LIVE일 때만" },
  { id: "generate", lane: "B", kind: "함수", name: "generate_answer()", block: "bb.engine.langchain", flags: "NB", err: "",
    desc: "질문과 근거를 받아 답변을 만드는 함수입니다.",
    fn: "체인을 실행해 답변을 만듭니다.", where: "B. FastAPI", input: "질문, 근거, 모델", output: "답변", cond: "근거가 있을 때" },
  { id: "message-roles", lane: "B", kind: "객체", name: "메시지 역할: System · Human · AI", block: "bb.engine.langchain", flags: "NB", err: "",
    desc: "System은 앱의 지시, Human은 사용자 질문, AI는 모델 응답입니다. 역할이 권한을 대신하지는 않습니다.",
    fn: "역할별 메시지를 만듭니다.", where: "B. FastAPI", input: "지시문, 질문", output: "메시지 목록", cond: "항상" },
  { id: "chain", lane: "B", kind: "객체", name: "build_rag_chain() → 체인 조립", block: "bb.engine.langchain", flags: "NB", err: "",
    desc: "프롬프트, 모델, 파서를 | 로 잇습니다. | 는 Python 비트 OR가 아니라 Runnable을 차례로 잇는 기호입니다.",
    fn: "prompt | model | parser 를 만듭니다.", where: "B. FastAPI · LangChain", input: "모델", output: "RunnableSequence", cond: "근거가 있을 때",
    code: 'chain = prompt | model | StrOutputParser()\nresult = chain.invoke({"question": "안전대 실제 수량"})' },
  { id: "prompt", lane: "B", kind: "객체", name: "ChatPromptTemplate · 변수 채우기", block: "bb.engine.langchain", flags: "NB", err: "",
    desc: "{question} 빈칸에 질문을 넣습니다. 빈칸이 없으면 KeyError가 납니다.",
    fn: "빈칸에 값을 넣어 프롬프트를 만듭니다.", where: "B. FastAPI · LangChain", input: "question, 근거", output: "PromptValue", cond: "항상", trace: "prompt" },
  { id: "fixture-model", lane: "B", kind: "함수", name: "fixture_chat_model() · RunnableLambda", block: "bb.engine.langchain", flags: "NB", err: "",
    desc: "가상 모델이 AIMessage를 돌려줍니다. 외부 호출은 없습니다.",
    fn: "가상 답변을 돌려줍니다.", where: "B. FastAPI · LangChain", input: "PromptValue", output: "AIMessage", cond: "FIXTURE", trace: "model" },
  { id: "callbacks", lane: "B", kind: "함수", name: "콜백 on_chat_model_start / on_llm_end", block: "bb.data.langsmith", flags: "", err: "",
    desc: "모델 호출 직전과 직후에 기록하는 콜백입니다. 이 실행에서는 건너뜁니다.",
    fn: "호출 전후를 기록합니다.", where: "B. FastAPI", input: "호출 이벤트", output: "로그", cond: "LIVE일 때만" },
  { id: "invoke-modes", lane: "B", kind: "함수", name: "invoke · batch · ainvoke · stream", block: "bb.engine.langchain", flags: "N", err: "",
    desc: "모든 Runnable이 공통으로 가진 실행 방식입니다. 이 흐름은 invoke 한 번으로 시작합니다.",
    fn: "체인을 실행하는 네 가지 방식입니다.", where: "B. FastAPI · LangChain", input: "입력 dict", output: "결과", cond: "항상" },

  { id: "parser", lane: "B", kind: "객체", name: "PydanticOutputParser → Answer", block: "bb.engine.langchain", flags: "NB", err: "",
    desc: "모델 출력을 answer, sources, abstained 칸에 맞춰 검사합니다. 형식이 틀리면 거부합니다.",
    fn: "출력 형식을 검사합니다.", where: "B. FastAPI · Pydantic", input: "모델 출력", output: "Answer 객체", cond: "항상",
    code: "result = Answer.model_validate(payload)\n# 형식이 맞아도 내용이 틀릴 수 있어서 내용은 따로 맞춰 봅니다", trace: "parser" },
  { id: "parse-error", lane: "B", kind: "오류", name: "parse_error_summary()", block: "bb.engine.langchain", flags: "", err: "",
    desc: "파싱이 실패했을 때 어디가 틀렸는지 요약합니다. 이 실행에서는 건너뜁니다.",
    fn: "파싱 실패를 요약합니다.", where: "B. FastAPI", input: "예외", output: "요약", cond: "파싱 실패 시" },
  { id: "validate-sources", lane: "B", kind: "함수", name: "validate_sources()", block: "bb.engine.retriever", flags: "NB", err: "",
    desc: "답변이 든 출처 ID가 실제 검색 후보 안에 있는지 봅니다. 보류 답변은 출처가 비어 있어야 합니다.",
    fn: "출처가 근거 안에 있는지 확인합니다.", where: "B. FastAPI", input: "답변, 근거", output: "통과 여부", cond: "답변이 있을 때" },
  { id: "parse-citations", lane: "B", kind: "함수", name: "parse_citations()", block: "bb.engine.retriever", flags: "NB", err: "",
    desc: "답변 본문에 있는 인용 표시를 뽑아냅니다.", fn: "본문의 인용을 뽑습니다.", where: "B. FastAPI", input: "답변 본문", output: "인용 목록", cond: "항상" },

  { id: "build-response", lane: "B", kind: "함수", name: "build_response()", block: "bb.service.fastapi", flags: "NEB", err: "",
    desc: "화면에 보낼 최종 응답을 만듭니다.", fn: "화면에 보낼 응답을 만듭니다.", where: "B. FastAPI", input: "결과, 기록기, 근거", output: "JSON 응답", cond: "항상", trace: "response" },
  { id: "query-503", lane: "B", kind: "오류", name: "예외 처리 → HTTP 503", block: "bb.service.fastapi", flags: "", err: "",
    desc: "서버 안에서 예외가 나면 503으로 바꿔 보냅니다. 이 실행에서는 일어나지 않습니다.",
    fn: "예외를 503으로 바꿉니다.", where: "B. FastAPI", input: "예외", output: "HTTP 503", cond: "예외 발생 시" },
  { id: "utf8", lane: "B", kind: "함수", name: "utf8_json() 미들웨어", block: "bb.service.fastapi", flags: "NEFB", err: "",
    desc: "응답을 UTF-8 JSON으로 감쌉니다.", fn: "응답을 UTF-8 JSON으로 보냅니다.", where: "B. FastAPI", input: "응답", output: "JSON 바이트", cond: "항상" },

  { id: "client-classify", lane: "A", kind: "함수", name: "callQuery() · 응답 나누기", block: "bb.service.react", flags: "NEFXB", err: "B",
    desc: "상태 코드와 본문을 읽어 성공인지 실패인지 나눕니다. 본문 읽기가 실패하면 여기서 처리합니다.",
    fn: "응답을 성공과 실패로 나눕니다.", where: "A. 사용자 브라우저", input: "HTTP 응답", output: "성공 또는 오류", cond: "항상" },
  { id: "set-result", lane: "A", kind: "객체", name: "setResult() → 다시 그리기", block: "bb.service.react", flags: "NEFXB", err: "",
    desc: "React 상태를 바꿔 화면을 다시 그립니다.", fn: "상태를 바꿔 화면을 다시 그립니다.", where: "A. 사용자 브라우저", input: "결과", output: "새 화면", cond: "항상" },
  { id: "status", lane: "A", kind: "DOM", name: "상태 줄 (p#status)", block: "bb.service.react", flags: "NEFXB", err: "",
    desc: "HTTP 상태를 한 줄로 보여줍니다.", fn: "상태 한 줄을 씁니다.", where: "A. 사용자 브라우저", input: "결과", output: "상태 문장", cond: "항상", trace: "status" },
  { id: "answer-view", lane: "A", kind: "DOM", name: "답변·출처·검증 영역", block: "bb.service.react", flags: "NEFB", err: "",
    desc: "답변, 출처, 검증 결과를 그립니다.", fn: "답변과 출처를 보여줍니다.", where: "A. 사용자 브라우저", input: "결과", output: "답변 화면", cond: "항상", trace: "answer" },

  { id: "ext-db", lane: "C", kind: "외부", name: "Supabase 접속·인증", block: "bb.data.supabase", flags: "", err: "",
    desc: "LIVE 검색에서만 씁니다. 이 페이지는 개인 DB에 접속하지 않습니다.",
    fn: "개인 DB에 접속합니다.", where: "C. 외부", input: "DB 설정", output: "연결", cond: "LIVE일 때만" },
  { id: "ext-embed", lane: "C", kind: "외부", name: "임베딩 API (질문 벡터화)", block: "bb.data.pdf", flags: "", err: "",
    desc: "질문을 벡터로 바꾸는 외부 호출입니다. 이번 실행에서는 안 씁니다.",
    fn: "질문을 벡터로 바꿉니다.", where: "C. 외부", input: "질문", output: "벡터", cond: "LIVE일 때만" },
  { id: "ext-vector", lane: "C", kind: "외부", name: "Supabase 벡터 검색", block: "bb.data.supabase", flags: "", err: "",
    desc: "개인 DB에서 비슷한 문서를 찾습니다. 이번 실행에서는 안 씁니다.",
    fn: "비슷한 문서를 찾습니다.", where: "C. 외부", input: "벡터", output: "문서 목록", cond: "LIVE일 때만" },
  { id: "ext-llm", lane: "C", kind: "외부", name: "Chat API (LLM)", block: "bb.service.llm", flags: "", err: "",
    desc: "실제 모델을 부르는 외부 호출입니다. 이번 실행에서는 안 씁니다.",
    fn: "실제 모델을 부릅니다.", where: "C. 외부", input: "프롬프트", output: "모델 응답", cond: "LIVE일 때만" }
];

// Building blocks as the tutor's map groups them.
// scope: prev = 이전 챕터에서 이미 구현, today = 지금 배우는 것, next = 뒤 챕터
// impl / exec: 구현 상태 / 실행 상태 (text shown as badges)
var BLOCK_GROUPS = [
  { name: "서비스", items: [
    { id: "bb.service.react", name: "React / Vercel", sub: "개인 UI", scope: "prev", impl: "구현됨", exec: "실행", note: "Chapter 01에서 만든 개인 UI. 이번 챕터에서는 그대로 씁니다." },
    { id: "bb.service.fastapi", name: "FastAPI", sub: "API 계약", scope: "prev", impl: "구현됨", exec: "실행", note: "요청 형식과 응답 형식(API 계약)을 맞춥니다." },
    { id: "bb.service.llm", name: "LLM API", sub: "모델 호출", scope: "prev", impl: "구현됨", exec: "조건부", note: "실제 모델 호출은 LIVE 경로에서만 일어납니다." },
    { id: "bb.service.agentops", name: "AgentOps", sub: "통합 운영", scope: "next", impl: "미구현", exec: "미실행", note: "운영 관점의 묶음입니다. 뒤 챕터에서 다룹니다." }
  ]},
  { name: "AI 엔진", items: [
    { id: "bb.engine.langchain", name: "LangChain", sub: "Model · LCEL", scope: "today", impl: "구현됨", exec: "실행", note: "이번 챕터의 중심입니다. 프롬프트, 모델, 파서를 | 로 잇습니다." },
    { id: "bb.engine.retriever", name: "Retriever", sub: "문서 검색 체인", scope: "next", impl: "부분 구현", exec: "실행", note: "Chapter 01의 Top-4 검색을 그대로 씁니다. 고도화는 Chapter 03–04입니다." },
    { id: "bb.engine.adv-rag", name: "Advanced RAG", sub: "Hybrid · Rerank", scope: "next", impl: "미구현", exec: "미실행", note: "검색 품질을 올리는 방법입니다. Chapter 03–04에서 다룹니다." },
    { id: "bb.engine.langgraph", name: "LangGraph", sub: "Node · Edge", scope: "next", impl: "미구현", exec: "미실행", note: "상태와 분기를 그래프로 다룹니다. Chapter 05–06에서 다룹니다." }
  ]},
  { name: "실행 제어", items: [
    { id: "bb.control.checkpoint", name: "Checkpoint", sub: "State · HITL", scope: "next", impl: "미구현", exec: "미실행", note: "중간 상태를 저장하고 사람이 끼어드는 지점입니다." },
    { id: "bb.control.agent", name: "Agent", sub: "Tool Calling", scope: "next", impl: "미구현", exec: "미실행", note: "모델이 도구를 골라 쓰는 방식입니다. 체인과 다릅니다." },
    { id: "bb.control.harness", name: "Harness", sub: "Retry · Gate", scope: "next", impl: "미구현", exec: "미실행", note: "재시도와 통과 조건을 감싸는 틀입니다." },
    { id: "bb.control.multi", name: "Multi-Agent / MCP", sub: "협업 · 외부 도구", scope: "next", impl: "미구현", exec: "미실행", note: "여러 에이전트와 외부 도구를 잇습니다." }
  ]},
  { name: "데이터·운영", items: [
    { id: "bb.data.pdf", name: "PDF · Embedding", sub: "문서 적재", scope: "prev", impl: "부분 구현", exec: "미실행", note: "Chapter 01에서 PDF를 나누고 벡터로 만든 부분입니다." },
    { id: "bb.data.supabase", name: "Supabase · pgvector", sub: "저장 · 검색", scope: "prev", impl: "구현됨", exec: "조건부", note: "개인 DB에 벡터를 저장하고 찾습니다. LIVE에서만 씁니다." },
    { id: "bb.data.langsmith", name: "LangSmith", sub: "추적 · 평가", scope: "next", impl: "부분 구현", exec: "미실행", note: "호출 기록과 평가를 봅니다. 이번 실행에서는 켜지 않습니다." },
    { id: "bb.data.github", name: "GitHub · CI", sub: "개발 · 검증", scope: "prev", impl: "부분 구현", exec: "미실행", note: "코드와 자동 검증을 관리합니다." }
  ]}
];

// Knowledge map: how the course path connects.
var KMAP = [
  { id: "c01", title: "Chapter 01", sub: "PDF · 청킹 · 검색 · 근거 · 답변", scope: "prev" },
  { id: "c02", title: "Chapter 02", sub: "LangChain Model · LCEL", scope: "today" },
  { id: "c34", title: "Chapter 03–04", sub: "검색 전략 · Retriever · Advanced RAG", scope: "next" },
  { id: "c56", title: "Chapter 05–06", sub: "상태 · 분기 · LangGraph · Checkpoint", scope: "next" },
  { id: "c7", title: "Chapter 07 이후", sub: "Agent · Tool Calling · Harness · MCP", scope: "next" }
];
var KEDGES = [["c01", "c02"], ["c02", "c34"], ["c34", "c56"], ["c56", "c7"]];

// Synthetic evidence for the Fixture run.
var EVIDENCE = [
  { id: "FALL-01", text: "안전대 실제 수량 8개 (교육용 합성 자료)", answer: "8개", match: ["실제 수량"] },
  { id: "FALL-02", text: "안전대 필요 수량 10개 (교육용 합성 자료)", answer: "10개", match: ["필요 수량"] }
];

// Radial knowledge map. Centre = the chapter being studied now.
// state: done (이전 학습, ✓) · now (지금) · next (뒤 챕터, 준비 중).
// blog: only posts from the course range (224367815224 onward). null = 아직 없음.
var MAP_NODES = [
  { id: "c01", title: "Chapter 01", sub: "PDF · 청킹 · 검색 · 근거 · 답변", state: "done", tags: ["RAG", "데이터"], blog: null, gh: "https://github.com/zciop-nk/edu", desc: "PDF를 나누고 벡터로 만들어 검색하고, 근거와 함께 답하는 첫 파이프라인입니다." },
  { id: "c02", title: "Chapter 02", sub: "LangChain Model · LCEL", state: "now", tags: ["LangChain", "UI/UX"], blog: "https://blog.naver.com/dev-dog/224509489270", gh: "https://github.com/zciop-nk/edu", desc: "프롬프트, 모델, 파서를 | 로 잇는 LCEL 체인과 Pydantic 출력 검사를 다룹니다. 지금 보는 탐색기가 이 챕터의 실습입니다." },
  { id: "c03", title: "Chapter 03", sub: "검색 전략", state: "next", tags: ["RAG"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c04", title: "Chapter 04", sub: "Retriever · Advanced RAG", state: "next", tags: ["RAG"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c05", title: "Chapter 05", sub: "상태 · 분기", state: "next", tags: ["LangGraph"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c06", title: "Chapter 06", sub: "LangGraph · Checkpoint", state: "next", tags: ["LangGraph"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c07", title: "Chapter 07", sub: "Agent · Tool Calling", state: "next", tags: ["Agent"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c08", title: "Chapter 08", sub: "Harness · Retry · Gate", state: "next", tags: ["Agent"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c09", title: "Chapter 09", sub: "Multi-Agent · MCP", state: "next", tags: ["Agent"], blog: null, gh: null, desc: "준비 중입니다." },
  { id: "c10", title: "Chapter 10", sub: "AgentOps · 운영", state: "next", tags: ["운영"], blog: null, gh: null, desc: "준비 중입니다." }
];
