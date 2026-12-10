// Chapter 02 explorer data.
// Everything here is teaching data: synthetic evidence, Fixture answers, no external calls.
// Learning areas (tags): UI/UX, API, 스키마, RAG, LangChain, LCEL, 실행 방식, 검증, 운영, 외부·DB, 보안·LIVE.
// Flags: N = normal, E = no-evidence, F = HTTP 422, X = network error, B = body-read failure.
// err: the scenario's failure point (F, X or B). Blog step numbers are intentionally not used here.

var SCENARIOS = [
  { key: "normal", flag: "N", label: "정상 답변 (합성 근거 + LCEL)" },
  { key: "no-evidence", flag: "E", label: "근거 없음 (NO_EVIDENCE)" },
  { key: "http-422", flag: "F", label: "HTTP 422 (입력 오류)" },
  { key: "network-error", flag: "X", label: "네트워크 연결 실패" },
  { key: "body-read", flag: "B", label: "응답 본문 읽기 실패" }
];

var LANES = {
  A: { name: "사용자 브라우저 (React)", pill: "prev" },
  B: { name: "FastAPI 백엔드 · LangChain", pill: "today" },
  C: { name: "외부 서비스 (이 시나리오에서는 호출 없음)", pill: "next" }
};

// Fields: id, lane, name, area, flags, err, desc, code (optional), trace (optional key)
var NODES = [
  { id: "app-render", lane: "A", name: "App() 최초 렌더링", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "React 컴포넌트가 화면을 처음 그립니다. 질문 입력창과 질문 버튼이 생깁니다." },
  { id: "input", lane: "A", name: "textarea#question 질문 입력창", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "사용자가 질문을 적는 DOM 요소입니다. 여기 있는 문장이 Human 메시지가 됩니다." },
  { id: "ask-btn", lane: "A", name: "button#ask 질문 버튼", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "누르거나 제출하면 ask(e)가 실행됩니다." },
  { id: "ask-handler", lane: "A", name: "ask(e) 제출 이벤트 처리", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "기본 제출 동작을 막고 callQuery()를 호출합니다." },
  { id: "call-query", lane: "A", name: "callQuery() fetch POST /api/query", area: "API", flags: "NEFXB", err: "X",
    desc: "브라우저가 FastAPI에 JSON 요청을 보냅니다. 네트워크 실패는 여기서 발생합니다." },

  { id: "req-model", lane: "B", name: "Query 요청 모델 검증 (Pydantic)", area: "스키마", flags: "NEFB", err: "F",
    desc: "요청 본문의 자료형과 필드를 검증합니다. 실패하면 HTTP 422를 돌려줍니다." },
  { id: "mode", lane: "B", name: "모드 결정 (body.live / body.fixture)", area: "분기", flags: "NEB", err: "",
    desc: "요청 플래그로 LIVE인지 FIXTURE인지 정합니다. 이 페이지는 FIXTURE만 실행합니다." },
  { id: "live-check", lane: "B", name: "check_live_access(authorization)", area: "보안·LIVE", flags: "", err: "",
    desc: "LIVE 권한을 확인합니다. FIXTURE에서는 실행되지 않습니다." },
  { id: "live-slot", lane: "B", name: "take_live_slot()", area: "보안·LIVE", flags: "", err: "",
    desc: "LIVE 호출 슬롯을 점유합니다. FIXTURE에서는 실행되지 않습니다." },
  { id: "recorder", lane: "B", name: "ModelCallRecorder() 생성", area: "운영·관측", flags: "NEB", err: "",
    desc: "모델 호출 횟수를 기록하는 객체를 만듭니다. 결과의 model_api_calls=0이 여기서 기록됩니다." },
  { id: "route", lane: "B", name: "route(question) · is_regulation", area: "RAG", flags: "NEB", err: "",
    desc: "질문 유형을 나눕니다. 규정 질문인지 확인합니다." },
  { id: "retrieve", lane: "B", name: "retrieve(question, mode, http_counts)", area: "RAG", flags: "NEB", err: "",
    desc: "검색 모드에 따라 Fixture 검색 또는 LIVE 검색으로 나눕니다." },
  { id: "retrieve-fixture", lane: "B", name: "retrieve_fixture(question)", area: "RAG", flags: "NEB", err: "",
    desc: "합성 근거 문서를 단어 겹침으로 찾습니다. 외부 DB나 임베딩 호출은 없습니다.", trace: "evidence" },
  { id: "evidence-check", lane: "B", name: "근거 존재 확인 (if evidence)", area: "분기", flags: "NEB", err: "",
    desc: "근거가 있으면 답변 체인으로, 없으면 보류 경로로 갑니다." },
  { id: "select-model", lane: "B", name: "select_chat_model(kind) → fixture_chat_model", area: "LangChain", flags: "N", err: "",
    desc: "FIXTURE 모델을 고릅니다. 실제 Chat API를 만드는 함수는 실행되지 않습니다." },
  { id: "openai-model", lane: "B", name: "create_openai_chat_model", area: "외부·LangChain", flags: "", err: "",
    desc: "실제 OpenAI Chat 모델을 만드는 단계입니다. FIXTURE에서는 실행되지 않습니다." },
  { id: "generate", lane: "B", name: "generate_answer(question, route, evidence, model, callbacks)", area: "LangChain", flags: "NB", err: "",
    desc: "질문과 근거로 답변을 만듭니다." },
  { id: "message-roles", lane: "B", name: "메시지 역할: System · Human · AI", area: "LangChain · 메시지", flags: "NB", err: "",
    desc: "System은 앱의 지시(교육용 합성 자료만 사용, 근거 부족 시 보류), Human은 사용자 질문, AI는 모델 응답입니다. 역할이 접근 권한을 대신하지 않습니다." },
  { id: "chain", lane: "B", name: "build_rag_chain(model) → RunnableSequence", area: "LCEL", flags: "NB", err: "",
    desc: "prompt | model | parser 체인을 조립합니다. | 는 Python 비트 OR가 아니라 Runnable을 순서대로 잇는 연산입니다.",
    code: 'chain = prompt | model | StrOutputParser()\nresult = chain.invoke({"question": "안전대 실제 수량"})' },
  { id: "prompt", lane: "B", name: "ChatPromptTemplate(RAG_PROMPT) · build_prompt_input", area: "프롬프트", flags: "NB", err: "",
    desc: "근거와 질문을 프롬프트 변수에 넣습니다. 빈칸이 빠지면 KeyError가 납니다.", trace: "prompt" },
  { id: "fixture-model", lane: "B", name: "fixture_chat_model() · RunnableLambda", area: "LangChain · Fixture", flags: "NB", err: "",
    desc: "가상 모델이 AIMessage를 돌려줍니다. 외부 호출은 없습니다.", trace: "model" },
  { id: "callbacks", lane: "B", name: "콜백 on_chat_model_start / on_llm_end", area: "운영·관측", flags: "", err: "",
    desc: "모델 호출 직전과 직후에 기록하는 콜백입니다. 이 시나리오에서는 실행되지 않습니다." },
  { id: "invoke-modes", lane: "B", name: "invoke · batch · ainvoke · stream", area: "실행 방식", flags: "N", err: "",
    desc: "모든 Runnable이 공통으로 가진 실행 인터페이스입니다. 이 흐름은 invoke 한 번으로 시작합니다. batch는 여러 건, ainvoke는 비동기, stream은 조각 단위 출력입니다." },
  { id: "parser", lane: "B", name: "PydanticOutputParser(ANSWER_PARSER) → Answer", area: "스키마 · 검증", flags: "NB", err: "",
    desc: "모델 출력을 answer, sources, abstained 구조로 만들고 Pydantic으로 검사합니다. 형식이 틀리면 거부합니다.",
    code: 'result = Answer.model_validate(payload)\n# 형식은 맞지만 내용이 틀리면 통과하므로, 내용은 따로 대조합니다', trace: "parser" },
  { id: "parse-error", lane: "B", name: "parse_error_summary(exc)", area: "스키마", flags: "", err: "",
    desc: "파싱 실패 시 오류 위치와 종류를 요약합니다. 이 시나리오에서는 실행되지 않습니다." },
  { id: "validate-sources", lane: "B", name: "validate_sources(answer, evidence)", area: "RAG · 검증", flags: "NB", err: "",
    desc: "답변이 인용한 출처 ID가 실제 검색 후보 안에 있는지 확인합니다. 보류 답변은 출처가 비어 있어야 합니다." },
  { id: "parse-citations", lane: "B", name: "parse_citations(text)", area: "RAG · 검증", flags: "NB", err: "",
    desc: "답변 본문의 인용 표시를 뽑아냅니다." },
  { id: "build-response", lane: "B", name: "build_response(mode, question_type, evidence, result, recorder, counts)", area: "API", flags: "NEB", err: "",
    desc: "화면에 보낼 최종 응답을 만듭니다.", trace: "response" },
  { id: "query-503", lane: "B", name: "query() 예외 처리 → HTTP 503", area: "API · 오류", flags: "", err: "",
    desc: "서버 내부 예외를 503으로 바꿉니다. 이 시나리오에서는 실행되지 않습니다." },
  { id: "utf8", lane: "B", name: "utf8_json(request, call_next) 미들웨어", area: "API", flags: "NEFB", err: "",
    desc: "응답을 UTF-8 JSON으로 감쌉니다." },

  { id: "client-classify", lane: "A", name: "callQuery() 응답 수신·분류", area: "API", flags: "NEFXB", err: "B",
    desc: "HTTP 상태와 본문을 읽어 성공과 오류를 나눕니다. 본문 읽기 실패는 여기서 처리됩니다." },
  { id: "set-result", lane: "A", name: "setResult(result) → App() 재렌더링", area: "UI/UX · 상태", flags: "NEFXB", err: "",
    desc: "React 상태를 바꿔 화면을 다시 그립니다." },
  { id: "status", lane: "A", name: "statusLine(result) → p#status", area: "UI/UX", flags: "NEFXB", err: "",
    desc: "HTTP 상태 줄을 보여줍니다.", trace: "status" },
  { id: "answer-view", lane: "A", name: "AnswerView → #answer · #sources · #validation", area: "UI/UX", flags: "NEFB", err: "",
    desc: "답변, 출처, 검증 영역을 그립니다.", trace: "answer" },

  { id: "ext-db", lane: "C", name: "DB(PostgreSQL) 접속·인증 · Supabase", area: "외부·DB", flags: "", err: "",
    desc: "LIVE 검색에서만 쓰입니다. 이 페이지는 개인 DB에 접속하지 않습니다." },
  { id: "ext-embed", lane: "C", name: "Embedding API · embed_question", area: "외부", flags: "", err: "",
    desc: "질문을 벡터로 바꾸는 외부 호출입니다. FIXTURE에서는 실행되지 않습니다." },
  { id: "ext-vector", lane: "C", name: "Supabase poc_match_chunks 벡터 검색", area: "외부·DB", flags: "", err: "",
    desc: "개인 DB에서 벡터 검색을 합니다. FIXTURE에서는 실행되지 않습니다." },
  { id: "ext-llm", lane: "C", name: "Chat API (LLM)", area: "외부", flags: "", err: "",
    desc: "실제 LLM 호출입니다. FIXTURE에서는 실행되지 않습니다." }
];

