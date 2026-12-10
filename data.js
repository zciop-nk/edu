// Chapter 02 explorer data (v2).
// Teaching data only: synthetic evidence and Fixture answers. No external calls.
// Phases follow the request's life in order. Chapter/step numbers from the blog are not used.

var CHAPTER = {
  title: "LangChain Model · LCEL",
  now: "Chapter 02",
  links: {
    blog: { label: "튜터님 블로그 · 실습 원문", href: "https://blog.naver.com/dev-dog/224509489270" },
    site: { label: "튜터님 아키텍처 사이트", href: "https://gilbertmoon.github.io/ai-agent-practice/architecture/chapter02/" },
    repo: { label: "튜터님 실습 저장소 (GitHub)", href: "https://github.com/gilbertmoon/ai-agent-practice" },
    mine: { label: "이 탐색기 저장소 (GitHub)", href: "https://github.com/zciop-nk/edu" }
  }
};

// Scenario flags: N normal, E no-evidence, F 422, X network error, B body-read failure.
var SCENARIOS = [
  { key: "normal", flag: "N", label: "정상 답변 (합성 근거 + LCEL)" },
  { key: "no-evidence", flag: "E", label: "근거 없음 (보류)" },
  { key: "http-422", flag: "F", label: "입력 오류 (HTTP 422)" },
  { key: "network-error", flag: "X", label: "네트워크 연결 실패" },
  { key: "body-read", flag: "B", label: "응답 본문 읽기 실패" }
];

// Phases in the order a request travels.
var PHASES = [
  { key: "input", name: "화면 입력", where: "브라우저" },
  { key: "request", name: "요청 전달·검증", where: "FastAPI" },
  { key: "retrieve", name: "근거 찾기 (RAG)", where: "FastAPI" },
  { key: "chain", name: "LangChain 체인", where: "FastAPI · LangChain" },
  { key: "check", name: "출력 검증", where: "FastAPI · Pydantic" },
  { key: "respond", name: "응답 만들기", where: "FastAPI" },
  { key: "render", name: "화면에 그리기", where: "브라우저" },
  { key: "external", name: "외부 서비스", where: "네트워크 너머 (이번 실행에서는 안 씀)" }
];

