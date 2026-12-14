// Knowledge map data (Seomal-style). Source: 강의 블로그 PDF — 1강 전체 = Chapter 01, 2강 전체 = Chapter 02.
// 탐색기(실행 흐름·블록)는 튜터님 공개 JSON만 쓴다. 이 파일의 내용은 지식지도에만 쓴다.
// 블로그 범위: 첫 강의 글(224367815224) 이후만. Chapter 00은 없고 첫 글은 Chapter 01에 포함.
var KMAP = {
  course: { start: "2026-08", end: "2027-05" },

  // 강의 로드맵 (1강 PDF "발전 단계")
  phases: [
    { id: "p1", range: [1, 4], label: "기본 RAG → LangChain → 문서 검색 체인 → Advanced RAG" },
    { id: "p2", range: [5, 7], label: "LangGraph → 상태 관리 → Agentic RAG" },
    { id: "p3", range: [8, 10], label: "Harness → Multi-Agent/MCP → 통합·AgentOps" }
  ],

  // 챕터별 링크. 제목·공개 상태는 튜터님 chapters.json에서 읽는다.
  chapterLinks: {
    ch01: {
      blog: [
        { label: "Chapter 01 — RAG Basic 복습 및 실제 데이터", href: "https://blog.naver.com/dev-dog/224506802569" }
      ],
      github: { label: "튜터님 실습 저장소", href: "https://github.com/GilbertMoon/ai-agent-practice" }
    },
    ch02: {
      blog: [{ label: "Chapter 02 — LangChain 기초", href: "https://blog.naver.com/dev-dog/224509489270" }],
      github: { label: "튜터님 Chapter 02 완료 코드", href: "https://github.com/GilbertMoon/ai-agent-practice/tree/092a8e177066fc3d1613f68f3d5e381940e99f37/completed-examples/advanced-rag/chapter02" }
    },
    ch03: {
      blog: [
        { label: "Chapter 03 — 파트 1", href: "https://blog.naver.com/dev-dog/224512307818" },
        { label: "Chapter 03 — 파트 2", href: "https://blog.naver.com/dev-dog/224512310854" }
      ]
    }
  },

  // 개념 노드. block: 튜터님 building block id (모달에서 "탐색기에서 블록 보기"로 연결).
  concepts: [
    // Chapter 01 — 1강 PDF
    { id: "c1-service", ch: "ch01", label: "산업안전 서비스·요구사항", part: "16.1", block: null,
      desc: "현장 작업자와 안전관리자가 관련 문서를 찾고 출처를 확인하는 서비스입니다. 근거가 부족하면 답을 보류하고 전문가 확인을 안내합니다." },
    { id: "c1-pdf", ch: "ch01", label: "실제 PDF 수집·품질·버전", part: "16.2", block: "bb.data.pdf-embedding",
      desc: "승인된 실제 PDF를 모으고 유형, 페이지, 출처, 해시, 버전을 확인합니다." },
    { id: "c1-chunk", ch: "ch01", label: "청킹 · 페이지 · 해시", part: "16.3", block: "bb.data.pdf-embedding",
      desc: "문서를 검색 단위로 나누고, 페이지와 해시를 붙여 출처를 추적할 수 있게 합니다." },
    { id: "c1-embed", ch: "ch01", label: "임베딩 (1536차원)", part: "16.3", block: "bb.data.pdf-embedding",
      desc: "공통 임베딩 모델(text-embedding-3-small, 1536차원)로 청크를 벡터로 바꿉니다." },
    { id: "c1-pgvector", ch: "ch01", label: "pgvector Top-4 검색", part: "16.3", block: "bb.data.supabase-pgvector",
      desc: "Supabase pgvector에 저장하고, 질문과 가까운 근거 4개를 찾습니다." },
    { id: "c1-grounding", ch: "ch01", label: "근거 · 출처 · 보류", part: "16.4", block: "bb.service.llm-api",
      desc: "답변에 출처(문서·페이지)를 붙이고, 근거가 부족하면 답하지 않고 보류합니다." },
    { id: "c1-llm", ch: "ch01", label: "LLM 직접 호출", part: "16.1", block: "bb.service.llm-api",
      desc: "메시지를 직접 조립하고 모델 SDK를 직접 불러 응답 본문을 꺼냅니다. 2강에서 LCEL로 바뀌는 출발점입니다." },
    { id: "c1-ui", ch: "ch01", label: "개인 React UI · Vercel 배포", part: "16.4", block: "bb.service.react-vercel",
      desc: "개인 UI를 개선하되 기존 API 계약과 안전 표시는 유지합니다. Vercel Preview로 확인합니다." },
    { id: "c1-baseline", ch: "ch01", label: "기준선 평가 · LangSmith Trace", part: "16.4", block: "bb.data.langsmith",
      desc: "실제 문서 기반 RAG의 결과를 기준선으로 기록하고 LangSmith Trace를 남깁니다." },
    { id: "c1-modes", ch: "ch01", label: "실행 경로 MOCK·DRY-RUN·FIXTURE·LIVE", part: "준비", block: null,
      desc: "외부 호출 없이 계약을 보는 MOCK, 실제 PDF를 파싱만 하는 DRY-RUN, 합성 예제의 FIXTURE, 실제 서비스의 LIVE를 구분합니다." },
    { id: "c1-fork", ch: "ch01", label: "개인 Fork · Git · Preview", part: "STEP 12", block: "bb.data.github-ci",
      desc: "개인 Fork에서 직접 구현하고 커밋, 푸시, Vercel Preview 배포까지 확인합니다." },
    { id: "c1-preprocess", ch: "ch01", label: "PDF 유형별 전처리 (선택)", part: "16.5", block: "bb.data.pdf-embedding",
      desc: "PDF 유형에 따라 전처리 방법과 데이터 품질을 비교하는 선택 실습입니다." },

    // Chapter 02 — 2강 PDF
    { id: "c2-message", ch: "ch02", label: "메시지 역할 System·Human·AI", part: "17.1", block: "bb.engine.langchain",
      desc: "System은 앱의 지시, Human은 사용자 입력, AI는 모델 응답입니다. 역할이 권한을 대신하지는 않습니다." },
    { id: "c2-prompt", ch: "ch02", label: "Prompt Template", part: "17.1", block: "bb.engine.langchain",
      desc: "지시와 변수 자리를 가진 틀입니다. 빈칸에 질문과 근거를 채워 모델 입력을 만듭니다." },
    { id: "c2-lcel", ch: "ch02", label: "Runnable · LCEL", part: "17.2", block: "bb.engine.langchain",
      desc: "prompt | model | parser 처럼 | 로 단계를 잇습니다. 모든 단계는 같은 실행 인터페이스를 가집니다." },
    { id: "c2-structured", ch: "ch02", label: "구조화 출력 · Pydantic", part: "17.3", block: "bb.engine.langchain",
      desc: "모델 출력을 answer, sources, abstained 형식으로 검사합니다. 형식 검사와 근거 검증은 다릅니다." },
    { id: "c2-adapter", ch: "ch02", label: "출력 어댑터 (공통 계약)", part: "17.3", block: "bb.engine.langchain",
      desc: "서로 다른 모델의 원시 출력을 하나의 공통 계약으로 맞춥니다." },
    { id: "c2-exec", ch: "ch02", label: "invoke · batch · ainvoke · stream", part: "17.4", block: "bb.engine.langchain",
      desc: "같은 입력으로 네 가지 실행 방식의 결과, 순서, 시간을 비교합니다." },
    { id: "c2-evidence", ch: "ch02", label: "근거 포함 체인", part: "B1", block: "bb.engine.retriever",
      desc: "근거를 프롬프트에 넣고, 답변의 출처가 실제 검색 후보 안에 있는지 검증합니다." },
    { id: "c2-real-model", ch: "ch02", label: "실제 모델 연결 (승인 시)", part: "B2", block: "bb.service.llm-api",
      desc: "Fixture Model 자리에 실제 Chat Model을 넣어 한 번 실행합니다. 승인이 없으면 보류(HOLD)로 기록합니다." },
    { id: "c2-trace", ch: "ch02", label: "LangSmith Trace (승인 시)", part: "B4", block: "bb.data.langsmith",
      desc: "합성 체인의 실행을 LangSmith에 한 번 기록해 단계별로 확인합니다." },
    { id: "c2-connect", ch: "ch02", label: "기존 RAG에 LCEL 연결", part: "B5", block: "bb.service.fastapi",
      desc: "기존 api/index.py의 답변 생성 부분을 LCEL로 바꾸고, 응답 형식과 출처 검증은 그대로 유지합니다." },
    { id: "c2-regress", ch: "ch02", label: "회귀 · 배포 검증", part: "STEP 14 · B6", block: "bb.data.github-ci",
      desc: "기존 서비스가 깨지지 않았는지 pytest와 Vercel Preview로 다시 확인하고 제출합니다." },
    { id: "c2-modes", ch: "ch02", label: "실행 모드 MOCK·FIXTURE·LIVE", part: "준비", block: null,
      desc: "MOCK은 기존 계약 회귀, FIXTURE는 합성 응답으로 실제 LangChain 실행, LIVE는 승인된 실제 모델·DB 호출입니다." }
  ],

  // 챕터를 넘는 연결 ("앞을 알아야 뒤를 이해"). 서말의 붉은 선처럼 강조.
  links: [
    ["c1-llm", "c2-lcel"],
    ["c1-llm", "c2-message"],
    ["c1-grounding", "c2-evidence"],
    ["c1-grounding", "c2-structured"],
    ["c1-pgvector", "c2-connect"],
    ["c1-modes", "c2-modes"],
    ["c1-ui", "c2-regress"],
    ["c1-baseline", "c2-trace"]
  ]
};