// Building blocks of the whole course architecture (context only).
// [category, name, sub, scope(prev|today|next), area, implementation, execution]
var BLOCKS = [
  ["서비스", "React / Vercel", "개인 UI", "prev", "UI/UX", "구현됨", "실행"],
  ["서비스", "FastAPI", "API 계약", "prev", "API", "구현됨", "실행"],
  ["서비스", "LLM API", "모델 호출", "prev", "모델", "구현됨", "조건부"],
  ["서비스", "AgentOps", "통합 운영", "next", "운영", "미구현", "미실행"],
  ["AI 엔진", "LangChain", "Model · LCEL", "today", "LangChain", "구현됨", "실행"],
  ["AI 엔진", "Retriever", "문서 검색 체인", "next", "RAG", "부분 구현", "실행"],
  ["AI 엔진", "Advanced RAG", "Hybrid · Rerank", "next", "RAG", "미구현", "미실행"],
  ["AI 엔진", "LangGraph", "Node · Edge", "next", "상태", "미구현", "미실행"],
  ["실행 제어", "Checkpoint", "State · HITL", "next", "상태", "미구현", "미실행"],
  ["실행 제어", "Agent", "Tool Calling", "next", "에이전트", "미구현", "미실행"],
  ["실행 제어", "Harness", "Retry · Gate", "next", "에이전트", "미구현", "미실행"],
  ["실행 제어", "Multi-Agent / MCP", "협업 · 외부 도구", "next", "에이전트", "미구현", "미실행"],
  ["데이터·운영", "PDF · Embedding", "문서 적재", "prev", "RAG", "부분 구현", "미실행"],
  ["데이터·운영", "Supabase · pgvector", "저장 · 검색", "prev", "DB", "구현됨", "조건부"],
  ["데이터·운영", "LangSmith", "추적 · 평가", "next", "평가", "부분 구현", "미실행"],
  ["데이터·운영", "GitHub · CI", "개발 · 검증", "prev", "운영", "부분 구현", "미실행"]
];

// Synthetic evidence for the Fixture pipeline (teaching data, not real documents).
var EVIDENCE = [
  { id: "FALL-01", text: "안전대 실제 수량 8개 (교육용 합성 자료)", answer: "8개", match: ["실제 수량"] },
  { id: "FALL-02", text: "안전대 필요 수량 10개 (교육용 합성 자료)", answer: "10개", match: ["필요 수량"] }
];