// Fields: id, phase, name, area, flags, err, desc, branch (decision node), code, trace
var NODES = [
  { id: "app-render", phase: "input", name: "App() 최초 렌더링", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "React 컴포넌트가 화면을 처음 그립니다. 질문 입력창과 버튼이 생깁니다." },
  { id: "input", phase: "input", name: "textarea#question 질문 입력창", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "질문을 적는 자리입니다. 여기 적힌 문장이 나중에 Human 메시지가 됩니다." },
  { id: "ask-btn", phase: "input", name: "button#ask 질문 버튼", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "누르면 제출 이벤트가 생깁니다." },
  { id: "ask-handler", phase: "input", name: "ask(e) 제출 처리", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "기본 제출 동작을 막고, 요청을 보내는 함수를 실행합니다." },

  { id: "call-query", phase: "request", name: "callQuery() · POST /api/query", area: "API", flags: "NEFXB", err: "X",
    desc: "브라우저가 FastAPI 서버에 JSON 요청을 보냅니다. 연결이 끊기면 여기서 실패합니다." },
  { id: "req-model", phase: "request", name: "Query 요청 검증 (Pydantic)", area: "스키마", flags: "NEFB", err: "F", branch: true,
    desc: "요청 본문에 필요한 필드가 있고 자료형이 맞는지 봅니다. 맞지 않으면 422로 돌려보냅니다." },
  { id: "mode", phase: "request", name: "모드 결정 (fixture / live)", area: "분기", flags: "NEB", err: "", branch: true,
    desc: "이 페이지는 FIXTURE만 실행합니다. LIVE 경로는 권한과 호출 슬롯을 먼저 확인합니다." },
  { id: "live-check", phase: "request", name: "check_live_access()", area: "보안·LIVE", flags: "", err: "",
    desc: "LIVE 권한을 확인합니다. FIXTURE에서는 건너뜁니다." },
  { id: "live-slot", phase: "request", name: "take_live_slot()", area: "보안·LIVE", flags: "", err: "",
    desc: "LIVE 호출 슬롯을 잡습니다. FIXTURE에서는 건너뜁니다." },
  { id: "recorder", phase: "request", name: "ModelCallRecorder()", area: "운영·관측", flags: "NEB", err: "",
    desc: "모델을 몇 번 불렀는지 세는 기록기를 만듭니다. 결과의 model_api_calls=0이 여기서 나옵니다." },

  { id: "route", phase: "retrieve", name: "route() · is_regulation()", area: "RAG", flags: "NEB", err: "",
    desc: "질문 유형을 나눕니다. 규정 질문인지부터 확인합니다." },
  { id: "retrieve", phase: "retrieve", name: "retrieve(question, mode)", area: "RAG", flags: "NEB", err: "",
    desc: "검색 모드에 따라 합성 자료에서 찾을지, 실제 DB에서 찾을지 나눕니다." },
  { id: "retrieve-fixture", phase: "retrieve", name: "retrieve_fixture(question)", area: "RAG", flags: "NEB", err: "",
    desc: "합성 근거 문서에서 단어가 겹치는 것을 찾습니다. DB나 임베딩 호출은 없습니다.", trace: "evidence" },
  { id: "evidence-check", phase: "retrieve", name: "근거가 있나?", area: "분기", flags: "NEB", err: "", branch: true,
    desc: "근거가 있으면 답을 만드는 체인으로 가고, 없으면 보류 답변으로 갑니다." },

  { id: "select-model", phase: "chain", name: "select_chat_model() → fixture", area: "LangChain", flags: "N", err: "",
    desc: "FIXTURE용 가상 모델을 고릅니다. 실제 모델 생성 함수는 실행하지 않습니다." },
  { id: "openai-model", phase: "chain", name: "create_openai_chat_model()", area: "외부·LangChain", flags: "", err: "",
    desc: "실제 Chat 모델을 만드는 단계입니다. FIXTURE에서는 건너뜁니다." },
  { id: "generate", phase: "chain", name: "generate_answer()", area: "LangChain", flags: "NB", err: "",
    desc: "질문과 근거를 받아 답변을 만드는 함수입니다." },
  { id: "message-roles", phase: "chain", name: "메시지 역할: System · Human · AI", area: "메시지", flags: "NB", err: "",
    desc: "System은 앱의 지시(교육용 합성 자료만 사용, 근거 부족 시 보류), Human은 사용자 질문, AI는 모델의 응답입니다. 역할이 권한을 대신하지는 않습니다." },
  { id: "chain", phase: "chain", name: "build_rag_chain() → 체인 조립", area: "LCEL", flags: "NB", err: "",
    desc: "프롬프트, 모델, 파서를 | 로 잇습니다. | 는 Python의 비트 OR가 아니라 Runnable을 차례로 연결하는 기호입니다.",
    code: 'chain = prompt | model | StrOutputParser()\nresult = chain.invoke({"question": "안전대 실제 수량"})' },
  { id: "prompt", phase: "chain", name: "ChatPromptTemplate · 변수 채우기", area: "프롬프트", flags: "NB", err: "",
    desc: "{question} 빈칸에 질문을 넣습니다. 빈칸이 없으면 KeyError가 납니다.", trace: "prompt" },
  { id: "fixture-model", phase: "chain", name: "fixture_chat_model() · RunnableLambda", area: "LangChain · Fixture", flags: "NB", err: "",
    desc: "가상 모델이 AIMessage를 돌려줍니다. 외부 호출은 없습니다.", trace: "model" },
  { id: "callbacks", phase: "chain", name: "콜백 on_chat_model_start / on_llm_end", area: "운영·관측", flags: "", err: "",
    desc: "모델 호출 직전과 직후에 기록하는 콜백입니다. 이 실행에서는 건너뜁니다." },
  { id: "invoke-modes", phase: "chain", name: "invoke · batch · ainvoke · stream", area: "실행 방식", flags: "N", err: "",
    desc: "모든 Runnable이 공통으로 가진 실행 방식입니다. 이 흐름은 invoke 한 번으로 시작합니다. batch는 여러 건을, ainvoke는 비동기 한 건을, stream은 조각 단위 출력을 다룹니다." },

  { id: "parser", phase: "check", name: "PydanticOutputParser → Answer", area: "스키마·검증", flags: "NB", err: "",
    desc: "모델 출력을 answer, sources, abstained 세 칸에 맞춰 검사합니다. 형식이 틀리면 거부합니다.",
    code: "result = Answer.model_validate(payload)\n# 형식이 맞아도 내용이 틀릴 수 있어서, 내용은 따로 맞춰 봅니다", trace: "parser" },
  { id: "parse-error", phase: "check", name: "parse_error_summary()", area: "스키마", flags: "", err: "",
    desc: "파싱이 실패했을 때 어디가 틀렸는지 요약합니다. 이 실행에서는 건너뜁니다." },
  { id: "validate-sources", phase: "check", name: "validate_sources()", area: "RAG·검증", flags: "NB", err: "",
    desc: "답변이 든 출처 ID가 실제 검색 후보 안에 있는지 봅니다. 보류 답변은 출처가 비어 있어야 합니다." },
  { id: "parse-citations", phase: "check", name: "parse_citations()", area: "RAG·검증", flags: "NB", err: "",
    desc: "답변 본문에 있는 인용 표시를 뽑아냅니다." },

  { id: "build-response", phase: "respond", name: "build_response()", area: "API", flags: "NEB", err: "",
    desc: "화면에 보낼 최종 응답을 만듭니다.", trace: "response" },
  { id: "query-503", phase: "respond", name: "예외 처리 → HTTP 503", area: "API·오류", flags: "", err: "",
    desc: "서버 안에서 예외가 나면 503으로 바꿔 보냅니다. 이 실행에서는 일어나지 않습니다." },
  { id: "utf8", phase: "respond", name: "utf8_json() 미들웨어", area: "API", flags: "NEFB", err: "",
    desc: "응답을 UTF-8 JSON으로 감쌉니다." },

  { id: "client-classify", phase: "render", name: "응답 받기 · 성공/실패 나누기", area: "API", flags: "NEFXB", err: "B",
    desc: "상태 코드와 본문을 읽어 성공인지 실패인지 나눕니다. 본문 읽기가 실패하면 여기서 처리합니다." },
  { id: "set-result", phase: "render", name: "setResult() → 다시 그리기", area: "UI/UX·상태", flags: "NEFXB", err: "",
    desc: "React 상태를 바꿔 화면을 다시 그립니다." },
  { id: "status", phase: "render", name: "상태 줄 (p#status)", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "HTTP 상태를 한 줄로 보여줍니다.", trace: "status" },
  { id: "answer-view", phase: "render", name: "답변·출처·검증 영역", area: "UI/UX", flags: "NEFB", err: "",
    desc: "답변, 출처, 검증 결과를 그립니다.", trace: "answer" },

  { id: "ext-db", phase: "external", name: "Supabase 접속·인증", area: "외부·DB", flags: "", err: "",
    desc: "LIVE 검색에서만 씁니다. 이 페이지는 개인 DB에 접속하지 않습니다." },
  { id: "ext-embed", phase: "external", name: "임베딩 API (질문 벡터화)", area: "외부", flags: "", err: "",
    desc: "질문을 벡터로 바꾸는 외부 호출입니다. 이번 실행에서는 안 씁니다." },
  { id: "ext-vector", phase: "external", name: "Supabase 벡터 검색", area: "외부·DB", flags: "", err: "",
    desc: "개인 DB에서 비슷한 문서를 찾습니다. 이번 실행에서는 안 씁니다." },
  { id: "ext-llm", phase: "external", name: "Chat API (LLM)", area: "외부", flags: "", err: "",
    desc: "실제 모델을 부르는 외부 호출입니다. 이번 실행에서는 안 씁니다." }
];

