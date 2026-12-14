// Architecture Explorer — Advanced RAG 강의용
// 탐색기 데이터 = 튜터님 Architecture Explorer 공개 JSON을 실시간으로 불러온다(가공·변형하지 않음).
// 지식지도 데이터 = kmap.js (강의 블로그 1강·2강 기준).
// 이 페이지는 모델·Embedding·DB·LangSmith에 어떤 요청도 보내지 않는다. 불러오는 것은 튜터님 사이트의 정적 JSON뿐이다.
(function () {
  "use strict";

  var BASE = "https://gilbertmoon.github.io/ai-agent-practice/architecture/";
  var FILES = ["public_release", "public_function_map", "public_execution_flow", "public_building_blocks", "public_change_summary"];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  };

  // ---------- 표기 (튜터님 값은 그대로, 풀이만 덧붙임) ----------
  var KIND = { FUNCTION: "함수", LIBRARY_CALL: "라이브러리 호출", UI_ELEMENT: "DOM 요소", DECISION: "분기 조건", EXTERNAL_SERVICE: "외부 서비스",
    CLASS: "클래스", REACT_COMPONENT: "React 컴포넌트", OBJECT: "객체", CALLBACK: "콜백", DATA_OBJECT: "데이터", REACT_HOOK: "React 상태" };
  var EDGE = {
    DIRECT_CALL: ["함수 호출", "call"], DATA_TRANSFER: ["데이터 전달·반환", "call"], CALLBACK: ["콜백", "call"],
    HTTP_REQUEST: ["HTTP 요청", "http"], HTTP_RESPONSE: ["HTTP 응답", "http"],
    EXTERNAL_REQUEST: ["외부 API 요청", "ext"], EXTERNAL_RESPONSE: ["외부 API 응답", "ext"],
    DB_CONNECT: ["DB 연결", "db"], DB_QUERY: ["DB 질의", "db"], DB_RESPONSE: ["DB 응답", "db"],
    CONDITIONAL: ["조건부 분기", "cond"], ERROR: ["오류", "err"],
    RENDER: ["렌더링", "state"], STATE_UPDATE: ["상태 변경", "state"]
  };
  // 색만으로 구분하지 않게: 선 위에 종류 글자표 (함수 호출은 기본이라 표 없음)
  var EDGE_TAG = { http: "HTTP", ext: "API", db: "DB", cond: "조건", err: "오류", state: "상태" };
  function edgeBadge(grp, pts, isCur) {
    var t = EDGE_TAG[grp]; if (!t || pts.length < 2) return "";
    var best = 0, bi = 0; // 가장 긴 구간 가운데에 붙인다
    for (var i = 0; i < pts.length - 1; i++) { var l = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]); if (l > best) { best = l; bi = i; } }
    if (best < 36) return "";
    var w = t.length * (/[가-힣]/.test(t) ? 13 : 8) + 10, cx = (pts[bi][0] + pts[bi + 1][0]) / 2, cy = (pts[bi][1] + pts[bi + 1][1]) / 2 + (isCur ? 24 : 0);
    return '<g class="etag g-' + grp + '" aria-hidden="true"><rect x="' + (cx - w / 2) + '" y="' + (cy - 9) + '" width="' + w + '" height="18"/><text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle">' + t + '</text></g>';
  }
  var EDGE_GROUPS = [["call", "함수 호출"], ["http", "HTTP"], ["ext", "외부 API"], ["db", "DB(PostgreSQL)"], ["cond", "조건부"], ["err", "오류"], ["state", "상태·렌더링"]];
  var PIPE_KIND = { MAIN: "주 경로", HANDOFF: "설명용", AUX: "보조 실습", OPTIONAL: "선택 실습" };
  var MODE_DESC = { MOCK: "계약만 확인", FIXTURE: "합성 실행", LIVE: "실제 서비스 (설명용)", "DRY-RUN": "파싱만" };
  var EXT = { db_connect: "DB 연결", db_query: "SQL 요청", embedding_api: "Embedding API", chat_api: "Chat API", trace_api: "LangSmith" };
  var TIER = [["SERVICE", "서비스"], ["ENGINE", "AI 엔진"], ["CONTROL", "실행 제어"], ["DATA_OPS", "데이터·운영"]];
  var LEARN = { PREVIOUS: "이전 학습", CURRENT: "오늘 학습", FUTURE: "후속 학습" };
  var IMPL = { IMPLEMENTED: ["구현됨", "ok"], PARTIAL: ["부분 구현", "warn"], NOT_IMPLEMENTED: ["미구현", "off"] };
  var ROLE = { CURRENT: "이번 챕터 코드", OPTIONAL: "선택 실습", PREVIOUS_HANDOFF: "이전 챕터 인계" };
  var VSTAT = { PASS: "ok", NOT_VERIFIED: "warn", FAIL: "err" };

  // ---------- 상태 ----------
  var U=window.WSState,backRoute="",pendingCamera=null;
  var S = { level:3, chapters: [], ch: "ch02", view: "explorer", pipe: null, mode: null, scen: null, step: 0, fold: {}, showRet: true, blockView: "focus",
    node: null, block: null, lesson: null, speed: 1, dtab: "sum", quiz: false, quizMsg: null, quizTry: 0, score: { ok: 0, n: 0 }, listView: false, bsOpen: false, cmp: null, diff: null, fs: false, zoom: 1, tx: 40, ty: 46, tool: "select", hideSkip: false, playing: false, more: false, focus: "ch02", mapSel: null };
  // 블록 전용 새 창(?win=blocks)인지, 두 창을 잇는 채널
  var WIN = /(?:^|[?&])win=blocks(?:&|$)/.test(location.search) ? "blocks" : null;
  var chan = ("BroadcastChannel" in window) ? new BroadcastChannel("edu-workspace-preview") : null;
  function syncOut() {
    if (!chan || WIN || !D) return;
    chan.postMessage({ type: "state", ch: S.ch, pipe: S.pipe, mode: S.mode, scen: S.scen, node: S.node, block: S.block });
  }
  // 내 메모: 이 브라우저(localStorage)에만 저장, 어디로도 보내지 않음
  // 메모 = 캔버스 위치(또는 상자)에 붙이는 포스트잇. 이 브라우저(localStorage)에만 저장하고 어디로도 보내지 않는다.
  var MEMO_KEY = "edu-memos-v2";
  function memosAll() {
    var a;
    try { a = JSON.parse(localStorage.getItem(MEMO_KEY)); } catch (e) { a = null; }
    if (!a) { // 예전 "상자별 메모"를 상자 오른쪽 위에 붙인 메모로 옮긴다
      a = {};
      try {
        var old = JSON.parse(localStorage.getItem("edu-notes-v1")) || {};
        Object.keys(old).forEach(function (ch) {
          a[ch] = Object.keys(old[ch]).map(function (occ, i) {
            return { id: "m" + Date.now().toString(36) + i, occ: occ, fx: 1, dy: 0, text: old[ch][occ].text, t: old[ch][occ].t };
          });
        });
        localStorage.setItem(MEMO_KEY, JSON.stringify(a));
      } catch (e) {}
    }
    return a;
  }
  function memosOf() { return memosAll()[S.ch] || []; }
  function memoSave(list) { var a = memosAll(); a[S.ch] = list; try { localStorage.setItem(MEMO_KEY, JSON.stringify(a)); } catch (e) {} }
  function memoPut(m) { var l = memosOf().filter(function (x) { return x.id !== m.id; }); m.t = Date.now(); l.push(m); memoSave(l); }
  function memoDel(id) { memoSave(memosOf().filter(function (x) { return x.id !== id; })); }

  var D = null;            // 현재 챕터 데이터
  var resumeReady = false, LAST = null;
  try { LAST = JSON.parse(localStorage.getItem("edu-last-v1")); } catch (e) {}
  try { S.bsOpen = !!localStorage.getItem("edu-bs-open"); } catch (e) {}
  var cache = {};
  var timer = null;

  // ---------- 주소(#) 상태 ----------
  function readHash() {
    var h = {};
    location.hash.replace(/^#/, "").split("&").forEach(function (kv) {
      var p = kv.split("="); try { if (p[0]) h[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ""); } catch (e) { /* 잘못된 URL 조각 무시 */ }
    });
    return h;
  }
  function writeHash() {
    var h = { view: S.view, ch: S.ch };
    if (S.view === "explorer" && D) {
      h.pipeline = S.pipe; h.mode = S.mode; h.scenario = S.scen; h.level=S.level;if(backRoute)h.back=backRoute.slice(1);
      if (S.step) h.step = S.step;
      if (S.node) h.node = S.node;
      if (S.block) h.block = S.block;
    } else { h.focus = S.focus; }
    var s = Object.keys(h).map(function (k) { return k + "=" + encodeURIComponent(h[k]); }).join("&");
    history.replaceState(null, "", "#" + s);
    if (S.view === "explorer" && D && !WIN && resumeReady) {
      var sc0 = scen(), p0 = pipeline();
      try { localStorage.setItem("edu-last-v1", JSON.stringify({ h: s, label: (p0 ? p0.label : S.pipe) + " · " + S.mode + " · " + (sc0 ? sc0.label : "") + (S.step ? " · " + S.step + "단계" : ""), t: Date.now() })); } catch (e) {}
    }
    syncOut();
    if (document.querySelector(".ws-back")) document.querySelector(".ws-back").href="index.html"+(backRoute||"#view=chapter&ch="+encodeURIComponent(S.ch));
    
    if (window.EduStudy && !WIN) {
      try {
        window.EduStudy.update(S.view === "explorer" && D && scen() ? {
          chapter: S.ch, release: D.release, pipeline: pipeline(), mode: S.mode, scenario: scen(), step: S.step,
          node: S.node, block: S.block, occurrences: D.occ, symbols: D.sym, edges: D.edge, blocks: D.blk,
          scenarios: D.flow.scenarios, missions: missionList(), missionState: msGet,
          navigate: function (n) { stop(); setStep(n); },
          pause: function () { if (S.playing) { stop(); renderFlow(); } },
          easy: function () { if (S.listView) setListView(false); S.explain = "easy"; try { localStorage.setItem("edu-explain", "easy"); } catch (e) {} renderExplain(); sizeCanvas(); ensureDocked(); },
          mission: function (n) { applyMission(n); $("missions").scrollIntoView({block:"start"}); },
          selectBlock: function (id) { selectBlock(id, false, true); }
        } : null);
      } catch (err) { console.warn("학습 지원 맥락 갱신 실패", err); }
    }
  }

  // ---------- 불러오기 ----------
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(r.status + " " + url);
      return r.json();
    });
  }
  function loadChapter(ch) {
    if (cache[ch]) return Promise.resolve(cache[ch]);
    var info = S.chapters.filter(function (c) { return c.chapter_id === ch; })[0];
    if (!info || !info.route) return Promise.resolve(null);
    return Promise.all(FILES.map(function (f) { return getJSON(BASE + info.route + f + ".json"); })).then(function (r) {
      var d = { release: r[0], fmap: r[1], flow: r[2], blocks: r[3], change: r[4], occ: {}, sym: {}, edge: {}, blk: {} };
      d.fmap.symbols.forEach(function (s) { d.sym[s.symbol_id] = s; });
      d.flow.occurrences.forEach(function (o) { d.occ[o.occurrence_id] = o; });
      d.flow.edges.forEach(function (e) { d.edge[e.edge_id] = e; });
      d.blocks.blocks.forEach(function (b) { d.blk[b.block_id] = b; });
      return getJSON(BASE+info.route+"public_abstraction.json").then(function(a){if(a.chapter_id===ch&&a.release_id===d.release.release_id)d.abs=a;return d;}).catch(function(){return d;}).then(function(){cache[ch]=d;return d;});
    });
  }

  // ---------- 데이터 도우미 ----------
  function pipeline() { return D.flow.pipelines.filter(function (p) { return p.pipeline_id === S.pipe; })[0]; }
  function scenariosOf(pipe, mode) {
    return D.flow.scenarios.filter(function (s) { return s.pipeline_id === pipe && (!mode || s.modes.indexOf(mode) !== -1); });
  }
  function modesFor(pipe) {
    var m = {};
    scenariosOf(pipe).forEach(function (s) { s.modes.forEach(function (x) { m[x] = 1; }); });
    return D.flow.modes.filter(function (x) { return m[x]; });
  }
  function defaultScenario(pipe, mode) {
    var p = D.flow.pipelines.filter(function (x) { return x.pipeline_id === pipe; })[0];
    var list = scenariosOf(pipe, mode);
    return list.filter(function (s) { return s.scenario_key === p.default_scenario; })[0] || list[0];
  }
  function scen() { return D.flow.scenarios.filter(function (s) { return s.scenario_id === S.scen; })[0]; }
  function extTotal(s) { var t = 0; for (var k in s.external_calls) t += s.external_calls[k] || 0; return t; }
  function extDetail(s) {
    var parts = [];
    for (var k in s.external_calls) if (s.external_calls[k]) parts.push((EXT[k] || k) + " " + s.external_calls[k] + "회");
    return parts.join(" · ") || "외부 호출 없음";
  }
  function outcome(s) {
    var o = s.outcome || {}, r = o.result || "";
    if (s.kind === "HANDOFF_EXPLANATION") return { grp: "설명용", ic: "·", cls: "off" };
    if (o.http_status == null && /네트워크/.test(r)) return { grp: "네트워크 오류", ic: "✕", cls: "err" };
    if (o.http_status >= 400) return { grp: "HTTP 오류", ic: "✕", cls: "err" };
    if (/실패/.test(r)) return { grp: "실패", ic: "✕", cls: "err" };
    if (/^보류/.test(r)) return { grp: "보류", ic: "!", cls: "warn" };
    return { grp: "정상", ic: "✓", cls: "ok" };
  }
  function inScen(occId) { return scen().occurrence_ids.indexOf(occId) !== -1; }
  function symOf(occ) { return D.sym[occ.symbol_id] || {}; }
  function blocksOfOcc(occ) { return symOf(occ).block_ids || []; }

  // 관여 수준 — 튜터님 데이터에서 계산 (학습 상태 + 이번 챕터 코드 수)
  function engagement(b) {
    var cur = 0, other = 0;
    D.fmap.symbols.forEach(function (s) {
      if ((s.block_ids || []).indexOf(b.block_id) === -1) return;
      if (s.chapter_role === "CURRENT") cur++; else other++;
    });
    if (b.learning_state === "CURRENT") return { lv: "오늘 핵심", cls: "core", n: cur, why: "이번 챕터에서 새로 배우는 블록입니다." };
    if (cur) return { lv: "함께 사용", cls: "link", n: cur, why: "새로 배우지는 않지만 오늘 코드가 이 블록 위에서 돌아갑니다. 이번 챕터 코드 " + cur + "개." };
    if (other) return { lv: "참고", cls: "ref", n: 0, why: "선택 실습이나 이전 챕터 인계로만 등장합니다." };
    return null;
  }
  function execState(b) {
    var inPipe = false, run = false;
    D.flow.occurrences.forEach(function (o) {
      if (o.pipeline_id !== S.pipe || blocksOfOcc(o).indexOf(b.block_id) === -1) return;
      inPipe = true; if (inScen(o.occurrence_id)) run = true;
    });
    if (run) return ["실행", "ok"];
    if (inPipe) return ["조건부", "warn"];
    return ["미실행", "off"];
  }

  // ---------- 1층: 챕터 ----------
  function renderChapters() {
    $("chapters").innerHTML = S.chapters.map(function (c) {
      var pub = c.status === "PUBLISHED";
      var cur = c.chapter_id === S.ch;
      return '<button type="button" class="ch' + (pub ? "" : " prep") + (cur ? " on" : "") + '" data-ch="' + c.chapter_id + '"' +
        (cur ? ' aria-current="page"' : "") + ' title="' + esc("Chapter " + c.number + " · " + c.title + (pub ? "" : " (준비 중 — 지식지도로 이동)")) + '">' +
        'CH' + (c.number < 10 ? "0" : "") + c.number + (pub ? '<i class="pub-dot" aria-hidden="true"></i>' : '<span class="visually">준비 중</span>') + '</button>';
    }).join("");
  }

  // ---------- 2층: 경로·모드·시나리오 ----------
  function renderTier2() {
    $("pipelines").innerHTML = D.flow.pipelines.map(function (p) {
      var on = p.pipeline_id === S.pipe;
      return '<button type="button" role="radio" aria-checked="' + on + '" class="' + (on ? "on" : "") + '" data-pipe="' + p.pipeline_id + '" title="' + esc(p.description) + '">' +
        esc(p.label) + (p.kind !== "MAIN" ? ' <small class="k-' + p.kind + '">' + esc(PIPE_KIND[p.kind] || p.kind) + '</small>' : "") + '</button>';
    }).join("");

    var avail = modesFor(S.pipe);
    $("modes").innerHTML = avail.map(function (m) {
      var on = m === S.mode, ds = defaultScenario(S.pipe, m);
      return '<button type="button" role="radio" aria-checked="' + on + '" class="' + (on ? "on" : "") + '" data-mode="' + m + '"' +
        ' title="' + esc(MODE_DESC[m] + " · 기본 시나리오 " + ds.edge_ids.length + "단계, 외부 호출 " + extTotal(ds) + "회") + '"><b>' + m + '</b><small>' +
        ds.edge_ids.length + "단계 · 외부 " + extTotal(ds) + '</small></button>';
    }).join("");
    var missing = D.flow.modes.filter(function (m) { return avail.indexOf(m) === -1; });
    $("mode-note").textContent = missing.length ? "이 경로는 " + avail.join("·") + "만 있어요" : "";
    $("mode-note").title = missing.length ? missing.join("·") + " 실행은 이 경로에 없습니다. Query 경로에서 세 모드를 비교할 수 있습니다." : "";

    var s = scen(), oc = outcome(s);
    $("scen-btn").innerHTML = '<i class="oc ' + oc.cls + '" aria-hidden="true"></i><span>' + esc(s.label) + '</span><small>' + s.edge_ids.length + '단계</small><span class="caret" aria-hidden="true"></span>';
    var list = scenariosOf(S.pipe, S.mode), groups = {};
    list.forEach(function (x) { var g = outcome(x).grp; (groups[g] = groups[g] || []).push(x); });
    $("scen-list").innerHTML = Object.keys(groups).map(function (g) {
      return '<li role="presentation" class="dd-group">' + esc(g) + '</li>' + groups[g].map(function (x) {
        var o = outcome(x), on = x.scenario_id === S.scen;
        return '<li role="option" tabindex="-1" aria-selected="' + on + '" data-scen="' + x.scenario_id + '" class="' + (on ? "on" : "") + '">' +
          '<i class="oc ' + o.cls + '" aria-hidden="true"></i><span>' + esc(x.label) + '</span><small>' + x.edge_ids.length + '단계</small><b class="ck" aria-hidden="true"></b></li>';
      }).join("");
    }).join("");
  }

  // ---------- 3층: 결과 띠 ----------
  function renderTier3() {
    var s = scen(), p = pipeline(), oc = outcome(s), o = s.outcome || {};
    $("st-title").textContent = p.label + " · " + S.mode + " · " + s.label;
    var ext = extTotal(s);
    $("st-chips").innerHTML =
      '<i class="chip ' + oc.cls + '">' + esc((o.http_status ? "HTTP " + o.http_status + " · " : "") + (o.result || "")) + '</i>' +
      '<i class="chip ' + (ext ? "warn" : "") + '" title="' + esc(extDetail(s)) + '">외부 호출 ' + ext + '회</i>';
    $("st-desc").textContent = s.description;
    $("st-desc").hidden = !S.more;
    $("st-more").innerHTML = (S.more ? "설명 접기" : "시나리오 설명") + '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    $("st-more").setAttribute("aria-expanded", S.more);
    var v = D.release.verification, pass = v.filter(function (x) { return x.status === "PASS"; }).length;
    $("open-verify").innerHTML = '이 데이터에 대해 <span class="vb-n">검증 ' + pass + ' / ' + v.length + '</span>';
    $("open-verify").title = "데이터 출처와 항목별 검증 결과 (" + D.release.release_id + " · " + D.release.release_status + ")";
  }

  // ---------- 실행 흐름 (중첩 노드) ----------
  // 같은 칸 안에서 부르는 함수는 선 대신 "상자 안의 상자"로 보여 준다(튜터님 depth 그대로).
  // 선은 칸을 넘을 때, 형제끼리 값을 넘길 때, 결과를 돌려줄 때(점선)만 그린다.
  var LANE_W = { BROWSER: 400, BACKEND: 400, EXTERNAL: 400 }, GAP = 80;
  var HEAD = 60, PADB = 14, VGAP = 12, TOP = 16, LEFT = 12, IND = 24, HEADS = 50;
  // 글자 폭을 실제로 재서 자른다 (글자 수로 자르면 한글·영문 폭이 달라 들쭉날쭉)
  var mctx = document.createElement("canvas").getContext("2d");
  function fitText(t, w, wt, sz) {
    mctx.font = wt + " " + sz + "px SUIT, sans-serif";
    if (mctx.measureText(t).width <= w) return t;
    var lo = 0, hi = t.length;
    while (lo < hi) { var m = (lo + hi + 1) >> 1; if (mctx.measureText(t.slice(0, m) + "…").width <= w) lo = m; else hi = m - 1; }
    return t.slice(0, lo).replace(/\s+$/, "") + "…";
  }
  var layoutCache = null, treeCache = null;

  // 칸 집중: 지금 단계가 오가는 칸만 넓히고 나머지는 좁은 띠로
  var FOCUS = null;
  function laneW(id) { return LANE_W[id] || 400; }
  // 칸 너비: 흐름도 창 폭(설명 패널 제외)을 세 칸이 나눠 쓰게. 100%에서 오른쪽이 비지 않도록.
  function fitLanes() {
    var w = $("flow-wrap") ? $("flow-wrap").clientWidth - drawerOver() : 0; if (w < 200) return false;
    var n = D.flow.lanes.length || 3, base = Math.floor((w - 32 - LEFT * 2 - GAP * (n - 1)) / n);
    base = Math.max(360, Math.min(640, base));
    var ch = false; D.flow.lanes.forEach(function (l) { if (LANE_W[l.lane_id] !== base) { LANE_W[l.lane_id] = base; ch = true; } });
    return ch;
  }
  function laneDim(id) { return FOCUS && !FOCUS[id] ? " lane-dim" : ""; }
  function setFocusLanes() {
    FOCUS = null;
    if (!S.laneFocus || !S.step || S.listView) return;
    var e = D.edge[scen().edge_ids[S.step - 1]]; if (!e || !D.occ[e.from] || !D.occ[e.to]) return;
    var f = {}; f[D.occ[e.from].lane] = 1; f[D.occ[e.to].lane] = 1;
    var n = Object.keys(f).length; if (n >= D.flow.lanes.length) return;
    f._n = n; FOCUS = f;
  }
  function laneX() {
    var x = LEFT, out = {};
    D.flow.lanes.forEach(function (l) { out[l.lane_id] = x; x += laneW(l.lane_id) + GAP; });
    out._W = x - GAP + LEFT;
    return out;
  }
  function pipeOccs() {
    return D.flow.occurrences.filter(function (o) { return o.pipeline_id === S.pipe; })
      .sort(function (a, b) { return a.order - b.order; });
  }
  // 같은 칸 안의 부모-자식 (튜터님 depth 기준)
  function buildTree() {
    if (treeCache && treeCache.pipe === S.pipe && treeCache.ch === S.ch) return treeCache;
    var par = {}, kids = {}, stack = {};
    pipeOccs().forEach(function (o) {
      var st = stack[o.lane] || (stack[o.lane] = []);
      while (st.length && st[st.length - 1].depth >= o.depth) st.pop();
      var p = st.length ? st[st.length - 1].occurrence_id : null;
      par[o.occurrence_id] = p;
      if (p) (kids[p] = kids[p] || []).push(o.occurrence_id);
      st.push(o);
    });
    treeCache = { pipe: S.pipe, ch: S.ch, par: par, kids: kids };
    return treeCache;
  }
  function descCount(id) { var T = buildTree(), k = T.kids[id] || [], n = k.length; k.forEach(function (c) { n += descCount(c); }); return n; }
  function isAnc(a, b) { var T = buildTree(), p = T.par[b]; while (p) { if (p === a) return true; p = T.par[p]; } return false; }
  function ancestors(id) { var T = buildTree(), out = [], p = T.par[id]; while (p) { out.push(p); p = T.par[p]; } return out; }
  // 처음에는 안쪽 상자가 4개 이상인 안쪽 묶음을 접어 둔다.
  function defaultFold() {
    S.fold = {};
    pipeOccs().forEach(function (o) { if (o.depth >= 1 && descCount(o.occurrence_id) >= 4) S.fold[o.occurrence_id] = true; });
  }
  function reveal(id) { if (id) ancestors(id).forEach(function (a) { delete S.fold[a]; }); }

  function layout() {
    setFocusLanes();
    var LX = laneX(), all = pipeOccs(), hidden = {};
    all.forEach(function (o) {
      var id = o.occurrence_id;
      if (ancestors(id).some(function (a) { return S.fold[a]; })) hidden[id] = true;
      else if (S.hideSkip && !inScen(id)) hidden[id] = true;
    });
    var occs = all.filter(function (o) { return !hidden[o.occurrence_id]; });
    var pos = {}, stack = {}, cursor = TOP, run0 = null, laneCur = {}, runMax = 0;
    function close(f) { f.bottom = Math.max(f.bottom, f.y + HEAD) + (f.hasKids ? PADB : 0); return f.bottom; }
    occs.forEach(function (o) {
      // 이번에 실행 안 되는 상자가 이어지면 칸마다 따로 촘촘히 쌓는다 (다른 칸 상자 몫의 빈 줄이 생기지 않게)
      var sk = !inScen(o.occurrence_id);
      if (sk && run0 === null) { run0 = cursor; laneCur = {}; runMax = cursor; }
      if (!sk && run0 !== null) { cursor = Math.max(cursor, runMax); run0 = null; }
      var st = stack[o.lane] || (stack[o.lane] = []), minY = sk ? (laneCur[o.lane] != null ? laneCur[o.lane] : run0) : cursor;
      while (st.length && st[st.length - 1].occ.depth >= o.depth) {
        var f = st.pop(), b = close(f);
        if (st.length) st[st.length - 1].bottom = Math.max(st[st.length - 1].bottom, b);
        minY = Math.max(minY, b + VGAP);
      }
      var lw = laneW(o.lane), d = st.length;
      var p = { x: LX[o.lane] + 10 + d * IND, y: minY, w: Math.max(56, lw - 20 - d * IND * 2), bottom: minY + HEAD, lane: o.lane, occ: o, lvl: d, hasKids: false };
      if (st.length) st[st.length - 1].hasKids = true;
      pos[o.occurrence_id] = p;
      st.forEach(function (a) { a.bottom = Math.max(a.bottom, p.bottom); });
      st.push(p);
      if (sk) { laneCur[o.lane] = minY + HEAD + VGAP; runMax = Math.max(runMax, laneCur[o.lane]); cursor = Math.max(cursor, run0); }
      else cursor = minY + HEAD + VGAP;
    });
    if (run0 !== null) cursor = Math.max(cursor, runMax);
    var H = cursor;
    Object.keys(stack).forEach(function (ln) {
      var st = stack[ln];
      while (st.length) { var f = st.pop(), b = close(f); if (st.length) st[st.length - 1].bottom = Math.max(st[st.length - 1].bottom, b); H = Math.max(H, b + VGAP); }
    });
    function vis(id) { if (pos[id]) return id; var a = ancestors(id); for (var i = 0; i < a.length; i++) if (pos[a[i]]) return a[i]; return null; }
    return { occs: occs, pos: pos, LX: LX, W: LX._W, H: H + 96, vis: vis };
  }

  function firstStep() {
    var first = {};
    scen().edge_ids.forEach(function (id, i) {
      var e = D.edge[id]; if (!e) return;
      if (i === 0 && first[e.from] == null) first[e.from] = 1;
      if (first[e.to] == null) first[e.to] = i + 1;
    });
    return first;
  }
  function pathD(pts) {
    var r = 6, d = "M" + pts[0][0] + " " + pts[0][1];
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      var d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), rr = Math.min(r, d1 / 2, d2 / 2);
      if (rr < 0.5) { d += " L" + p1[0] + " " + p1[1]; continue; }
      d += " L" + (p1[0] + (p0[0] - p1[0]) * rr / d1) + " " + (p1[1] + (p0[1] - p1[1]) * rr / d1) +
        " Q" + p1[0] + " " + p1[1] + " " + (p1[0] + (p2[0] - p1[0]) * rr / d2) + " " + (p1[1] + (p2[1] - p1[1]) * rr / d2);
    }
    var l = pts[pts.length - 1];
    return d + " L" + l[0] + " " + l[1];
  }

  function renderFlow() {
    fitLanes();
    var L = layoutCache = layout(), s = scen(), steps = s.edge_ids, cur = S.step, T = buildTree();
    var selBlock = S.block, first = firstStep(), errTargets = {};
    steps.forEach(function (id) { var e = D.edge[id]; if (e && e.kind === "ERROR") errTargets[e.to] = 1; });

    var lanes = D.flow.lanes.map(function (ln) {
      return '<rect x="' + L.LX[ln.lane_id] + '" y="0" width="' + laneW(ln.lane_id) + '" height="' + L.H + '" class="lane-bg' + laneDim(ln.lane_id) + '"/>';
    }).join("");
    $("lane-heads").innerHTML = D.flow.lanes.map(function (ln) {
      var m = /^([A-Z])\.\s*(.*)$/.exec(ln.label) || [null, "", ln.label];
      return '<div class="lane-head" data-lane="' + ln.lane_id + '">' + (m[1] ? '<b class="lh-k">' + m[1] + '</b>' : "") + '<span>' + esc(m[2]) + '</span></div>';
    }).join("");

    var edges = "", curTag = "", tracks = {}, ports = {};
    function port(id) { var n = ports[id] = (ports[id] || 0) + 1; return [0, -8, 8, -14, 14][(n - 1) % 5]; }
    function track(key, y1, y2) {
      var lo = Math.min(y1, y2), hi = Math.max(y1, y2), t = tracks[key] = tracks[key] || [];
      for (var i = 0; i < t.length; i++) if (!t[i].some(function (v) { return !(hi + 8 < v[0] || lo - 8 > v[1]); })) { t[i].push([lo, hi]); return i; }
      t.push([[lo, hi]]); return t.length - 1;
    }
    // LIVE가 아닐 때도 외부 서비스·DB로 가는 선을 'LIVE에서만' 선으로 보여 줌
    var ghost = [];
    if (!/\.live\./.test(S.scen)) {
      var lv = D.flow.scenarios.filter(function (x) { return x.scenario_id === S.scen.replace(/\.(fixture|mock)\./, ".live."); })[0];
      if (lv) lv.edge_ids.forEach(function (id) { var e = D.edge[id], g = e && (EDGE[e.kind] || [])[1]; if (e && e.direction !== "RETURN" && (g === "ext" || g === "db") && steps.indexOf(id) < 0 && ghost.indexOf(id) < 0) ghost.push(id); });
    }
    steps.concat(ghost).forEach(function (id, i) {
      var e = D.edge[id]; if (!e) return;
      var gh = i >= steps.length, n = gh ? 0 : i + 1, isCur = !gh && n === cur, ret = e.direction === "RETURN";
      if (ret && !S.showRet && !isCur) return;
      var av = L.vis(e.from), bv = L.vis(e.to);
      if (!av || !bv || av === bv) return;
      var a = L.pos[av], b = L.pos[bv], pts, kind, ay = a.y + HEAD / 2, by = b.y + HEAD / 2;
      if (a.lane !== b.lane) {
        kind = "cross"; ay += port(av); by += port(bv);
        var right = b.x > a.x, gx = right ? L.LX[a.lane] + laneW(a.lane) : L.LX[b.lane] + laneW(b.lane);
        var mx = gx + 12 + (track("g" + gx, ay, by) % 7) * 10;
        pts = right ? [[a.x + a.w, ay], [mx, ay], [mx, by], [b.x, by]] : [[a.x, ay], [mx, ay], [mx, by], [b.x + b.w, by]];
      } else if (isAnc(av, bv)) {
        if (!isCur) return; // 안쪽 상자 부르기는 중첩으로 이미 보인다. 지금 단계일 때만 짧게.
        kind = "down"; var hx = a.x + IND / 2;
        pts = [[hx, a.y + HEAD], [hx, by], [b.x, by]];
      } else if (isAnc(bv, av)) {
        kind = "up"; var ux = b.x + IND / 2; // 안쪽 → 바깥으로 결과 돌려주기: 왼쪽 갈고리
        pts = [[a.x, ay], [ux, ay], [ux, b.y + HEAD]];
      } else {
        kind = "side"; ay += port(av); by += port(bv); // 형제끼리 값 넘기기
        var vx = Math.max(a.x + a.w, b.x + b.w) + 18 + (track("s" + a.lane, ay, by) % 3) * 6;
        pts = [[a.x + a.w, ay], [vx, ay], [vx, by], [b.x + b.w, by]];
      }
      var grp = (EDGE[e.kind] || ["", "call"])[1];
      var st = gh ? " ghost" : !cur ? "" : isCur ? " cur" : n < cur ? " past" : " future";
      var d = pathD(pts);
      edges += '<g class="edge e-' + kind + ' g-' + grp + st + (ret ? " ret" : "") + '" data-step="' + n + '">' +
        '<path d="' + d + '" class="hit"/><path d="' + d + '" class="halo"/>' + ((grp === "ext" || grp === "db") && !ret ? (function () {
          // 왕복 한 줄: 가는 쪽(뒤 절반) 실선 →, 돌아오는 쪽(앞 절반) 점선 ←
          var L = 0, i, seg = []; for (i = 1; i < pts.length; i++) { var l = Math.abs(pts[i][0] - pts[i-1][0]) + Math.abs(pts[i][1] - pts[i-1][1]); seg.push(l); L += l; }
          var h = L / 2, A = [pts[0]], B = [], acc = 0;
          for (i = 1; i < pts.length; i++) { if (!B.length && acc + seg[i-1] >= h) { var t = (h - acc) / (seg[i-1] || 1), mp = [pts[i-1][0] + (pts[i][0] - pts[i-1][0]) * t, pts[i-1][1] + (pts[i][1] - pts[i-1][1]) * t]; A.push(mp); B.push(mp); B.push(pts[i]); } else if (B.length) B.push(pts[i]); else A.push(pts[i]); acc += seg[i-1]; }
          var mk = "url(#" + (isCur ? "ah-cur" : "ah-" + grp) + ")";
          return '<path d="' + pathD(A.slice().reverse()) + '" class="ln back" marker-end="' + mk + '"/><path d="' + pathD(B) + '" class="ln" marker-end="' + mk + '"/>';
        })() : '<path d="' + d + '" class="ln" marker-end="url(#' + (isCur ? (ret ? "ar-cur" : "ah-cur") : (ret ? "ar-" : "ah-") + grp) + ')"/>') +
        edgeBadge(grp, pts, isCur) +
        '<title>' + esc((gh ? "LIVE에서만 · " : n + ". ") + (EDGE[e.kind] || [e.kind])[0] + (ret ? " (결과 돌려주기)" : "") + " · " + (e.label || "")) + '</title></g>';
      if (isCur) {
        var m = Math.floor((pts.length - 1) / 2), p0 = pts[m], p1 = pts[m + 1] || p0;
        var tx = (p0[0] + p1[0]) / 2 - 14, ty = (p0[1] + p1[1]) / 2 - 10;
        curTag = '<g class="tag cur" data-step="' + n + '"><rect x="' + tx + '" y="' + ty + '" width="28" height="20"/><text x="' + (tx + 14) + '" y="' + (ty + 14.5) + '" text-anchor="middle">' + n + '</text></g>';
      }
    });

    var curEdge = cur ? D.edge[steps[cur - 1]] : null;
    var curEnds = curEdge ? [L.vis(curEdge.from), L.vis(curEdge.to)] : [];
    var order = L.occs.slice().sort(function (x, y) { return L.pos[x.occurrence_id].lvl - L.pos[y.occurrence_id].lvl; });
    var boxes = order.map(function (o) {
      var id = o.occurrence_id, p = L.pos[id], sym = symOf(o), run = inScen(id);
      var nk = (T.kids[id] || []).length, folded = !!S.fold[id] && nk > 0, hc = descCount(id);
      var h = p.hasKids ? p.bottom - p.y : HEAD;
      var cls = "nd ln-" + o.lane + laneDim(o.lane) + " " + (run ? "run" : "skip") + (p.hasKids ? " parent" : "") + (folded ? " folded" : "") +
        (errTargets[id] ? " err" : "") + (S.node === id ? " sel" : "") + (curEnds.indexOf(id) !== -1 ? " step" : "") +
        (selBlock && blocksOfOcc(o).indexOf(selBlock) !== -1 ? " hl" : "") +
        (S.lesson && lessonTokens(sym.lesson_ref).indexOf(S.lesson) !== -1 ? " lz" : "") +
        (sym.kind === "DECISION" ? " dec" : "") + (sym.kind === "EXTERNAL_SERVICE" ? " ext" : "") + (S.diff && (S.diff[id] || (folded && (function f(x) { return (T.kids[x] || []).some(function (k) { return S.diff[k] || f(k); }); })(id))) ? " df" : "");
      var num = first[id], bw = num ? (num > 9 ? 26 : 20) : 0, PX = 12;
      var fw = folded ? 84 : 60, fx = p.x + p.w - 12 - fw, fy = p.y + 11;
      var name = fitText(o.label, p.w - PX * 2, p.hasKids ? 700 : 600, 14);
      var kd = fitText((KIND[sym.kind] || sym.kind || "") + (run ? "" : " · 실행 안 됨"), p.w - PX * 2 - (num ? bw + 8 : 0) - (nk ? fw + 8 : 0), 500, 12);
      var foldBtn = nk ? '<g class="fold' + (folded ? " is-folded" : "") + '" data-fold="' + id + '" role="button" tabindex="0" aria-label="' + (folded ? "안쪽 상자 " + hc + "개 펼치기" : "안쪽 상자 접기") + '"><rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="22"/>' +
        '<path class="tri" d="' + (folded ? "M" + (fx + 11) + " " + (fy + 6.5) + "l5 4.5-5 4.5z" : "M" + (fx + 9.5) + " " + (fy + 8.5) + "h9l-4.5 5z") + '"/>' +
        '<text x="' + (fx + 25) + '" y="' + (fy + 15.5) + '">' + (folded ? "펼치기 " + hc : "접기") + '</text></g>' : "";
      return '<g class="' + cls + '" data-occ="' + id + '" tabindex="0" role="button" aria-label="' + esc(o.label) + '">' +
        '<rect class="bx" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + h + '"/>' +
        (num ? '<g class="badge"><rect x="' + (p.x + PX) + '" y="' + (p.y + 12) + '" width="' + bw + '" height="20"/><text x="' + (p.x + PX + bw / 2) + '" y="' + (p.y + 26.3) + '" text-anchor="middle">' + num + '</text></g>' : "") +
        '<text x="' + (p.x + PX + (num ? bw + 8 : 0)) + '" y="' + (p.y + 26.3) + '" class="kd">' + esc(kd) + '</text>' +
        '<text x="' + (p.x + PX) + '" y="' + (p.y + 48) + '" class="nm">' + esc(name) + '</text>' +
        foldBtn + '</g>';
    }).join("");

    var markers = EDGE_GROUPS.concat([["cur"]]).map(function (g) {
      return '<marker id="ah-' + g[0] + '" viewBox="0 0 10 10" refX="9.8" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0.5 1L10 5L0.5 9L2.8 5z" class="mk g-' + g[0] + '"/></marker>' +
        '<marker id="ar-' + g[0] + '" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M2 1.6L9 5L2 8.4" class="mko g-' + g[0] + '"/></marker>';
    }).join("");

    $("flow-wrap").classList.toggle("lesson-on", !!S.lesson);
    renderTimeline(); renderLessons();
    $("flow").innerHTML = '<svg id="flow-svg" viewBox="0 0 ' + L.W + ' ' + L.H + '" width="' + L.W + '" height="' + L.H + '" role="group" aria-label="실제 실행 흐름. 상자를 Tab으로 옮겨 다니고 Enter로 설명을 엽니다.">' +
      '<defs>' + markers + '</defs>' + lanes + boxes + edges + curTag + '</svg>';
    applyPan();
    $("z-val").textContent = Math.round(S.zoom * 100) + "%";
    var anyFold = Object.keys(S.fold).some(function (x) { return S.fold[x]; });
    $("fold-all").textContent = anyFold ? "안쪽 모두 펼치기" : "안쪽 묶음 접기";

    var n = steps.length; if($("ws-timeline-expanded")&&!$("ws-timeline-expanded").hidden){var p=$("ws-timeline-expanded");p.replaceChildren();steps.forEach(function(id,i){var e=D.edge[id],b=document.createElement("button");b.type="button";b.dataset.step=i+1;b.textContent=(i+1)+" · "+(e?shortName(D.occ[e.from]?.label||e.from)+" → "+shortName(D.occ[e.to]?.label||e.to):id);if(i+1===cur)b.setAttribute("aria-current","step");p.append(b);});} if($("ws-step-range")){$("ws-step-range").max=n;$("ws-step-range").value=cur;$("ws-step-range").setAttribute("aria-valuetext",cur+" / "+n+" 단계");}
    $("p-count").textContent = cur ? "단계 " + cur + " / " + n : "전체 " + n + "단계";
    if (cur && curEdge) {
      var f = D.occ[curEdge.from], t = D.occ[curEdge.to], rt = curEdge.direction === "RETURN";
      var br = branchInfo();
      $("step-line").innerHTML = '<span class="sl-n">' + cur + '</span><span class="sl-body"><span class="sl-s" title="' + esc(stepSentence(curEdge).replace(/<[^>]+>/g, "")) + '">' + (br && br.at === cur ? '<i class="br-tag">갈림길</i>' : "") + stepSentence(curEdge) + '</span>' +
        '<span class="sl-m">' + stepMeta(curEdge) + stepExplain(curEdge) + '</span></span>';
      glossify($("step-line").querySelectorAll(".sl-s"), 2);
    } else {
      $("step-line").innerHTML = '<span class="sl-body"><span class="sl-s muted">상자 왼쪽 위 숫자가 실행 순서예요. ▶ 재생이나 → 키로 한 단계씩 따라가고, 상자를 누르면 설명이 열려요.</span></span>';
    }
    $("p-play").textContent = S.playing ? "❚❚ 정지" : "▶ 재생";
    renderBranch(); renderQuiz(); renderMinimap(); renderMissions(); renderCompare(true); renderExplain();
    if (S.listView) renderStepList();
    renderUnifiedLevel(); renderOfficialStep();
  }


  // Single execution state for every abstraction level. Original L3 renderer remains authoritative.
  var levelGraph=null,levelKey="",levelLastStep=-1,levelLastNode=null;
  function renderUnifiedLevel(){
    var host=$("ws-summary-graph");if(!host||!D||!window.WSCore||!window.WSGraph)return;
    var available=!!(D.abs&&D.abs.pipelines.some(function(p){return p.pipeline_id===S.pipe&&p.levels.some(function(l){return l.level===S.level;});}));
    var use=S.level!==3&&available;
    S.level=3;
    document.body.classList.toggle("ws-summary-mode",use);
    host.hidden=!use;placePlayer();
    $("h-flow").textContent="실행 흐름";
    Array.from($("ws-levels").querySelectorAll("button")).forEach(function(b){var n=Number(b.dataset.level);b.disabled=n!==3&&!(D.abs&&D.abs.pipelines.some(function(p){return p.pipeline_id===S.pipe&&p.levels.some(function(l){return l.level===n;});}));b.setAttribute("aria-pressed",String(n===S.level));});
    if(!use)return;
    var key=[S.ch,D.release.release_id,S.pipe,S.scen,S.mode,S.level].join("|");
    var data;
    try{data=window.WSCore.maps(D.flow,D.abs,S.pipe,S.level,scen());}catch(err){S.level=3;document.body.classList.remove("ws-summary-mode");host.hidden=true;$("h-flow").textContent="실행 흐름";return;}
    if(!data){host.hidden=true;S.level=3;document.body.classList.remove("ws-summary-mode");placePlayer();return;}
    if(key!==levelKey||!levelGraph){
      host.replaceChildren();levelKey=key;levelLastStep=-1;levelLastNode=null;
      levelGraph=window.WSGraph.architecture(host,data,{onSelect:function(g){
        var current=scen(),members=g.member_occurrence_ids,edge=S.step?D.edge[current.edge_ids[S.step-1]]:null;
        var id=edge&&members.includes(edge.to)?edge.to:members.includes(S.node)?S.node:current.occurrence_ids.find(function(x){return members.includes(x);})||g.representative_occurrence_id;
        if(id&&D.occ[id])selectNode(id);
      }});
    }
    var edge=S.step?D.edge[scen().edge_ids[S.step-1]]:null,id=S.node||(edge&&edge.to),g=window.WSCore.groupFor(data,id);
    var follow=levelLastStep!==S.step||levelLastNode!==id;levelLastStep=S.step;levelLastNode=id;
    levelGraph.update(g&&g.group_id,S.step,follow);
    var note=$("ws-level-note");note.textContent="공식 "+(S.level===1?"요약":"기본")+" 그룹 · 원본 실행 순번 유지";
  }
  function renderOfficialStep(){
    var box=$("ws-official-step");if(!box||!D)return;
    box.replaceChildren();var sc=scen(),e=S.step&&D.edge[sc.edge_ids[S.step-1]],id=S.node||(e&&(e.direction==="RETURN"?e.from:e.to));
    var rows=window.WSCore.stepRecords(sc,id);
    box.hidden=!rows.length;if(!rows.length)return;
    var title=document.createElement("summary");title.textContent="공식 실행 결과 · "+(D.occ[id]?.label||id);box.append(title);
    rows.forEach(function(r){var dl=document.createElement("dl");for(var pair of [["입력",r.input],["출력",r.output],["판정",r.verdict],["사유",r.reason],["다음 처리",r.next],["근거 종류",r.evidence]]){if(pair[1]==null)continue;var dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=pair[0];dd.textContent=typeof pair[1]==="string"?pair[1]:JSON.stringify(pair[1]);dl.append(dt,dd);}box.append(dl);});
  }
  $("ws-timeline-toggle").addEventListener("click",function(){var p=$("ws-timeline-expanded");p.hidden=!p.hidden;this.setAttribute("aria-expanded",String(!p.hidden));this.textContent=p.hidden?"단계 펼치기":"단계 접기";if(D){renderFlow();sizeCanvas();}});
  $("ws-timeline-expanded").addEventListener("click",function(e){var b=e.target.closest("[data-step]");if(b&&D){stop();setStep(Number(b.dataset.step));}});
  $("ws-step-range").addEventListener("input",function(){if(D){stop();setStep(Number(this.value));}});
  $("ws-levels").addEventListener("click",function(e){var b=e.target.closest("[data-level]");if(!b||b.disabled||!D)return;stop();S.level=Number(b.dataset.level);if(S.listView&&S.level!==3)setListView(false);renderFlow();renderDetail();writeHash();sizeCanvas();});

  var MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

  // ---------- 단계를 문장으로 (조사는 마지막 글자 받침으로 고른다) ----------
  function lastCh(w) { return String(w).replace(/[\s)\]}'"`.,·…]+$/, ""); }
  function batchim(w) {
    w = lastCh(String(w).replace(/\([^()]*\)\s*$/, "")); var c = w.charCodeAt(w.length - 1);
    if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 !== 0;
    var ch = w.slice(-1).toLowerCase();
    if (/[0-9]/.test(ch)) return "013678".indexOf(ch) !== -1;
    return /ng$/i.test(w) || "lmnpkbt".indexOf(ch) !== -1;
  }
  function rieul(w) { w = lastCh(w); var c = w.charCodeAt(w.length - 1); return (c >= 0xAC00 && c <= 0xD7A3) ? (c - 0xAC00) % 28 === 8 : /l$/i.test(w); }
  function nmJ(x, a, b) { return '<b>' + esc(x) + '</b>' + (batchim(x) ? a : b); }
  function nmRo(x) { return '<b>' + esc(x) + '</b>' + (batchim(x) && !rieul(x) ? "으로" : "로"); }
  function stepSentence(e) {
    var f = D.occ[e.from], t = D.occ[e.to], A = shortName(f ? f.label : e.from), B = shortName(t ? t.label : e.to), rt = e.direction === "RETURN";
    var a = nmJ(A, "이", "가"), b = '<b>' + esc(B) + '</b>';
    switch (e.kind) {
      case "DIRECT_CALL": return rt ? a + " " + b + "에 결과를 돌려줘요" : a + " " + nmJ(B, "을", "를") + " 불러요";
      case "DATA_TRANSFER": return rt ? a + " " + b + "에 결과를 돌려줘요" : a + " " + b + "에 값을 넘겨요";
      case "CALLBACK": return a + " 콜백으로 " + nmJ(B, "을", "를") + " 불러요";
      case "HTTP_REQUEST": return a + " " + b + "에 HTTP 요청을 보내요";
      case "HTTP_RESPONSE": return a + " " + b + "에 HTTP 응답을 돌려줘요";
      case "EXTERNAL_REQUEST": return a + " 외부 서비스 " + b + "에 요청을 보내요";
      case "EXTERNAL_RESPONSE": return "외부 서비스 " + a + " " + b + "에 응답해요";
      case "DB_CONNECT": return a + " " + b + "에 접속해요";
      case "DB_QUERY": return a + " " + b + "에 SQL을 보내요";
      case "DB_RESPONSE": return a + " " + b + "에 조회 결과를 돌려줘요";
      case "CONDITIONAL": return "조건에 따라 " + '<b>' + esc(A) + '</b>에서 ' + nmRo(B) + " 넘어가요";
      case "ERROR": return '<b>' + esc(A) + '</b>에서 오류가 나서 ' + nmRo(B) + " 넘어가요";
      case "RENDER": return a + " " + nmJ(B, "을", "를") + " 그려요";
      case "STATE_UPDATE": return a + " " + b + " 상태를 바꿔요";
    }
    return '<b>' + esc(A) + '</b> → <b>' + esc(B) + '</b>';
  }
  // 지금 일하는 함수가 무엇을 하는지 한 줄 (튜터님 설명 첫 문장)
  function stepExplain(e) {
    var who = D.occ[e.direction === "RETURN" ? e.from : e.to]; if (!who) return "";
    var d = firstSentence(symOf(who).description || ""); if (!d) return "";
    return '<span class="sl-x" title="' + esc(d) + '"><b>' + esc(shortName(who.label)) + '</b> ' + esc(d) + '</span>';
  }
  function stepMeta(e) {
    var rt = e.direction === "RETURN", grp = (EDGE[e.kind] || ["", "call"])[1];
    return '<i class="eline g-' + grp + (rt ? " ret" : "") + '"></i>' + esc((EDGE[e.kind] || [e.kind])[0]) +
      (e.data ? ' · 값 <code>' + esc(e.data) + '</code>' : "") + (e.condition ? ' · 조건 <code>' + esc(e.condition) + '</code>' : "") +
      (e.label ? ' · <span title="튜터님 표기">' + esc(e.label) + '</span>' : "");
  }

  // ---------- 추천 순서 · 끝까지 본 시나리오 (이 브라우저에만) ----------
  var SEEN_KEY = "edu-seen-v1", GRP_ORDER = ["정상", "보류", "HTTP 오류", "네트워크 오류", "실패", "설명용"];
  function seenAll() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; } }
  function markSeen() {
    var sc = scen(); if (!sc || !S.step || S.step < sc.edge_ids.length) return;
    var a = seenAll(), k = S.ch + "|" + sc.scenario_id; if (a[k]) return;
    a[k] = Date.now(); try { localStorage.setItem(SEEN_KEY, JSON.stringify(a)); } catch (e) {}
  }
  // ---------- 학습 미션: 튜터님 권장 학습 순서 6단계 (진행 기록은 이 브라우저에만) ----------
  var MS_KEY = "edu-mission-v2"; // v1은 자동 체크 기록이라 새로 시작
  var CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  function msAll() { try { return JSON.parse(localStorage.getItem(MS_KEY)) || {}; } catch (e) { return {}; } }
  function msGet() { var m = msAll()[S.ch] || {}; m.done = m.done || {}; m.met = m.met || {}; m.code = m.code || []; m.cur = m.cur || 1; return m; }
  function msSave(m) { var a = msAll(); a[S.ch] = m; try { localStorage.setItem(MS_KEY, JSON.stringify(a)); } catch (e) {} }
  // 자동으로 체크하지 않는다: 해 볼 것을 다 했는지만 알아채고, 체크는 수강생이 직접
  function msDone(n) { var m = msGet(); if (m.met[n]) return; m.met[n] = Date.now(); msSave(m); renderMissions(); }
  function msToggle(n) {
    var m = msGet(); if (m.done[n]) m.done[n]=false; else m.done[n] = Date.now(); msSave(m);U.setMission(localStorage,S.ch,n-1,!!m.done[n]); S.finHide = false; renderMissions();
    if (m.done[n]) { var list = missionList(), i = list.map(function (x) { return x.n; }).indexOf(n), nx = list[i + 1];
      toast('<b>' + (i + 1) + '. ' + esc(list[i].t) + '</b> 체크했어요' + (nx ? ' <button type="button" class="btn sm primary" data-ms-next="' + nx.n + '">다음 미션 · ' + esc(nx.t) + ' →</button>' : ' · 이번 챕터 미션을 모두 마쳤어요 <button type="button" class="btn sm primary" data-ms-fin>정리 보기</button>')); }
  }
  function msCode(symId) {
    var m = msGet(); if (m.code.indexOf(symId) !== -1) return;
    m.code.push(symId); msSave(m); if (m.code.length >= 3) msDone(5); else renderMissions();
  }
  function mainPipe() { var p = D.flow.pipelines.filter(function (x) { return x.kind === "MAIN"; })[0] || D.flow.pipelines[0]; return p.pipeline_id; }
  function coreBlock() { return D.blocks.blocks.filter(function (b) { return b.learning_state === "CURRENT"; })[0] || null; }
  function isExtReq(e) { return /^(EXTERNAL_REQUEST|DB_CONNECT|DB_QUERY)$/.test(e.kind); }
  function extGroups() { return extGroupsOf(scen()); }
  function extGroupsOf(sc) {
    var g = [], by = {};
    sc.edge_ids.forEach(function (id, i) {
      var e = D.edge[id]; if (!e || !isExtReq(e) || !D.occ[e.to]) return;
      var k = D.occ[e.to].label.replace(/\s*[①-⑳].*$/, "").trim();
      if (!by[k]) { by[k] = { k: k, steps: [] }; g.push(by[k]); }
      by[k].steps.push(i + 1);
    });
    return g;
  }
  function errScens() {
    var mp = mainPipe(), base = D.flow.default_mode;
    return scenariosOf(mp, base).filter(function (x) { return outcome(x).grp !== "정상"; })
      .sort(function (a, b) { return GRP_ORDER.indexOf(outcome(a).grp) - GRP_ORDER.indexOf(outcome(b).grp); });
  }
  function missionList() {
    var mp = mainPipe(), modes = modesFor(mp), core = coreBlock(), out = [];
    out.push({ n: 1, t: "전체 흐름" });
    if (modes.indexOf("MOCK") !== -1 && modes.indexOf("FIXTURE") !== -1) out.push({ n: 2, t: "MOCK · FIXTURE" });
    if (core) out.push({ n: 3, t: core.label + " 블록" });
    if (modes.indexOf("LIVE") !== -1) out.push({ n: 4, t: "LIVE 연결" });
    out.push({ n: 5, t: "GitHub 코드" });
    out.push({ n: 6, t: "오류 시나리오" });
    return out;
  }
  // 미션을 체크하면 보여 주는 "알게 된 것" — 숫자는 모두 튜터님 데이터에서 계산
  function msLearn(n) {
    var mp = mainPipe(), L = [], T = [];
    var occsOf = function (sc) { var o = {}; sc.edge_ids.forEach(function (id) { var e = D.edge[id]; if (e) { o[e.from] = 1; o[e.to] = 1; } }); return o; };
    var extN = function (sc) { return sc.edge_ids.filter(function (id) { return D.edge[id] && isExtReq(D.edge[id]); }).length; };
    try {
      if (n === 1) {
        var s1 = defaultScenario(mp, D.flow.default_mode);
        L.push("정상 답변 하나가 " + s1.edge_ids.length + "단계를 거쳐 화면에 표시돼요.");
        L.push("흐름은 A 화면(브라우저) → B 서버 → C 외부 서비스 칸을 오가요. 실선은 부르기, 점선은 결과 돌려주기예요.");
        L.push("상자 안의 상자는 그 함수가 안에서 부르는 함수예요.");
        T = ["frontend", "backend", "api", "req"];
      } else if (n === 2) {
        var a = defaultScenario(mp, "MOCK"), b = defaultScenario(mp, "FIXTURE"), oa = occsOf(a), only = Object.keys(occsOf(b)).filter(function (k) { return !oa[k]; }).length;
        L.push("MOCK은 " + a.edge_ids.length + "단계, FIXTURE는 " + b.edge_ids.length + "단계로 끝나요.");
        L.push("FIXTURE에서만 실행되는 상자가 " + only + "개예요. 이 상자들이 실제 검색·체인을 대신 돌려 보는 부분이에요.");
        if (!extN(a) && !extN(b)) L.push("둘 다 외부 호출이 0회라 비용 없이 몇 번이고 돌려 볼 수 있어요.");
        T = ["mock", "fixture", "live"];
      } else if (n === 3) {
        var core = coreBlock(), cnt = D.flow.occurrences.filter(function (o) { return o.pipeline_id === mp && blocksOfOcc(o).indexOf(core.block_id) !== -1; }).length;
        var gid = GLA[core.label] || GLA[(core.label || "").split(/[\s/(·]/)[0]];
        L.push(core.label + " 블록은 이 경로의 상자 " + cnt + "개에서 쓰여요.");
        if (gid) L.push("쉽게 말해 " + GLI[gid].s);
        if (/LangChain/.test(core.label)) { L.push("프롬프트 → 모델 → 파서를 | 로 이어 붙인 것이 LCEL 체인이고, invoke 한 번으로 끝까지 실행돼요."); T = ["langchain", "lcel", "runnable", "invoke"]; }
        else if (gid) T = [gid];
      } else if (n === 4) {
        var sl = defaultScenario(mp, "LIVE"), g = extGroupsOf(sl), tot = g.reduce(function (t, x) { return t + x.steps.length; }, 0);
        L.push("LIVE 정상 답변은 외부 서비스를 " + tot + "번 불러요: " + g.map(function (x) { return x.k + " " + x.steps.length + "번"; }).join(" · ") + ".");
        L.push("외부 호출이 있는 LIVE만 API 키와 비용이 필요해요. 그래서 평소 확인은 MOCK·FIXTURE로 해요.");
        T = ["embedding", "supabase", "llm", "vector"];
      } else if (n === 5) {
        L.push("GitHub 링크는 강의 시점 커밋에 고정돼 있어, 나중에 코드가 바뀌어도 그때 코드가 열려요.");
        L.push("흐름도 상자 하나가 코드의 함수 하나와 맞물려요." + (msGet().code.length ? " 지금까지 함수 " + msGet().code.length + "개의 코드를 열어 봤어요." : ""));
        T = ["func", "exception"];
      } else if (n === 6) {
        var es = errScens(), hs = [];
        es.forEach(function (x) { var h = (x.outcome || {}).http_status, lb = h == null ? "응답 없음" : String(h); if (hs.indexOf(lb) === -1) hs.push(lb); });
        L.push("오류·보류 시나리오 " + es.length + "개는 정상 답변과 같은 길로 가다가 중간에 갈라져요.");
        L.push("끝나는 응답: " + hs.map(function (h) { return /^\d/.test(h) ? "HTTP " + h : h; }).join(" · ") + ". 보류는 오류가 아니라 200으로 와요.");
        T = ["noevidence", "http", "exception"];
      }
    } catch (e) {}
    return { lines: L, terms: T.filter(function (id) { return GLI[id]; }) };
  }
  // ================= 한눈 그림 (인포그래픽) — 수치·이름은 모두 튜터님 데이터에서 =================
  S.figMode = null;
  S.figOff = (function () { try { return localStorage.getItem("edu-fig-off") === "1"; } catch (e) { return false; } })();
  var FIG_SCALE = function (v, max) { return max ? Math.max(v ? 2 : 0, Math.round(v / max * 100)) : 0; };
  function figWrap(title, sub, body, foot, cls) {
    return '<figure class="fig' + (cls ? " " + cls : "") + '"><figcaption><b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : "") + '</figcaption>' + body + (foot ? '<p class="fig-foot">' + foot + '</p>' : "") + '</figure>';
  }
  function edgeArg(l) { l = String(l || "").replace(/^\d단계[^:]*:\s*/, ""); var p = l.split("→"); return p[p.length - 1].trim(); }

  // ① 시간 순 칸 이동: 단계가 어느 칸에서 일어나는지 순서대로 이어 붙인 막대
  function figLanes(sc) {
    var runs = [], N = sc.edge_ids.length;
    sc.edge_ids.forEach(function (id, i) {
      var e = D.edge[id], o = e && D.occ[e.direction === "RETURN" ? e.to : e.to]; var ln = o ? o.lane : "?";
      var last = runs[runs.length - 1]; if (last && last.ln === ln) last.b = i + 1; else runs.push({ ln: ln, a: i + 1, b: i + 1 });
    });
    var http = sc.edge_ids.filter(function (id) { return D.edge[id] && D.edge[id].kind === "HTTP_REQUEST"; }).length;
    var lanes = D.flow.lanes.map(function (l) { return l.lane_id; });
    var cnt = {}; runs.forEach(function (r) { cnt[r.ln] = (cnt[r.ln] || 0) + r.b - r.a + 1; });
    var letter = function (ln) { return (laneLabel(ln).match(/^[A-Z]/) || ["?"])[0]; };
    var tiles = '<div class="fig-tiles"><div><b>' + N + '</b><span>전체 단계</span></div><div><b>' + http + '</b><span>화면 → 서버 요청</span></div><div><b>' + extTotal(sc) + '</b><span>외부 서비스 호출</span></div></div>';
    var bar = '<div class="fig-run" role="img" aria-label="단계가 일어나는 칸의 순서">' + runs.map(function (r) {
      var w = (r.b - r.a + 1) / N * 100;
      return '<button type="button" class="fr-seg ln-' + lanes.indexOf(r.ln) + '" style="flex:' + (r.b - r.a + 1) + '" data-fig-step="' + r.a + '" title="' + esc(laneLabel(r.ln)) + ' · ' + r.a + (r.b > r.a ? "–" + r.b : "") + '단계">' + (w >= 7 ? '<b>' + letter(r.ln) + '</b><small>' + r.a + (r.b > r.a ? "–" + r.b : "") + '</small>' : "") + '</button>';
    }).join("") + '</div>';
    var legend = '<ul class="fig-legend">' + lanes.map(function (ln, i) { return '<li><i class="ln-' + i + '"></i>' + esc(laneLabel(ln)) + ' <b>' + (cnt[ln] || 0) + '</b>단계</li>'; }).join("") + '</ul>';
    return figWrap("요청 한 번의 여정", "왼쪽에서 오른쪽으로 시간 순 · 칸을 누르면 그 단계로 가요", tiles + bar + legend, "", "fig-lanes");
  }

  // ② 모드별 막대 비교: 단계 · 실행 상자 · 외부 호출
  function figModes(modes, title, sub) {
    var mp = S.pipe || mainPipe(), sc = {}; modes.forEach(function (m) { sc[m] = defaultScenario(mp, m); });
    modes = modes.filter(function (m) { return sc[m]; }); if (modes.length < 2) return "";
    var M = [["단계", function (s) { return s.edge_ids.length; }], ["실행 상자", function (s) { return s.occurrence_ids.length; }], ["외부 호출", function (s) { return extTotal(s); }, "ext"]];
    var body = '<div class="fig-bars">' + M.map(function (m) {
      var vals = modes.map(function (md) { return m[1](sc[md]); }), max = Math.max.apply(null, vals);
      return '<div class="fb-g"><p class="fb-h">' + m[0] + '</p>' + modes.map(function (md, i) {
        return '<div class="fb-r' + (md === S.mode ? " now" : "") + '"><span class="fb-l">' + md + '</span><span class="fb-t"><i class="' + (m[2] || "") + '" style="width:' + FIG_SCALE(vals[i], max) + '%"></i></span><b>' + vals[i] + '</b></div>';
      }).join("") + '</div>';
    }).join("") + '</div>';
    var res = '<div class="fig-res">' + modes.map(function (md) { var oc = outcome(sc[md]), o = sc[md].outcome || {};
      return '<span><i class="oc ' + oc.cls + '" aria-hidden="true"></i>' + md + ' · ' + esc(o.http_status ? "HTTP " + o.http_status : oc.grp) + '</span>'; }).join("") + '</div>';
    return figWrap(title || "모드별로 무엇이 달라지나", sub || "같은 질문 · 각 모드의 기본 시나리오", body + res, "진한 막대가 지금 보는 모드예요. 보라색은 외부 서비스 호출이에요.", "fig-modes");
  }

  // ④ 외부 서비스 호출: 서비스별 횟수 막대 + 어느 단계인지
  function figExt(sc) {
    var g = extGroupsOf(sc); if (!g.length) return "";
    var max = Math.max.apply(null, g.map(function (x) { return x.steps.length; })), tot = g.reduce(function (t, x) { return t + x.steps.length; }, 0);
    var body = '<div class="fig-bars one">' + g.map(function (x) {
      return '<div class="fb-r"><span class="fb-l wide">' + esc(x.k) + '</span><span class="fb-t"><i class="ext" style="width:' + FIG_SCALE(x.steps.length, max) + '%"></i></span><b>' + x.steps.length + '</b>' +
        '<span class="fb-steps">' + x.steps.map(function (s) { return '<button type="button" data-fig-step="' + s + '" data-fig-scen="' + sc.scenario_id + '">' + s + '</button>'; }).join("") + '</span></div>';
    }).join("") + '</div>';
    var others = modesFor(mainPipe()).filter(function (m) { return m !== "LIVE"; }).map(function (m) { var s = defaultScenario(mainPipe(), m); return s ? m + " " + extTotal(s) + "회" : ""; }).filter(Boolean).join(" · ");
    return figWrap("LIVE에서 부르는 외부 서비스 " + tot + "회", "숫자 버튼은 그 호출이 일어나는 단계예요", body, others ? "비교: " + others + " — 그래서 평소 확인은 비용 없이 해요." : "", "fig-ext");
  }

  // ③ LCEL 체인: 데이터의 간선 이름 그대로 부품 사이에 흐르는 값을 보여 준다
  function chainParts(sc) {
    var E = sc.edge_ids.map(function (id, i) { var e = D.edge[id]; return e ? { e: e, i: i + 1 } : null; }).filter(Boolean);
    var isL = function (id, re) { return D.occ[id] && re.test(D.occ[id].label); };
    var pe = E.filter(function (x) { return x.e.direction === "CALL" && isL(x.e.to, /PromptTemplate/); })[0]; if (!pe) return null;
    var prompt = pe.e.to, input = pe.e.from;
    var ie = E.filter(function (x) { return x.e.to === input && x.e.direction === "CALL"; })[0];
    var inv = ie ? ie.e.from : null, ive = inv && E.filter(function (x) { return x.e.to === inv && x.e.direction === "CALL"; })[0];
    var me = E.filter(function (x) { return x.e.from === prompt && x.e.direction === "CALL"; })[0]; if (!me) return null;
    var model = me.e.to;
    var re = E.filter(function (x) { return x.e.from === model && x.e.direction === "CALL" && x.e.kind === "DATA_TRANSFER"; })[0]; if (!re) return null;
    var parser = re.e.to;
    var oe = E.filter(function (x) { return x.e.from === parser && x.e.direction === "RETURN"; })[0];
    var ve = E.filter(function (x) { return x.e.from === parser && x.e.direction === "CALL"; })[0];
    return { inv: inv, ive: ive, input: input, ie: ie, prompt: prompt, pe: pe, model: model, me: me, parser: parser, re: re, oe: oe, ve: ve,
      ext: E.filter(function (x) { return x.e.from === model && x.e.kind === "EXTERNAL_REQUEST"; }),
      cb: E.filter(function (x) { return x.e.from === model && x.e.kind === "CALLBACK"; }) };
  }
  function figChain(sc0, horiz) {
    var mp = mainPipe(), want = S.figMode || (S.mode === "LIVE" ? "LIVE" : "FIXTURE");
    var cands = ["FIXTURE", "LIVE"].filter(function (m) { var s = defaultScenario(mp, m); return s && chainParts(s); });
    if (!cands.length) return "";
    if (cands.indexOf(want) === -1) want = cands[0];
    var sc = defaultScenario(mp, want), P = chainParts(sc);
    var card = function (id, step, role, kind) {
      var o = D.occ[id], d = firstSentence(symOf(o).description || "");
      return '<button type="button" class="fc-card ' + role + '" data-fig-step="' + step + '" data-fig-scen="' + sc.scenario_id + '"><span class="fc-k">' + kind + '</span><b>' + esc(shortName(o.label)) + '</b>' + (d ? '<small>' + esc(d) + '</small>' : "") + '</button>';
    };
    var arrow = function (txt, cls) { return '<div class="fc-arrow' + (cls ? " " + cls : "") + '"><i aria-hidden="true"></i>' + (txt ? '<code>' + esc(txt) + '</code>' : "") + '</div>'; };
    var side = function (items) { return '<div class="fc-side">' + items + '</div>'; };
    var extHtml = P.ext.map(function (x) { return '<button type="button" class="fc-ext" data-fig-step="' + x.i + '" data-fig-scen="' + sc.scenario_id + '"><span class="fc-k">외부 호출 · ' + x.i + '단계</span><b>' + esc(shortName(D.occ[x.e.to].label)) + '</b><small>' + esc(x.e.label || "") + '</small></button>'; }).join("");
    var cbHtml = P.cb.map(function (x) { return '<button type="button" class="fc-cb" data-fig-step="' + x.i + '" data-fig-scen="' + sc.scenario_id + '"><span class="fc-k">기록 · ' + x.i + '단계</span><b>' + esc(edgeArg(x.e.label) || shortName(D.occ[x.e.to].label)) + '</b></button>'; }).join("");
    var sideItems = P.ext.map(function (x) { return { i: x.i, h: '<button type="button" class="fc-ext" data-fig-step="' + x.i + '" data-fig-scen="' + sc.scenario_id + '"><span class="fc-k">외부 호출 · ' + x.i + '단계</span><b>' + esc(shortName(D.occ[x.e.to].label)) + '</b><small>' + esc(x.e.label || "") + '</small></button>' }; })
      .concat(P.cb.map(function (x) { return { i: x.i, h: '<button type="button" class="fc-cb" data-fig-step="' + x.i + '" data-fig-scen="' + sc.scenario_id + '"><span class="fc-k">기록 · ' + x.i + '단계</span><b>' + esc(edgeArg(x.e.label) || shortName(D.occ[x.e.to].label)) + '</b></button>' }; }))
      .sort(function (a, b) { return a.i - b.i; }).map(function (x) { return x.h; }).join("");
    var modelSide = sideItems ? side(sideItems) : side('<p class="fc-none">외부 호출 없음<br>미리 정한 답을 돌려줘요</p>');
    var tabs = cands.length > 1 ? '<div class="seg fig-seg" role="radiogroup" aria-label="모드">' + cands.map(function (m) { return '<button type="button" role="radio" aria-checked="' + (m === want) + '" class="' + (m === want ? "on" : "") + '" data-fig-mode="' + m + '">' + m + '</button>'; }).join("") + '</div>' : "";
    var body = tabs +
      '<div class="fc">' +
        '<div class="fc-row">' + (P.inv ? card(P.inv, P.ive ? P.ive.i : P.ie.i, "io", "시작") : "") + '<div></div></div>' +
        '<div class="fc-row">' + arrow(P.ive ? edgeArg(P.ive.e.label).replace(/^chain\.invoke/, "invoke") : "invoke()", "first") + '<div></div></div>' +
        '<div class="fc-chain"><p class="fc-chain-h">LCEL 체인 · RunnableSequence</p>' +
          '<div class="fc-row">' + card(P.input, P.ie.i, "prep", "입력 정리") + '<div></div></div>' +
          '<div class="fc-row">' + arrow(edgeArg(P.ie.e.label)) + '<div></div></div>' +
          '<div class="fc-row">' + card(P.prompt, P.pe.i, "prompt", "프롬프트") + '<div></div></div>' +
          '<div class="fc-row">' + arrow(edgeArg(P.pe.e.label)) + '<div></div></div>' +
          '<div class="fc-row">' + card(P.model, P.me.i, P.ext.length ? "model live" : "model", "모델") + modelSide + '</div>' +
          '<div class="fc-row">' + arrow(edgeArg(P.re.e.label)) + '<div></div></div>' +
          '<div class="fc-row">' + card(P.parser, P.re.i, "parser", "파서") + '<div></div></div>' +
        '</div>' +
        '<div class="fc-row">' + arrow(P.oe ? edgeArg(P.oe.e.label) : "") + '<div></div></div>' +
        (P.ve ? '<div class="fc-row">' + card(P.ve.e.to, P.ve.i, "io out", "결과 검증") + '<div></div></div>' : "") +
      '</div>';
    if (horiz) {
      var brk = function (h) { return h.replace(/(<b>[^<]*<\/b>)/g, function (m) { return m.replace(/([_.(,])/g, "$1<wbr>").replace(/([a-z])([A-Z])/g, "$1<wbr>$2"); }); };
      // 미션 안: 왼쪽 → 오른쪽 한 줄 (체인은 실행 순서가 한 방향이라 가로가 읽기 쉬움)
      var ha = function (txt, cls) { return '<div class="fch-a' + (cls ? " " + cls : "") + '"><code title="' + esc(txt || "") + '">' + esc(txt || "") + '</code><i aria-hidden="true"></i></div>'; };
      body = tabs + '<div class="fch">' +
        (P.inv ? card(P.inv, P.ive ? P.ive.i : P.ie.i, "io", "시작") + ha(P.ive ? edgeArg(P.ive.e.label).replace(/^chain\.invoke/, "invoke") : "invoke()") : "") +
        '<div class="fch-chain"><p class="fc-chain-h">LCEL 체인 · RunnableSequence</p><div class="fch-row">' +
          card(P.input, P.ie.i, "prep", "입력 정리") + ha(edgeArg(P.ie.e.label)) +
          card(P.prompt, P.pe.i, "prompt", "프롬프트") + ha(edgeArg(P.pe.e.label)) +
          card(P.model, P.me.i, P.ext.length ? "model live" : "model", "모델") + ha(edgeArg(P.re.e.label)) +
          card(P.parser, P.re.i, "parser", "파서") +
        '</div>' +
        '<div class="fch-side"><span class="fch-side-h">모델이 실행되는 동안</span>' + (sideItems || '<p class="fc-none">외부 호출 없음 · 미리 정한 답을 돌려줘요</p>') + '</div>' +
        '</div>' +
        (P.ve ? ha(P.oe ? edgeArg(P.oe.e.label) : "") + card(P.ve.e.to, P.ve.i, "io out", "결과 검증") : "") +
      '</div>';
      body = brk(body);
    }
    return figWrap("LCEL 체인 한눈에", want + " · " + P.pe.i + "–" + P.re.i + "단계 · 상자를 누르면 그 단계로 가요", body,
      "실선 화살표 = 값이 넘어가는 방향, 화살표 옆 글자 = 넘어가는 값의 타입 · " + (P.ext.length ? "보라색 = 실제 외부 호출, 분홍 점선 = 실행 기록(콜백)" : "FIXTURE는 모델 자리에 가짜 모델이 들어가요"), "fig-chain");
  }

  // ⑥ 오류 시나리오 갈림길 트랙: 정상 답변과 같은 길(회색) → 갈라진 뒤(색) → 끝나는 응답
  function figTracks(onlyScen) {
    var mp = mainPipe(), dm = D.flow.default_mode, base = defaultScenario(mp, dm); if (!base) return "";
    var sig = function (id) { var e = D.edge[id]; return e ? e.from + ">" + e.to + ">" + e.kind + ">" + e.direction : id; };
    var list = (onlyScen ? [onlyScen] : errScens()).map(function (x) {
      var b0 = defaultScenario(x.pipeline_id, x.modes.indexOf(S.mode) !== -1 ? S.mode : x.modes[0]) || base, i = 0;
      while (i < b0.edge_ids.length && i < x.edge_ids.length && sig(b0.edge_ids[i]) === sig(x.edge_ids[i])) i++;
      return { x: x, same: i, n: x.edge_ids.length };
    });
    if (!list.length) return "";
    var max = Math.max.apply(null, list.map(function (t) { return t.n; }).concat([base.edge_ids.length]));
    var row = function (lab, sc, same, n, cls, end, cur) {
      return '<div class="ft-r' + (cur ? " now" : "") + '"><span class="ft-l" title="' + esc(lab) + '">' + esc(lab) + '</span>' +
        '<button type="button" class="ft-t" data-fig-step="' + Math.min(same + 1, n) + '" data-fig-scen="' + sc + '" title="' + (same < n ? (same + 1) + "단계부터 갈라져요" : "") + '">' +
        '<i class="ft-same" style="width:' + (same / max * 100) + '%"></i><i class="ft-diff ' + cls + '" style="width:' + ((n - same) / max * 100) + '%"></i>' +
        (same < n && same > 0 ? '<em style="left:' + (same / max * 100) + '%">' + (same + 1) + '</em>' : "") + '</button>' +
        '<span class="ft-end"><i class="oc ' + cls + '" aria-hidden="true"></i>' + esc(end) + '</span></div>';
    };
    var body = '<div class="fig-tracks">' + row(base.label + " (기준)", base.scenario_id, base.edge_ids.length, base.edge_ids.length, "ok", "HTTP " + ((base.outcome || {}).http_status || 200), false) +
      list.map(function (t) { var oc = outcome(t.x), o = t.x.outcome || {};
        return row(t.x.label, t.x.scenario_id, t.same, t.n, oc.cls, o.http_status == null ? "응답 없음" : "HTTP " + o.http_status, t.x.scenario_id === S.scen); }).join("") + '</div>';
    return figWrap(onlyScen ? "정상 답변과 어디서 갈라지나" : "오류·보류는 어디서 갈라지나", "회색 = 정상 답변과 같은 길 · 숫자 = 갈라지는 단계 · 막대를 누르면 그 단계로 가요", body, "", "fig-tracks-w");
  }

  // 챕터 마무리 성적표
  function figScore(list, m) {
    var qn = 0, qok = 0; list.forEach(function (x) { var r = (m.qz || {})[x.n]; if (r) { qn++; if (r.ok) qok++; } });
    var memos = ((memosAll()[S.ch]) || []).filter(function (x) { return x.text; }).length;
    return '<div class="fig-tiles score"><div><b>' + list.filter(function (x) { return m.done[x.n]; }).length + '<small>/' + list.length + '</small></b><span>미션 완료</span></div>' +
      '<div><b>' + qok + '<small>/' + list.length + '</small></b><span>확인 질문 맞힘' + (qn < list.length ? " · " + (list.length - qn) + "개 안 풂" : "") + '</span></div>' +
      '<div><b>' + (m.code || []).length + '</b><span>열어 본 코드</span></div><div><b>' + memos + '</b><span>남긴 메모</span></div></div>';
  }

  function msFig(n) {
    try {
      var mp = mainPipe(), dm = D.flow.default_mode;
      if (n === 1) return figLanes(defaultScenario(mp, dm));
      if (n === 2) return figModes(modesFor(mp).filter(function (x) { return /MOCK|FIXTURE|LIVE/.test(x); }), "MOCK · FIXTURE · LIVE 나란히", "같은 질문 · 각 모드의 기본 시나리오");
      if (n === 3) return figChain(null, true);
      if (n === 4) { var sl = defaultScenario(mp, "LIVE"); return sl ? figExt(sl) : ""; }
      if (n === 6) return figTracks();
    } catch (e) { return ""; }
    return "";
  }
  function figInMission(n) { var m = msGet(); return !S.figOff && m.cur === n && !m.fold && !WIN; }
  function figBox(n) {
    var f = msFig(n); if (!f) return "";
    if (S.figOff) return '<div class="ms-fig off"><button type="button" class="fig-open" data-fig-tog aria-expanded="false"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 11V7M6 11V3M10 11V5" stroke="currentColor" stroke-width="2"/></svg>그림으로 한눈에 보기</button></div>';
    return '<div class="ms-fig">' + f.replace("</figcaption>", '<button type="button" class="fig-x" data-fig-tog aria-expanded="true">그림 접기</button></figcaption>') + '</div>';
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-fig-tog],[data-fig-mode],[data-fig-step]"); if (!t || !D) return;
    ev.stopPropagation();
    if (t.hasAttribute("data-fig-tog")) { S.figOff = !S.figOff; try { localStorage.setItem("edu-fig-off", S.figOff ? "1" : "0"); } catch (e) {} renderMissions(); renderDetail(); renderBranch(); return; }
    if (t.dataset.figMode) { S.figMode = t.dataset.figMode; renderMissions(); if (S.block) renderDetail(); return; }
    var st = Number(t.dataset.figStep), sid = t.dataset.figScen;
    if (sid && sid !== S.scen) { var x = D.flow.scenarios.filter(function (y) { return y.scenario_id === sid; })[0]; if (x) goTo(x.pipeline_id, x.modes.indexOf(S.mode) !== -1 ? S.mode : x.modes[0], x.scenario_id); }
    stop(); setStep(st); ensureDocked();
  }, true);
  // ================= 설명 보기 방식: 기본 · 쉽게 보기 · 화면으로 보기 =================
  S.explain = (function () { try { return localStorage.getItem("edu-explain") || "base"; } catch (e) { return "base"; } })();
  var EASY_ROLE = { FUNCTION: "작업 담당", LIBRARY_CALL: "도구", UI_ELEMENT: "화면 부품", DECISION: "갈림길", EXTERNAL_SERVICE: "바깥 서비스",
    CLASS: "틀", REACT_COMPONENT: "화면 조각", OBJECT: "자료", CALLBACK: "자동 알림", DATA_OBJECT: "자료", REACT_HOOK: "화면 기억 장치" };
  // 식당에 빗대어 구간을 설명한다 — 구간 key는 stages()가 정한 것
  var EASY_STAGE = {
    ask: ["손님이 주문서를 내요", "사용자(손님)가 질문(주문서)을 적어 보내기 버튼을 눌러요."],
    prep: ["주방이 주문서를 확인해요", "서버(주방)가 주문서에 빠진 칸이 없는지 보고, 어떤 방식(MOCK · FIXTURE · LIVE)으로 만들지 정해요."],
    route: ["어떤 요리인지 분류해요", "질문이 어떤 종류(법령 질문인지 예방 질문인지)인지 나눠요. 종류에 따라 찾을 자료가 달라져요."],
    retrieve: ["레시피 책에서 필요한 쪽을 찾아요", "문서 창고에서 질문과 관련된 근거 문서를 찾아요. RAG의 R(검색)이 바로 이 부분이에요."],
    model: ["요리사를 정해요", "근거가 있으면 답을 만들 모델(요리사)을 준비해요. 근거가 없으면 지어내지 않도록 여기서 멈춰요."],
    gen: ["요리사가 조리 순서대로 요리해요", "정해진 순서(프롬프트 → 모델 → 파서, LCEL 체인)대로 답을 만들고, 출처가 맞는지 검사해요."],
    resp: ["정해진 접시에 담아요", "완성된 답·출처·사용량을 화면이 읽을 수 있는 모양(JSON)으로 묶어요."],
    send: ["홀로 내보내요", "포장한 답을 화면 쪽으로 보내요."],
    err: ["문제가 생겼다고 알려요", "중간에 문제가 생겨서, 무엇이 잘못됐는지 알려 주는 안내를 만들어요."],
    show: ["손님 테이블에 차려요", "화면이 받은 답을 기억해 두고, 답 · 출처 · 상태 줄을 다시 그려요."]
  };
  function easySentence(e) {
    var f = D.occ[e.from], t = D.occ[e.to]; if (!f || !t) return "";
    var nm = function (o) { return shortName(o.label); };
    var who = function (o, role) { var k = symOf(o).kind; return (role && EASY_ROLE[k] ? '<span class="ex-role">' + EASY_ROLE[k] + '</span>' : "") + "<b>" + esc(nm(o)) + "</b>"; };
    var j = function (o, a, b) { return batchim(nm(o)) ? a : b; };
    var F = function (p) { return who(f, true) + j(f, p[0], p[1]); }, T = function (p) { return who(t, true) + j(t, p[0], p[1]); };
    var IGA = ["이 ", "가 "], EUL = ["을 ", "를 "], EGE = ["에게 ", "에게 "], E = ["에 ", "에 "], EUN = ["은 ", "는 "];
    var lab = e.label ? ' <span class="ex-pass">넘기는 것 <code>' + esc(edgeArg(e.label)) + '</code></span>' : "";
    if (e.direction === "RETURN" && !/RESPONSE/.test(e.kind)) return F(IGA) + "일을 끝내고 결과를 " + T(EGE) + "돌려줘요." + lab;
    switch (e.kind) {
      case "RENDER": return F(IGA) + "화면에 " + T(EUL) + "그려요.";
      case "CALLBACK": return f.lane === "BROWSER" ? "사용자가 " + F(EUL) + "누르면, 미리 연결해 둔 " + T(IGA) + "저절로 실행돼요." : F(E).replace(/에 $/, "에서 ") + "일이 생기면 미리 등록해 둔 " + T(IGA) + "저절로 불려 기록을 남겨요.";
      case "HTTP_REQUEST": return "화면이 인터넷으로 서버에 <b>“이 질문에 답해 줘”</b>라는 요청(HTTP)을 보내요. 이제 화면은 답이 올 때까지 기다려요.";
      case "HTTP_RESPONSE": return "서버가 답을 <b>JSON</b>(정해진 모양의 글자 묶음)으로 포장해서 화면에 보내요.";
      case "CONDITIONAL": return "갈림길이에요. " + (e.label ? "<b>" + esc(e.label) + "</b> 조건을 보고 " : "조건을 보고 ") + who(t, true) + " 쪽 길로 가요.";
      case "EXTERNAL_REQUEST": return "서버가 바깥 서비스 " + who(t) + j(t, "에 ", "에 ") + "일을 부탁해요. 실제 서비스라면 <b>돈과 시간이 드는 호출</b>이에요." + lab;
      case "EXTERNAL_RESPONSE": return "바깥 서비스 " + who(f) + j(f, "이 ", "가 ") + "결과를 보내 줘요.";
      case "DB_CONNECT": return "서버가 데이터 창고 " + who(t) + "에 접속해요. 열쇠(접속 정보)로 문을 여는 단계예요.";
      case "DB_QUERY": return "데이터 창고 " + who(t) + "에서 필요한 자료를 꺼내요." + lab;
      case "STATE_UPDATE": return "화면이 기억하는 값(상태)을 새 결과로 바꿔요. 값이 바뀌면 React가 화면을 <b>다시 그려요</b>.";
      case "DATA_TRANSFER": return F(IGA) + "만든 자료를 " + T(EGE) + "넘겨요." + lab;
      default: return F(IGA) + T(EGE) + "일을 맡겨요. " + who(t) + j(t, "이 ", "가 ") + "끝날 때까지 기다려요.";
    }
  }
  function easyPanel() {
    var st = stages(), cur = S.step, sc = scen(), N = sc.edge_ids.length;
    var g = st.stg.filter(function (x) { return cur >= x.a && cur <= x.b; })[0];
    if (!cur) return '<div class="ex-easy"><p class="ex-k">쉽게 보기</p><p class="ex-big">이 흐름도는 <b>식당</b>과 같아요. 화면(A)은 손님 자리, 서버(B)는 주방, 외부 서비스(C)는 재료를 사 오는 바깥 가게예요.</p>' +
      '<ol class="ex-map">' + st.stg.map(function (x, i) { var a = EASY_STAGE[x.key]; return '<li><button type="button" data-step="' + x.a + '"><em>' + (i + 1) + '</em><b>' + esc(x.title) + '</b><span>' + esc(a ? a[0] : x.hint) + '</span></button></li>'; }).join("") + '</ol></div>';
    var e = D.edge[sc.edge_ids[cur - 1]], a = g && EASY_STAGE[g.key], gi = g ? st.stg.indexOf(g) + 1 : 0;
    var terms = glFind(($("step-line").textContent || "") + " " + (g ? g.title + " " + g.hint : "")).slice(0, 4);
    return '<div class="ex-easy"><div class="ex-cols"><div><p class="ex-k">지금 일어나는 일 · ' + cur + ' / ' + N + '단계</p><p class="ex-big">' + easySentence(e) + '</p></div>' +
      (g ? '<div class="ex-stage"><p class="ex-k">구간 ' + gi + ' · ' + esc(g.title) + '</p><p class="ex-ana"><b>식당으로 치면</b> ' + esc(a ? a[0] : g.title) + '</p><p>' + esc(a ? a[1] : g.hint) + '</p></div>' : "") + '</div>' +
      (terms.length ? '<div class="ex-terms">' + terms.map(function (id) { var t = GLI[id]; return '<p><button type="button" class="gt-link" data-gloss-open="' + id + '">' + esc(t.t) + '</button>' + esc(t.s) + '</p>'; }).join("") + '</div>' : "") + '</div>';
  }

  // 화면으로 보기: 지금 단계에서 사용자 화면은 어떤 상태인지 + 실제 서비스에서는
  // 화면 설명은 디자인 제안이 아니라 실제 사용자에게 보이는 상태와 내부 작업의 관계를 설명한다.
  function screenPanel() {
    var x = window.EduScreenLearning.build({chapter:S.ch,scenario:scen(),step:S.step,edges:D.edge,occurrences:D.occ,symbols:D.sym});
    var items = x.fields.map(function(t){return '<li>'+esc(t)+'</li>';}).join("");
    var result = x.result ? '<p class="us-screen-result">'+esc(x.result)+'</p>' : "";
    return '<div class="us-screen"><section class="us-screen-visual"><p class="us-k">사용자 화면 · 학습용 상태 도식</p><h3>'+esc(x.badge)+'</h3><p>'+esc(x.visible)+'</p>'+result+(items?'<ul>'+items+'</ul>':"")+
      '<p class="us-caption">실제 캡처가 아닌 공개 코드 기반 설명이에요.</p></section>'+
      '<section class="us-screen-explain"><p class="us-k">'+x.n+' / '+x.total+' 단계 · 지금 내부에서 하는 일</p><h3>'+esc(x.work)+'</h3>'+
      (x.connection?'<div class="us-connection"><span>'+esc(x.connection)+'</span><small>'+esc(x.data)+'</small></div>':"")+
      '<p class="us-k">사용자에게 어떤 의미인가요?</p><p>'+esc(x.meaning)+'</p><p class="us-caption">정적 실행 흐름을 설명하며 실제 API·DB 호출이나 성능 측정은 하지 않아요.</p></section></div>';
  }
  function renderExplain() {
    var el = $("ex-panel"); if (!el || !D) return;
    Array.prototype.forEach.call($("ex-seg").querySelectorAll("button"), function (b) { var on = b.dataset.ex === S.explain; b.setAttribute("aria-checked", on); b.classList.toggle("on", on); });
    if (S.explain === "base" || (S.listView && S.explain !== "screen")) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    try { el.innerHTML = S.explain === "easy" ? easyPanel() : screenPanel(); } catch (e) { el.hidden = true; }
    if (S.explain === "easy") glossify(el.querySelectorAll(".ex-stage p:last-child"), 2);
  }
  $("ex-seg").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-ex]"); if (!b) return;
    S.explain = b.dataset.ex; try { localStorage.setItem("edu-explain", S.explain); } catch (e) {}
    renderExplain(); sizeCanvas();
  });
  $("ex-panel").addEventListener("click", function (ev) { var b = ev.target.closest("[data-step]"); if (b) { stop(); setStep(Number(b.dataset.step)); } });

  // 가로로 넘기는 띠: 스크롤 막대 대신 가장자리 흐림 + 세로 휠로 가로 이동
  var STRIPS = ".stg, .lp, .ms-list, .block-strip, .chapters, .gl-nav, .cmp-pairs, .ex-map";
  function stripFade(el) { var l = el.scrollLeft > 2, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2; el.classList.toggle("f-l", l); el.classList.toggle("f-r", r); }
  function stripFadeAll() { Array.prototype.forEach.call(document.querySelectorAll(STRIPS), stripFade); }
  document.addEventListener("scroll", function (ev) { var t = ev.target; if (t && t.matches && t.matches(STRIPS)) stripFade(t); }, true);
  document.addEventListener("wheel", function (ev) {
    var t = ev.target.closest && ev.target.closest(STRIPS); if (!t || t.scrollWidth <= t.clientWidth || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    var max = t.scrollWidth - t.clientWidth; if ((ev.deltaY < 0 && t.scrollLeft <= 0) || (ev.deltaY > 0 && t.scrollLeft >= max)) return;
    ev.preventDefault(); t.scrollLeft += ev.deltaY;
  }, { passive: false });
  window.addEventListener("resize", stripFadeAll);
  var fadeQ = false;
  new MutationObserver(function () { if (fadeQ) return; fadeQ = true; requestAnimationFrame(function () { fadeQ = false; stripFadeAll(); }); }).observe(document.body, { childList: true, subtree: true });
  // 미션별 확인 질문 — 숫자 맞히기가 아니라 미션이 가르치는 개념을 묻는다.
  // 오답 보기는 처음 배우는 사람이 흔히 하는 오해로 만들고, 답한 뒤에는 이유와 볼 곳을 알려 준다.
  function msQuiz(n) {
    var mp = mainPipe(), dm = D.flow.default_mode, q = null;
    var firstEdge = function (sc, test) { for (var i = 0; i < sc.edge_ids.length; i++) { var e = D.edge[sc.edge_ids[i]]; if (e && test(e)) return i + 1; } return 0; };
    try {
      if (n === 1) {
        var s1 = defaultScenario(mp, dm), hs = firstEdge(s1, function (e) { return e.kind === "HTTP_REQUEST"; });
        if (hs) q = { q: "화면(React)과 서버(FastAPI)는 어떻게 이야기를 주고받을까요?",
          o: ["화면이 서버 함수를 직접 불러요", "HTTP 요청을 보내고 JSON 응답을 받아요", "둘이 같은 데이터베이스를 함께 읽어요"], a: 1,
          why: "화면은 브라우저에서, 서버는 다른 컴퓨터에서 돌아요. 그래서 정해진 주소로 HTTP 요청을 보내고 JSON으로 답을 받아요. 흐름도에서 A 칸에서 B 칸으로 넘어가는 선이에요.",
          go: { mode: dm, step: hs } };
      } else if (n === 2) {
        var a = defaultScenario(mp, "MOCK"), b = defaultScenario(mp, "FIXTURE"), oa = {};
        a.edge_ids.forEach(function (id) { var e = D.edge[id]; if (e) { oa[e.from] = 1; oa[e.to] = 1; } });
        var only = null; b.edge_ids.some(function (id) { var e = D.edge[id]; if (e && !oa[e.to] && D.occ[e.to]) { only = e.to; return true; } return false; });
        q = { q: "FIXTURE가 MOCK과 다른 점은 무엇일까요?",
          o: ["실제 OpenAI 모델을 불러요", "가짜 근거와 가짜 모델로 LCEL 체인을 끝까지 실행해요", "화면 디자인만 다르게 보여 줘요"], a: 1,
          why: "MOCK은 응답 모양만 확인하고 끝나요. FIXTURE는 외부 호출 없이 검색·체인 전체를 실제로 돌려요. 그래서 FIXTURE에서만 실행되는 상자가 있어요.",
          go: only ? { occ: only } : null };
      } else if (n === 3) {
        var core = coreBlock();
        if (core && /LangChain/.test(core.label)) {
          var ch = D.flow.occurrences.filter(function (o) { return o.pipeline_id === mp && /\||LCEL|chain/i.test(o.label + " " + (symOf(o).name || "")) && blocksOfOcc(o).indexOf(core.block_id) !== -1; })[0];
          q = { q: "LCEL 체인 prompt | model | parser 에서 | 는 무슨 뜻일까요?",
            o: ["둘 중 하나만 실행해요 (또는)", "앞 단계의 결과를 다음 단계의 입력으로 넘겨요", "세 부품을 동시에 따로 실행해요"], a: 1,
            why: "LCEL의 | 는 파이프예요. 프롬프트가 만든 메시지가 모델로, 모델의 답이 파서로 차례로 흘러가요. invoke 한 번이면 이 순서대로 끝까지 실행돼요.",
            go: ch ? { occ: ch.occurrence_id } : null };
        }
      } else if (n === 4) {
        var sl = defaultScenario(mp, "LIVE"), g = extGroupsOf(sl), tot = g.reduce(function (t, x) { return t + x.steps.length; }, 0);
        if (tot) q = { q: "LIVE 모드에서만 생기는 일은 무엇일까요?",
          o: ["답변 화면이 다르게 그려져요", "임베딩·DB·LLM 같은 외부 서비스를 실제로 불러서, API 키와 비용이 필요해요", "체인 없이 바로 답을 만들어요"], a: 1,
          why: "LIVE 정상 답변은 외부 서비스를 " + tot + "번 불러요(" + g.map(function (x) { return x.k + " " + x.steps.length; }).join(" · ") + "). MOCK·FIXTURE는 0번이라 비용 없이 반복해 볼 수 있어요.",
          go: { mode: "LIVE", step: g[0].steps[0] } };
      } else if (n === 5) {
        q = { q: "흐름도의 상자 하나는 코드에서 무엇과 짝일까요?",
          o: ["파일 하나", "코드의 한 지점 — 대부분 함수 하나", "강의 한 회차"], a: 1,
          why: "상자 대부분은 함수 하나예요(화면 요소·분기 조건 상자도 있어요). 상자를 누르고 코드·검증 탭을 열면, 강의 시점 커밋에 고정된 링크로 그 함수의 줄이 바로 열려요." };
      } else if (n === 6) {
        var ne = D.flow.scenarios.filter(function (x) { var o = x.outcome || {}; return x.pipeline_id === mp && /NO_EVIDENCE/.test(o.result || "") && o.chain === "not_invoked" && o.http_status === 200; })
          .sort(function (x, y) { return (x.modes.indexOf(dm) !== -1 ? 0 : 1) - (y.modes.indexOf(dm) !== -1 ? 0 : 1); })[0];
        if (ne) {
          var base = defaultScenario(ne.pipeline_id, ne.modes.indexOf(dm) !== -1 ? dm : ne.modes[0]), i = 0;
          var sig = function (id) { var e = D.edge[id]; return e ? e.from + ">" + e.to + ">" + e.kind : id; };
          while (i < base.edge_ids.length && i < ne.edge_ids.length && sig(base.edge_ids[i]) === sig(ne.edge_ids[i])) i++;
          q = { q: "근거 문서를 하나도 찾지 못하면 서버는 어떻게 할까요?",
            o: ["LLM이 아는 대로 답을 지어내요", "모델을 부르지 않고 보류(NO_EVIDENCE)로 답해요", "422 입력 오류를 돌려줘요"], a: 1,
            why: "근거 없이 답을 지어내는 것(환각)을 막으려고 모델을 아예 부르지 않아요. 오류가 아니라 정상 응답(HTTP 200) 안의 '보류'라서, 화면은 보류 안내를 보여 줘요.",
            go: { scen: ne.scenario_id, step: Math.min(i + 1, ne.edge_ids.length) } };
        }
      }
    } catch (e) { q = null; }
    if (q) { var r = (n * 2) % 3, rot = q.o.slice(r).concat(q.o.slice(0, r)); q.a = (q.a - r + 3) % 3; q.o = rot; }
    return q;
  }
  function quizBox(n, m) {
    var q = msQuiz(n); if (!q) return "";
    var r = (m.qz || {})[n], g = q.go || {};
    var goBtn = g.occ ? '<button type="button" class="text-btn" data-occ="' + g.occ + '">흐름도에서 보기 →</button>'
      : g.scen ? '<button type="button" class="text-btn" data-ms-act="revisit" data-scen="' + g.scen + '" data-step="' + g.step + '">갈라지는 ' + g.step + '단계 보기 →</button>'
      : g.step ? '<button type="button" class="text-btn" data-ms-act="live-step" data-mode="' + g.mode + '" data-s="' + g.step + '">' + g.step + '단계 보기 →</button>' : "";
    return '<div class="ms-quiz"><p class="mq-q"><b>확인 질문</b>' + esc(q.q) + '</p><div class="mq-o">' + q.o.map(function (o, i) {
      var cls = r ? (i === q.a ? " right" : i === r.p ? " wrong" : "") : "";
      return '<button type="button" class="mq-b' + cls + '" data-ms-act="mq" data-i="' + i + '"' + (r ? " disabled" : "") + '>' + esc(o) + '</button>'; }).join("") + '</div>' +
      (r ? '<div class="mq-r ' + (r.ok ? "ok" : "no") + '"><p><b>' + (r.ok ? "맞아요." : "아쉬워요.") + '</b> ' + esc(q.why) + '</p><p class="mq-acts">' + goBtn +
        ' <button type="button" class="text-btn" data-ms-act="mq-reset">다시 풀기</button></p></div>' : "") + '</div>';
  }
  function msAnswer(i) {
    var m = msGet(), q = msQuiz(m.cur); if (!q) return;
    m.qz = m.qz || {}; m.qz[m.cur] = { p: i, ok: i === q.a }; msSave(m); renderMissions();
  }
  function termChips(ids) { return ids.map(function (id) { return '<button type="button" class="term-chip" data-gloss-open="' + id + '"><span class="gl-i" aria-hidden="true">i</span>' + esc(GLI[id].t) + '</button>'; }).join(""); }
  function nextChapter() {
    var c = S.chapters.filter(function (x) { return x.chapter_id === S.ch; })[0]; if (!c) return null;
    return S.chapters.filter(function (x) { return x.number === c.number + 1; })[0] || null;
  }
  function chapLabel(c) { return "Chapter " + (c.number < 10 ? "0" : "") + c.number + " · " + c.title; }
  function goTo(pipe, mode, scenId) {
    if (S.pipe !== pipe) { S.pipe = pipe; stageCache = null; treeCache = null; defaultFold(); }
    var avail = modesFor(pipe); if (avail.indexOf(mode) === -1) mode = avail.indexOf(D.flow.default_mode) !== -1 ? D.flow.default_mode : avail[0];
    S.mode = mode; S.scen = scenId || defaultScenario(pipe, mode).scenario_id;
    S.step = 0; S.node = null; S.block = null; S.quizMsg = null; S.score = { ok: 0, n: 0 }; S.blockView = "focus"; stop(); memoUI = null;
    renderExplorer(); fit();
  }
  function applyMission(n) {
    var m = msGet(); m.cur = n; m.fold = false; msSave(m);
    var mp = mainPipe(), dm = D.flow.default_mode, core = coreBlock();
    if (n === 1) { S.cmp = null; goTo(mp, dm); S.speed = 2; Array.prototype.forEach.call($("p-speed").children, function (x) { x.setAttribute("aria-checked", x.dataset.speed === "2"); }); }
    else if (n === 2) { goTo(mp, "FIXTURE"); openCompare(["MOCK", "FIXTURE"]); }
    else if (n === 3) {
      S.cmp = null; goTo(mp, dm);
      if (core) { D.flow.occurrences.forEach(function (o) { if (o.pipeline_id === S.pipe && blocksOfOcc(o).indexOf(core.block_id) !== -1) reveal(o.occurrence_id); }); selectBlock(core.block_id, false, true); }
    }
    else if (n === 4) { S.cmp = null; goTo(mp, "LIVE"); }
    else if (n === 5) { S.dtab = "code"; renderDetail(); renderMissions(); }
    else if (n === 6) { S.cmp = null; var es = errScens()[0]; goTo(mp, dm, es ? es.scenario_id : null); }
  }
  function msCheck() {
    if (!D) return;
    var sc = scen(), N = sc.edge_ids.length;
    if (N && S.step >= N && sc.pipeline_id === mainPipe()) msDone(outcome(sc).grp === "정상" ? 1 : 6);
    if (S.mode === "LIVE" && S.step) { var e = D.edge[sc.edge_ids[S.step - 1]]; if (e && isExtReq(e)) msDone(4); }
    var core = coreBlock();
    if (core && S.node && D.occ[S.node] && blocksOfOcc(D.occ[S.node]).indexOf(core.block_id) !== -1) msDone(3);
  }
  function msGuide(n, m) {
    var mp = mainPipe(), sc = scen(), N = sc.edge_ids.length, onMain = S.pipe === mp, html = "", acts = "";
    var stepBtn = function (k) { return '<button type="button" class="ms-step" data-step="' + k + '">' + k + '</button>'; };
    if (n === 1) {
      html = '질문이 화면 → 서버 → 외부 서비스를 거쳐 답이 되기까지, <b>구간 카드 ' + stages().stg.length + '개</b> 순서대로 ▶ 재생(2×)으로 끝까지 따라가 보세요. ' + tipChip("fe-be", "A·B·C 칸 차이") + '';
      acts = "";
    } else if (n === 2) {
      html = '<b>MOCK</b>은 응답 모양만, <b>FIXTURE</b>는 가짜 데이터로 체인을 끝까지 돌려요. 비교에서 한쪽에만 있는 상자를 눌러 보세요. ' + tipChip("modes", "세 모드 한눈에") + '';
      acts = '<button type="button" class="btn sm" data-ms-act="cmp">' + (S.cmp ? "모드 비교 닫기" : "모드 비교 열기") + '</button>';
    } else if (n === 3) {
      var core = coreBlock(), occs = D.flow.occurrences.filter(function (o) { return o.pipeline_id === S.pipe && blocksOfOcc(o).indexOf(core.block_id) !== -1; })
        .sort(function (a, b) { return a.order - b.order; });
      html = '오늘 핵심 <b>' + esc(core.label) + '</b>가 쓰이는 상자 ' + occs.length + '개가 주황 테두리예요. 하나를 눌러 받는 것 → 내보내는 것을 보세요. ' + tipChip("lc-lg", "LangChain vs LangGraph") + '';
      acts = occs.slice(0, 8).map(function (o) { return '<button type="button" class="ms-occ" data-occ="' + o.occurrence_id + '">' + esc(shortName(o.label)) + '</button>'; }).join("");
    } else if (n === 4) {
      if (S.mode !== "LIVE" || !onMain) {
        html = 'LIVE는 실제 Embedding · Supabase · LLM을 부르는 경로예요(이 사이트가 실제로 부르지는 않아요). ' + tipChip("embed-chat", "임베딩 vs 채팅 모델") + '';
        acts = '<button type="button" class="btn sm primary" data-ms-act="live">LIVE로 바꾸기</button>';
      } else {
        var g = extGroups();
        html = '이 시나리오는 외부 서비스를 <b>' + g.reduce(function (t, x) { return t + x.steps.length; }, 0) + '번</b> 불러요. 단계 번호를 누르면 그 호출로 가요. 흐름도 오른쪽 <b>C 외부 서비스</b> 칸으로 선이 넘어가는 곳이에요.';
        acts = g.map(function (x) { return '<span class="ms-ext"><b>' + esc(x.k) + '</b>' + x.steps.map(stepBtn).join("") + '</span>'; }).join("");
      }
    } else if (n === 5) {
      html = '상자를 누르고 <b>코드·검증</b> 탭에서 강의 시점 GitHub 코드를 3개 열어 보세요.';
      acts = '<span class="ms-prog">' + Math.min(3, m.code.length) + ' / 3개</span>';
    } else if (n === 6) {
      var seen = seenAll(), br = branchInfo(), isErr = outcome(sc).grp !== "정상" && onMain;
      html = '오류는 정상 답변과 <b>어디서 갈라지는지</b>를 보면 이해가 빨라요. ' + tipChip("status", "HTTP 상태 코드") + '';
      acts = '<ol class="ms-steps"><li class="' + (isErr ? "ok" : "") + '"><span>① 오류·보류 시나리오 고르기</span><span class="ms-row">' + errScens().map(function (x) {
        var oc = outcome(x), on = x.scenario_id === S.scen, ok = seen[S.ch + "|" + x.scenario_id];
        return '<button type="button" class="ms-scen' + (on ? " on" : "") + '" data-ms-scen="' + x.scenario_id + '"' + (on ? ' aria-current="true"' : "") + ' title="' + esc(x.description || x.label) + '">' +
          (ok ? CHECK : '<i class="oc ' + oc.cls + '" aria-hidden="true"></i>') + esc(x.label) + '<small>' + x.edge_ids.length + '단계</small></button>';
      }).join("") + '</span></li>' +
        '<li class="' + (isErr && br && S.step >= br.at ? "ok" : "") + '"><span>② 갈라지는 단계로 가기</span><span class="ms-row">' + (isErr && br ? '<button type="button" class="btn sm" data-step="' + br.at + '">' + br.at + '단계로 가기</button><small class="muted">' + br.same + '단계까지는 정상 답변과 같아요' + (brWhy(br) ? ' · ' + esc(brWhy(br)) : "") + '</small>' : '<small class="muted">①에서 시나리오를 고르면 열려요</small>') + '</span></li>' +
        '<li class="' + (S.quiz ? "ok" : "") + '"><span>③ 그다음은 스스로 맞혀 보기</span><span class="ms-row"><button type="button" class="btn sm" data-ms-act="quiz" aria-pressed="' + S.quiz + '">' + (S.quiz ? "맞히기 끄기" : "다음 단계 맞히기 켜기") + '</button><small class="muted">끝까지 가면 해 볼 것 완료</small></span></li></ol>';
    }
    return '<p class="ms-text">' + html + '</p>' + (acts ? '<div class="ms-acts">' + acts + '</div>' : "");
  }
  function renderMissions() { renderMissions0(); glossify($("missions").querySelectorAll(".ms-text"), 2); }
  function learnBox(n) {
    var l = msLearn(n); if (!l.lines.length) return "";
    return '<div class="ms-learn"><p class="ms-learn-h">알게 된 것</p><ul>' + l.lines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join("") + '</ul>' +
      (l.terms.length ? '<div class="term-row"><span>관련 용어</span>' + termChips(l.terms) + '</div>' : "") + '</div>';
  }
  function finPanel(list, m) {
    var nc = nextChapter(), cur = S.chapters.filter(function (x) { return x.chapter_id === S.ch; })[0];
    return '<div class="ms-fin"><div class="ms-fin-main"><p class="ms-fin-k">' + (cur ? esc(chapLabel(cur)) : "") + '</p><h3>이번 챕터 미션을 모두 마쳤어요</h3>' + figScore(list, m) + '<ol class="ms-fin-list">' +
      list.map(function (x, i) { var l = msLearn(x.n).lines[0]; return '<li><b>' + (i + 1) + '. ' + esc(x.t) + '</b>' + (l ? '<span>' + esc(l) + '</span>' : "") + '</li>'; }).join("") + '</ol>' +
      (function () { var rv = revisitList(); return rv.length ? '<div class="ms-rv"><p class="ms-learn-h">다시 볼 곳 ' + rv.length + '</p><ul class="plain">' + rv.join("") + '</ul></div>' : '<p class="ms-rv-none">틀린 맞히기나 메모가 생기면 여기에 다시 볼 곳으로 모여요.</p>'; })() + '</div>' +
      '<div class="ms-fin-side">' + (nc ? '<p class="ms-fin-next"><span>다음 챕터</span><b>' + esc(chapLabel(nc)) + '</b>' + (nc.status === "PUBLISHED" ? "" : '<small>준비 중 · 지식지도에서 미리 볼 수 있어요</small>') + '</p>' : "") +
      '<button type="button" class="btn primary" data-ms-act="md">복습 노트 받기 (.md)</button>' +
      (nc ? '<button type="button" class="btn" data-ms-act="next-ch" data-ch="' + nc.chapter_id + '">' + (nc.status === "PUBLISHED" ? "다음 챕터 열기" : "지식지도에서 다음 챕터 보기") + '</button>' : "") +
      '<button type="button" class="text-btn" data-ms-act="fin-hide">미션 안내로 돌아가기</button></div></div>';
  }
  function renderMissions0() {
    var el = $("missions");
    if (WIN || !D || S.ch !== "ch02") { el.hidden = true; return; }
    var m = msGet(), list = missionList();list.forEach(function(x){if(U.missionDone(localStorage,S.ch,x.n-1)&&!m.done[x.n])m.done[x.n]=true;});var cur = list.filter(function (x) { return x.n === m.cur; })[0] || list[0];
    var done = list.filter(function (x) { return m.done[x.n]; }).length, idx = list.indexOf(cur), next = list[idx + 1];
    el.hidden = false;
    var todo = list.filter(function (x) { return !m.done[x.n]; })[0], all = done === list.length, fin = all && !S.finHide && !m.fold;
    var headTxt = done === 0 ? '강의 코드가 <b>실제로 어떤 순서로 실행되는지</b> 눈으로 따라가는 곳이에요. 미션 1부터 차례로 해 보세요.'
      : all ? '<b>' + done + ' / ' + list.length + ' 완료</b> · 이번 챕터 미션을 모두 마쳤어요' + (S.finHide ? ' <button type="button" class="text-btn" data-ms-act="fin">정리 다시 보기</button>' : "")
      : '<b>' + done + ' / ' + list.length + ' 완료</b> · 다음 할 일: ' + (list.indexOf(todo) + 1) + '. ' + esc(todo.t);
    el.innerHTML = '<div class="ms-h"><b>학습 미션</b><span class="ms-sub">' + headTxt + '</span>' +
      '<button type="button" class="text-btn ms-fold" data-ms-act="fold" aria-expanded="' + !m.fold + '">' + (m.fold ? "안내 펼치기" : "안내 접기") +
      '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button></div>' +
      '<ol class="ms-list">' + list.map(function (x, i) {
        var on = x.n === cur.n, ok = m.done[x.n];
        return '<li><button type="button" class="ms-b' + (on ? " on" : "") + (ok ? " done" : "") + '" data-ms="' + x.n + '"' + (on ? ' aria-current="step"' : "") + ' title="' + (ok ? "체크한 미션" : "누르면 이 미션에 맞게 화면이 바뀌어요") + '">' +
          '<span class="ms-n">' + (ok ? CHECK : i + 1) + '</span><span class="ms-t">' + esc(x.t) + '</span></button></li>';
      }).join("") + '</ol>' +
      (fin ? finPanel(list, m) : "") +
      (m.fold || fin ? "" : '<div class="ms-guide"><div class="ms-body"><p class="ms-k">' + (idx + 1) + '. ' + esc(cur.t) + (m.done[cur.n] ? ' <i class="ms-ok">완료</i>' : "") + '</p>' + '<div class="ms-left">' + msGuide(cur.n, m) + '</div>' + figBox(cur.n) + (function (q) { return q ? '<div class="ms-q">' + q + '</div>' : ""; })(quizBox(cur.n, m) + (m.done[cur.n] ? learnBox(cur.n) : "")) +
        (m.met[cur.n] && !m.done[cur.n] ? '<p class="ms-met">해 볼 것을 다 했어요. 이해했다면 아래에서 체크해 두세요.</p>' : "") + '</div>' +
        '<div class="ms-side"><button type="button" class="ms-check' + (m.done[cur.n] ? " on" : "") + (m.met[cur.n] && !m.done[cur.n] ? " met" : "") + (!m.met[cur.n] && !m.done[cur.n] ? " pre" : "") + '" data-ms-act="check" aria-pressed="' + !!m.done[cur.n] + '">' +
        '<span class="ms-box" aria-hidden="true">' + (m.done[cur.n] ? CHECK : "") + '</span>' + (m.done[cur.n] ? "다 했어요" : m.met[cur.n] ? "다 했으면 체크" : "해 보고 나서 체크") + '</button>' +
        (next ? '<button type="button" class="btn sm ms-next' + (m.done[cur.n] ? " primary" : "") + '" data-ms="' + next.n + '">다음 미션 →</button>' : "") + '</div></div>');
    var dm = $("dock-ms"), ci = list.indexOf(cur);
    dm.hidden = false; dm.innerHTML = '<span>미션 ' + (ci + 1) + '</span>' + esc(cur.t) + (m.done[cur.n] ? ' ' + CHECK : "") + '<small>' + done + '/' + list.length + '</small>';
    var ol = el.querySelector(".ms-list"), on = el.querySelector(".ms-b.on");
    if (ol && on && ol.scrollWidth > ol.clientWidth) ol.scrollLeft = on.parentNode.offsetLeft - ol.offsetLeft - 12;
  }

  // ---------- 모드 비교: 같은 경로의 두 모드 기본 시나리오를 나란히 ----------
  var CMP_PAIRS = [["MOCK", "FIXTURE"], ["FIXTURE", "LIVE"], ["MOCK", "LIVE"]];
  function openCompare(pair) {
    var avail = modesFor(S.pipe);
    var ok = function (p) { return p && avail.indexOf(p[0]) !== -1 && avail.indexOf(p[1]) !== -1; };
    S.cmp = ok(pair) ? pair : CMP_PAIRS.filter(ok)[0] || null;
    if (S.cmp && S.cmp[0] === "MOCK" && S.cmp[1] === "FIXTURE") msDone(2);
    renderFlow(); renderDetail(); $("drawer").scrollTop = 0;
  }
  function renderCompare(fromFlow) {
    var el = $("compare"), btn = $("open-compare"), avail = D ? modesFor(S.pipe) : [];
    var pairs = CMP_PAIRS.filter(function (p) { return avail.indexOf(p[0]) !== -1 && avail.indexOf(p[1]) !== -1; });
    btn.hidden = !pairs.length; btn.setAttribute("aria-pressed", !!S.cmp);
    if (S.cmp && !pairs.some(function (p) { return p.join() === S.cmp.join(); })) S.cmp = null;
    var prevDiff = JSON.stringify(S.diff);
    if (!S.cmp || WIN) { el.hidden = true; el.innerHTML = ""; S.diff = null; if (fromFlow && prevDiff !== "null") renderFlow(); return; }
    var A = defaultScenario(S.pipe, S.cmp[0]), B = defaultScenario(S.pipe, S.cmp[1]);
    var inA = {}, inB = {};
    A.occurrence_ids.forEach(function (id) { inA[id] = 1; }); B.occurrence_ids.forEach(function (id) { inB[id] = 1; });
    var onlyA = A.occurrence_ids.filter(function (id) { return !inB[id] && D.occ[id]; }), onlyB = B.occurrence_ids.filter(function (id) { return !inA[id] && D.occ[id]; });
    var both = A.occurrence_ids.filter(function (id) { return inB[id]; }).length;
    var d = S.mode === S.cmp[0] ? onlyA : S.mode === S.cmp[1] ? onlyB : [];
    S.diff = {}; d.forEach(function (id) { S.diff[id] = 1; });
    function col(mode, sc, only, other) {
      var oc = outcome(sc), o = sc.outcome || {}, on = S.mode === mode && S.scen === sc.scenario_id;
      return '<div class="cmp-col' + (on ? " on" : "") + '"><div class="cmp-top"><b>' + mode + '</b><span>' + esc(MODE_DESC[mode] || "") + '</span>' +
        (on ? '<i class="cmp-now">지금 보는 흐름</i>' : '<button type="button" class="btn sm" data-cmp-go="' + mode + '">이 모드로 보기</button>') + '</div>' +
        '<dl class="cmp-facts"><div><dt>단계</dt><dd>' + sc.edge_ids.length + '</dd></div><div><dt>실행 상자</dt><dd>' + sc.occurrence_ids.length + '</dd></div>' +
        '<div><dt>외부 호출</dt><dd>' + extTotal(sc) + '</dd></div><div><dt>결과</dt><dd><i class="oc ' + oc.cls + '" aria-hidden="true"></i>' + esc(o.http_status ? "HTTP " + o.http_status : oc.grp) + '</dd></div></dl>' +
        '<p class="cmp-l">' + mode + '에서만 실행되는 상자 <b>' + only.length + '</b>' + (on && only.length ? ' <span class="cmp-key">흐름도에 파란 점선</span>' : "") + '</p>' +
        (only.length ? '<ul class="cmp-list">' + only.map(function (id) {
          return '<li><button type="button" data-cmp-occ="' + id + '" data-cmp-mode="' + mode + '" title="' + esc(D.occ[id].label) + '">' + esc(shortName(D.occ[id].label)) + '<small>' + esc((laneLabel(D.occ[id].lane).match(/^[A-Z]/) || [""])[0]) + '</small></button></li>';
        }).join("") + '</ul>' : '<p class="muted">없음 — ' + other + '의 상자를 모두 함께 써요</p>') + '</div>';
    }
    el.hidden = false;
    el.innerHTML = '<div class="cmp-h"><b>모드 비교</b><span>같은 경로(' + esc((pipeline() || {}).label || S.pipe) + ')의 기본 시나리오 · 둘 다 실행되는 상자 ' + both + '개</span>' +
      (pairs.length > 1 ? '<div class="seg cmp-pairs" role="radiogroup" aria-label="비교할 두 모드">' + pairs.map(function (p) {
        var on = p.join() === S.cmp.join();
        return '<button type="button" role="radio" aria-checked="' + on + '" class="' + (on ? "on" : "") + '" data-cmp-pair="' + p.join(",") + '">' + p[0] + ' ↔ ' + p[1] + '</button>';
      }).join("") + '</div>' : "") +
      '<button type="button" class="ic cmp-x" data-cmp-close aria-label="모드 비교 닫기">✕</button></div>' +
      (figInMission(2) ? "" : figModes(S.cmp, S.cmp[0] + " ↔ " + S.cmp[1] + " 막대로 비교", "")) +
      '<div class="cmp-cols">' + col(S.cmp[0], A, onlyA, S.cmp[1]) + col(S.cmp[1], B, onlyB, S.cmp[0]) + '</div>';
    if (fromFlow && JSON.stringify(S.diff) !== prevDiff) renderFlow();
  }

  // ---------- 갈림길: 같은 모드의 정상 답변과 처음 달라지는 단계 ----------
  function branchInfo() {
    var sc = scen(), base = defaultScenario(S.pipe, S.mode);
    if (!sc || !base || base.scenario_id === sc.scenario_id || outcome(base).grp !== "정상") return null;
    var sig = function (id) { var e = D.edge[id]; return e ? e.from + ">" + e.to + ">" + e.kind + ">" + e.direction : id; };
    var a = base.edge_ids, b = sc.edge_ids, i = 0;
    while (i < a.length && i < b.length && sig(a[i]) === sig(b[i])) i++;
    if (i >= a.length && i >= b.length) return null;
    return { base: base, at: i + 1, same: i, a: D.edge[a[i]], b: D.edge[b[i]], ended: i >= b.length };
  }
  function brWhy(br) {
    if (!br || !br.b) return "";
    var o = D.occ[br.b.to], sy = o ? symOf(o) : {}, sc = scen(), r = (sc.outcome || {}).result || "";
    var why = sy.condition || (o && o.note) || firstSentence(sy.description || "");
    return (why ? why : "") + (r ? (why ? " → " : "") + "결과: " + r : "");
  }
  function renderBranch() {
    var el = $("branch"), br = branchInfo();
    if (!br) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    var where = br.same ? "1–" + br.same + "단계는 <b>" + esc(br.base.label) + "</b>과 같고, <b>" + br.at + "단계</b>부터 달라져요." : "처음부터 <b>" + esc(br.base.label) + "</b>과 달라요.";
    el.innerHTML = '<div class="br-main"><i class="br-tag">갈림길</i><p>' + where + '</p>' +
      (br.ended ? "" : '<button type="button" class="btn sm" data-step="' + br.at + '">' + br.at + '단계로 가기</button>') + '</div>' +
      '<dl class="br-cmp">' +
        (br.a ? '<div><dt>' + esc(br.base.label) + '</dt><dd>' + stepSentence(br.a) + '</dd></div>' : "") +
        (br.b ? '<div class="this"><dt>이번 시나리오</dt><dd>' + stepSentence(br.b) + '</dd></div>' : '<div class="this"><dt>이번 시나리오</dt><dd>여기서 멈춰요</dd></div>') +
      '</dl>' + (brWhy(br) ? '<p class="br-why"><b>왜 여기서 갈라지나</b>' + esc(brWhy(br)) + '</p>' : "") + (figInMission(6) ? "" : figTracks(scen()));
    glossify(el.querySelectorAll(".br-why"), 2);
  }

  // ---------- 다음 단계 맞히기 ----------
  function quizTarget() {
    var sc = scen(); if (S.step >= sc.edge_ids.length) return null;
    var e = D.edge[sc.edge_ids[S.step]]; return e && layoutCache ? layoutCache.vis(e.to) : null;
  }
  function renderQuiz() {
    var el = $("quiz-bar"), N = scen().edge_ids.length;
    $("p-quiz").setAttribute("aria-pressed", S.quiz);
    $("flow-wrap").classList.toggle("quiz-on", S.quiz);
    if (!S.quiz) { el.hidden = true; return; }
    el.hidden = false;
    var msg = S.quizMsg, sc = '<span class="qz-score">맞힘 ' + S.score.ok + ' / ' + S.score.n + '</span>';
    if (S.step >= N) { el.innerHTML = '<p><b>끝!</b> ' + N + '단계를 모두 따라왔어요.</p>' + sc + '<button type="button" class="btn sm" data-quiz="restart">처음부터 다시</button>'; return; }
    el.innerHTML = (msg ? '<p class="qz-res ' + (msg.ok ? "ok" : "no") + '">' + msg.text + '</p>' : "") +
      '<p class="qz-q"><b>' + (S.step + 1) + '단계</b>에서는 어느 상자로 갈까요? 흐름도에서 상자를 눌러 보세요.</p>' + sc +
      '<button type="button" class="text-btn" data-quiz="reveal">정답 보기</button>';
  }
  function msMiss(step) {
    var m = msGet(); m.miss = m.miss || [];
    var key = S.scen + "|" + step; if (m.miss.some(function (x) { return x.s + "|" + x.st === key; })) return;
    var e = D.edge[scen().edge_ids[step - 1]];
    m.miss.push({ s: S.scen, st: step, t: e ? stepSentence(e).replace(/<[^>]+>/g, "") : step + "단계" }); if (m.miss.length > 12) m.miss.shift(); msSave(m);
  }
  function revisitList() {
    var m = msGet(), out = [], list = missionList();
    (m.miss || []).slice(-5).forEach(function (x) { out.push('<li><button type="button" class="linkbtn" data-ms-act="revisit" data-scen="' + x.s + '" data-step="' + x.st + '"><span class="rv-k">맞히기 틀림</span>' + x.st + '단계 · ' + esc(x.t) + '</button></li>'); });
    list.forEach(function (x, i) { var r = (m.qz || {})[x.n]; if (r && !r.ok) out.push('<li><button type="button" class="linkbtn" data-ms="' + x.n + '"><span class="rv-k">확인 질문 틀림</span>미션 ' + (i + 1) + ' · ' + esc(x.t) + '</button></li>'); });
    ((memosAll()[S.ch]) || []).filter(function (x) { return x.text && x.occ && D.occ[x.occ]; }).slice(-3).forEach(function (x) { out.push('<li><button type="button" class="linkbtn" data-occ="' + x.occ + '"><span class="rv-k">내 메모</span>' + esc(shortName(D.occ[x.occ].label)) + ' · ' + esc(x.text.slice(0, 40)) + '</button></li>'); });
    return out;
  }
  function quizPick(occ) {
    var t = quizTarget(); if (!t) return;
    var pick = layoutCache.vis(occ), nm = shortName(D.occ[t].label);
    if (pick === t || occ === t) { S.score.ok++; S.score.n++; S.quizTry = 0; S.quizMsg = { ok: true, text: "맞아요! <b>" + esc(nm) + "</b>" }; setStep(S.step + 1); return; }
    S.quizTry++;
    if (S.quizTry >= 2) { msMiss(S.step + 1); S.score.n++; S.quizTry = 0; S.quizMsg = { ok: false, text: "정답은 <b>" + esc(nm) + "</b>였어요" }; setStep(S.step + 1); return; }
    S.quizMsg = { ok: false, text: "아니에요. 한 번 더 골라 보세요" };
    var g = document.querySelector('#flow [data-occ="' + pick + '"]'); if (g) { g.classList.add("qx"); setTimeout(function () { g.classList.remove("qx"); }, 600); }
    renderQuiz();
  }

  // ---------- 미니맵 ----------
  var mmK = 0;
  function renderMinimap() {
    var L = layoutCache, el = $("minimap"); if (!L) return;
    mmK = Math.min(168 / L.W, 200 / L.H);
    var w = L.W * mmK, h = L.H * mmK;
    el.style.width = w + "px"; el.style.height = h + "px";
    $("mm-svg").setAttribute("viewBox", "0 0 " + L.W + " " + L.H);
    $("mm-svg").innerHTML = D.flow.lanes.map(function (ln) { return '<rect class="mm-lane" x="' + L.LX[ln.lane_id] + '" y="0" width="' + laneW(ln.lane_id) + '" height="' + L.H + '"/>'; }).join("") +
      L.occs.map(function (o) {
        var p = L.pos[o.occurrence_id], hh = p.hasKids ? p.bottom - p.y : HEAD;
        var cls = (inScen(o.occurrence_id) ? "" : " skip") + (S.node === o.occurrence_id ? " sel" : "");
        return '<rect class="mm-b' + cls + '" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + hh + '"/>';
      }).join("") + (function () { var c = document.querySelector("#flow .nd.step"); if (!c) return ""; var p = L.pos[c.dataset.occ]; return p ? '<rect class="mm-cur" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + HEAD + '"/>' : ""; })();
    placeMinimap();
  }
  function placeMinimap() {
    var L = layoutCache, el = $("minimap"); if (!L || !mmK) return;
    var sz = wrapSize(), fits = L.W * S.zoom <= sz.w && L.H * S.zoom <= sz.h - HEADS;
    el.hidden = fits || S.listView;
    el.style.right = (12 + drawerOver()) + "px";
    var v = $("mm-view"), x = (-S.tx) / S.zoom * mmK, y = (HEADS - S.ty) / S.zoom * mmK, w = sz.w / S.zoom * mmK, h = (sz.h - HEADS) / S.zoom * mmK;
    var W = L.W * mmK, H = L.H * mmK, x2 = Math.min(W, x + w), y2 = Math.min(H, y + h); x = Math.max(0, x); y = Math.max(0, y);
    v.style.left = x + "px"; v.style.top = y + "px"; v.style.width = Math.max(4, x2 - x) + "px"; v.style.height = Math.max(4, y2 - y) + "px";
  }


  // 구간: 튜터님 데이터에는 구간 필드가 없어서, 각 단계가 도착한 상자의 "바깥에서 두 번째 상자"로 묶는다
  // (예: route → retrieve → generate_answer). 칸이 바뀌는 곳은 큰 구간(브라우저·백엔드)으로 묶는다.
  var stageCache = null;
  function shortName(label) {
    var m = /\(([^()]*[가-힣][^()]*)\)\s*$/.exec(label);
    if (m && !/[,]/.test(m[1])) return m[1];
    return label.replace(/\s*\(.*$/, "").replace(/\s+—.*$/, "").trim() || label;
  }
  function stages() {
    var sc = scen();
    if (stageCache && stageCache.id === sc.scenario_id) return stageCache;
    var segs = [];
    sc.edge_ids.forEach(function (eid, i) {
      var e = D.edge[eid]; if (!e) return;
      var t = e.direction === "RETURN" ? e.from : e.to, chain = [t].concat(ancestors(t)).reverse();
      var top = chain.length > 1 ? chain[1] : chain[0], o = D.occ[t], k = o.lane + "|" + top;
      var last = segs[segs.length - 1];
      if (last && last.k === k) last.b = i + 1; else segs.push({ k: k, a: i + 1, b: i + 1, lane: o.lane, occ: top });
    });
    // 튜터님 query() 설명의 순서(route → retrieve → select_chat_model → generate_answer → build_response)를
    // 수강생이 읽기 쉬운 말로 묶는다. 모르는 함수는 코드 이름 그대로 둔다.
    var seenServer = false, stg = [];
    segs.forEach(function (g) {
      var o = D.occ[g.occ], lb = o.label, nm = shortName(lb), key, title, hint;
      if (g.lane === "BROWSER") {
        key = seenServer ? "show" : "ask";
        title = seenServer ? "화면에 결과 표시" : "질문 보내기";
        hint = seenServer ? "받은 응답을 React 상태에 저장하고 화면을 다시 그려요" : "입력창·버튼에서 질문을 받아 서버로 요청을 보내요";
      } else {
        seenServer = true;
        var R = [
          [/^Query |^query\(|모드 결정|check_live_access|ModelCallRecorder/, "prep", "요청 받고 준비", "요청을 검사하고 모드(MOCK·FIXTURE·LIVE)를 정해요"],
          [/^route\(/, "route", "질문 유형 나누기", "질문이 법령인지 예방인지 분류해요"],
          [/^retrieve|Supabase|Embedding API/, "retrieve", "근거 문서 찾기", "질문과 관련된 근거를 검색해요"],
          [/근거 존재 확인|select_chat_model/, "model", "모델 고르기", "근거가 있을 때만 Chat Model을 준비해요"],
          [/^generate_answer|Chat API/, "gen", "답변 만들기", "LCEL 체인으로 답변을 만들고 출처를 검사해요"],
          [/^build_response/, "resp", "JSON 만들기", "답변·출처·사용량을 응답 형식으로 묶어요"],
          [/utf8_json/, "send", "응답 내보내기", "JSON 응답에 UTF-8을 붙여 보내요"],
          [/예외 처리|503/, "err", "오류 응답 만들기", "예외를 trace_id가 붙은 503으로 바꿔요"]
        ];
        for (var i = 0; i < R.length; i++) if (R[i][0].test(lb)) { key = R[i][1]; title = R[i][2]; hint = R[i][3]; break; }
        if (!key) { key = "x:" + g.occ; title = nm; hint = ""; }
      }
      var last = stg[stg.length - 1];
      if (last && last.key === key) {
        last.b = g.b; if (last.lanes.indexOf(g.lane) === -1) last.lanes.push(g.lane);
        if (last.names.indexOf(nm) === -1) last.names.push(nm);
      } else stg.push({ key: key, a: g.a, b: g.b, lane: g.lane, lanes: [g.lane], title: title, hint: hint, names: [nm] });
    });
    stageCache = { id: sc.scenario_id, segs: segs, stg: stg };
    return stageCache;
  }
  function renderTimeline() {
    var st = stages(), N = scen().edge_ids.length, cur = S.step;
    var letter = function (l) { var m = /^([A-Z])\./.exec(laneLabel(l)); return m ? m[1] : ""; };
    var where = { BROWSER: "브라우저", BACKEND: "서버", EXTERNAL: "외부 서비스" };
    $("timeline").innerHTML = '<ol class="stg">' + st.stg.map(function (g, i) {
      var on = cur >= g.a && cur <= g.b, done = cur > g.b, br = branchInfo(), hasBr = br && br.at >= g.a && br.at <= g.b;
      return '<li><button type="button" class="stg-b ln-' + g.lane + (on ? " on" : "") + (done ? " done" : "") + (hasBr ? " br" : "") + '" data-step="' + g.a + '"' + (on ? ' aria-current="step"' : "") +
        ' title="' + esc((g.hint ? g.hint + "\n" : "") + "코드: " + g.names.join(", ") + "\n" + g.a + "–" + g.b + "단계") + '">' +
        '<span class="stg-nm"><em>' + (i + 1) + '</em>' + esc(g.title) +
        (done ? '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' : "") + '</span>' +
        '<span class="stg-top">' +
        g.lanes.map(function (l) { return where[l] || l; }).join("·") + ' · ' + (g.a === g.b ? g.a : g.a + "–" + g.b) + '단계</span>' + (hasBr ? '<i class="br-tag">갈림길 ' + br.at + '</i>' : "") + '</button></li>';
    }).join("") + '</ol>';
    $("timeline").setAttribute("aria-label", "실행 구간 " + st.stg.length + "개, 전체 " + N + "단계");
    var on = $("timeline").querySelector(".stg-b.on");
    if (on) { var ol = on.closest("ol"), r = on.getBoundingClientRect(), R = ol.getBoundingClientRect(); if (r.left < R.left || r.right > R.right) ol.scrollLeft += r.left - R.left - 24; }
  }
  function renderStepList() {
    var st = stages(), sc = scen(), cur = S.step;
    $("step-list").innerHTML = st.stg.map(function (g, i) {
      var rows = [];
      for (var n = g.a; n <= g.b; n++) {
        var e = D.edge[sc.edge_ids[n - 1]]; if (!e) continue;
        rows.push('<li><button type="button" class="sl-row' + (n === cur ? " on" : "") + (n < cur ? " done" : "") + '" data-step="' + n + '"' + (n === cur ? ' aria-current="step"' : "") + '>' +
          '<span class="sl-n">' + n + '</span><span class="sl-body"><span class="sl-s">' + stepSentence(e) + '</span><span class="sl-m">' + stepMeta(e) + '</span></span></button></li>');
      }
      return '<section class="sl-stage' + (cur >= g.a && cur <= g.b ? " on" : "") + '"><h4><em>' + (i + 1) + '</em>' + esc(g.title) + '<small>' + (g.a === g.b ? g.a : g.a + "–" + g.b) + '단계</small></h4>' +
        (g.hint ? '<p class="muted sl-hint">' + esc(g.hint) + '</p>' : "") + '<ol>' + rows.join("") + '</ol></section>';
    }).join("");
    $("step-list").querySelectorAll(".sl-hint").forEach(function (p) { glossify(p, 2); });
    var curRow = $("step-list").querySelector(".sl-row.on");
    if (curRow) { var tg = glFind(curRow.textContent).slice(0, 3); if (tg.length) curRow.parentNode.insertAdjacentHTML("beforeend", '<div class="term-row sl-terms"><span>이 단계 용어</span>' + termChips(tg) + '</div>'); }
  }
  // 재생 버튼은 흐름도 아래 도구 상자에 둔다(흐름도 공간 확보). 단계 목록·좁은 화면에선 원래 자리로.
  function placePlayer() {
    var box = $("tb-play"), home = document.querySelector(".player"), anchor = home && home.querySelector(".key-hint");
    if (!box || !home) return;
    var inTools = S.level===3 && !S.listView && !WIN && window.innerWidth > 820;
    ["p-first", "p-prev", "p-play", "p-next", "p-speed", "p-count"].forEach(function (id) {
      var el = $(id); if (!el) return;
      if (inTools) { if (el.parentNode !== box) box.appendChild(el); }
      else if (el.parentNode !== home) home.insertBefore(el, anchor);
    });
    box.hidden = !inTools; document.body.classList.toggle("play-in-tools", inTools);
  }
  function setListView(on) {
    if(!D)return;
    S.listView = on;
    $("v-flow").setAttribute("aria-pressed", !on); $("v-list").setAttribute("aria-pressed", on);
    $("flow-wrap").hidden = on; $("legend").hidden = on; $("step-list").hidden = !on;
    var vo = document.querySelector(".view-opts"); if (vo) vo.hidden = on;
    placePlayer(); renderExplain();
    if (on) { renderStepList(); var c = $("step-list").querySelector(".sl-row.on"); if (c) c.scrollIntoView({ block: "center" }); }
    else { sizeCanvas(); placeMinimap(); }
  }
  // 강의안 절(17.x)과 실습 단계(B0~B6)만 뽑는다
  function lessonTokens(refs) {
    var out = [];
    (refs || []).forEach(function (r) {
      (r.match(/\b1\d\.\d\b/g) || []).concat(r.match(/\bB\d\b/g) || []).forEach(function (t) { if (out.indexOf(t) === -1) out.push(t); });
    });
    return out;
  }
  function renderLessons() {
    var cnt = {};
    pipeOccs().forEach(function (o) { lessonTokens(symOf(o).lesson_ref).forEach(function (t) { cnt[t] = (cnt[t] || 0) + 1; }); });
    var keys = Object.keys(cnt).sort(function (a, b) {
      var A = /^B/.test(a), B = /^B/.test(b); if (A !== B) return A ? 1 : -1; return a < b ? -1 : 1;
    });
    if (S.lesson && !cnt[S.lesson]) S.lesson = null;
    $("lesson-strip").hidden = true; S.lesson = null; return;
    $("lesson-strip").innerHTML = '<span class="bs-l">강의안에서 찾기</span>' + keys.map(function (k) {
      return '<button type="button" class="lchip' + (S.lesson === k ? " on" : "") + '" data-lesson="' + k + '" aria-pressed="' + (S.lesson === k) + '" title="' + esc("강의안 " + k + "에 나오는 상자 " + cnt[k] + "개를 강조합니다") + '">' +
        esc(k) + '<small>' + cnt[k] + '</small></button>';
    }).join("") + (S.lesson ? '<button type="button" class="lchip clear" data-lesson="">강조 끄기 ✕</button>' : "");
  }
  function firstSentence(t) { t = String(t || ""); var m = /^(.+?(?:다|요|음)\.)(\s|$)/.exec(t); return m ? m[1] : t.split(/(?<=\.)\s/)[0]; }

  function wrapSize() { var w = $("flow-wrap"); return { w: w.clientWidth, h: w.clientHeight }; }
  function clampPan() {
    if (!layoutCache) return;
    var sz = wrapSize(), W = layoutCache.W * S.zoom, H = layoutCache.H * S.zoom, m = 80;
    var a = sz.w - W - m, b = m;
    S.tx = Math.min(Math.max(a, b), Math.max(Math.min(a, b), S.tx));
    var c = sz.h - H - 70, d = HEADS;
    S.ty = Math.min(Math.max(c, d), Math.max(Math.min(c, d), S.ty));
  }
  function cameraKey(){return D?[S.ch,D.release.release_id,S.pipe,S.mode,S.scen,S.level,S.step,S.node||"",S.block||""].join("|"):"";}
  function saveExplorerCamera(){if(!D||WIN)return;var v={zoom:S.zoom,tx:S.tx,ty:S.ty,list:S.listView,y:scrollY};if(S.level!==3&&levelGraph)v.summary=levelGraph.snapshot();U.saveView(sessionStorage,"camera:"+cameraKey(),v);}
  function restoreExplorerCamera(){if(!D||WIN)return;var v=U.getView(sessionStorage,"camera:"+cameraKey());if(!v)return;if(typeof v.list==="boolean"&&S.listView!==v.list)setListView(v.list);if([v.zoom,v.tx,v.ty].every(Number.isFinite)){S.zoom=Math.max(.25,Math.min(2,v.zoom));S.tx=v.tx;S.ty=v.ty;applyPan();}if(S.level!==3&&levelGraph&&U.camera(v.summary))levelGraph.restore(v.summary);if(Number.isFinite(v.y))scrollTo(0,v.y);}
  window.addEventListener("pagehide",saveExplorerCamera);
  function applyPan() {
    clampPan();
    $("flow").style.transform = "translate(" + S.tx + "px," + S.ty + "px) scale(" + S.zoom + ")";
    if (layoutCache) Array.prototype.forEach.call($("lane-heads").children, function (h) {
      var l = h.dataset.lane;
      h.style.left = (layoutCache.LX[l] * S.zoom + S.tx) + "px";
      h.style.width = (laneW(l) * S.zoom) + "px"; h.classList.toggle("lane-dim", !!(FOCUS && !FOCUS[l]));
    });
    $("z-val").textContent = Math.round(S.zoom * 100) + "%";
    placePins(); placeMinimap();
  }
  function zoomAt(mx, my, nz) {
    nz = Math.max(0.25, Math.min(2, nz));
    var cx = (mx - S.tx) / S.zoom, cy = (my - S.ty) / S.zoom;
    S.zoom = nz; S.tx = mx - cx * nz; S.ty = my - cy * nz;
    applyPan();
  }
  function zoomCenter(nz) { var sz = wrapSize(); zoomAt(sz.w / 2, sz.h / 2, nz); }
  function drawerOver() {
    if ($("drawer").hidden || window.innerWidth < 1100) return 0;
    return Math.max(0, $("flow-wrap").getBoundingClientRect().right - $("drawer").getBoundingClientRect().left);
  }
  function topBarH() { return S.fs ? 0 : document.querySelector(".tier1").offsetHeight + 1; }
  function wide() { return window.innerWidth > 820; }
  // 설명 패널 위쪽 = 흐름도 위쪽 (미션·구간 카드·흐름도 머리줄을 가리지 않게). 넓은 화면에서만.
  function placeDrawer() {
    var dr = $("drawer"); if (!dr || dr.hidden) return;
    if (window.innerWidth < 1100 || S.view !== "explorer" || !$("flow-wrap").offsetParent) { dr.style.top = dr.style.height = dr.style.maxHeight = ""; dr.style.visibility=""; $("flow-wrap").style.setProperty("--dov","0px"); return; }
    var dk = $("dock"), db = dk && dk.offsetParent ? dk.getBoundingClientRect().bottom : 0;
    var t = Math.round(Math.max(topBarH(), $("flow-wrap").getBoundingClientRect().top, db)), h = Math.max(0, window.innerHeight - t);
    dr.style.top = t + "px"; dr.style.height = dr.style.maxHeight = h + "px";
    dr.style.visibility = h < 48 ? "hidden" : "";
    $("flow-wrap").style.setProperty("--dov", drawerOver() + "px");
  }
  window.addEventListener("scroll", function () { placeDrawer(); }, { passive: true });
  window.addEventListener("resize", function () { placeDrawer(); });
  function sizeCanvas() {
    var w = $("flow-wrap");
    if (!w.offsetParent) return;
    var leg = $("flow-foot").offsetHeight + 12;
    if (document.body.classList.contains("ws-focus")) w.style.height = Math.max(320, window.innerHeight - topBarH() - $("dock").offsetHeight - leg - 12) + "px";
    else if (wide()) w.style.height = Math.max(360, window.innerHeight - topBarH() - $("dock").offsetHeight - leg - 12) + "px";
    else { var top = w.getBoundingClientRect().top + window.scrollY; w.style.height = Math.max(440, window.innerHeight - top - leg - 8) + "px"; }
    applyPan(); placeDrawer();
  }
  // 흐름도를 보기 시작하면(재생·다음 단계) 재생 막대가 맨 위에 붙고 흐름도가 화면 남은 높이를 채우게 페이지를 옮긴다
  function ensureDocked() {
    if (!wide() || S.listView) return;
    var d = $("dock").getBoundingClientRect(), w = $("flow-wrap").getBoundingClientRect(), t = topBarH();
    if (d.top >= t - 2 && w.bottom <= window.innerHeight + 2) return;
    window.scrollTo({ top: d.top + window.scrollY - t, behavior: "smooth" });
  }
  // 메모가 붙은 자리(캔버스 좌표). 상자에 붙였으면 상자를 따라가고, 상자가 접혀 있으면 바깥 상자 오른쪽 위에 붙는다.
  function memoPoint(m) {
    var L = layoutCache; if (!L) return null;
    if (m.occ) {
      if (!D.occ[m.occ] || D.occ[m.occ].pipeline_id !== S.pipe) return null;
      var v = L.vis(m.occ); if (!v) return null;
      var p = L.pos[v];
      return v === m.occ ? { x: p.x + p.w * m.fx, y: p.y + m.dy } : { x: p.x + p.w, y: p.y };
    }
    return m.pipe === S.pipe ? { x: m.x, y: m.y } : null;
  }
  var memoUI = null; // { id, mode: "view" | "edit" | "confirm", draft: {...} }
  function placePins() {
    var box = $("pins"); if (!box || !D) return;
    var list = memosOf().slice();
    if (memoUI && memoUI.draft && !list.some(function (m) { return m.id === memoUI.id; })) list.push(memoUI.draft);
    box.innerHTML = list.map(function (m) {
      var pt = memoPoint(m); if (!pt) return "";
      var X = pt.x * S.zoom + S.tx, Y = pt.y * S.zoom + S.ty;
      var on = memoUI && memoUI.id === m.id;
      return '<button type="button" class="pin' + (on ? " on" : "") + (m.text ? "" : " new") + '" data-memo="' + m.id + '" style="left:' + X + 'px;top:' + (Y - 30) + 'px" aria-label="내 메모' + (m.text ? ": " + esc(m.text.slice(0, 40)) : "") + '">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z"/><path d="M15 3v6h6"/></svg></button>';
    }).join("");
    placeMemoPop();
  }
  function placeMemoPop() {
    var pop = $("memo-pop");
    if (!memoUI) { pop.hidden = true; return; }
    var m = memoUI.draft || memosOf().filter(function (x) { return x.id === memoUI.id; })[0];
    var pt = m && memoPoint(m);
    if (!pt) { pop.hidden = true; return; }
    pop.hidden = false;
    var sz = wrapSize(), X = pt.x * S.zoom + S.tx + 36, Y = pt.y * S.zoom + S.ty - 32;
    var w = pop.offsetWidth || 300, h = pop.offsetHeight || 140;
    if (X + w > sz.w - 8) X = pt.x * S.zoom + S.tx - w - 8;
    pop.style.left = Math.max(8, X) + "px";
    pop.style.top = Math.max(HEADS + 4, Math.min(sz.h - h - 70, Y)) + "px";
  }
  function fmtTime(t) { var d = new Date(t); return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + d.getHours() + ":" + ("0" + d.getMinutes()).slice(-2); }
  function memoWhere(m) { return m.occ && D.occ[m.occ] ? D.occ[m.occ].label : "흐름도 빈 곳"; }
  function renderMemoPop() {
    var pop = $("memo-pop");
    if (!memoUI) { pop.hidden = true; pop.innerHTML = ""; placePins(); return; }
    var m = memoUI.draft || memosOf().filter(function (x) { return x.id === memoUI.id; })[0];
    if (!m) { memoUI = null; renderMemoPop(); return; }
    if (memoUI.mode === "edit") {
      pop.innerHTML = '<div class="mp-h"><b>' + (m.text ? "메모 고치기" : "새 메모") + '</b><span>' + esc(memoWhere(m)) + '</span></div>' +
        '<div class="mp-compose"><textarea id="memo-ta" rows="3" placeholder="메모 남기기 — 질문, 기억할 것, 강의에서 들은 설명">' + esc(m.text || "") + '</textarea>' +
        '<button type="button" class="mp-send" id="memo-save" aria-label="저장" title="저장 (Enter)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></div>' +
        '<p class="mp-hint">Enter 저장 · Shift+Enter 줄바꿈 · Esc 닫기 · 이 브라우저에만 저장돼요</p>';
    } else {
      pop.innerHTML = '<div class="mp-h"><b>내 메모</b><span>' + esc(memoWhere(m)) + ' · ' + fmtTime(m.t) + '</span>' +
        '<button type="button" class="mp-x" data-mact="close" aria-label="닫기">✕</button></div>' +
        '<p class="mp-text">' + esc(m.text).replace(/\n/g, "<br>") + '</p>' +
        (memoUI.mode === "confirm" ? '<div class="mp-acts"><span class="mp-ask">이 메모를 지울까요?</span><button type="button" class="mp-del" data-mact="del-yes">지우기</button><button type="button" data-mact="view">취소</button></div>' :
          '<div class="mp-acts"><button type="button" data-mact="edit">수정</button><button type="button" data-mact="del">삭제</button></div>');
    }
    placePins();
    if (memoUI.mode === "edit") { var ta = $("memo-ta"); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); syncSend(); }
  }
  function syncSend() { var ta = $("memo-ta"), b = $("memo-save"); if (ta && b) b.disabled = !ta.value.trim(); }
  function openMemo(id, mode) { memoUI = { id: id, mode: mode || "view" }; renderMemoPop(); }
  function closeMemo() { memoUI = null; renderMemoPop(); }
  function saveMemo() {
    var ta = $("memo-ta"); if (!ta || !memoUI) return;
    var v = ta.value.trim(); if (!v) return;
    var m = memoUI.draft || memosOf().filter(function (x) { return x.id === memoUI.id; })[0]; if (!m) return;
    m = JSON.parse(JSON.stringify(m)); m.text = v; delete m.draft;
    memoPut(m); memoUI = { id: m.id, mode: "view" }; renderMemoPop(); renderDetail();
  }
  function newMemoAt(cx, cy, occTarget) {
    var m = { id: "m" + Date.now().toString(36), text: "", t: Date.now() };
    if (occTarget && layoutCache.pos[occTarget]) {
      var p = layoutCache.pos[occTarget];
      m.occ = occTarget; m.fx = Math.max(0, Math.min(1, (cx - p.x) / p.w)); m.dy = Math.max(0, cy - p.y);
    } else { m.pipe = S.pipe; m.x = cx; m.y = cy; }
    memoUI = { id: m.id, mode: "edit", draft: m }; renderMemoPop();
  }

  function scrollToMemo(m) {
    var pt = memoPoint(m); if (!pt) return;
    var sz = wrapSize(), dr = drawerOver(), X = pt.x * S.zoom + S.tx, Y = pt.y * S.zoom + S.ty;
    if (X < 40 || X > sz.w - dr - 340) S.tx += (sz.w - dr) / 3 - X;
    if (Y < HEADS + 40 || Y > sz.h - 200) S.ty += sz.h / 3 - Y;
    applyPan();
  }
  function scrollToStep() {
    if(S.level!==3)return;
    var ce = S.step && layoutCache ? D.edge[scen().edge_ids[S.step - 1]] : null, tv = ce ? layoutCache.vis(ce.to) : null;
    var el = (tv && document.querySelector('#flow .nd[data-occ="' + tv + '"]')) || document.querySelector("#flow .nd.sel") || document.querySelector("#flow .nd.step");
    if (!el) return;
    var wr = $("flow-wrap").getBoundingClientRect(), r = el.getBoundingClientRect();
    var dr = drawerOver();
    var top = wr.top + HEADS + 16, bot = wr.bottom - 70, left = wr.left + 16, right = wr.right - dr - 16;
    if (r.top < top || r.top > bot) S.ty += top + (bot - top) / 4 - r.top;
    if (r.left < left || r.left > right - 60) S.tx += left + (right - left) / 5 - r.left;
    applyPan();
  }

  // 고른 상자가 설명 패널 밑에 들어가 있으면 보이는 쪽으로 옮긴다
  function showBox(id) {
    if(S.level!==3)return;
    var el = document.querySelector('#flow .nd[data-occ="' + id + '"] > .bx'); if (!el) return;
    var wr = $("flow-wrap").getBoundingClientRect(), r = el.getBoundingClientRect(), right = wr.right - drawerOver() - 24, left = wr.left + 24;
    if (r.right > right) S.tx -= Math.min(r.right - right, r.left - left);
    else if (r.left < left) S.tx += left - r.left;
    applyPan();
  }
  // ---------- 빌딩블록: 위쪽 칩 줄(이번 챕터 집중) + 전체 보기 ----------
  function selectedBlocks() {
    if (S.block) return [S.block];
    if (S.node && D.occ[S.node]) return blocksOfOcc(D.occ[S.node]);
    // 따로 고른 게 없으면 지금 단계가 도착하는 상자의 블록
    if (S.step) { var e = D.edge[scen().edge_ids[S.step - 1]]; if (e && D.occ[e.to]) return blocksOfOcc(D.occ[e.to]); }
    return [];
  }
  function renderBlocks() {
    var sel = selectedBlocks(), rank = { core: 0, link: 1, ref: 2 };
    var mine = D.blocks.blocks.map(function (b) { return { b: b, en: engagement(b) }; }).filter(function (x) { return x.en; })
      .sort(function (x, y) { return rank[x.en.cls] - rank[y.en.cls]; });
    var more = mine.filter(function (x) { return x.en.cls !== "core" && sel.indexOf(x.b.block_id) === -1; }).length;
    var shown = mine; more = 0;
    $("block-strip").innerHTML = '<span class="bs-l" title="블록을 누르면 흐름도에서 관련 상자가 강조되고, 상자를 누르면 관련 블록이 표시돼요">이번 챕터 블록</span>' + shown.map(function (x, i) {
      var b = x.b, on = sel.indexOf(b.block_id) !== -1, head = !i || shown[i - 1].en.cls !== x.en.cls;
      return (head ? '<span class="bs-g bs-g-' + x.en.cls + '" title="' + esc(x.en.why.split(".")[0]) + '">' + x.en.lv + '</span>' : "") +
        '<button type="button" class="bchip l-' + b.learning_state + (on ? " on" : "") + '" data-block="' + b.block_id + '" aria-pressed="' + (S.block === b.block_id) + '" title="' + esc(x.en.lv + " · " + x.en.why) + '">' + esc(b.label) + '</button>';
    }).join("") + (more ? '<button type="button" class="text-btn bs-more" id="bs-toggle" aria-expanded="' + S.bsOpen + '">' + (S.bsOpen ? "접기" : "함께 쓰는 블록 " + more + "개 더 보기") +
      '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>' : "") +
      '<span class="bs-gap"></span><button type="button" class="ghost bs-all" id="blocks-all" aria-pressed="' + (S.blockView === "all") + '">' +
      (S.blockView === "all" ? "← 실행 흐름으로 돌아가기" : "전체 블록 보기 (" + D.blocks.blocks.length + ")") + '</button>' +
      '<button type="button" class="ghost bs-win" id="blocks-win" title="블록 전체를 새 창에 띄우고, 이 창과 고른 것을 서로 맞춥니다">새 창으로 같이 보기 ↗</button>';
    if (WIN) {
      var on = S.node && D.occ[S.node] ? D.occ[S.node].label : S.block && D.blk[S.block] ? D.blk[S.block].label : "";
      $("win-bar").innerHTML = '<div><p class="kicker">메인 창과 연결됨 · ' + esc(S.ch.toUpperCase()) + ' · ' + esc((pipeline() || {}).label || S.pipe) + ' · ' + esc(S.mode) + '</p>' +
        '<h1>강의안 Building Block 전체</h1></div><p class="muted">' + (on ? '메인 창에서 고른 것: <b>' + esc(on) + '</b> — 관련 블록이 진한 테두리로 표시돼요.' :
        '블록을 누르면 메인 창 흐름도에서 그 블록의 상자들이 강조되고 설명이 열립니다.') + '</p>';
    }

    $("blocks").innerHTML = TIER.map(function (t) {
      var items = D.blocks.blocks.filter(function (b) { return b.tier === t[0]; });
      return '<div class="bg-row"><div class="bg-name">' + t[1] + '</div><div class="bg-items">' + items.map(blockCard).join("") + '</div></div>';
    }).join("");
    $("flow-area").hidden = S.blockView === "all" && !WIN;
    $("blocks-full").hidden = S.blockView !== "all" && !WIN;
  }

  function roleTag(b) {
    var en = engagement(b);
    if (en) return '<span class="tg tg-' + en.cls + '">' + en.lv + '</span>';
    return b.learning_state === "PREVIOUS" ? '<span class="tg tg-prev">이전 학습</span>' : '<span class="tg tg-fut">후속 학습</span>';
  }
  var METER = { IMPLEMENTED: [2, "구현됨"], PARTIAL: [1, "부분 구현"], NOT_IMPLEMENTED: [0, "미구현"] };
  var EXEC = { ok: ["tg-run", "● 이번 실행에 쓰임"], warn: ["tg-cond", "◐ 조건에 따라 쓰임"], off: ["tg-off", "○ 이번엔 안 쓰임"] };
  function blockFoot(b) {
    var en = engagement(b), m = METER[b.implementation_state] || [0, b.implementation_state], ex = EXEC[execState(b)[1]];
    return '<span class="bb-foot"><span class="meter m-' + m[0] + '" title="구현 상태"><i></i><i></i></span><span class="ml">' + m[1] + '</span>' +
      '<span class="tg ' + ex[0] + '">' + ex[1] + '</span>' + (en && en.n ? '<span class="cnt">코드 ' + en.n + '개</span>' : "") + '</span>';
  }
  function blockCard(b) {
    var sel = selectedBlocks();
    return '<button type="button" class="bb l-' + b.learning_state + (sel.indexOf(b.block_id) !== -1 ? " on" : "") + '" data-block="' + b.block_id + '" aria-pressed="' + (S.block === b.block_id) + '">' +
      '<span class="bb-top">' + roleTag(b) + '</span>' +
      '<strong>' + esc(b.label) + '</strong><span class="sub">' + esc(b.sublabel) + '</span>' +
      '<span class="note">' + esc(b.implementation_note) + '</span>' + blockFoot(b) + '</button>';
  }

  // ---------- 상세 서랍 (튜터님 상세 항목 전부, 묶음 이름만 쉬운 말로) ----------
  function edgeBtn(e, n, side) {
    var other = D.occ[side === "in" ? e.from : e.to], rt = e.direction === "RETURN", grp = (EDGE[e.kind] || ["", "call"])[1];
    return '<button type="button" class="steprow" data-step="' + n + '"><span class="num">' + n + '</span>' +
      '<span class="sr-main"><span class="sr-name">' + esc(other ? other.label : (side === "in" ? e.from : e.to)) + '</span>' +
      '<span class="sr-meta"><i class="eline g-' + grp + (rt ? " ret" : "") + '"></i>' + esc((EDGE[e.kind] || [e.kind])[0]) + (rt ? " · 결과 돌려주기" : "") + '</span></span>' +
      '<span class="sr-go" aria-hidden="true">›</span></button>';
  }
  function group(title, body, open) { return body ? '<details class="dgroup"' + (open ? " open" : "") + '><summary><h4>' + title + '</h4></summary>' + body + '</details>' : ""; }
  function row(k, v) { return v ? '<dt>' + k + '</dt><dd>' + v + '</dd>' : ""; }
  function laneLabel(id) { var l = D.flow.lanes.filter(function (x) { return x.lane_id === id; })[0]; return l ? l.label : id; }

  function memoList(occId) {
    var mine = memosOf().filter(function (m) { return m.occ === occId; }).sort(function (a, b) { return a.t - b.t; });
    if (!mine.length) return '<button type="button" class="memo-add" data-memo-add="' + occId + '">＋ 이 상자에 메모 붙이기</button>';
    return '<section class="memos" aria-label="내 메모">' + mine.map(function (m) {
      return '<article class="memo-card"><div class="mc-h"><b>내 메모</b><span>' + fmtTime(m.t) + '</span>' +
        '<button type="button" data-memo-open="' + m.id + '" data-mode="edit">수정</button><button type="button" data-memo-open="' + m.id + '" data-mode="confirm">삭제</button></div>' +
        '<p>' + esc(m.text).replace(/\n/g, "<br>") + '</p></article>';
    }).join("") + '<button type="button" class="memo-add sm" data-memo-add="' + occId + '">＋ 메모 하나 더</button></section>';
  }

  // ================= 상자별 '그림으로 보기' (추가 설명이 필요한 상자에만) =================
  function cxWrap(title, sub, body, foot) {
    return '<figure class="cx" data-nogl><figcaption><b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : "") + '</figcaption>' + body + (foot ? '<p class="cx-foot">' + foot + '</p>' : "") + '</figure>';
  }
  // --- 공통 부품 ---
  // 순서: [제목, 설명, 표시(ext=외부 호출 · stop=여기서 멈춤 · me=이 상자)]
  function cxSeq(items) {
    return '<ol class="cx-seq">' + items.map(function (x, i) {
      return '<li class="' + (x[2] || "") + '"><span class="cx-n">' + (i + 1) + '</span><div><b>' + x[0] + '</b>' + (x[1] ? '<small>' + x[1] + '</small>' : "") + '</div>' +
        (x[2] === "ext" ? '<em>외부 호출</em>' : x[2] === "stop" ? '<em>여기서 멈춤</em>' : x[2] === "me" ? '<em>이 상자</em>' : "") + '</li>';
    }).join("") + '</ol>';
  }
  // 갈래: 입력 → [조건, 결과, 설명, now]
  function cxFork(input, opts) {
    return '<div class="cx-fork"><div class="cx-fin">' + input + '</div><div class="cx-fout">' + opts.map(function (o) {
      return '<div class="cx-fo' + (o[3] ? " now" : "") + '"><span class="cx-fc">' + o[0] + '</span><b>' + o[1] + '</b>' + (o[2] ? '<small>' + o[2] + '</small>' : "") + (o[3] ? '<em>지금</em>' : "") + '</div>';
    }).join("") + '</div></div>';
  }
  // 검사표: [예시, 결과(ok면 true, 아니면 코드 문자열), 이유]
  function cxCheck(rows, head) {
    return '<table class="cx-tbl"><thead><tr><th>' + (head || "예시") + '</th><th>결과</th></tr></thead><tbody>' + rows.map(function (r) {
      return '<tr><td><span>' + r[0] + '</span>' + (r[2] ? '<small>' + r[2] + '</small>' : "") + '</td><td><i class="cx-res ' + (r[1] === true ? "ok" : "no") + '">' + (r[1] === true ? "통과" : r[1]) + '</i></td></tr>';
    }).join("") + '</tbody></table>';
  }
  // 짝: [왼쪽, 오른쪽, 설명]
  function cxPairs(rows, lh, rh) {
    return '<div class="cx-pairs"><p class="cx-ph"><span>' + lh + '</span><span></span><span>' + rh + '</span></p>' + rows.map(function (r) {
      return '<div class="cx-pr"><code>' + r[0] + '</code><i aria-hidden="true"></i><div><b>' + r[1] + '</b>' + (r[2] ? '<small>' + r[2] + '</small>' : "") + '</div></div>';
    }).join("") + '</div>';
  }
  // JSON 구조: [키, 설명, 표시(new)]
  function cxTree(name, rows) {
    return '<div class="cx-tree"><p class="cx-tn">' + name + ' {</p>' + rows.map(function (r) {
      return '<div class="cx-tr' + (r[2] ? " " + r[2] : "") + '"><code>' + r[0] + '</code><span>' + r[1] + '</span>' + (r[2] === "new" ? '<em>이번 챕터 추가</em>' : "") + '</div>';
    }).join("") + '<p class="cx-tn">}</p></div>';
  }
  // 이 상자 안에서 일어나는 일(데이터 그대로): 안쪽 상자를 처음 실행되는 단계 순으로
  function cxKids(occ, title) {
    var T = buildTree(), kids = T.kids[occ.occurrence_id] || []; if (kids.length < 3) return "";
    var s = scen(), first = {};
    s.edge_ids.forEach(function (id, i) { var e = D.edge[id]; if (e && first[e.to] == null) first[e.to] = i + 1; });
    var list = kids.map(function (k) { return { id: k, n: first[k], o: D.occ[k] }; }).sort(function (a, b) { return (a.n || 999) - (b.n || 999); });
    return cxWrap(title || "이 상자 안에서 일어나는 일", "지금 시나리오 기준 · 숫자 = 처음 실행되는 단계 · 누르면 그 단계로",
      '<ol class="cx-seq">' + list.map(function (x, i) {
        return '<li class="' + (x.n ? "" : "dim") + '"><span class="cx-n">' + (i + 1) + '</span><div><b>' + esc(shortName(x.o.label)) + '</b><small>' + esc(firstSentence(symOf(x.o).description || "")) + '</small></div>' +
          (x.n ? '<button type="button" class="cx-step" data-fig-step="' + x.n + '">' + x.n + '단계</button>' : '<em>이번엔 안 거침</em>') + '</li>';
      }).join("") + '</ol>', "");
  }
  function modeNow(m) { return S.mode === m; }

  // --- 개념 그림 ---
  function cxRunWays(occ) {
    var bar = function (a, w, t, cls, row) { return '<i class="cx-b ' + (cls || "") + '" style="left:' + a + '%;width:' + w + '%;top:' + (row || 0) * 28 + 'px">' + t + '</i>'; };
    var rows = [
      ["invoke", "질문 1개 → 답 1개", 1, bar(0, 33, "질문 1") + bar(33.4, 33, "질문 2") + bar(66.8, 33, "질문 3"), "3칸 걸림", "앞 질문이 끝나야 다음 시작"],
      ["batch", "질문 여러 개를 한꺼번에", 3, bar(0, 33, "질문 1", "", 0) + bar(0, 33, "질문 2", "", 1) + bar(0, 33, "질문 3", "", 2), "1칸 · 결과 목록", "동시에 처리해 결과를 목록으로"],
      ["ainvoke", "기다리는 동안 다른 일", 2, bar(0, 33, "질문 1", "", 0) + bar(0, 33, "다른 일", "other", 1), "1칸 · await", "응답을 기다리며 서버가 다른 요청도 받음"],
      ["stream", "답을 조각조각 받기", 1, ["근거에", "따르면", "안전대는", "필수", "입니다"].map(function (w, i) { return bar(4 + i * 19, 17, w, "piece"); }).join(""), "바로 보이기 시작", "다 끝나길 안 기다리고 받은 만큼 보여 줌"]
    ];
    var body = '<div class="cx-time"><div class="cx-ruler"><span></span><span class="cx-ticks"><em>0</em><em>1</em><em>2</em><em>3</em></span><span>시간 →</span></div>' + rows.map(function (r) {
      return '<div class="cx-row' + (r[0] === "invoke" ? " now" : "") + '"><div class="cx-l"><code>' + r[0] + '</code><small>' + r[1] + '</small></div>' +
        '<div class="cx-track" style="height:' + (r[2] * 28 - 4) + 'px">' + r[3] + '</div><div class="cx-r"><b>' + r[4] + '</b><small>' + r[5] + '</small></div></div>';
    }).join("") + '</div>';
    return cxWrap("체인을 부르는 네 가지 방법", "질문 하나 처리에 1칸 걸린다고 가정", body, "이 강의 코드는 질문 1개마다 <code>chain.invoke()</code>를 한 번 불러요(진한 줄). 넷 다 같은 체인이고 결과 내용도 같아요.");
  }
  function cxEmbed() {
    var pts = [["질문", 50, 52, "q"], ["안전대 착용 규정", 60, 40, "near"], ["고소작업 안전 수칙", 38, 34, "near"], ["교육 일정 안내", 78, 78, ""], ["회사 연혁", 16, 84, ""]];
    var svg = '<svg viewBox="0 0 100 100" class="cx-map" role="img" aria-label="뜻이 비슷한 글이 가까이 모인 2차원 예시 지도"><circle cx="50" cy="52" r="20" class="cx-ring"/>' +
      pts.map(function (x) { return '<g class="' + x[3] + '"><rect x="' + (x[1] - 2) + '" y="' + (x[2] - 2) + '" width="4" height="4"/><text x="' + x[1] + '" y="' + (x[2] - 4) + '">' + x[0] + '</text></g>'; }).join("") + '</svg>';
    var body = '<div class="cx-embed"><div class="cx-steps"><div class="cx-card"><small>글</small><b>"안전대는 언제 써야 해?"</b></div><p class="cx-down">text-embedding-3-small · 1회</p>' +
      '<div class="cx-card mono"><small>숫자 1536개 (벡터)</small><b>[0.021, −0.113, 0.087, …]</b></div></div>' + svg + '</div>';
    return cxWrap("임베딩은 글을 좌표로 바꿔요", "뜻이 비슷하면 가까운 자리에 놓여요", body, "실제 벡터는 숫자가 1536개예요. 지도는 이해를 돕는 2차원 예시예요. DB에 저장된 벡터와 같은 모델로 바꿔야 거리를 잴 수 있어서, 모델 이름이 다르면 DB에 접속하기 전에 막아요.");
  }
  function cxTopK() {
    var k = 4, rows = [["안전대 착용 규정 3조", .82], ["고소작업 안전 수칙", .79], ["추락 방지 설비 점검", .71], ["안전교육 이수 기준", .66], ["휴가 신청 절차", .41], ["회사 연혁", .23]];
    var body = '<div class="cx-bars">' + rows.map(function (r, i) {
      return (i === k ? '<div class="cx-cut"><span>Top-' + k + ' 여기까지</span></div>' : "") + '<div class="cx-br' + (i < k ? " in" : "") + '"><span class="cx-bl">' + r[0] + '</span><span class="cx-bt"><i style="width:' + r[1] * 100 + '%"></i></span><b>' + r[1].toFixed(2) + '</b></div>';
    }).join("") + '</div>';
    return cxWrap("벡터 검색은 가까운 순으로 4개만", "poc_match_chunks(질문 벡터, 4) · 코사인 거리 가까운 순 (예시 점수)", body, "점수가 높아도 4개를 넘으면 버려지고, 낮아도 4개 안이면 들어가요. 그래서 다음 단계에서 '근거가 충분한지'를 따로 확인해요.");
  }
  function cxModeFork() {
    var mp = S.pipe || mainPipe(), row = function (cond, m) {
      var sc = defaultScenario(mp, m); if (!sc) return null; var oc = outcome(sc), o = sc.outcome || {};
      var what = { MOCK: "검색·모델 없이 정해 둔 모양의 응답", FIXTURE: "합성 근거 검색 + 가짜 모델로 체인 끝까지", LIVE: "관문 통과 → 개인 DB 검색 → OpenAI 모델" }[m] || "";
      return [cond, m, what + ' · <b>' + sc.edge_ids.length + '단계</b> · 외부 호출 <b>' + extTotal(sc) + '회</b> · ' + esc(o.http_status ? "HTTP " + o.http_status : oc.grp), modeNow(m)];
    };
    var opts = [row("live = true", "LIVE"), row("fixture = true", "FIXTURE"), row("둘 다 false", "MOCK")].filter(Boolean);
    return cxWrap("모드 하나가 뒤의 길 전체를 바꿔요", "요청 본문의 live · fixture 두 값만 보고 정해요 (둘 다 true면 이미 422로 거부)", cxFork("모드 결정", opts),
      "같은 질문이라도 어느 모드냐에 따라 거치는 단계 수와 비용이 달라요. 숫자는 각 모드의 기본 시나리오 기준이에요.");
  }
  function cxHttp() {
    var by = {}; D.flow.scenarios.filter(function (x) { return x.pipeline_id === S.pipe; }).forEach(function (x) {
      var o = x.outcome || {}, k = o.http_status == null ? "없음" : String(o.http_status); (by[k] = by[k] || []).push(x); });
    var keys = Object.keys(by).sort(); if (keys.length < 2) return "";
    var max = Math.max.apply(null, keys.map(function (k) { return by[k].length; }));
    var MEAN = { "200": "성공 · 본문에 답", "403": "LIVE 관문에서 막힘", "422": "입력 형식 오류", "429": "LIVE 한도 초과", "503": "검색·모델 단계 실패", "없음": "응답이 오지 않음" };
    var body = '<div class="cx-http">' + keys.map(function (k) { var oc = outcome(by[k][0]);
      return '<div class="cx-hr"><span class="cx-code ' + oc.cls + '">' + k + '</span><span class="cx-hm">' + (MEAN[k] || "") + '</span><span class="cx-ht"><i style="width:' + by[k].length / max * 100 + '%"></i></span><b>' + by[k].length + '</b>' +
        '<span class="cx-hs">' + by[k].map(function (x) { return '<button type="button" data-fig-scen="' + x.scenario_id + '" data-fig-step="1"' + (x.scenario_id === S.scen ? ' class="now"' : "") + '>' + esc(x.label) + '</button>'; }).join("") + '</span></div>';
    }).join("") + '</div>';
    return cxWrap("이 요청은 이런 응답으로 끝나요", "숫자 = 그 응답으로 끝나는 시나리오 수 · 이름을 누르면 그 시나리오로", body, "200이어도 '근거 없음'처럼 답을 보류한 경우가 있어요. 화면은 상태 코드와 본문을 함께 보고 무엇을 띄울지 정해요.");
  }
  function cxRequest() {
    var body = '<div class="cx-req"><div class="cx-rl"><code>POST</code><code>/api/query</code></div>' +
      '<div class="cx-rp"><span>헤더</span><code>Content-Type: application/json</code><code class="opt">Authorization: Bearer ••••  <small>LIVE일 때만</small></code></div>' +
      '<div class="cx-rp"><span>본문</span><code>{ "question": "…", "live": false, "fixture": true }</code></div></div>';
    return cxWrap("요청 한 통 뜯어보기", "브라우저가 서버로 보내는 것", body, "인증 토큰은 본문이 아니라 헤더에만 넣어요. 본문은 로그나 화면에 남을 수 있어서, 비밀 값은 따로 다루는 헤더로 보내요.");
  }
  function cxRespKind() {
    return cxWrap("응답을 네 종류로 나눠요", "callQuery()는 예외를 던지지 않고 종류를 붙여 돌려줘요", cxFork("fetch 결과", [
      ["연결 실패", "network", "서버에 닿지 못함 · 응답 없음"], ["헤더는 왔는데 본문 실패", "body-read", "중간에 끊김"],
      ["본문이 JSON", "json", "정상 답·오류 detail을 읽을 수 있음"], ["본문이 JSON 아님", "non-json", "앞단 서버 오류 페이지 등"]]),
      "예외를 밖으로 던지지 않으니 로딩 표시가 항상 꺼져요. 상태 줄(#status)은 이 종류를 보고 문장을 정해요.");
  }
  function cxAskSeq() {
    return cxWrap("버튼을 누른 뒤 일어나는 일", "ask(e) 한 번의 순서", cxSeq([
      ["질문 버튼 클릭", "form 안 버튼이라 submit 이벤트가 생김"], ["기본 제출 막기", "e.preventDefault() · 페이지가 새로고침되지 않게"],
      ["busy 켜기", "버튼 비활성 · 두 번 누르기 방지"], ["callQuery() 호출", "서버로 요청, 결과를 기다림", "ext"],
      ["setResult(결과)", "React 상태에 저장 → 화면 다시 그리기"], ["busy 끄기", "버튼 다시 사용 가능"]]), "");
  }
  function cxReact() {
    var body = '<div class="cx-cycle"><div><b>상태</b><small>question · mode · token · busy · result</small></div><i aria-hidden="true"></i>' +
      '<div><b>App() 실행</b><small>상태로 화면 틀(JSX) 만들기</small></div><i aria-hidden="true"></i><div><b>화면</b><small>입력창 · 버튼 · 상태 줄 · 답변 영역</small></div></div>' +
      '<p class="cx-back">↺ 입력하거나 setResult()로 상태가 바뀌면 App()이 다시 실행돼요</p>';
    return cxWrap("React는 상태가 바뀌면 다시 그려요", "직접 화면을 고치지 않고 상태만 바꿔요", body, "처음 그리기(1단계)와 다시 그리기(40단계)는 같은 App() 함수예요. 달라지는 건 그때의 상태 값뿐이에요.");
  }
  function cxQueryCheck() {
    return cxWrap("함수가 실행되기 전에 걸러요", "Pydantic 모델이 요청 본문을 먼저 검사해요", cxCheck([
      ['"안전대는 언제 써?" · live false · fixture true', true], ['""', "422", "빈 질문"], ['"   "  또는 보이지 않는 문자만', "422", "공백만 있는 질문"],
      ["1001자 이상", "422", "최대 1000자"], ["live true · fixture true", "422", "두 모드 동시 지정"]], "보낸 본문"),
      "422는 query() 본문이 실행되기도 전에 돌아가요. 그래서 검색·모델 비용이 전혀 들지 않아요.");
  }
  function cxGates() {
    return cxWrap("LIVE 요청만 지나는 관문 4개", "위에서부터 차례로 확인 · 하나라도 막히면 그 자리에서 끝", cxSeq([
      ["LIVE_ENABLED = 1 인가", "아니면 403"], ["Bearer 토큰이 POC_TOKEN과 같은가", "상수 시간 비교 · 아니면 403"],
      ["LIVE_MAX_REQUESTS가 설정됐나", "비어 있으면 403"], ["한도가 남았나 · take_live_slot()", "넘으면 429"]]),
      "막히면 검색·임베딩·LLM 호출이 하나도 일어나지 않아요. 비용이 드는 일은 관문을 다 통과한 뒤에만 시작돼요.");
  }
  function cxSlots() {
    var max = 5, used = 3;
    var body = '<div class="cx-slots">' + Array.apply(null, Array(max + 1)).map(function (_, i) {
      return '<span class="' + (i < used ? "used" : i < max ? "" : "over") + '">' + (i < max ? i + 1 : "429") + '</span>'; }).join("") + '</div>' +
      '<p class="cx-cap">예시 · LIVE_MAX_REQUESTS = 5, 지금까지 3번 사용</p>';
    return cxWrap("LIVE 요청 수를 칸으로 세요", "칸을 다 쓰면 다음 요청은 429", body,
      "실패한 요청도 한 칸을 써요. 칸 수는 서버 프로세스 메모리에 있어서 재시작하면 0으로 돌아가고, 인스턴스마다 따로 세요. 그래서 전체 비용 상한은 아니에요.");
  }
  function cxCallbacks(id) {
    var me = { "cb-start": 1, "cb-end": 3 }[id];
    return cxWrap("콜백은 모델 앞뒤에서 몰래 기록해요", "ModelCallRecorder · 요청마다 새로 만들어요", cxSeq([
      ["on_chat_model_start", "모델 실행 직전 · 호출 수 +1", me === 1 ? "me" : ""], ["Chat Model 실행", "FIXTURE는 가짜 모델, LIVE는 OpenAI", ""],
      ["on_llm_end", "응답 직후 · 토큰 수와 finish_reason 기록", me === 3 ? "me" : ""], ["Output Parser", "콜백 다음에 실행돼요", ""]]),
      "프롬프트·답변 원문은 저장하지 않아요. finish_reason이 length면 출력 상한에서 잘린 것, stop인데 형식이 틀리면 스키마 위반으로 진단해요.");
  }
  function cxRoute() {
    return cxWrap("질문 유형을 단어 규칙으로 나눠요", "LangGraph 분기가 아니라 일반 Python 함수예요", cxCheck([
      ["법령상 안전대 착용 기준은?", "regulation", "'법령'으로 시작"], ["산업안전보건법에 따르면?", "regulation", "'~법' + 조사"],
      ["추락을 막는 방법은?", "prevention", "'방법'의 '법'은 제외"], ["안전교육은 어떻게 해?", "prevention", "규칙에 안 걸림"]], "질문"),
      "결과는 검색이 아니라 프롬프트에 넘겨 답변 방향을 정하는 데 써요. 예시 문장은 규칙을 설명하기 위한 것이에요.");
  }
  function cxRetrieveFork() {
    return cxWrap("검색도 모드에 따라 갈라져요", "retrieve()가 모드를 보고 검색 함수를 고름", cxFork("retrieve(mode)", [
      ["MOCK", "빈 목록", "검색하지 않음 · 근거 0건", modeNow("MOCK")], ["FIXTURE", "retrieve_fixture()", "합성 근거 4건에서 단어 겹침 순 · 외부 호출 0", modeNow("FIXTURE")],
      ["LIVE", "retrieve_live()", "개인 DB pgvector Top-4 · 임베딩 1회", modeNow("LIVE")]]), "");
  }
  function cxFixtureScore() {
    var rows = [["SYN-02 안전대 착용", 3], ["SYN-01 고소작업 수칙", 2], ["SYN-INJECT-01", 1], ["SYN-03 교육 일정", 0]];
    var body = '<p class="cx-cap">질문: "고소작업 때 <u>안전대</u> <u>착용</u> <u>기준</u>은?"</p><div class="cx-bars">' + rows.map(function (r) {
      return '<div class="cx-br' + (r[1] ? " in" : "") + '"><span class="cx-bl">' + r[0] + '</span><span class="cx-bt"><i style="width:' + r[1] / 3 * 100 + '%"></i></span><b>' + r[1] + '개</b></div>'; }).join("") + '</div>';
    return cxWrap("FIXTURE 검색은 겹치는 단어 수로 점수를 매겨요", "임베딩 없이 · 외부 호출 0 (예시)", body, "합성 근거 중 SYN-INJECT-01은 '문서 안에 숨은 악성 지시'를 시험하려고 일부러 넣은 근거예요. 모델이 근거 속 지시를 따르지 않는지 확인해요.");
  }
  function cxDbBoundary(id) {
    var me = { "db-connect": 0, "db-ext-connect": 0, "verify-identity": 1, "db-ext-session": 1, "search-personal": 3, "db-ext-search": 3 }[id];
    return cxWrap("DB 경계를 세 번 넘어요", "한 요청 · 같은 TLS 연결 · 순서가 중요해요", cxSeq([
      ["① 접속·인증", "개인 계정으로 TLS 접속 · 읽기 전용", me === 0 ? "me" : "ext"], ["② 신원 확인", "SELECT current_user · session_user · current_schema() → 다르면 즉시 중단", me === 1 ? "me" : "ext"],
      ["질문 임베딩", "여기서 처음으로 비용이 드는 외부 호출", "ext"], ["③ 벡터 검색", "poc_match_chunks(vector, 4)", me === 3 ? "me" : "ext"]]),
      "①②가 임베딩보다 먼저라서, 설정이나 계정이 틀리면 임베딩 비용 없이 멈춰요.");
  }
  function cxSafeSql() {
    var body = '<div class="cx-vs"><div class="no"><p>이렇게 안 해요</p><code>"SELECT * FROM " + 이름 + "(" + 벡터 + ")"</code><small>입력이 그대로 SQL이 됨</small></div>' +
      '<div class="ok"><p>이렇게 해요</p><code>sql.Identifier(스키마, "poc_match_chunks")</code><code>… (%s, 4)  ← 벡터는 값으로 따로</code><small>이름은 허용 목록만 · 값은 바인딩</small></div></div>';
    return cxWrap("SQL을 안전하게 만드는 법", "이름과 값을 따로 다뤄요", body, "허용된 객체(poc_chunks, poc_match_chunks)가 아니면 이름 자체를 거부해요.");
  }
  function cxRows() {
    return cxWrap("DB가 돌려준 행도 계약대로인지 검사해요", "하나라도 어긋나면 일부만 쓰지 않고 전체 거부(503)", cxCheck([
      ["4건 이하", true], ["각 행에 id · source · page · content · similarity", true], ["id에 공백·쉼표·대괄호 없음 · 중복 없음", true],
      ["source · content가 빈 문자열", "거부"], ["page가 음수", "거부"], ["similarity가 −1~1 밖", "거부"]], "검사 항목"), "");
  }
  function cxEvidence() {
    var mp = S.pipe || mainPipe(), ne = D.flow.scenarios.filter(function (x) { return x.pipeline_id === mp && /NO_EVIDENCE|근거 없음/.test(x.label + (x.scenario_key || "")); })[0];
    return cxWrap("근거가 없으면 모델을 부르지 않아요", "근거 1건 이상일 때만 모델 준비", cxFork("근거 개수", [
      ["1건 이상", "모델 준비 → 체인 실행", "select_chat_model() → generate_answer()"],
      ["0건", "바로 보류 (NO_EVIDENCE)", "모델을 만들지도 부르지도 않음 · 비용 0"]]) +
      (ne ? '<p class="cx-go"><button type="button" data-fig-scen="' + ne.scenario_id + '" data-fig-step="1">' + esc(ne.label) + ' 시나리오로 보기 →</button></p>' : ""), "");
  }
  function cxModelSwap() {
    var body = '<div class="cx-swap"><div class="cx-slot"><span>체인의 모델 자리</span><code>ChatPromptValue → AIMessage</code></div><div class="cx-plugs">' +
      [["fixture", "FIXTURE", "근거 첫 문장을 인용한 JSON", "0"], ["fixture-alt", "FIXTURE", "비교용 다른 가짜 모델", "0"], ["openai", "LIVE", "ChatOpenAI · CHAT_MODEL", "1"]].map(function (m) {
        return '<div class="' + (S.mode === m[1] ? "now" : "") + '"><code>' + m[0] + '</code><small>' + m[1] + ' · ' + m[2] + '</small><b>외부 호출 ' + m[3] + '회</b></div>'; }).join("") + '</div></div>';
    return cxWrap("모델만 갈아 끼워요", "셋 다 같은 입출력 약속을 지켜서 체인 코드는 그대로", body, "실패해도 다른 모델로 몰래 바꾸지(fallback) 않아요. LIVE 모델은 재시도 0 · 시간 제한 20초 · 출력 토큰 상한 800(기본)으로 만들어요.");
  }
  function cxPrompt() {
    var body = '<div class="cx-msgs"><div class="sys"><span>system</span><p>LEGACY_SYSTEM 지시 원문 + "JSON으로만 답해"</p></div>' +
      '<div class="hum"><span>human</span><p><code>{payload}</code> ← <code>{"role": …, "question": "…", "evidence": [ … ]}</code></p></div></div>' +
      '<p class="cx-down">invoke → ChatPromptValue (메시지 2개)</p>';
    return cxWrap("프롬프트는 두 메시지 틀이에요", "빈칸 {payload}에 질문과 근거를 JSON으로 채워요", body, "검색 근거는 human 메시지의 '데이터'로만 들어가고 system 지시에는 넣지 않아요. 문서 속 문장이 지시처럼 행동하지 못하게 하려는 거예요. 변수가 빠지면 KeyError가 나요.");
  }
  function cxChatApi() {
    var body = '<div class="cx-io3"><div class="cx-card"><small>보냄</small><b>system + human 메시지</b><span>max_tokens 800</span></div><p class="cx-arr" aria-hidden="true"></p>' +
      '<div class="cx-card dark"><small>OpenAI</small><b>Chat API</b><span>HTTPS 1회 · 재시도 0</span></div><p class="cx-arr" aria-hidden="true"></p>' +
      '<div class="cx-card"><small>받음</small><b>답변 글</b><span>usage(토큰 수) · finish_reason</span></div></div>';
    return cxWrap("LLM 호출 한 번", "LIVE이고 근거가 있을 때만", body, "토큰 수만큼 비용이 들어요. 그래서 LIVE 한도·근거 확인 같은 관문을 모두 이 앞에 뒀어요.");
  }
  function cxParser() {
    var body = '<div class="cx-io3"><div class="cx-card mono"><small>모델이 쓴 글</small><b>```json<br>{"answer": "… [출처: A-3]",<br>&nbsp;"sources": ["A-3"],<br>&nbsp;"abstained": false}</b></div><p class="cx-arr" aria-hidden="true"></p>' +
      '<div class="cx-card"><small>RagAnswer 검사</small><ul class="cx-chk"><li class="y">answer · 글자</li><li class="y">sources · 글자 목록</li><li class="y">abstained · 참/거짓</li><li class="n">다른 필드가 있으면 실패</li><li class="n">답변인데 출처 없음 → 실패</li></ul></div><p class="cx-arr" aria-hidden="true"></p>' +
      '<div class="cx-card dark"><small>코드가 받는 것</small><b>RagAnswer 객체</b></div></div>';
    return cxWrap("파서는 글을 코드가 쓰는 값으로 바꿔요", "PydanticOutputParser · strict · 추가 필드 금지", body, "형식을 통과해도 내용이 맞다는 뜻은 아니에요. 실패하면 원문 없이 '어디가·왜' 틀렸는지만 요약해 남겨요.");
  }
  function cxSources() {
    var body = '<div class="cx-src"><div class="cx-card"><small>답변 본문</small><b>"…착용해야 해요 [출처: A-3] … [출처: B-1]"</b></div>' +
      '<div class="cx-src-m"><div><span>본문 인용</span><code>A-3</code><code>B-1</code></div><div><span>sources</span><code>A-3</code><code>B-1</code></div><div><span>이번 검색 후보</span><code>A-3</code><code>A-7</code><code>B-1</code><code>C-2</code></div></div></div>' +
      cxCheck([["모든 id가 검색 후보 안에 있음", true], ["후보에 없는 id", "UNKNOWN_SOURCE"], ["[출처] · (출처: x) 같은 다른 표기", "MALFORMED_CITATION"],
        ["답변인데 본문 인용 0개", "MISSING_INLINE_CITATION"], ["본문 인용 ≠ sources", "INLINE_NOT_IN_SOURCES"]], "검사");
    return cxWrap("출처가 진짜 검색된 것인지 맞춰 봐요", "형식만 봐요 · 내용이 맞는지는 확인하지 않음", body, "하나라도 어기면 사유 코드만 남기고 답을 보류해요. 의미까지 맞는지는 확인하지 않아서 semantic_grounding = NOT_VERIFIED로 표시해요.");
  }
  function cxResponse() {
    return cxWrap("응답 JSON 구조", "기존 약속을 그대로 두고 필드만 더했어요", cxTree("응답", [
      ["mode", "MOCK · FIXTURE · LIVE"], ["route", "regulation · prevention"], ["answer", "답변 글"], ["sources", "실제 검색된 근거 · 인용된 것은 cited=true"], ["usage", "토큰·외부 호출 수"],
      ["abstained", "답을 보류했는지", "new"], ["cited_ids", "본문에서 인용한 id", "new"], ["validation", "출처 검사 결과·위반 코드", "new"], ["chain", "체인 실행 정보", "new"]]),
      "없는 문서나 쪽 번호는 만들지 않아요. 화면(AnswerView)은 이 구조를 그대로 읽어요.");
  }
  function cxErr() {
    return cxWrap("예외는 503 하나로 정리해요", "검색·모델 단계에서 문제가 생기면", cxSeq([
      ["예외 발생", "DB 오류, 모델 시간 초과, 형식 위반 등"], ["trace_id 만들기", "나중에 로그를 찾는 번호"],
      ["로그에 남기기", "오류 종류와 코드 위치만 · 질문·문서 원문은 남기지 않음"], ["HTTP 503 + X-Trace-Id 헤더", "화면은 이 번호를 보여 줄 수 있어요", "stop"]]), "");
  }
  function cxOnion() {
    var body = '<div class="cx-onion"><div class="o1"><span>utf8_json 미들웨어</span><div class="o2"><span>FastAPI 라우트</span><div class="o3">query()</div></div></div></div>' +
      '<p class="cx-cap">요청은 바깥에서 안으로, 응답은 안에서 바깥으로 지나가요. 나가는 길에 <code>charset=utf-8</code>을 붙여요.</p>';
    return cxWrap("모든 응답이 지나는 겉껍질", "오류 응답(422·403·429·503)도 예외 없이", body, "한글이 깨지지 않게 하는 마지막 관문이에요.");
  }
  function cxView() {
    return cxWrap("응답 JSON이 화면 어디에 그려지나", "AnswerView가 body를 읽어 나눠 그려요", cxPairs([
      ["answer", "#answer · 답변", "보류면 보류 안내"], ["sources", "#sources · 근거 목록", "인용된 근거에 [인용] 표시"], ["validation", "#validation · 검증 결과", "위반 코드 목록도 표시"],
      ["usage", "외부 호출 수", ""], ["detail", "오류 안내", "오류 응답일 때"]], "응답 필드", "화면 자리"), "");
  }

  function conceptFigs(occ, sym) {
    var id = occ.occurrence_id, lb = occ.label || "", out = [], add = function (f) { if (f) out.push(f); };
    var M = {
      "app-render": cxReact, "app-rerender": cxReact, "set-result": cxReact,
      "ui-question": cxQueryCheck, "query-model": cxQueryCheck,
      "ui-ask": cxAskSeq, "ask": cxAskSeq,
      "callquery-request": function () { return cxRequest() + cxHttp(); },
      "callquery-response": function () { return cxRespKind() + cxHttp(); }, "status-line": cxRespKind, "ui-status": cxRespKind,
      "mode-decision": cxModeFork, "check-live-access": cxGates, "take-live-slot": cxSlots,
      "recorder-create": cxCallbacks, "cb-start": cxCallbacks, "cb-end": cxCallbacks,
      "route": cxRoute, "is-regulation": cxRoute,
      "retrieve": cxRetrieveFork, "retrieve-mode": cxRetrieveFork, "retrieve-fixture": cxFixtureScore,
      "db-connect": cxDbBoundary, "db-ext-connect": cxDbBoundary, "verify-identity": cxDbBoundary, "db-ext-session": cxDbBoundary, "load-db-settings": cxDbBoundary,
      "embed-question": cxEmbed, "embed-query-lib": cxEmbed, "ext-embeddings": cxEmbed, "embedding-model-name": cxEmbed,
      "search-personal": function () { return cxSafeSql() + cxTopK(); }, "schema-object": cxSafeSql, "db-ext-search": function () { return cxDbBoundary(id) + cxTopK(); }, "validate-rows": cxRows,
      "evidence-decision": cxEvidence, "select-model": cxModelSwap, "create-openai": cxModelSwap, "fixture-model": cxModelSwap,
      "chatopenai-invoke": cxChatApi, "ext-chat": cxChatApi,
      "generate-answer": function () { return cxRunWays() + (figInMission(3) ? "" : figChain()); }, "chain-invoke": cxRunWays, "build-rag-chain": function () { return figChain(); },
      "build-prompt-input": cxPrompt, "rag-prompt": cxPrompt,
      "answer-parser": cxParser, "rag-answer": cxParser, "parse-error-summary": cxParser,
      "validate-sources": cxSources, "parse-citations": cxSources,
      "build-response": cxResponse, "query-error": function () { return cxErr() + cxHttp(); }, "utf8-middleware": cxOnion,
      "answer-view": cxView, "ui-answer": cxView
    };
    if (M[id]) add(M[id](id));
    else if (sym.kind === "DECISION" && /\|/.test(sym.output || "")) add(cxModeFork());
    else if (/OutputParser/i.test(lb)) add(cxParser());
    // 안쪽 상자가 3개 이상인 큰 상자: 안에서 일어나는 순서 (데이터 그대로)
    add(cxKids(occ));
    return out;
  }
  function renderDetail() { renderDetail0(); glossify($("detail").querySelectorAll(".sum-1, .io div, .note-here, .desc, .ts-s, .facts dd, .gl-easy"), 6); }
  function blockEasy(b) {
    var id = GLA[b.label] || GLA[(b.label || "").split(/[\s/(·]/)[0]], g = id && GLI[id]; if (!g) return "";
    var c = g.vs && GLC.filter(function (y) { return y.id === g.vs; })[0];
    return '<p class="gl-easy" data-nogl><span class="gl-i" aria-hidden="true">i</span><span><b>쉽게 말해</b> ' + esc(g.s) + '</span></p>' +
      (c ? '<p class="gl-easy-f">' + tipChip(c.id, c.t + " 비교") + '</p>' : "");
  }
  function renderDetail0() {
    renderDetailOriginal();
    if (!D || !window.WSVisual || !$("detail") || $("drawer").hidden || !S.node || !D.occ[S.node]) return;
    var symbol=D.sym[D.occ[S.node].symbol_id]; if(!symbol)return;
    var box=document.createElement("details");box.className="ws-detail-figure";
    var summary=document.createElement("summary");summary.textContent="학습 포인트 · 왜 하는지 / 변경 영향 / 검증";box.appendChild(summary);
    $("detail").appendChild(box);
    var a=document.createElement("a");a.href="index.html#view=concepts&ch="+encodeURIComponent(S.ch)+"&symbol="+encodeURIComponent(symbol.symbol_id);a.target="_blank";a.rel="noopener";a.textContent="학습 설명 별도 창";a.className="btn sm";$("detail").appendChild(a);
    box.addEventListener("toggle",function(){if(box.open&&box.childElementCount===1)window.WSVisual.draw(box,S.ch,symbol,D);});
  }
  function renderDetailOriginal() {
    var box = $("detail"), s = scen();
    var open = !!(S.block || S.node || S.cmp), was = !$("drawer").hidden;
    // 본문 폭은 그대로 두고(has-drawer 안 씀) 패널은 흐름도 옆에 띄운다
    $("explorer").classList.toggle("dw-open", open);
    $("drawer").hidden = !open;
    if (open !== was) requestAnimationFrame(function () {
      sizeCanvas(); placeDrawer();
      if (!open) $("flow-wrap").style.setProperty("--dov", "0px");
      // 패널이 흐름도 위에 뜨므로, 보이는 폭에 맞춰 칸을 다시 맞추고 고른 상자가 패널에 가리지 않게
      if (fitLanes()) renderFlow();
      if (open && S.node && layoutCache && layoutCache.pos[S.node]) showBox(S.node);
    });
    if (!open) { box.innerHTML = ""; return; }

    if (S.block && D.blk[S.block]) {
      var b = D.blk[S.block], en = engagement(b), im = IMPL[b.implementation_state] || [b.implementation_state, "off"], ex = execState(b);
      var occs = D.flow.occurrences.filter(function (o) { return o.pipeline_id === S.pipe && blocksOfOcc(o).indexOf(b.block_id) !== -1; })
        .sort(function (x, y) { return x.order - y.order; });
      box.innerHTML = '<p class="kicker">Building Block · ' + esc(LEARN[b.learning_state] || b.learning_state) + '</p>' +
        '<h3>' + esc(b.label) + ' <span class="muted">' + esc(b.sublabel) + '</span></h3>' +
        '<div class="bb-top">' + roleTag(b) + '</div>' + blockFoot(b) + blockEasy(b) + (/LangChain|LCEL/.test(b.label) && !figInMission(3) ? figChain() : "") +
        (en ? '<p class="desc">' + esc(en.why) + '</p>' : "") +
        group("구현 내용", '<p class="desc">' + esc(b.implementation_note) + '</p>') +
        group("이 경로에서 맞물리는 상자 (" + occs.length + "개)", occs.length ? '<ul class="plain">' + occs.map(function (o) {
          return '<li><button type="button" class="linkbtn" data-occ="' + o.occurrence_id + '"><span class="dot ' + (inScen(o.occurrence_id) ? "run" : "") + '"></span>' + esc(o.label) + '</button></li>';
        }).join("") + '</ul>' : '<p class="muted">이 경로에는 이 블록의 상자가 없습니다. 다른 경로를 골라 보세요.</p>');
      return;
    }

    var html = "";
    if (S.step) {
      var e = D.edge[s.edge_ids[S.step - 1]];
      if (e) {
        var rt = e.direction === "RETURN";
        html += '<div class="this-step"><p class="kicker">지금 단계 · ' + S.step + ' / ' + s.edge_ids.length + '</p>' +
          '<p class="ts-s">' + stepSentence(e) + '</p><p class="sl-m">' + stepMeta(e) + '</p></div>';
      }
    }
    var occ = S.node && D.occ[S.node];
    if (!occ) { box.innerHTML = html; return; }
    var sym = symOf(occ), run = inScen(occ.occurrence_id), src = sym.source || {}, ver = sym.verification || {};
    var inE = [], outE = [];
    s.edge_ids.forEach(function (id, i) {
      var x = D.edge[id]; if (!x) return;
      if (x.to === occ.occurrence_id) inE.push(edgeBtn(x, i + 1, "in"));
      if (x.from === occ.occurrence_id) outE.push(edgeBtn(x, i + 1, "out"));
    });
    var others = D.flow.occurrences.filter(function (o) { return o.symbol_id === occ.symbol_id && o.occurrence_id !== occ.occurrence_id; });
    var chap = S.chapters.filter(function (c) { return c.chapter_id === S.ch; })[0];
    var verOk = ver.status && /VERIFIED/.test(ver.status) && !/NOT/.test(ver.status);

    var tokens = lessonTokens(sym.lesson_ref);
    var cx = conceptFigs(occ, sym); if (S.dtab === "fig" && !cx.length) S.dtab = "sum";
    html += '<p class="kicker">' + esc(laneLabel(occ.lane)) + ' · ' + esc(KIND[sym.kind] || sym.kind) + '</p>' +
      '<h3>' + esc(occ.label) + '</h3>' +
      '<div class="chips">' + (run ? '<i class="chip ok">이번 시나리오에서 실행</i>' : '<i class="chip off">이번 시나리오에서 실행 안 됨</i>') +
      (sym.chapter_role ? '<i class="chip">' + esc(ROLE[sym.chapter_role] || sym.chapter_role) + '</i>' : "") +
      (sym.lesson_ref && sym.lesson_ref.length ? '<i class="chip">강의안 ' + esc(sym.lesson_ref.join(", ")) + '</i>' : "") + '</div>' +
      '<div class="dtabs" role="tablist" aria-label="상자 설명">' + [["sum", "요약"]].concat(cx.length ? [["fig", "그림으로 보기"]] : [], [["flow", "앞뒤 흐름 " + (inE.length + outE.length)], ["more", "자세히"], ["code", "코드·검증"]]).map(function (t) {
        var on = S.dtab === t[0];
        return '<button type="button" role="tab" id="dt-' + t[0] + '" aria-selected="' + on + '" aria-controls="dt-panel" tabindex="' + (on ? 0 : -1) + '" data-dtab="' + t[0] + '">' + t[1] + '</button>';
      }).join("") + '</div><div class="dpanel" id="dt-panel" role="tabpanel" aria-labelledby="dt-' + S.dtab + '">';
    if (S.dtab === "sum") html +=
      '<section class="sum">' +
        (sym.description ? '<p class="sum-1">' + esc(firstSentence(sym.description)) + '</p>' : "") +
        (sym.input || sym.output ? '<div class="io"><div><span>받는 것</span>' + esc(sym.input || "—") + '</div><b aria-hidden="true">→</b><div><span>내보내는 것</span>' + esc(sym.output || "—") + '</div></div>' : "") +
        (src.url ? '<a class="btn src" href="' + esc(src.url) + '" target="_blank" rel="noopener">GitHub 코드 보기 · ' + esc((src.path || "").split("/").pop() + (src.start_line ? " L" + src.start_line + "–" + src.end_line : "")) + ' ↗</a>' : "") +
      '</section>' + (occ.note ? '<p class="desc note-here"><span>이 자리에서</span>' + esc(occ.note) + '</p>' : "") + memoList(occ.occurrence_id);
    if (S.dtab === "fig") html += '<div class="cx-list">' + cx.join("") + '</div>';
    if (S.dtab === "flow") html +=
        '<div class="label">← 이 상자로 오는 단계</div>' + (inE.length ? '<div class="steplist">' + inE.join("") + '</div>' : '<p class="muted">이번 시나리오에는 없음</p>') +
        '<div class="label">이 상자에서 가는 단계 →</div>' + (outE.length ? '<div class="steplist">' + outE.join("") + '</div>' : '<p class="muted">이번 시나리오에는 없음</p>') +
        (others.length ? '<div class="label">같은 함수의 다른 실행 시점</div><div class="chips">' + others.map(function (o) {
          var pl = D.flow.pipelines.filter(function (p) { return p.pipeline_id === o.pipeline_id; })[0];
          return '<button type="button" class="chip-btn" data-goto="' + o.occurrence_id + '">' + esc(o.label) + (o.pipeline_id !== S.pipe ? " · " + esc(pl ? pl.label : o.pipeline_id) : "") + '</button>';
        }).join("") + '</div>' : "");
    if (S.dtab === "more") html +=
      '<dl class="facts">' + row("이름", /[가-힣]/.test(sym.name || sym.display_name || "") ? esc(sym.name || sym.display_name) : '<code>' + esc(sym.name || sym.display_name) + '</code>') +
        row("주요 기능", window.WSVisual && sym.description ? (function () { var t = document.createElement("div"); window.WSVisual.prose(t, sym.description); return t.innerHTML; })() : esc(sym.description)) + row("이 자리에서", esc(occ.note)) +
        row("실행 위치", esc(laneLabel(sym.location || occ.lane))) + row("실행 조건", esc(sym.condition)) + row("실행 모드", esc(sym.modes || (occ.executed_in_modes || []).join(" · "))) +
        row("Chapter", chap ? "Chapter " + (chap.number < 10 ? "0" : "") + chap.number + " · " + esc(chap.title) : "") +
        row("강의안 표기", esc((sym.lesson_ref || []).join(", "))) +
        row("Building Block", (sym.block_ids || []).map(function (id) {
          var bb = D.blk[id]; return '<button type="button" class="chip-btn" data-block="' + id + '">' + esc(bb ? bb.label : id) + '</button>';
        }).join(" ")) + '</dl>';
    if (S.dtab === "code") html +=
      (src.url ? '<a class="btn src" href="' + esc(src.url) + '" target="_blank" rel="noopener">GitHub 코드 보기 ↗</a><p class="meta">고정 커밋 링크라 강의 시점 코드 그대로 열립니다.<br><code>' + esc((src.path || "") + (src.start_line ? " L" + src.start_line + "–" + src.end_line : "")) + '</code></p>' : (src.status ? '<p class="meta">소스: ' + esc(src.status) + '</p>' : '<p class="muted">연결된 코드가 없어요</p>')) +
      (ver.status ? '<div class="label">검증</div><p class="meta"><i class="chip ' + (verOk ? "ok" : "warn") + '">' + esc(ver.status) + '</i> ' + esc(ver.note || "") + '</p>' : "");
    html += '</div>';
    box.innerHTML = html;
  }

  $("detail").addEventListener("keydown", function (ev) {
    var t = ev.target.closest("[role=tab]"); if (!t || (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft")) return;
    ev.preventDefault(); ev.stopPropagation();
    var all = Array.prototype.slice.call($("detail").querySelectorAll("[role=tab]")), i = all.indexOf(t);
    var nx = all[(i + (ev.key === "ArrowRight" ? 1 : all.length - 1)) % all.length]; S.dtab = nx.dataset.dtab; renderDetail();
    var nb = document.querySelector('[data-dtab="' + S.dtab + '"]'); if (nb) nb.focus();
  });
  function renderLegends() {
    $("legend").innerHTML =
      '<li><i class="lnest"></i>상자 안의 상자 = 안에서 부르는 함수</li>' +
      '<li><i class="eline g-call"></i>실선 = 부르기 · 값 넘기기</li>' +
      '<li><i class="eline g-call ret"></i>점선 = 결과 돌려주기</li>' +
      EDGE_GROUPS.filter(function (g) { return g[0] !== "call"; }).map(function (g) { return '<li><i class="eline g-' + g[0] + '"></i><em class="etag-l g-' + g[0] + '">' + EDGE_TAG[g[0]] + '</em>' + ({ http: "요청·응답", ext: "외부 서비스", db: "PostgreSQL", cond: "조건부 분기", err: "오류 경로", state: "상태·렌더링" }[g[0]] || g[1]) + '</li>'; }).join("") +
      '<li><i class="lbox skip"></i>이번 시나리오에서 실행 안 됨</li>';
    $("block-legend").innerHTML = '<li><span class="tg tg-core">오늘 핵심</span> 새로 배움</li><li><span class="tg tg-link">함께 사용</span> 오늘 코드가 이 블록 위에서 돌아감</li>' +
      '<li><span class="tg tg-ref">참고</span> 선택 실습·이전 인계만</li><li><span class="tg tg-prev">이전 학습</span></li><li><span class="tg tg-fut">후속 학습</span></li>' +
      '<li class="sep"><span class="meter m-2"><i></i><i></i></span> 구현됨 · <span class="meter m-1"><i></i><i></i></span> 부분 구현 · <span class="meter m-0"><i></i><i></i></span> 미구현 — 튜터님 완료 코드 기준</li>';
  }

  function renderExplorer() {
    renderTier2(); renderTier3(); renderFlow(); renderBlocks(); renderDetail();
    writeHash(); sizeCanvas();
  }
  function gotoOcc(id) {
    var o2 = D.occ[id]; if (!o2) return;
    if (o2.pipeline_id !== S.pipe) setPipe(o2.pipeline_id);
    S.blockView = "focus"; selectNode(o2.occurrence_id); scrollToStep();
  }

  // ---------- 상태 바꾸기 ----------
  function setPipe(p) {
    S.pipe = p; stageCache = null;
    var avail = modesFor(p);
    if (avail.indexOf(S.mode) === -1) S.mode = avail.indexOf(D.flow.default_mode) !== -1 ? D.flow.default_mode : avail[0];
    S.scen = defaultScenario(p, S.mode).scenario_id;
    S.step = 0; S.node = null; S.block = null; stop(); memoUI = null;
    treeCache = null; defaultFold();
    renderExplorer(); fit();
  }
  function setMode(m) {
    S.mode = m;
    var keep = scen();
    var same = keep && keep.modes.indexOf(m) !== -1 && keep.pipeline_id === S.pipe;
    if (!same) {
      var key = keep ? keep.scenario_key : null;
      var match = scenariosOf(S.pipe, m).filter(function (x) { return x.scenario_key === key; })[0];
      S.scen = (match || defaultScenario(S.pipe, m)).scenario_id;
    }
    S.step = 0; stop();
    renderExplorer();
  }
  function setScen(id) { S.scen = id; S.step = 0; S.quizMsg = null; S.score = { ok: 0, n: 0 }; stop(); closeDD(); renderExplorer(); }
  function setStep(n) {
    var N = scen().edge_ids.length;
    S.step = Math.max(0, Math.min(N, n));
    if (S.step) { var e = D.edge[scen().edge_ids[S.step - 1]]; if (e) { if (!$("drawer").hidden) { S.node = e.to; S.block = null; } reveal(e.from); reveal(e.to); } }
    if (S.blockView === "all" && S.step && !WIN) S.blockView = "focus";
    markSeen(); msCheck();
    renderFlow(); renderBlocks(); renderDetail(); writeHash(); scrollToStep();
    if (S.listView) { var c = $("step-list").querySelector(".sl-row.on"); if (c) c.scrollIntoView({ block: "nearest" }); }
  }
  function goScen(m, id) { S.mode = m; S.scen = id; S.step = 0; S.quizMsg = null; S.score = { ok: 0, n: 0 }; stop(); renderExplorer(); }
  function stop() { S.playing = false; clearInterval(timer); }
  function togglePlay() {
    if (S.playing) { stop(); renderFlow(); return; }
    S.playing = true; ensureDocked();
    if (S.step >= scen().edge_ids.length) S.step = 0;
    timer = setInterval(function () {
      if (S.step >= scen().edge_ids.length) { stop(); renderFlow(); return; }
      setStep(S.step + 1);
    }, 1000 / S.speed);
    renderFlow();
  }
  function fit() {
    if (!layoutCache) return;
    var sz = wrapSize(); if (sz.w < 40) return;
    S.zoom = Math.max(sz.w < 900 ? 0.6 : 0.3, Math.min(1.1, (sz.w - 48) / layoutCache.W));
    S.tx = Math.max(16, (sz.w - layoutCache.W * S.zoom) / 2); S.ty = HEADS;
    applyPan();
  }

  // ---------- 시나리오 드롭다운 ----------
  function openDD() {
    $("scen-list").hidden = false;var dd=$("scen-list"),r=$("scen-btn").getBoundingClientRect(),w=Math.min(Math.max(r.width,320),innerWidth-24);dd.style.width=w+"px";dd.style.left=Math.min(0,innerWidth-12-r.left-w)+"px"; $("scen-btn").setAttribute("aria-expanded", "true");
    var on = $("scen-list").querySelector('[aria-selected="true"]') || $("scen-list").querySelector('[role="option"]');
    if (on) on.focus();
  }
  function closeDD() { $("scen-list").hidden = true; $("scen-btn").setAttribute("aria-expanded", "false"); }

  // ---------- 모달 ----------
  function modal(html) {
    var b = $("modal-body"), hd = $("modal-head");
    b.innerHTML = html; hd.innerHTML = "";
    while (b.firstElementChild && (b.firstElementChild.classList.contains("kicker") || b.firstElementChild.tagName === "H2")) hd.appendChild(b.firstElementChild);
    if (!$("modal").open) $("modal").showModal();
    b.scrollTop = 0;
  }
  function verifyModal() {
    var r = D.release, groups = {};
    r.verification.forEach(function (v) { (groups[v.axis] = groups[v.axis] || []).push(v); });
    var sc0 = scen(), oc0 = (sc0 && sc0.outcome) || {};
    modal('<p class="kicker">이 데이터에 대해 · ' + esc(r.release_id) + ' · ' + esc(r.release_status) + '</p><h2 id="modal-title">' + esc(r.title) + '</h2>' +
      '<p class="desc">' + esc(r.notes) + '</p>' +
      (oc0.chain && oc0.chain !== "-" ? '<p class="meta">지금 시나리오의 체인: <b>' + esc(oc0.chain) + '</b></p>' : "") +
      Object.keys(groups).map(function (ax) {
        return '<div class="label">' + esc(ax) + '</div><ul class="vlist">' + groups[ax].map(function (v) {
          return '<li><i class="chip ' + (VSTAT[v.status] || "off") + '">' + esc(v.status) + '</i><b>' + esc(v.item) + '</b><span>' + esc(v.note) + '</span></li>';
        }).join("") + '</ul>';
      }).join("") +
      (r.public_source ? '<p class="meta">공개 완료 코드: <a href="https://github.com/' + esc(r.public_source.repo) + '/tree/' + esc(r.public_source.commit) + '/' + esc(r.public_source.base_path) + '" target="_blank" rel="noopener">' +
        esc(r.public_source.base_path + " @ " + r.public_source.commit.slice(0, 12)) + '</a></p>' : "") +
      '<div class="modal-links"><button type="button" class="btn" data-act="changes">이전 릴리스와 비교 보기</button></div>');
  }
  function changesModal() {
    var c = D.change;
    modal('<p class="kicker">변경 비교 · ' + esc(c.release_id) + '</p><h2 id="modal-title">' + (c.first_release ? "최초 릴리스" : "이전 릴리스와 비교") + '</h2>' +
      '<p class="desc">' + esc(c.note || "") + '</p>' +
      '<dl class="facts"><dt>이전 릴리스</dt><dd>' + esc(c.previous_release || "없음") + '</dd>' +
      '<dt>추가</dt><dd>' + c.added.length + '개</dd><dt>변경</dt><dd>' + c.changed.length + '개</dd><dt>삭제</dt><dd>' + c.removed.length + '개</dd>' +
      '<dt>그대로</dt><dd>' + c.unchanged_count + '개</dd></dl>' +
      '<p class="meta">다음 챕터가 공개되면 이 창에서 이전 챕터와 달라진 함수·연결을 보여 줍니다.</p>');
  }
  // ---------- 용어 사전 · i 표시 ----------
  var GL = window.GLOSS || [], GLC = window.GLOSS_CMP || [], GLG = window.GLOSS_GROUPS || [], GLI = {}, GLA = {}, GLRE = null;
  GL.forEach(function (g) { GLI[g.id] = g; if (g.auto !== false) g.a.forEach(function (a) { GLA[a] = g.id; }); });
  try {
    GLRE = new RegExp(Object.keys(GLA).sort(function (a, b) { return b.length - a.length; }).map(function (k) {
      var e = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return /^[A-Za-z]/.test(k) ? "(?<![A-Za-z0-9_])" + e + "(?![A-Za-z0-9_])" : "(?<![가-힣])" + e;
    }).join("|"), "g");
  } catch (e) { GLRE = null; }
  function tipChip(cid, label) { return '<button type="button" class="tipchip" data-gloss-open="cmp-' + cid + '"><b>TIP</b>' + esc(label) + '</button>'; }
  // 글 속 용어에 점선 밑줄 + i 표시. 같은 묶음 안에서는 용어마다 한 번만, 최대 max개
  function glossify(roots, max) {
    if (!GLRE || !roots) return;
    var used = {}, n = 0; max = max || 4;
    Array.prototype.forEach.call(roots.length !== undefined ? roots : [roots], function (root) {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (t) {
        return t.parentNode.closest("a,button,code,kbd,input,textarea,svg,.gt,h3,.kicker,[data-nogl]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
      var nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
      nodes.forEach(function (t) {
        if (n >= max) return;
        var s = t.nodeValue, hits = [], m; GLRE.lastIndex = 0;
        while (n < max && (m = GLRE.exec(s))) { var id = GLA[m[0]]; if (used[id]) continue; used[id] = 1; n++; hits.push([m.index, m[0], id]); }
        if (!hits.length) return;
        var fr = document.createDocumentFragment(), last = 0;
        hits.forEach(function (h) {
          fr.appendChild(document.createTextNode(s.slice(last, h[0])));
          var b = document.createElement("button"); b.type = "button"; b.className = "gt"; b.dataset.gt = h[2]; b.textContent = h[1];
          b.setAttribute("aria-label", h[1] + " — 뜻 보기"); fr.appendChild(b); last = h[0] + h[1].length;
        });
        fr.appendChild(document.createTextNode(s.slice(last)));
        t.parentNode.replaceChild(fr, t);
      });
    });
  }
  var gpT = null, gpPin = false, gpFor = null;
  function gpHide() { clearTimeout(gpT); $("gpop").hidden = true; gpPin = false; gpFor = null; }
  function glSeen() { try { return JSON.parse(localStorage.getItem("edu-gl-seen")) || {}; } catch (e) { return {}; } }
  function glMark(id) { var s = glSeen(); if (s[id]) return; s[id] = Date.now(); try { localStorage.setItem("edu-gl-seen", JSON.stringify(s)); } catch (e) {} }
  function glFind(text) { var out = [], m; if (!GLRE || !text) return out; GLRE.lastIndex = 0; while ((m = GLRE.exec(text))) { var id = GLA[m[0]]; if (out.indexOf(id) === -1) out.push(id); } return out; }
  function gpShow(el, pin) {
    var g = GLI[el.dataset.gt]; if (!g) return;
    if (pin) glMark(g.id);
    var p = $("gpop"), c = g.vs && GLC.filter(function (x) { return x.id === g.vs; })[0];
    gpFor = el; gpPin = !!pin; clearTimeout(gpT);
    p.innerHTML = '<div class="gp-h"><b>' + esc(g.t) + '</b><span>' + esc(g.en) + '</span><button type="button" class="ic" data-gp-x aria-label="용어 설명 닫기">✕</button></div>' +
      '<p class="gp-s">' + esc(g.s) + '</p>' + (g.d ? '<p class="gp-d">' + esc(g.d) + '</p>' : "") +
      (g.ex ? '<p class="gp-ex"><span>이 강의에서</span>' + esc(g.ex) + '</p>' : "") +
      '<div class="gp-f">' + (c ? tipChip(c.id, c.t + " 비교") : "") + '<button type="button" class="text-btn" data-gloss-open="' + g.id + '">용어 사전에서 보기 →</button></div>';
    p.hidden = false;
    var r = el.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
    var top = r.bottom + 8; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 8);
    p.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px"; p.style.top = top + "px";
  }
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest(".gt");
    if (t) { ev.preventDefault(); if (gpFor === t && gpPin) gpHide(); else gpShow(t, true); return; }
    var o = ev.target.closest("[data-gloss-open]");
    if (o) { gpHide(); if (GLI[o.dataset.glossOpen]) glMark(o.dataset.glossOpen); if ($("modal").open && $("modal").classList.contains("m-gloss")) glJump(o.dataset.glossOpen); else glossModal(o.dataset.glossOpen); return; }
    if (ev.target.closest("[data-gp-x]") || !ev.target.closest("#gpop")) { if (!$("gpop").hidden) gpHide(); }
  });
  document.addEventListener("mouseover", function (ev) {
    if (gpPin || matchMedia("(hover: none)").matches) return;
    var t = ev.target.closest(".gt");
    if (t) { clearTimeout(gpT); gpT = setTimeout(function () { gpShow(t, false); }, 250); return; }
    if (ev.target.closest("#gpop")) { clearTimeout(gpT); return; }
    if (!$("gpop").hidden || gpT) { clearTimeout(gpT); gpT = setTimeout(function () { if (!gpPin) gpHide(); }, 200); }
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !$("gpop").hidden) { gpHide(); ev.stopPropagation(); } }, true);
  addEventListener("scroll", function () { if (!$("gpop").hidden && !gpPin) gpHide(); }, true);

  function glWhere(g) {
    if (!D || ["ai", "lc", "next"].indexOf(g.g) === -1) return "";
    var hit = D.flow.occurrences.filter(function (o) {
      var sy = D.sym[o.symbol_id] || {}, txt = o.label + " " + (sy.description || "") + " " + (o.note || "");
      return o.pipeline_id === S.pipe && g.a.some(function (a) { return txt.indexOf(a) !== -1; });
    });
    var inLabel = function (o) { return g.a.some(function (a) { return o.label.indexOf(a) !== -1; }) ? 0 : 1; };
    hit.sort(function (a, b) { return inLabel(a) - inLabel(b) || a.order - b.order; });
    if (!hit.length) return "";
    return '<div class="gl-where"><span>흐름도에서 보기</span>' + hit.slice(0, 3).map(function (o) {
      return '<button type="button" class="chip-btn" data-act="occ" data-occ="' + o.occurrence_id + '">' + esc(shortName(o.label)) + '</button>'; }).join("") +
      (hit.length > 3 ? '<small class="muted">외 ' + (hit.length - 3) + '곳</small>' : "") + '</div>';
  }
  function glossModal(focus) {
    var card = function (x) {
      var c = x.vs && GLC.filter(function (y) { return y.id === x.vs; })[0];
      return '<article class="gl-card" id="gl-' + x.id + '" data-gl-text="' + esc((x.t + " " + x.en + " " + x.a.join(" ") + " " + x.s + " " + (x.d || "")).toLowerCase()) + '">' +
        '<h5>' + esc(x.t) + ' <small>' + esc(x.en) + '</small></h5><p>' + esc(x.s) + '</p>' + (x.d ? '<p class="gl-d">' + esc(x.d) + '</p>' : "") +
        (x.ex ? '<p class="gp-ex"><span>이 강의에서</span>' + esc(x.ex) + '</p>' : "") + glWhere(x) +
        (c ? '<div class="gl-also">' + tipChip(c.id, c.t + " 비교") + '</div>' : "") + '</article>';
    };
    var table = function (c) {
      return '<div class="gl-cmp" id="cmp-' + c.id + '" data-gl-text="' + esc((c.t + " " + c.tip + " " + c.rows.map(function (r) { return r.join(" "); }).join(" ")).toLowerCase()) + '">' +
        '<h5>' + esc(c.t) + '</h5><p class="gl-tip"><b>TIP</b>' + esc(c.tip) + '</p><div class="gl-tw"><table><thead><tr>' + c.cols.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join("") +
        '</tr></thead><tbody>' + c.rows.map(function (r) { return '<tr>' + r.map(function (v, i) { return i ? '<td data-label="' + esc(c.cols[i]) + '">' + esc(v) + '</td>' : '<th scope="row">' + esc(v) + '</th>'; }).join("") + '</tr>'; }).join("") + '</tbody></table></div></div>';
    };
    $("modal").classList.remove("m-wide");
    modal('<p class="kicker">개발을 처음 배우는 사람을 위한</p><h2>용어 사전</h2>' +
      '<div class="gl-top"><input type="search" id="gl-q" placeholder="찾을 용어 (예: 임베딩, invoke, 503)" aria-label="용어 찾기" autocomplete="off">' +
      '<nav class="gl-nav" aria-label="분류로 이동"><button type="button" data-gl-jump="gl-cmp">헷갈리는 짝 비교</button>' +
      GLG.map(function (g) { return '<button type="button" data-gl-jump="gl-' + g[0] + '">' + esc(g[1]) + '</button>'; }).join("") + '</nav></div>' +
      '<p class="gl-how">화면 곳곳의 <span class="gt gt-demo" aria-hidden="true">점선 밑줄</span> 단어를 누르면 뜻이 바로 떠요. 여기서는 전체를 모아 봐요.</p>' +
      '<section class="gl-sec" id="gl-cmp"><h4>헷갈리기 쉬운 짝 비교</h4>' + GLC.map(table).join("") + '</section>' +
      GLG.map(function (g) { return '<section class="gl-sec" id="gl-' + g[0] + '"><h4>' + esc(g[1]) + '</h4><div class="gl-list">' + GL.filter(function (x) { return x.g === g[0]; }).map(card).join("") + '</div></section>'; }).join("") +
      '<p class="muted gl-empty" id="gl-empty" hidden>찾는 용어가 없어요. 다른 표기(영문·한글)로 찾아보세요.</p>');
    $("modal").classList.add("m-gloss");
    if (focus) setTimeout(function () { glJump(focus); }, 30); else setTimeout(function () { $("gl-q").focus(); }, 30);
  }
  function glJump(id) {
    var el = document.getElementById(id.indexOf("cmp-") === 0 || id.indexOf("gl-") === 0 ? id : "gl-" + id); if (!el) return;
    if ($("gl-q") && $("gl-q").value) { $("gl-q").value = ""; glFilter(""); }
    var body = $("modal-body"), top = $("modal-body").querySelector(".gl-top");
    body.scrollTop += el.getBoundingClientRect().top - body.getBoundingClientRect().top - (top ? top.offsetHeight : 0) - 8;
    el.classList.remove("hl"); void el.offsetWidth; el.classList.add("hl");
  }
  function glFilter(q) {
    q = q.trim().toLowerCase(); var any = false;
    document.querySelectorAll("#modal-body [data-gl-text]").forEach(function (el) { var ok = !q || el.dataset.glText.indexOf(q) !== -1; el.hidden = !ok; if (ok) any = true; });
    document.querySelectorAll("#modal-body .gl-sec").forEach(function (s) { s.hidden = !s.querySelector("[data-gl-text]:not([hidden])"); });
    $("gl-empty").hidden = any;
  }
  $("modal-body").addEventListener("input", function (ev) { if (ev.target.id === "gl-q") glFilter(ev.target.value); });
  $("modal-body").addEventListener("click", function (ev) { var j = ev.target.closest("[data-gl-jump]"); if (j) glJump(j.dataset.glJump); });
  $("modal").addEventListener("close", function () { $("modal").classList.remove("m-gloss", "m-wide"); });
  $("open-gloss").addEventListener("click", function () { glossModal(); });

  // ---------- 알림 · 되돌리기 ----------
  var toastT = null, UNDO = null;
  function toast(html, ms) {
    var t = $("toast"); t.innerHTML = '<span>' + html + '</span><button type="button" class="ic" data-toast-x aria-label="알림 닫기">✕</button>';
    t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, ms || 7000);
  }
  function withUndo(fn) {
    var h = location.hash.slice(1), lbl = S.step ? S.step + "단계" : S.node && D.occ[S.node] ? shortName(D.occ[S.node].label) : null;
    fn();
    if (lbl && h !== location.hash.slice(1)) { UNDO = h; toast('보던 곳(<b>' + esc(lbl) + '</b>)에서 화면이 바뀌었어요 <button type="button" class="btn sm" data-undo>되돌리기</button>'); }
  }
  $("toast").addEventListener("click", function (ev) {
    if (ev.target.closest("[data-toast-x]")) { $("toast").hidden = true; return; }
    if (ev.target.closest("[data-ms-fin]")) { $("toast").hidden = true; S.finHide = false; renderMissions(); $("missions").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    var nx = ev.target.closest("[data-ms-next]"); if (nx) { $("toast").hidden = true; withUndo(function () { applyMission(Number(nx.dataset.msNext)); }); return; }
    if (!ev.target.closest("[data-undo]") || !UNDO) return;
    $("toast").hidden = true;
    var h = {}; UNDO.split("&").forEach(function (kv) { var p = kv.split("="); if (p[0]) h[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ""); });
    UNDO = null; openChapter(h.ch || S.ch, { hash: h });
  });
  function setCond(open) {
    document.body.classList.toggle("cond-closed", !open);
    $("cond-toggle").setAttribute("aria-expanded", open);
    try { localStorage.setItem("edu-cond-open", open ? "1" : ""); } catch (e) {}
    if (D && S.view === "explorer") sizeCanvas();
  }
  (function () { var o = false; try { o = !!localStorage.getItem("edu-cond-open"); } catch (e) {} setCond(o); })();
  $("cond-toggle").addEventListener("click", function () { setCond(document.body.classList.contains("cond-closed")); });
  $("open-find").addEventListener("click", function () { if (D) findModal(); });
  $("dock-ms").addEventListener("click", function () { var m = msGet(); if (m.fold) { m.fold = false; msSave(m); renderMissions(); } $("missions").scrollIntoView({ block: "start", behavior: "smooth" }); });

  // 강의 중 들은 함수 이름으로 상자 찾기 (/ 키)
  function findModal() {
    modal('<p class="kicker">상자 찾기 · / 키</p><h2 id="modal-title">함수 이름 · 강의안 번호 · 오류로 찾기</h2>' +
      '<input id="occ-q" class="find-q" type="search" placeholder="예: retrieve, 17.4, Embedding, 503, 근거 없음" autocomplete="off" aria-label="찾을 이름"><ul class="plain find-res" id="occ-res"></ul>');
    $("occ-q").addEventListener("input", findRender); findRender(); $("occ-q").focus();
  }
  function findRender() {
    var q = ($("occ-q").value || "").trim().toLowerCase(), pl = {};
    D.flow.pipelines.forEach(function (p) { pl[p.pipeline_id] = p.label; });
    var refOf = function (o) { return (symOf(o).lesson_ref || []).join(" · "); };
    var list = D.flow.occurrences.filter(function (o) { return q && (o.label.toLowerCase().indexOf(q) !== -1 || (symOf(o).name || "").toLowerCase().indexOf(q) !== -1 || refOf(o).toLowerCase().indexOf(q) !== -1); })
      .sort(function (a, b) { return (a.pipeline_id === S.pipe ? 0 : 1) - (b.pipeline_id === S.pipe ? 0 : 1) || a.order - b.order; }).slice(0, 20);
    var scs = !q ? [] : D.flow.scenarios.filter(function (x) { var o = x.outcome || {}; return (x.label + " " + (o.result || "") + " " + (o.http_status || "") + " " + outcome(x).grp).toLowerCase().indexOf(q) !== -1; }).slice(0, 8);
    var scHtml = scs.map(function (x) { var oc = outcome(x);
      return '<li><button type="button" class="linkbtn" data-act="scen" data-scen="' + x.scenario_id + '"><i class="oc ' + oc.cls + '" aria-hidden="true"></i>시나리오 · ' + esc(x.label) + ' <small class="muted">' + esc(x.modes.join("·") + " · " + x.edge_ids.length + "단계") + '</small></button></li>'; }).join("");
    $("occ-res").innerHTML = scHtml + (!q ? '<li class="muted">강의에서 들은 함수 이름이나 강의안 번호(예: 17.4)를 입력하세요</li>' : list.length ? list.map(function (o) {
      return '<li><button type="button" class="linkbtn" data-act="occ" data-occ="' + o.occurrence_id + '"><span class="dot ' + (o.pipeline_id === S.pipe && inScen(o.occurrence_id) ? "run" : "") + '"></span>' + esc(o.label) +
        ' <small class="muted">' + esc(laneLabel(o.lane)) + (o.pipeline_id !== S.pipe ? " · " + esc(pl[o.pipeline_id] || o.pipeline_id) : "") + (refOf(o) && refOf(o).toLowerCase().indexOf(q) !== -1 ? " · 강의안 " + esc(refOf(o)) : "") + '</small></button></li>';
    }).join("") : (scHtml ? "" : '<li class="muted">찾는 상자나 시나리오가 없어요</li>'));
  }
  $("modal-body").addEventListener("keydown", function (ev) {
    if (ev.target.id === "occ-q" && ev.key === "Enter") { var b = $("occ-res").querySelector("[data-act]"); if (b) b.click(); }
  });
  function helpModal() {
    var sec = function (n, t, items) { return '<section class="help-sec"><h3><em>' + n + '</em>' + t + '</h3><ul class="plain help">' + items.map(function (x) { return '<li><span class="hl-t">' + x[0] + '</span>' + x[1] + '</li>'; }).join("") + '</ul></section>'; };
    modal('<p class="kicker">도움말</p><h2 id="modal-title">이 탐색기 보는 법</h2>' +
      '<p class="help-lead">강의 코드가 <b>실제로 어떤 순서로 실행되는지</b> 눈으로 따라가는 곳이에요. 데이터는 튜터님이 공개한 실행 기록 그대로예요.</p>' +
      '<div class="help-grid">' +
      sec(1, "처음", [["학습 미션", "튜터님 권장 순서 6단계예요. 누르면 화면이 맞춰지고, 확인 질문을 풀어 본 뒤 직접 체크해요. 체크하면 알게 된 것을 정리해 줘요."],
        ["화면 위쪽", "챕터 → 지금 결과(HTTP·외부 호출) 순서예요. 경로·모드·시나리오는 결과 줄의 <b>바꾸기</b>로 펼쳐요."],
        ["모드", "<b>MOCK</b> 응답 모양만 · <b>FIXTURE</b> 가짜 데이터로 체인 끝까지 · <b>LIVE</b> 실제 서비스 경로(이 사이트는 실제로 부르지 않아요)."]]) +
      sec(2, "따라가기", [["재생", "▶ 재생이나 ←/→ 키로 한 단계씩 가요. 상자 왼쪽 위 숫자가 실행 순서예요."],
        ["상자와 선", "상자 안의 상자는 안에서 부르는 함수, 실선은 부르기, 점선은 결과 돌려주기예요."],
        ["구간 카드 · 단계 목록", "구간 카드를 누르면 그 구간 처음으로 가요. 단계 목록은 모든 단계를 문장으로 읽는 보기예요."],
        ["맞히기 · 갈림길", "다음 단계 맞히기를 켜면 다음 상자를 먼저 골라 봐요. 오류 시나리오에서는 정상과 갈라지는 단계를 알려 줘요."]]) +
      sec(3, "깊이 보기", [["설명 패널", "상자를 누르면 요약·앞뒤 흐름·자세히·코드 탭이 열려요. 패널 경계를 끌어 폭을 바꿔요."],
        ["블록 · 모드 비교", "블록을 누르면 그 기술을 쓰는 상자가 강조돼요. 모드 비교는 두 모드의 차이를 패널에서 보여 줘요."],
        ["용어 · TIP", "점선 밑줄과 <b>i</b>가 붙은 단어를 누르면 뜻이 떠요. TIP은 헷갈리는 짝 비교, 상단 <b>용어 사전</b>은 전체 모음이에요."],
        ["찾기 · 전체 화면", "<kbd>/</kbd> 로 함수 이름·강의안 번호(17.4)·오류(503)로 찾고, <kbd>F</kbd> 로 흐름도를 크게 봐요. <kbd>P</kbd> 는 화면 공유용 수업 화면이에요."],
        ["칸 넓히기", "재생하면 지금 단계가 오가는 칸만 넓어지고 나머지는 좁게 접혀요. 흐름도 아래 체크로 끌 수 있어요."]]) +
      sec(4, "복습", [["메모", "메모(M)를 켜고 흐름도를 누르면 그 자리에 메모가 붙어요. 이 브라우저에만 저장돼요."],
        ["복습 노트", "⋯ 메뉴나 챕터 완료 화면에서 미션·찾아본 용어·메모를 .md 파일로 받아요."],
        ["다시 올 때", "보던 곳과 미션 진행이 기억돼요. 주소의 # 뒤를 복사하면 같은 화면을 다시 열 수 있어요."]]) +
      '</div><p class="muted help-src">데이터 출처: <a href="' + BASE + '" target="_blank" rel="noopener">튜터님 Architecture Explorer</a> 공개 JSON. 이 페이지는 외부 서비스에 요청을 보내지 않습니다.</p>' +
      '<div class="modal-links"><button type="button" class="btn primary" data-act="coach">처음 안내 다시 보기</button><button type="button" class="btn" data-gloss-open="cmp-modes">용어 사전 열기</button></div>');
    $("modal").classList.add("m-wide");
  }

  // ---------- 보기 전환 ----------
  function setView(v) {
    S.view = v;
    $("explorer").hidden = v !== "explorer" || !D;
    $("tier2").hidden = $("tier3").hidden = v !== "explorer" || !D;
    $("mapview").hidden = v !== "map";
    $("view-explorer").setAttribute("aria-selected", v === "explorer");
    $("view-map").setAttribute("aria-selected", v === "map");
    if (v === "map") { KMapView.render(); }
    writeHash();
  }
  function openChapter(ch, opts) {
    opts = opts || {};
    var info = S.chapters.filter(function (c) { return c.chapter_id === ch; })[0];
    if (!info) return;
    if (info.status !== "PUBLISHED") { location.href="index.html#view=chapter&ch="+encodeURIComponent(ch); return; }
    if (ch === S.ch && D && cache[ch] === D && !opts.hash && !opts.block) { setView("explorer"); renderExplorer(); return; }
    S.ch = ch; renderChapters();
    if (!cache[ch]) $("loading").hidden = false;
    loadChapter(ch).then(function (d) {
      if (S.ch !== ch) return; D = d; $("loading").hidden = true;
      var h = opts.hash || {}; backRoute=U.returnRoute(h.back,ch); S.level=[1,2,3].includes(Number(h.level))?Number(h.level):3;
      var pipes = D.flow.pipelines.map(function (p) { return p.pipeline_id; });
      S.pipe = pipes.indexOf(h.pipeline) !== -1 ? h.pipeline : (pipes.indexOf("query") !== -1 ? "query" : pipes[0]);
      var avail = modesFor(S.pipe), hm = (h.mode || "").toUpperCase();
      S.mode = avail.indexOf(hm) !== -1 ? hm : (avail.indexOf(D.flow.default_mode) !== -1 ? D.flow.default_mode : avail[0]);
      var hs = scenariosOf(S.pipe, S.mode).filter(function (s) { return s.scenario_id === h.scenario; })[0];
      S.scen = (hs || defaultScenario(S.pipe, S.mode)).scenario_id;
      S.step = Math.max(0, Math.min(scen().edge_ids.length, parseInt(h.step, 10) || 0));
      S.node = D.occ[h.node] ? h.node : null;
      S.block = D.blk[h.block] ? h.block : null;
      if (opts.block && D.blk[opts.block]) { S.block = opts.block; S.node = null; }
      treeCache = null; defaultFold(); reveal(S.node);
      if (S.step) { var se = D.edge[scen().edge_ids[S.step - 1]]; if (se) { reveal(se.from); reveal(se.to); } }
      renderLegends();
      setView(opts.view || "explorer");
      renderExplorer();
      if(!WIN&&ch!=="ch02"&&!h.mission)setWorkspaceFocus(true);else setWorkspaceFocus(false);
      if(ch==="ch02"&&[1,2,3,4,5,6].includes(Number(h.mission))&&missionList().some(function(m){return m.n===Number(h.mission);}))applyMission(Number(h.mission));
      if (!WIN && window.matchMedia("(max-width: 820px)").matches && !S.listView) setListView(true);
      requestAnimationFrame(function () {
        sizeCanvas(); fit(); if (S.step) scrollToStep();restoreExplorerCamera();
      });
    }).catch(function (err) {
      $("loading").textContent = "튜터님 탐색기 데이터를 불러오지 못했습니다 (" + err.message + "). 잠시 뒤 새로고침해 주세요.";
    });
  }

  // ---------- 이벤트 ----------
  $("chapters").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-ch]"); if (b) openChapter(b.dataset.ch);
  });
  $("view-explorer").addEventListener("click", function () {
    var info = S.chapters.filter(function (c) { return c.chapter_id === S.ch; })[0];
    if (!D || (info && info.status !== "PUBLISHED")) { openChapter("ch02"); return; }
    setView("explorer"); renderExplorer();
  });
  $("view-map").addEventListener("click", function () { location.href="index.html#view=map&ch="+encodeURIComponent(S.ch); });
  $("brand").addEventListener("click", function (ev) { ev.preventDefault(); location.href="index.html"; });
  $("open-help").addEventListener("click", helpModal);
  $("open-verify").addEventListener("click", verifyModal);
  $("modal-close").addEventListener("click", function () { $("modal").close(); });
  $("modal").addEventListener("click", function (ev) {
    if (ev.target === $("modal")) { $("modal").close(); return; }
    var a = ev.target.closest("[data-act]"); if (!a) return;
    $("modal").close();
    if (a.dataset.act === "explore") openChapter(a.dataset.ch, { block: a.dataset.block });
    if (a.dataset.act === "focus") { S.focus = a.dataset.ch; KMapView.render(); writeHash(); }
    if (a.dataset.act === "changes") changesModal();
    if (a.dataset.act === "scen") { var sc = D.flow.scenarios.filter(function (x) { return x.scenario_id === a.dataset.scen; })[0]; if (sc) goTo(sc.pipeline_id, sc.modes.indexOf(S.mode) !== -1 ? S.mode : sc.modes[0], sc.scenario_id); }
    if (a.dataset.act === "occ") { S.blockView = "focus"; gotoOcc(a.dataset.occ); ensureDocked(); }
    if (a.dataset.act === "coach") setTimeout(startCoach, 100);
  });
  $("st-more").addEventListener("click", function () { S.more = !S.more; renderTier3(); sizeCanvas(); });
  $("timeline").addEventListener("click", function (ev) { var b = ev.target.closest("[data-step]"); if (b) { stop(); setStep(Number(b.dataset.step)); ensureDocked(); } });
  $("p-speed").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-speed]"); if (!b) return;
    S.speed = Number(b.dataset.speed) || 1;
    Array.prototype.forEach.call($("p-speed").children, function (x) { x.setAttribute("aria-checked", x === b); });
    if (S.playing) { stop(); togglePlay(); }
  });
  function setLesson(k) { S.lesson = k && S.lesson !== k ? k : null; renderFlow(); renderDetail(); }
  $("lesson-strip").addEventListener("click", function (ev) { var b = ev.target.closest("[data-lesson]"); if (b) setLesson(b.dataset.lesson); });

  // ---------- 상자 위에 잠깐 올리면 한 줄 요약 ----------
  (function () {
    var tip = $("hovertip"), timerT = null, cur = null;
    function hide() { clearTimeout(timerT); tip.hidden = true; cur = null; }
    $("flow-wrap").addEventListener("pointerover", function (ev) {
      var g = ev.target.closest("[data-occ]"), wrapC = $("flow-wrap").classList;
      if (ev.target.closest("#pins, #memo-pop, .canvas-tools, #tb-menu") || memoUI || S.tool !== "select" || wrapC.contains("dragging")) { hide(); return; }
      if (!g || g.dataset.occ === cur) { if (!g) hide(); return; }
      cur = g.dataset.occ; clearTimeout(timerT);
      var x = ev.clientX, y = ev.clientY;
      timerT = setTimeout(function () {
        var o = D.occ[cur]; if (!o || memoUI || S.tool !== "select") return; var sym = symOf(o);
        tip.innerHTML = '<b>' + esc(o.label) + '</b>' + (sym.description ? '<p>' + esc(firstSentence(sym.description)) + '</p>' : "") +
          (sym.input || sym.output ? '<p class="io-s"><span>받음</span> ' + esc(sym.input || "—") + '<br><span>내보냄</span> ' + esc(sym.output || "—") + '</p>' : "") +
          (function () { var gid = glFind(o.label + " " + (sym.description || ""))[0]; return gid ? '<p class="tip-g"><span class="gl-i" aria-hidden="true">i</span><span><b>' + esc(GLI[gid].t) + '</b> ' + esc(GLI[gid].s) + '</span></p>' : ""; })() +
          '<p class="tip-k">눌러서 자세히 보기</p>';
        tip.hidden = false;
        var r = $("flow-wrap").getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
        var lx = x - r.left + 16, ly = y - r.top + 18;
        if (lx + w > r.width - 8) lx = x - r.left - w - 12;
        if (ly + h > r.height - 64) ly = y - r.top - h - 12;
        tip.style.left = Math.max(8, lx) + "px"; tip.style.top = Math.max(HEADS, ly) + "px";
      }, 380);
    });
    $("flow-wrap").addEventListener("pointerleave", hide);
    $("flow-wrap").addEventListener("pointerdown", hide);
    $("flow-wrap").addEventListener("wheel", hide, { passive: true });
  })();

  // ---------- 메모 내보내기·불러오기 (파일은 내 컴퓨터에만) ----------
  $("tb-more").addEventListener("click", function (ev) {
    ev.stopPropagation(); var m = $("tb-menu"); m.hidden = !m.hidden; $("tb-more").setAttribute("aria-expanded", !m.hidden);
  });
  document.addEventListener("click", function (ev) { if (!ev.target.closest("#tb-menu, #tb-more")) { $("tb-menu").hidden = true; $("tb-more").setAttribute("aria-expanded", "false"); } });
  $("tb-menu").addEventListener("click", function (ev) {
    var a = ev.target.closest("[data-menu]"); if (!a) return;
    $("tb-menu").hidden = true;
    if (a.dataset.menu === "gloss") { glossModal(); return; }
    if (a.dataset.menu === "class") { setClass(true); return; }
    if (a.dataset.menu === "export") {
      var blob = new Blob([JSON.stringify({ app: "architecture-explorer", kind: "memos", version: 2, memos: memosAll() }, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = "내-메모-" + new Date().toISOString().slice(0, 10) + ".json"; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    if (a.dataset.menu === "md") mdExport();
    if (a.dataset.menu === "import") $("memo-file").click();
    if (a.dataset.menu === "coach") startCoach();
  });
  function mdExport() {
      var NL = String.fromCharCode(10), all = memosAll(), md = "# 복습 노트 · Architecture Explorer" + NL + NL + "_" + new Date().toLocaleDateString("ko-KR") + " 기준_" + NL + NL;
      if (D) {
        var m = msGet(), list = missionList(), cur = S.chapters.filter(function (x) { return x.chapter_id === S.ch; })[0];
        md += "## " + (cur ? chapLabel(cur) : S.ch) + " · 학습 미션 (" + list.filter(function (x) { return m.done[x.n]; }).length + " / " + list.length + ")" + NL + NL;
        list.forEach(function (x, i) {
          md += "- [" + (m.done[x.n] ? "x" : " ") + "] **" + (i + 1) + ". " + x.t + "**" + (m.done[x.n] ? " _(" + fmtTime(m.done[x.n]) + ")_" : "") + NL;
          if (m.done[x.n]) msLearn(x.n).lines.forEach(function (l) { md += "  - " + l + NL; });
        });
        md += NL;
      }
      if (D) { var mm = msGet(), rvs = [];
        (mm.miss || []).forEach(function (x) { rvs.push("- 맞히기 틀림 · " + x.st + "단계 · " + x.t); });
        missionList().forEach(function (x, i) { var r = (mm.qz || {})[x.n]; if (r && !r.ok) { var qq = msQuiz(x.n); rvs.push("- 확인 질문 틀림 · 미션 " + (i + 1) + " · " + (qq ? qq.q + " → 정답: " + qq.o[qq.a] : x.t)); } });
        if (rvs.length) md += "## 다시 볼 곳" + NL + NL + rvs.join(NL) + NL + NL; }
      var seen = glSeen(), ids = Object.keys(seen).filter(function (id) { return GLI[id]; }).sort(function (a, b) { return seen[a] - seen[b]; });
      if (ids.length) md += "## 찾아본 용어 (" + ids.length + "개)" + NL + NL + ids.map(function (id) { var g = GLI[id]; return "- **" + g.t + "** (" + g.en + ") — " + g.s; }).join(NL) + NL + NL;
      md += "## 내 메모" + NL + NL;
      var any = false;
      Object.keys(all).forEach(function (ch) {
        var l = (all[ch] || []).filter(function (m) { return m.text; }); if (!l.length) return;
        var dd = cache[ch]; any = true;
        md += "### " + ch.toUpperCase() + NL + NL + l.sort(function (x, y) { return x.t - y.t; }).map(function (m) {
          var where = m.occ && dd && dd.occ[m.occ] ? dd.occ[m.occ].label : "흐름도 빈 곳";
          return "- **" + where + "** — " + m.text.split(NL).join(" ") + " _(" + fmtTime(m.t) + ")_";
        }).join(NL) + NL + NL;
      });
      if (!any) md += "_아직 메모가 없어요. 도구 막대의 메모(M)로 흐름도에 붙일 수 있어요._" + NL;
      var b2 = new Blob([md], { type: "text/markdown" }), u2 = URL.createObjectURL(b2), l2 = document.createElement("a");
      l2.href = u2; l2.download = "복습-노트-" + new Date().toISOString().slice(0, 10) + ".md"; document.body.appendChild(l2); l2.click(); l2.remove();
      setTimeout(function () { URL.revokeObjectURL(u2); }, 1000);
  }
  $("memo-file").addEventListener("change", function () {
    var f = $("memo-file").files[0]; if (!f) return;
    f.text().then(function (txt) {
      var data = JSON.parse(txt), inc = (data && data.memos) || {}, cur = memosAll(), added = 0;
      Object.keys(inc).forEach(function (ch) {
        var have = {}; (cur[ch] = cur[ch] || []).forEach(function (m) { have[m.id] = 1; });
        (inc[ch] || []).forEach(function (m) { if (m && m.id && typeof m.text === "string" && !have[m.id]) { cur[ch].push(m); added++; } });
      });
      localStorage.setItem(MEMO_KEY, JSON.stringify(cur));
      placePins(); renderDetail();
      modal('<p class="kicker">내 메모</p><h2 id="modal-title">메모 ' + added + '개를 불러왔어요</h2><p class="desc">이미 있던 메모는 그대로 두고 새 메모만 더했습니다.</p>');
    }).catch(function () {
      modal('<p class="kicker">내 메모</p><h2 id="modal-title">불러오지 못했어요</h2><p class="desc">이 탐색기에서 내보낸 메모 파일(.json)인지 확인해 주세요.</p>');
    });
    $("memo-file").value = "";
  });

  // ---------- 처음 안내 (3단계) ----------
  var COACH = [
    { sel: "#tier2", title: "1 · 무엇을 볼지 고르기", body: "경로는 어떤 기능인지, 모드는 어떻게 실행했는지, 시나리오는 어떤 결과였는지입니다. 처음이라면 Query · FIXTURE · 정상 답변 그대로 시작하세요." },
    { sel: "#timeline", title: "2 · 순서대로 따라가기", body: "▶ 재생이나 → 키로 한 단계씩 넘어갑니다. 아래 카드는 실행을 구간(route, retrieve, generate_answer …)으로 나눈 것이라, 누르면 그 구간 처음으로 바로 갑니다." },
    { sel: "#flow-wrap", title: "3 · 상자 눌러 보기", body: "상자 안의 상자는 안에서 부르는 함수입니다. 상자를 누르면 오른쪽에 요약과 코드가 열리고, M을 누르면 원하는 자리에 내 메모를 붙일 수 있어요." }
  ];
  function startCoach(i) {
    i = i || 0;
    var c = COACH[i], el = c && document.querySelector(c.sel), box = $("coach");
    if (!c || !el || S.view !== "explorer") { box.hidden = true; try { localStorage.setItem("edu-coach-v1", "1"); } catch (e) {} return; }
    el.scrollIntoView({ block: "nearest" });
    var r = el.getBoundingClientRect(), pad = 6, H = window.innerHeight;
    var hole = { l: r.left - pad, t: Math.max(4, r.top - pad), w: r.width + pad * 2, h: Math.min(r.height + pad * 2, H * 0.6) };
    box.hidden = false;
    box.innerHTML = '<div class="coach-hole" style="left:' + hole.l + 'px;top:' + hole.t + 'px;width:' + hole.w + 'px;height:' + hole.h + 'px"></div>' +
      '<div class="coach-card" role="dialog" aria-modal="true" aria-labelledby="coach-t"><p class="kicker">처음 안내 · ' + (i + 1) + ' / ' + COACH.length + '</p><h3 id="coach-t">' + c.title + '</h3><p>' + c.body + '</p>' +
      '<div class="coach-acts"><button type="button" class="link-btn" data-coach="skip">건너뛰기</button>' +
      (i ? '<button type="button" class="btn" data-coach="' + (i - 1) + '">이전</button>' : "") +
      '<button type="button" class="btn primary" data-coach="' + (i + 1) + '">' + (i === COACH.length - 1 ? "시작하기" : "다음") + '</button></div></div>';
    var card = box.querySelector(".coach-card"), ch = card.offsetHeight, cw = card.offsetWidth;
    var top = hole.t + hole.h + 12; if (top + ch > H - 12) top = Math.max(12, hole.t - ch - 12);
    if (top + ch > H - 12) top = Math.max(12, hole.t + 24);
    card.style.top = top + "px"; card.style.left = Math.max(12, Math.min(window.innerWidth - cw - 12, hole.l + 12)) + "px";
    card.querySelector(".btn.primary").focus();
  }
  $("coach").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-coach]"); if (!b) return;
    if (b.dataset.coach === "skip") startCoach(99); else startCoach(Number(b.dataset.coach));
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !$("coach").hidden) startCoach(99); });

  $("pipelines").addEventListener("click", function (ev) { var b = ev.target.closest("[data-pipe]"); if (b) withUndo(function () { setPipe(b.dataset.pipe); }); });
  $("modes").addEventListener("click", function (ev) { var b = ev.target.closest("[data-mode]"); if (b && !b.disabled) withUndo(function () { setMode(b.dataset.mode); }); });

  $("scen-btn").addEventListener("click", function () { if ($("scen-list").hidden) openDD(); else closeDD(); });
  $("scen-btn").addEventListener("keydown", function (ev) { if (ev.key === "ArrowDown") { ev.preventDefault(); openDD(); } });
  $("scen-list").addEventListener("click", function (ev) { var li = ev.target.closest("[data-scen]"); if (li) withUndo(function () { setScen(li.dataset.scen); }); });
  $("scen-list").addEventListener("keydown", function (ev) {
    var opts = Array.prototype.slice.call($("scen-list").querySelectorAll('[role="option"]'));
    var i = opts.indexOf(document.activeElement);
    if (ev.key === "ArrowDown") { ev.preventDefault(); (opts[i + 1] || opts[0]).focus(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); (opts[i - 1] || opts[opts.length - 1]).focus(); }
    else if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); if (opts[i]) setScen(opts[i].dataset.scen); $("scen-btn").focus(); }
    else if (ev.key === "Escape" || ev.key === "Tab") { closeDD(); $("scen-btn").focus(); }
  });
  document.addEventListener("click", function (ev) { if (!ev.target.closest("#scen-dd")) closeDD(); });

  $("p-first").addEventListener("click", function () { stop(); setStep(0); });
  $("p-prev").addEventListener("click", function () { stop(); setStep(S.step - 1); ensureDocked(); });
  $("p-next").addEventListener("click", function () { stop(); setStep(S.step + 1); ensureDocked(); });
  $("p-play").addEventListener("click", togglePlay);
  $("z-in").addEventListener("click", function () { zoomCenter(S.zoom * 1.2); });
  $("z-out").addEventListener("click", function () { zoomCenter(S.zoom / 1.2); });
  $("z-val").addEventListener("click", function () { zoomCenter(1); });
  $("z-fit").addEventListener("click", fit);
  function setTool(t) {
    S.tool = t;
    $("tb-select").setAttribute("aria-pressed", t === "select");
    $("tb-hand").setAttribute("aria-pressed", t === "hand");
    $("tb-memo").setAttribute("aria-pressed", t === "memo");
    $("flow-wrap").classList.toggle("tool-hand", t === "hand");
    $("flow-wrap").classList.toggle("tool-memo", t === "memo");
  }
  $("tb-select").addEventListener("click", function () { setTool("select"); });
  $("tb-hand").addEventListener("click", function () { setTool("hand"); });
  $("tb-memo").addEventListener("click", function () { setTool(S.tool === "memo" ? "select" : "memo"); });
  $("pins").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-memo]"); if (!b) return;
    ev.stopPropagation();
    if (memoUI && memoUI.id === b.dataset.memo && memoUI.mode === "view") closeMemo(); else openMemo(b.dataset.memo, "view");
  });
  $("memo-pop").addEventListener("click", function (ev) {
    if (ev.target.closest("#memo-save")) { saveMemo(); return; }
    var a = ev.target.closest("[data-mact]"); if (!a || !memoUI) return;
    var act = a.dataset.mact;
    if (act === "close") closeMemo();
    else if (act === "edit") { memoUI.mode = "edit"; renderMemoPop(); }
    else if (act === "del") { memoUI.mode = "confirm"; renderMemoPop(); }
    else if (act === "view") { memoUI.mode = "view"; renderMemoPop(); }
    else if (act === "del-yes") { memoDel(memoUI.id); closeMemo(); renderDetail(); }
  });
  $("memo-pop").addEventListener("input", syncSend);
  $("memo-pop").addEventListener("keydown", function (ev) {
    if (ev.target.id !== "memo-ta") return;
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); saveMemo(); }
    if (ev.key === "Escape") { ev.preventDefault(); closeMemo(); }
  });
  (function () {
    var wrap = $("flow-wrap"), drag = null, moved = false, space = false;
    function hand() { return S.tool === "hand" || space; }
    function ui(t) { return t.closest(".canvas-tools, .memo-pop, .pins, .minimap, .tb-menu"); }
    wrap.addEventListener("pointerdown", function (ev) {
      if ((ev.button !== 0 && ev.button !== 1) || ui(ev.target)) return;
      if (S.tool === "memo" && !space && ev.button === 0) return; // 메모 도구: 누른 자리에 붙이기
      if (!hand() && ev.button === 0 && ev.target.closest(".nd, .edge, .tag, .fold")) return; // 선택 도구: 상자 누르기
      drag = { x: ev.clientX, y: ev.clientY, tx: S.tx, ty: S.ty, id: ev.pointerId }; moved = false;
      if (ev.button === 1) ev.preventDefault();
    });
    wrap.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!moved) { moved = true; wrap.classList.add("dragging"); try { wrap.setPointerCapture(drag.id); } catch (e) {} }
      S.tx = drag.tx + dx; S.ty = drag.ty + dy; applyPan();
    });
    function end() { drag = null; wrap.classList.remove("dragging"); }
    wrap.addEventListener("pointerup", end); wrap.addEventListener("pointercancel", end);
    // 끌고 난 뒤, 또는 손 도구일 때의 클릭은 상자 선택으로 치지 않는다
    wrap.addEventListener("click", function (ev) {
      if (ui(ev.target)) return;
      if (moved || hand()) { ev.stopPropagation(); ev.preventDefault(); moved = false; return; }
      if (S.tool === "memo") {
        ev.stopPropagation(); ev.preventDefault();
        var r = wrap.getBoundingClientRect(), cx = (ev.clientX - r.left - S.tx) / S.zoom, cy = (ev.clientY - r.top - S.ty) / S.zoom;
        if (ev.clientY - r.top < HEADS || !layoutCache || cx < 0 || cy < 0 || cx > layoutCache.W || cy > layoutCache.H) return;
        var g = ev.target.closest("[data-occ]");
        newMemoAt(cx, cy, g ? g.dataset.occ : null); return;
      }
      if (memoUI && !ev.target.closest(".nd, .edge, .tag, .fold")) closeMemo();
    }, true);
    wrap.addEventListener("wheel", function (ev) {
      if (ev.target.closest(".memo-pop")) return;
      ev.preventDefault(); // 캔버스 안에서는 페이지 대신 캔버스가 움직인다
      var k = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? wrap.clientHeight : 1, dx = ev.deltaX * k, dy = ev.deltaY * k;
      if (ev.ctrlKey || ev.metaKey) { // 브라우저 화면 확대 대신 흐름도만 확대 (트랙패드 집기 포함)
        var r = wrap.getBoundingClientRect();
        zoomAt(ev.clientX - r.left, ev.clientY - r.top, S.zoom * Math.exp(-dy * 0.0022)); return;
      }
      if (ev.shiftKey && !dx) { dx = dy; dy = 0; }
      S.tx -= dx; S.ty -= dy; applyPan();
    }, { passive: false });
    document.addEventListener("keydown", function (ev) {
      if (S.view !== "explorer" || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || $("modal").open) return;
      if (ev.key === " " && !/BUTTON|A/.test(ev.target.tagName) && !ev.target.closest("[role=button]")) {
        ev.preventDefault(); if (!space) { space = true; wrap.classList.add("tool-hand"); }
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === "v" || ev.key === "V") setTool("select");
      if (ev.key === "h" || ev.key === "H") setTool("hand");
      if (ev.key === "m" || ev.key === "M" || ev.key === "c" || ev.key === "C") setTool("memo");
      if (ev.key === "Escape") { if (memoUI) closeMemo(); else if (S.tool !== "select") setTool("select"); }
    });
    document.addEventListener("keyup", function (ev) {
      if (ev.key === " " && space) { space = false; wrap.classList.toggle("tool-hand", S.tool === "hand"); }
    });
    window.addEventListener("resize", function () { if (D && S.view === "explorer") { sizeCanvas(); if (!S.listView && fitLanes()) renderFlow(); } placePlayer(); });
  })();
  $("hide-skip").addEventListener("change", function () { S.hideSkip = $("hide-skip").checked; renderFlow(); });
  $("show-ret").addEventListener("change", function () { S.showRet = $("show-ret").checked; renderFlow(); });
  S.laneFocus = (function () { try { return localStorage.getItem("edu-lane-focus") !== "0"; } catch (e) { return true; } })();
  $("lane-focus").checked = S.laneFocus;
  $("lane-focus").addEventListener("change", function () { S.laneFocus = $("lane-focus").checked; try { localStorage.setItem("edu-lane-focus", S.laneFocus ? "1" : "0"); } catch (e) {} renderFlow(); scrollToStep(); });
  $("fold-all").addEventListener("click", function () {
    var anyFold = Object.keys(S.fold).some(function (x) { return S.fold[x]; });
    if (anyFold) S.fold = {}; else defaultFold();
    renderFlow();
  });

  function selectNode(id) {
    S.node = id; S.block = null; reveal(id); msCheck();
    renderFlow(); renderBlocks(); renderDetail(); writeHash();
  }
  function selectBlock(id, toggle, stay) {
    S.block = toggle && S.block === id ? null : id; S.node = null;
    renderFlow(); renderBlocks(); renderDetail(); writeHash();
    if (S.block) focusBlock(stay);
  }
  // 고른 블록을 쓰는 상자들이 한눈에 보이게 흐름도를 옮기고 맞춘다
  // stay: 페이지는 그대로 두고 흐름도 안에서만 옮김 (미션에서 부를 때 — 미션 안내를 읽는 중이라)
  function focusBlock(stay) {
    if (S.listView) return;
    var els = document.querySelectorAll("#flow .nd.hl"); if (!els.length) return;
    if (!stay) ensureDocked();
    requestAnimationFrame(function () {
      var wr = $("flow-wrap").getBoundingClientRect(), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      Array.prototype.forEach.call(els, function (el) {
        var r = el.getBoundingClientRect(); if (!r.width) return;
        x0 = Math.min(x0, (r.left - wr.left - S.tx) / S.zoom); y0 = Math.min(y0, (r.top - wr.top - S.ty) / S.zoom);
        x1 = Math.max(x1, (r.right - wr.left - S.tx) / S.zoom); y1 = Math.max(y1, (r.bottom - wr.top - S.ty) / S.zoom);
      });
      if (x1 < x0) return;
      var aw = wr.width - drawerOver() - 64, ah = wr.height - HEADS - 96;
      S.zoom = Math.max(0.5, Math.min(1, aw / (x1 - x0), ah / (y1 - y0)));
      S.tx = 32 + (aw - (x1 - x0) * S.zoom) / 2 - x0 * S.zoom;
      S.ty = HEADS + 16 + Math.max(0, (ah - (y1 - y0) * S.zoom) / 2) - y0 * S.zoom;
      applyPan();
    });
  }
  $("flow").addEventListener("click", function (ev) {
    var f = ev.target.closest("[data-fold]");
    if (f) { var id = f.dataset.fold; if (S.fold[id]) delete S.fold[id]; else S.fold[id] = true; renderFlow(); return; }
    var g0 = ev.target.closest("[data-occ]");
    if (S.quiz && !S.playing && g0) { quizPick(g0.dataset.occ); return; }
    var t = ev.target.closest("[data-step]");
    if (t) { stop(); setStep(Number(t.dataset.step)); return; }
    var g = ev.target.closest("[data-occ]");
    if (g) selectNode(g.dataset.occ);
  });
  $("flow").addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    var f = ev.target.closest("[data-fold]");
    if (f) { ev.preventDefault(); var id = f.dataset.fold; if (S.fold[id]) delete S.fold[id]; else S.fold[id] = true; renderFlow(); return; }
    var g = ev.target.closest("[data-occ]");
    if (g) { ev.preventDefault(); selectNode(g.dataset.occ); }
  });
  $("block-strip").addEventListener("click", function (ev) {
    if (ev.target.closest("#bs-toggle")) { S.bsOpen = !S.bsOpen; try { localStorage.setItem("edu-bs-open", S.bsOpen ? "1" : ""); } catch (e) {} renderBlocks(); sizeCanvas(); return; }
    if (ev.target.closest("#blocks-all")) { S.blockView = S.blockView === "all" ? "focus" : "all"; renderBlocks(); if (S.blockView === "focus") { renderFlow(); sizeCanvas(); } return; }
    if (ev.target.closest("#blocks-win")) {
      var w = window.open(location.pathname + "?win=blocks" + location.hash, "edu-workspace-blocks", "popup,left=0,top=0,width=" + Math.max(1120, (screen.availWidth || 1440) - 16) + ",height=" + Math.max(720, (screen.availHeight || 900) - 40));
      if (w) w.focus(); setTimeout(syncOut, 600); return;
    }
    var b = ev.target.closest("[data-block]"); if (b) selectBlock(b.dataset.block, true);
  });
  $("blocks").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-block]"); if (!b) return;
    if (WIN && chan) { chan.postMessage({ type: "block", id: b.dataset.block }); return; } // 새 창: 메인 창에서 고르게
    selectBlock(b.dataset.block, true);
  });
  $("drawer-close").addEventListener("click", function () { S.node = null; S.block = null; S.cmp = null; renderFlow(); renderBlocks(); renderDetail(); writeHash(); });
  $("detail").addEventListener("click", function (ev) {
    var dt = ev.target.closest("[data-dtab]"); if (dt) { S.dtab = dt.dataset.dtab; renderDetail(); var nb = document.querySelector('[data-dtab="' + S.dtab + '"]'); if (nb) nb.focus(); return; }
    var lz = ev.target.closest("[data-lesson]"); if (lz) { setLesson(lz.dataset.lesson); return; }
    var mo = ev.target.closest("[data-memo-open]");
    if (mo) { var mm = memosOf().filter(function (x) { return x.id === mo.dataset.memoOpen; })[0]; if (mm) { scrollToMemo(mm); openMemo(mm.id, mo.dataset.mode); } return; }
    var ma = ev.target.closest("[data-memo-add]");
    if (ma) { var p = layoutCache.pos[ma.dataset.memoAdd]; if (p) { newMemoAt(p.x + p.w - 6, p.y + 4, ma.dataset.memoAdd); scrollToMemo(memoUI.draft); } return; }
    var t = ev.target.closest("[data-step]"); if (t) { stop(); S.blockView = "focus"; setStep(Number(t.dataset.step)); return; }
    var gt = ev.target.closest("[data-goto]");
    if (gt) { gotoOcc(gt.dataset.goto); return; }
    var o = ev.target.closest("[data-occ]"); if (o) { S.blockView = "focus"; renderBlocks(); selectNode(o.dataset.occ); scrollToStep(); return; }
    var b = ev.target.closest("[data-block]"); if (b) selectBlock(b.dataset.block, false);
  });
  document.addEventListener("keydown", function (ev) {
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || $("modal").open) return;
    if (S.view === "map" && ev.key === "/") { ev.preventDefault(); $("map-q").focus(); return; }
    if (S.view === "explorer" && D && ev.key === "/") { ev.preventDefault(); findModal(); return; }
    if (S.view !== "explorer" || !D || !$("scen-list").hidden) return;
    if (ev.key === "ArrowRight") { ev.preventDefault(); stop(); setStep(S.step + 1); ensureDocked(); }
    if (ev.key === "ArrowLeft") { ev.preventDefault(); stop(); setStep(S.step - 1); }
  });

  $("resume").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-resume]"); if (!b) return;
    $("resume").hidden = true;
    if (b.dataset.resume !== "go") { writeHash(); return; }
    var h = {}; LAST.h.split("&").forEach(function (kv) { var p = kv.split("="); if (p[0]) h[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ""); });
    openChapter(h.ch || S.ch, { hash: h });
  });
  $("branch").addEventListener("click", function (ev) { var b = ev.target.closest("[data-step]"); if (b) { stop(); setStep(Number(b.dataset.step)); } });
  $("quiz-bar").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-quiz]"); if (!b) return;
    if (b.dataset.quiz === "restart") { S.score = { ok: 0, n: 0 }; S.quizMsg = null; setStep(0); return; }
    var t = quizTarget(); if (!t) return;
    msMiss(S.step + 1); S.score.n++; S.quizTry = 0; S.quizMsg = { ok: false, text: "정답은 <b>" + esc(shortName(D.occ[t].label)) + "</b>였어요" }; setStep(S.step + 1);
  });
  $("p-quiz").addEventListener("click", function () {
    S.quiz = !S.quiz; S.quizMsg = null; S.quizTry = 0; stop();
    if (S.quiz && S.step >= scen().edge_ids.length) setStep(0); else renderFlow();
  });
  $("v-flow").addEventListener("click", function () { setListView(false); });
  $("v-list").addEventListener("click", function () { setListView(true); });
  $("step-list").addEventListener("click", function (ev) { var b = ev.target.closest("[data-step]"); if (b) { stop(); setStep(Number(b.dataset.step)); } });
  (function () {
    var mm = $("minimap"), down = false;
    function go(ev) {
      var r = mm.getBoundingClientRect(), sz = wrapSize(), cx = (ev.clientX - r.left) / mmK, cy = (ev.clientY - r.top) / mmK;
      S.tx = sz.w / 2 - cx * S.zoom; S.ty = (HEADS + sz.h) / 2 - cy * S.zoom; applyPan();
    }
    mm.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); down = true; try { mm.setPointerCapture(ev.pointerId); } catch (e) {} go(ev); });
    mm.addEventListener("pointermove", function (ev) { if (down) go(ev); });
    mm.addEventListener("pointerup", function () { down = false; });
    mm.addEventListener("pointercancel", function () { down = false; });
  })();
  // ---------- 학습 미션 · 모드 비교 ----------
  $("missions").addEventListener("click", function (ev) {
    var a = ev.target.closest("[data-ms-act]"), a0 = a;
    if (a) {
      var act = a.dataset.msAct;
      if (act === "fold") { var m = msGet(); m.fold = !m.fold; msSave(m); renderMissions(); sizeCanvas(); }
      if (act === "cmp") { if (S.cmp) { S.cmp = null; renderFlow(); renderDetail(); } else openCompare(["MOCK", "FIXTURE"]); }
      if (act === "live") applyMission(4);
      if (act === "check") msToggle(msGet().cur);
      if (act === "mq") msAnswer(Number(a.dataset.i));
      if (act === "mq-reset") { var mr = msGet(); if (mr.qz) delete mr.qz[mr.cur]; msSave(mr); renderMissions(); }
      if (act === "live-step") { var ls = Number(a.dataset.s); goTo(mainPipe(), a.dataset.mode || "LIVE"); setStep(ls); ensureDocked(); }
      if (act === "revisit") { var rv = D.flow.scenarios.filter(function (x) { return x.scenario_id === a.dataset.scen; })[0]; if (rv) { S.finHide = true; goTo(rv.pipeline_id, rv.modes.indexOf(S.mode) !== -1 ? S.mode : rv.modes[0], rv.scenario_id); setStep(Number(a.dataset.step)); ensureDocked(); } }
      if (act === "fin") { S.finHide = false; renderMissions(); }
      if (act === "fin-hide") { S.finHide = true; renderMissions(); }
      if (act === "md") mdExport();
      if (act === "next-ch") openChapter(a.dataset.ch);
      if (act === "quiz") $("p-quiz").click();
      return;
    }
    var st = ev.target.closest("[data-step]"); if (st) { stop(); setStep(Number(st.dataset.step)); ensureDocked(); return; }
    var oc = ev.target.closest("[data-occ]"); if (oc) { selectNode(oc.dataset.occ); scrollToStep(); ensureDocked(); return; }
    var sc = ev.target.closest("[data-ms-scen]"); if (sc) { goTo(mainPipe(), D.flow.default_mode, sc.dataset.msScen); return; }
    if (a0 && a0.dataset.msAct === "check") return;
    var b = ev.target.closest("[data-ms]"); if (b) { S.finHide = true; withUndo(function () { applyMission(Number(b.dataset.ms)); }); }
  });
  $("open-compare").addEventListener("click", function () { if (S.cmp) { S.cmp = null; renderFlow(); renderDetail(); } else openCompare(); });
  $("compare").addEventListener("click", function (ev) {
    if (ev.target.closest("[data-cmp-close]")) { S.cmp = null; renderFlow(); renderDetail(); return; }
    var p = ev.target.closest("[data-cmp-pair]"); if (p) { openCompare(p.dataset.cmpPair.split(",")); return; }
    var g = ev.target.closest("[data-cmp-go]"); if (g) { setMode(g.dataset.cmpGo); return; }
    var o = ev.target.closest("[data-cmp-occ]");
    if (o) {
      var mode = o.dataset.cmpMode;
      if (S.mode !== mode || S.scen !== defaultScenario(S.pipe, mode).scenario_id) { S.mode = mode; S.scen = defaultScenario(S.pipe, mode).scenario_id; S.step = 0; stop(); renderExplorer(); }
      selectNode(o.dataset.cmpOcc); scrollToStep(); ensureDocked();
    }
  });
  $("detail").addEventListener("click", function (ev) {
    var a = ev.target.closest("a.src"); if (a && S.node && D.occ[S.node]) msCode(D.occ[S.node].symbol_id);
  }, true);

  // ---------- 전체 화면: 흐름도와 설명만 ----------
  function setClass(on) {
    document.body.classList.toggle("cls", on);
    if (on !== !!S.fs) setFs(on);
    if (on) { S.zoom = Math.min(1.4, S.zoom * 1.25); applyPan(); scrollToStep(); toast("수업 화면이에요. 흐름도와 단계 문장만 크게 보여요 · <kbd>Esc</kbd> 또는 <kbd>P</kbd>로 나가기", 5000); }
    else fit();
  }
  function setFs(on) {
    if (!on) document.body.classList.remove("cls");
    S.fs = on; document.body.classList.toggle("fs", on);
    $("tb-fs").setAttribute("aria-pressed", on); $("tb-fs").setAttribute("aria-label", on ? "전체 화면 끝내기" : "전체 화면");
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {});
    if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    requestAnimationFrame(function () { window.scrollTo(0, on ? 0 : window.scrollY); sizeCanvas(); if (on) window.scrollTo(0, $("dock").getBoundingClientRect().top + window.scrollY); });
  }
  $("ws-fit-node").addEventListener("click",function(){if(S.level!==3&&levelGraph){levelGraph.fit();return;}if(S.node&&layoutCache){reveal(S.node);renderFlow();showBox(S.node);}else fit();});
  function setWorkspaceFocus(on){document.body.classList.toggle("ws-focus",on);$("ws-focus").textContent=on?"학습 안내 펼치기":"캔버스 집중";$("ws-focus").setAttribute("aria-pressed",String(on));} $("ws-focus").addEventListener("click",function(){setWorkspaceFocus(!document.body.classList.contains("ws-focus"));sizeCanvas();ensureDocked();});
  $("tb-fs").addEventListener("click", function () { setFs(!S.fs); });
  document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && S.fs) setFs(false); else sizeCanvas(); });
  document.addEventListener("keydown", function (ev) {
    if (S.view !== "explorer" || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || $("modal").open || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === "f" || ev.key === "F") setFs(!S.fs);
    if (ev.key === "p" || ev.key === "P") setClass(!document.body.classList.contains("cls"));
    if (ev.key === "Escape" && S.fs && !document.fullscreenElement) setFs(false);
  });

  // ---------- 설명 패널 폭 조절 ----------
  (function () {
    var grip = $("dw-grip"), dragging = false;grip.setAttribute("aria-valuemin","320");grip.setAttribute("aria-valuemax","760");grip.setAttribute("aria-valuenow","420");
    function setW(w) {
      w = Math.round(Math.max(320, Math.min(Math.min(760, window.innerWidth - 480), w)));
      document.documentElement.style.setProperty("--dw", w + "px");grip.setAttribute("aria-valuenow",String(w));
      try { localStorage.setItem("edu-dw", w); } catch (e) {}
      sizeCanvas();
    }
    try { var w0 = Number(localStorage.getItem("edu-dw")); if (w0) setW(w0); } catch (e) {}
    grip.addEventListener("pointerdown", function (ev) { dragging = true; grip.setPointerCapture(ev.pointerId); document.body.classList.add("dw-drag"); ev.preventDefault(); });
    grip.addEventListener("pointermove", function (ev) { if (dragging) setW(window.innerWidth - ev.clientX); });
    function end() { dragging = false; document.body.classList.remove("dw-drag"); }
    grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
    grip.addEventListener("keydown", function (ev) {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      ev.preventDefault(); ev.stopPropagation(); setW($("drawer").offsetWidth + (ev.key === "ArrowLeft" ? 40 : -40));
    });
  })();

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (D && S.view === "explorer") renderFlow(); });

  // ---------- 지식지도 ----------
  var KMapView = (function () {
    var vb = null, drag = null, nodes = [], byId = {};
    var C = { x: 0, y: 0 };

    function chap(id) { return S.chapters.filter(function (c) { return c.chapter_id === id; })[0]; }
    function chNum(id) { var c = chap(id); return c ? c.number : 0; }

    // 서말처럼: 가운데 챕터 하나와 그 개념만 또렷하게, 나머지 챕터는 흐리게 뒤에 둔다.
    function build() {
      nodes = []; byId = {};
      var F = S.focus, fNum = chNum(F);
      var add = function (n) { nodes.push(n); byId[n.id] = n; };
      var hasK = function (id) { return KMAP.concepts.some(function (k) { return k.ch === id; }); };
      add({ id: F, type: "ch", ch: F, x: 0, y: 0, role: "focus" });
      var colL = [], colR = [];
      S.chapters.forEach(function (c) {
        if (c.chapter_id === F) return;
        var d = c.number - fNum, role = d < 0 ? "prev" : "other";
        if (hasK(c.chapter_id)) add({ id: c.chapter_id, type: "ch", ch: c.chapter_id, x: 820 * (d < 0 ? -1 : 1) * Math.min(Math.abs(d), 2), y: d < 0 ? 40 : -40, role: role, cluster: true });
        else (d < 0 ? colL : colR).push(c);
      });
      // 개념이 아직 없는 챕터는 바깥쪽 세로 줄에 작게
      [[colL, -1], [colR, 1]].forEach(function (pair) {
        var list = pair[0], side = pair[1], n = list.length;
        list.forEach(function (c, i) {
          add({ id: c.chapter_id, type: "ch", ch: c.chapter_id, x: side * 640, y: (i - (n - 1) / 2) * 62, role: side < 0 ? "prev" : "next", col: true });
        });
      });
      var groups = {};
      KMAP.concepts.forEach(function (k) { (groups[k.ch] = groups[k.ch] || []).push(k); });
      Object.keys(groups).forEach(function (ch) {
        var list = groups[ch], host = byId[ch]; if (!host) return;
        var focus = ch === F, rx = focus ? 320 : 210, ry = focus ? 255 : 175;
        list.forEach(function (k, i) {
          var ang = -Math.PI / 2 + (i + 0.5) * (2 * Math.PI / list.length);
          add({ id: k.id, type: "k", ch: ch, k: k, x: host.x + rx * Math.cos(ang), y: host.y + ry * Math.sin(ang), ang: ang, role: focus ? "focus" : host.role });
        });
      });
    }

    function label(n) {
      if (n.type === "ch") { var c = chap(n.ch); return "Chapter " + (c.number < 10 ? "0" : "") + c.number + " · " + c.title; }
      return n.k.label;
    }
    function ln(a, b, cls, mk, shrink) {
      var dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy) || 1, s = shrink || 0;
      return '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + (b.x - dx / L * s) + '" y2="' + (b.y - dy / L * s) + '" class="' + cls + '"' + (mk ? ' marker-end="url(#mh-' + mk + ')"' : "") + '/>';
    }

    function render() {
      build();
      renderFocus(); renderList();
      var F = S.focus, sel = S.mapSel, q = ($("map-q").value || "").trim().toLowerCase();
      var back = "", front = "";
      // 챕터 사이: 앞 챕터 → 가운데 → 다음 챕터 (붉은 선 하나씩)
      nodes.forEach(function (n) {
        if (n.type !== "ch" || !n.cluster) return;
        back += n.role === "prev" ? ln(n, byId[F], "m-chain", "cross", 34) : ln(byId[F], n, "m-chain dim", "cross", 22);
      });
      // 개념 → 자기 챕터 (서말처럼 화살표가 가운데로 모인다)
      nodes.forEach(function (n) {
        if (n.type !== "k") return;
        var h = byId[n.ch], line = ln(n, h, "m-own r-" + n.role + (sel === n.id ? " on" : ""), n.role === "focus" ? "focus" : "dim", n.ch === F ? 26 : 16);
        if (n.ch === F) front += line; else back += line;
      });
      // 개념끼리 챕터를 넘는 연결은 하나를 골랐을 때만 보여 준다
      if (sel) KMAP.links.forEach(function (l) {
        if (l[0] !== sel && l[1] !== sel) return;
        var a = byId[l[0]], b = byId[l[1]]; if (a && b) front += ln(a, b, "m-cross on", "cross", 10);
      });
      var ns = nodes.map(function (n) {
        var focusCh = n.type === "ch" && n.role === "focus";
        var size = n.type === "ch" ? (focusCh ? 44 : n.cluster ? 26 : 12) : (n.role === "focus" ? 16 : 11);
        var lb = label(n), match = q && lb.toLowerCase().indexOf(q) !== -1;
        var cls = "mn t-" + n.type + " r-" + n.role + (n.col ? " col" : "") + (sel === n.id ? " sel" : "") + (match ? " match" : "") +
          (n.type === "ch" && chap(n.ch).status !== "PUBLISHED" ? " prep" : "");
        var tx = n.x, ty = n.y - size / 2 - 9, anchor = "middle";
        if (n.type === "k") {
          var cx = Math.cos(n.ang), cy = Math.sin(n.ang);
          if (Math.abs(cx) > 0.2) { anchor = cx > 0 ? "start" : "end"; tx = n.x + (cx > 0 ? 1 : -1) * (size / 2 + 8); ty = n.y + 5; }
          else if (cy > 0) ty = n.y + size / 2 + 20;
        } else if (n.col) { anchor = n.x > 0 ? "start" : "end"; tx = n.x + (n.x > 0 ? 14 : -14); ty = n.y + 5; }
        else if (focusCh) ty = n.y - size / 2 - 14;
        return '<g class="' + cls + '" data-id="' + n.id + '" tabindex="0" role="button" aria-label="' + esc(lb) + '">' +
          '<rect x="' + (n.x - size / 2) + '" y="' + (n.y - size / 2) + '" width="' + size + '" height="' + size + '"/>' +
          '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anchor + '">' + esc(lb) + '</text></g>';
      });
      var mk = ["focus", "dim", "cross"].map(function (r) {
        return '<marker id="mh-' + r + '" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="mk-' + r + '"/></marker>';
      }).join("");
      if (!vb) focusView();
      var svg = $("map");
      svg.setAttribute("viewBox", vb.join(" "));
      // 흐린 것(다른 챕터)을 먼저, 가운데 챕터를 나중에 그린다
      var dimNodes = ns.filter(function (x, i) { return nodes[i].ch !== F; }).join("");
      var focusNodes = ns.filter(function (x, i) { return nodes[i].ch === F; }).join("");
      svg.innerHTML = '<defs>' + mk + '</defs><g class="m-back">' + back + dimNodes + '</g>' + front + focusNodes;
      $("map-legend").innerHTML =
        '<li><i class="ms big"></i>가운데 챕터</li><li><i class="ms r-focus"></i>이 챕터에서 배우는 개념</li>' +
        '<li><i class="ms r-prev"></i>다른 챕터 (흐리게)</li><li><i class="eline cross"></i>챕터 사이 이어짐</li>' +
        '<li class="muted">개념을 누르면 블로그·GitHub로 가는 창이 열리고, 앞 챕터와 이어진 개념이 붉은 선으로 보입니다.</li>';
    }

    // 처음에는 가운데 챕터와 그 개념이 화면에 꽉 차게
    function focusView() {
      var el = $("map"), ar = (el.clientHeight || 600) / (el.clientWidth || 1000);
      var w = 1250, h = w * ar;
      if (h < 700) { h = 700; w = h / ar; }
      vb = [-w / 2, -h / 2 + 10, w, h];
    }
    function fitMap(silent) {
      var xs = nodes.map(function (n) { return n.x; }), ys = nodes.map(function (n) { return n.y; });
      var x0 = Math.min.apply(null, xs) - 300, x1 = Math.max.apply(null, xs) + 300;
      var y0 = Math.min.apply(null, ys) - 50, y1 = Math.max.apply(null, ys) + 40;
      vb = [x0, y0, x1 - x0, y1 - y0];
      if (!silent) $("map").setAttribute("viewBox", vb.join(" "));
    }
    function zoomBy(f, cx, cy) {
      if (cx == null) { cx = vb[0] + vb[2] / 2; cy = vb[1] + vb[3] / 2; }
      var w = Math.max(300, Math.min(4000, vb[2] * f)), h = vb[3] * (w / vb[2]);
      vb = [cx - (cx - vb[0]) * (w / vb[2]), cy - (cy - vb[1]) * (h / vb[3]), w, h];
      $("map").setAttribute("viewBox", vb.join(" "));
    }
    function centerOn(n) {
      vb = [n.x - vb[2] / 2, n.y - vb[3] / 2, vb[2], vb[3]];
      $("map").setAttribute("viewBox", vb.join(" "));
    }

    function renderFocus() {
      var withConcepts = {};
      KMAP.concepts.forEach(function (k) { withConcepts[k.ch] = 1; });
      $("map-focus").innerHTML = S.chapters.filter(function (c) { return withConcepts[c.chapter_id] || c.chapter_id === S.focus; }).map(function (c) {
        var on = c.chapter_id === S.focus;
        return '<button type="button" role="radio" aria-checked="' + on + '" class="' + (on ? "on" : "") + '" data-focus="' + c.chapter_id + '">CH' + (c.number < 10 ? "0" : "") + c.number + '</button>';
      }).join("");
    }
    function renderList() {
      var q = ($("map-q").value || "").trim().toLowerCase();
      var html = "";
      S.chapters.forEach(function (c) {
        var ks = KMAP.concepts.filter(function (k) { return k.ch === c.chapter_id; });
        var chLabel = "Chapter " + (c.number < 10 ? "0" : "") + c.number + " · " + c.title;
        var items = ks.filter(function (k) { return !q || k.label.toLowerCase().indexOf(q) !== -1; });
        var chMatch = !q || chLabel.toLowerCase().indexOf(q) !== -1;
        if (!chMatch && !items.length) return;
        html += '<li class="ml-ch' + (c.chapter_id === S.focus ? " on" : "") + '"><button type="button" data-id="' + c.chapter_id + '">' + esc(chLabel) +
          (c.status === "PUBLISHED" ? "" : ' <small>준비 중</small>') + '</button></li>';
        items.forEach(function (k) {
          html += '<li class="ml-k' + (S.mapSel === k.id ? " on" : "") + '"><button type="button" data-id="' + k.id + '">' + esc(k.label) + '</button></li>';
        });
      });
      $("map-list").innerHTML = html || '<li class="muted">찾는 항목이 없습니다.</li>';
    }

    function nodeModal(id) {
      var n = byId[id]; if (!n) return;
      var c = chap(n.ch), links = KMAP.chapterLinks[n.ch] || {}, pub = c.status === "PUBLISHED";
      var blogs = (links.blog || []).map(function (b) { return '<a class="btn primary" href="' + esc(b.href) + '" target="_blank" rel="noopener">블로그 · ' + esc(b.label) + '</a>'; }).join("");
      if (!blogs) blogs = '<span class="btn dis" aria-disabled="true">블로그 글 준비 중</span>';
      var gh = links.github ? '<a class="btn" href="' + esc(links.github.href) + '" target="_blank" rel="noopener">GitHub · ' + esc(links.github.label) + '</a>' : '<span class="btn dis" aria-disabled="true">GitHub 준비 중</span>';
      var phase = KMAP.phases.filter(function (p) { return c.number >= p.range[0] && c.number <= p.range[1]; })[0];
      var chTitle = "Chapter " + (c.number < 10 ? "0" : "") + c.number + " · " + c.title;
      if (n.type === "ch") {
        modal('<p class="kicker">' + (pub ? "공개" : "준비 중") + (phase ? " · " + esc(phase.range.join("~")) + "강 " + esc(phase.label) : "") + '</p>' +
          '<h2 id="modal-title">' + esc(chTitle) + '</h2>' +
          '<p class="desc">' + (KMAP.concepts.some(function (k) { return k.ch === n.ch; }) ? "이 챕터의 개념 " + KMAP.concepts.filter(function (k) { return k.ch === n.ch; }).length + "개가 지도에 있습니다." : "강의 내용이 올라오면 개념 노드가 채워집니다.") + '</p>' +
          '<div class="modal-links">' + blogs + gh + '</div>' +
          '<div class="modal-links">' + (pub ? '<button type="button" class="btn" data-act="explore" data-ch="' + n.ch + '">탐색기 열기</button>' : "") +
          (n.ch !== S.focus ? '<button type="button" class="btn" data-act="focus" data-ch="' + n.ch + '">이 챕터를 가운데로</button>' : "") + '</div>');
        return;
      }
      var k = n.k, blockLabel = k.block && cache[n.ch] && cache[n.ch].blk[k.block] ? cache[n.ch].blk[k.block].label : (k.block || "").replace(/^bb\.[a-z_]+\./, "");
      modal('<p class="kicker">' + esc(chTitle) + (k.part ? " · " + esc(k.part) : "") + '</p>' +
        '<h2 id="modal-title">' + esc(k.label) + '</h2><p class="desc">' + esc(k.desc) + '</p>' +
        (k.block ? '<p class="meta">Building Block: ' + esc(blockLabel) + '</p>' : "") +
        (function () { var ids = glFind(k.label + " " + (k.desc || "")).slice(0, 4); return ids.length ? '<div class="term-row"><span>용어 사전</span>' + termChips(ids) + '</div>' : ""; })() +
        incoming(k.id) +
        '<div class="modal-links">' + blogs + gh + '</div>' +
        '<div class="modal-links">' + (pub && k.block ? '<button type="button" class="btn" data-act="explore" data-ch="' + n.ch + '" data-block="' + esc(k.block) + '">탐색기에서 블록 보기</button>' : "") +
        (n.ch !== S.focus ? '<button type="button" class="btn" data-act="focus" data-ch="' + n.ch + '">이 챕터를 가운데로</button>' : "") + '</div>');
    }
    function incoming(id) {
      var from = KMAP.links.filter(function (l) { return l[1] === id; }).map(function (l) { return byId[l[0]]; }).filter(Boolean);
      var to = KMAP.links.filter(function (l) { return l[0] === id; }).map(function (l) { return byId[l[1]]; }).filter(Boolean);
      if (!from.length && !to.length) return "";
      return (from.length ? '<p class="meta">앞에서 이어짐: ' + from.map(function (n) { return esc(n.k.label); }).join(", ") + '</p>' : "") +
        (to.length ? '<p class="meta">뒤로 이어짐: ' + to.map(function (n) { return esc(n.k.label); }).join(", ") + '</p>' : "");
    }

    // 이벤트
    var svg = $("map");
    svg.addEventListener("pointerdown", function (ev) {
      if (ev.target.closest("[data-id]")) return;
      drag = { x: ev.clientX, y: ev.clientY, vb: vb.slice() }; svg.setPointerCapture(ev.pointerId);
    });
    svg.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      var k = vb[2] / svg.clientWidth;
      vb = [drag.vb[0] - (ev.clientX - drag.x) * k, drag.vb[1] - (ev.clientY - drag.y) * k, vb[2], vb[3]];
      svg.setAttribute("viewBox", vb.join(" "));
    });
    svg.addEventListener("pointerup", function () { drag = null; });
    svg.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      var r = svg.getBoundingClientRect(), k = vb[2] / r.width;
      zoomBy(ev.deltaY > 0 ? 1.12 : 0.89, vb[0] + (ev.clientX - r.left) * k, vb[1] + (ev.clientY - r.top) * k);
    }, { passive: false });
    svg.addEventListener("click", function (ev) {
      var g = ev.target.closest("[data-id]"); if (!g) return;
      S.mapSel = g.dataset.id; render(); nodeModal(g.dataset.id);
    });
    svg.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter") return;
      var g = ev.target.closest("[data-id]"); if (g) { S.mapSel = g.dataset.id; nodeModal(g.dataset.id); }
    });
    $("map-list").addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-id]"); if (!b) return;
      S.mapSel = b.dataset.id; render(); if (byId[b.dataset.id]) centerOn(byId[b.dataset.id]);
    });
    $("map-q").addEventListener("input", function () { render(); });
    $("map-focus").addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-focus]"); if (!b) return;
      S.focus = b.dataset.focus; S.mapSel = null; vb = null; render(); writeHash();
    });
    $("m-in").addEventListener("click", function () { zoomBy(0.85); });
    $("m-out").addEventListener("click", function () { zoomBy(1.18); });
    $("m-fit").addEventListener("click", function () { fitMap(false); });

    return { render: function () { vb = null; render(); } };
  })();

  // 주소를 직접 붙여 넣거나 바꾸면 그 화면으로 이동
  window.addEventListener("hashchange", function () {
    var h = readHash();
    if (h.view === "map") { if (h.focus) S.focus = h.focus; setView("map"); return; }
    if (h.ch) openChapter(h.ch, { hash: h });
  });

  // ---------- 두 창 맞추기 ----------
  if (chan) chan.onmessage = function (ev) {
    var m = ev.data || {};
    if (!WIN) {
      if (m.type === "hello") syncOut();
      if (m.type === "block" && D) { S.blockView = S.blockView === "all" ? "focus" : S.blockView; selectBlock(m.id, true); scrollToStep(); }
      return;
    }
    if (m.type !== "state") return;
    if (!D || m.ch !== S.ch) { openChapter(m.ch, { hash: { pipeline: m.pipe, mode: m.mode, scenario: m.scen, node: m.node, block: m.block } }); return; }
    if (m.pipe !== S.pipe) treeCache = null;
    S.pipe = m.pipe; S.mode = m.mode; S.scen = m.scen; S.node = m.node; S.block = m.block;
    renderBlocks(); writeHash();
  };
  placePlayer();
  if (WIN) { document.body.classList.add("win-blocks"); S.blockView = "all"; document.title = "Building Block — Architecture Explorer"; }

  // ---------- 시작 ----------
  getJSON(BASE + "chapters.json").then(function (c) {
    S.chapters = c.chapters.slice().sort(function (a, b) { return a.number - b.number; });
    var h = readHash();
    S.focus = h.focus || h.ch || "ch02";
    renderChapters();
    var target = h.ch && S.chapters.some(function (x) { return x.chapter_id === h.ch && x.status === "PUBLISHED"; }) ? h.ch :
      (S.chapters.filter(function (x) { return x.status === "PUBLISHED"; }).pop() || {}).chapter_id;
    if (h.view === "map") { S.ch = h.ch || target; loadChapter(target).then(function (d) { D = d; }).catch(function () {}); $("loading").hidden = true; setView("map"); return; }
    var hadHash = !!location.hash.replace(/^#/, "");
    openChapter(target, { hash: h });
    if (WIN && chan) chan.postMessage({ type: "hello" });
    setTimeout(function () {
      resumeReady = true;
      if (!hadHash && LAST && LAST.h && !WIN && LAST.h !== location.hash.slice(1) && Date.now() - LAST.t < 1000 * 60 * 60 * 24 * 60) {
        $("resume").hidden = false;
        $("resume").innerHTML = '<span><b>지난번에 보던 곳</b> ' + esc(LAST.label) + '</span><button type="button" class="btn sm primary" data-resume="go">이어서 보기</button><button type="button" class="ic" data-resume="x" aria-label="닫기">✕</button>';
      } else if (!LAST) { writeHash(); }
    }, 900);
  }).catch(function (err) {
    $("loading").textContent = "튜터님 탐색기 데이터를 불러오지 못했습니다 (" + err.message + "). 잠시 뒤 새로고침해 주세요.";
  });
})();