// Whole-course building blocks, grouped as the tutor's architecture diagram.
// [group, name, sub, scope, area, prior-impl?, execution]
//   scope: prev = 이전 챕터에서 이미 구현, today = 이번 챕터, next = 뒤 챕터
var BLOCK_GROUPS = [
  { name: "서비스", items: [
    ["React / Vercel", "개인 UI", "prev", "UI/UX", "구현됨", "실행"],
    ["FastAPI", "API 계약", "prev", "API", "구현됨", "실행"],
    ["LLM API", "모델 호출", "prev", "모델", "구현됨", "조건부"],
    ["AgentOps", "통합 운영", "next", "운영", "미구현", "미실행"]
  ]},
  { name: "AI 엔진", items: [
    ["LangChain", "Model · LCEL", "today", "LangChain", "구현됨", "실행"],
    ["Retriever", "문서 검색 체인", "next", "RAG", "부분 구현", "실행"],
    ["Advanced RAG", "Hybrid · Rerank", "next", "RAG", "미구현", "미실행"],
    ["LangGraph", "Node · Edge", "next", "상태", "미구현", "미실행"]
  ]},
  { name: "실행 제어", items: [
    ["Checkpoint", "State · HITL", "next", "상태", "미구현", "미실행"],
    ["Agent", "Tool Calling", "next", "에이전트", "미구현", "미실행"],
    ["Harness", "Retry · Gate", "next", "에이전트", "미구현", "미실행"],
    ["Multi-Agent / MCP", "협업 · 외부 도구", "next", "에이전트", "미구현", "미실행"]
  ]},
  { name: "데이터·운영", items: [
    ["PDF · Embedding", "문서 적재", "prev", "RAG", "부분 구현", "미실행"],
    ["Supabase · pgvector", "저장 · 검색", "prev", "DB", "구현됨", "조건부"],
    ["LangSmith", "추적 · 평가", "next", "평가", "부분 구현", "미실행"],
    ["GitHub · CI", "개발 · 검증", "prev", "운영", "부분 구현", "미실행"]
  ]}
];

// Knowledge map: how the course path connects (layout is fixed in app.js).
var KMAP = [
  { id: "c01", title: "Chapter 01", sub: "PDF · 청킹 · 검색 · 근거 · 답변", scope: "prev" },
  { id: "c02", title: "Chapter 02", sub: "LangChain Model · LCEL", scope: "today" },
  { id: "c34", title: "Chapter 03–04", sub: "검색 전략 · Retriever · Advanced RAG", scope: "next" },
  { id: "c56", title: "Chapter 05–06", sub: "상태 · 분기 · LangGraph · Checkpoint", scope: "next" },
  { id: "c7", title: "Chapter 07 이후", sub: "Agent · Tool Calling · Harness · MCP", scope: "next" }
];
var KEDGES = [["c01", "c02"], ["c02", "c34"], ["c34", "c56"], ["c56", "c7"]];

// Synthetic evidence for the Fixture run (teaching data, not real documents).
var EVIDENCE = [
  { id: "FALL-01", text: "안전대 실제 수량 8개 (교육용 합성 자료)", answer: "8개", match: ["실제 수량"] },
  { id: "FALL-02", text: "안전대 필요 수량 10개 (교육용 합성 자료)", answer: "10개", match: ["필요 수량"] }
];
