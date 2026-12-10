// Advanced RAG Explorer (v4)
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
  var S = { chapters: [], ch: "ch02", view: "explorer", pipe: null, mode: null, scen: null, step: 0,
    node: null, block: null, zoom: 1, hideSkip: false, playing: false, more: false, focus: "ch02", mapSel: null };
  var D = null;            // 현재 챕터 데이터
  var cache = {};
  var timer = null;

  // ---------- 주소(#) 상태 ----------
  function readHash() {
    var h = {};
    location.hash.replace(/^#/, "").split("&").forEach(function (kv) {
      var p = kv.split("="); if (p[0]) h[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || "");
    });
    return h;
  }
  function writeHash() {
    var h = { view: S.view, ch: S.ch };
    if (S.view === "explorer" && D) {
      h.pipeline = S.pipe; h.mode = S.mode; h.scenario = S.scen;
      if (S.step) h.step = S.step;
      if (S.node) h.node = S.node;
      if (S.block) h.block = S.block;
    } else { h.focus = S.focus; }
    var s = Object.keys(h).map(function (k) { return k + "=" + encodeURIComponent(h[k]); }).join("&");
    history.replaceState(null, "", "#" + s);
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
      cache[ch] = d;
      return d;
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
    if (b.learning_state === "CURRENT") return { lv: "핵심", cls: "core", why: "이번 챕터에서 새로 배우는 블록입니다." };
    var cur = 0, other = 0;
    D.fmap.symbols.forEach(function (s) {
      if ((s.block_ids || []).indexOf(b.block_id) === -1) return;
      if (s.chapter_role === "CURRENT") cur++; else other++;
    });
    if (cur) return { lv: "연결", cls: "link", why: "새로 배우지는 않지만, 이번 챕터 코드 " + cur + "개가 이 블록에 있습니다." };
    if (other) return { lv: "참고", cls: "ref", why: "선택 실습이나 이전 챕터 인계로만 등장합니다." };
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
    $("scen-btn").innerHTML = '<i class="oc ' + oc.cls + '">' + oc.ic + '</i><span>' + esc(s.label) + '</span><span class="caret" aria-hidden="true"></span>';
    var list = scenariosOf(S.pipe, S.mode), groups = {};
    list.forEach(function (x) { var g = outcome(x).grp; (groups[g] = groups[g] || []).push(x); });
    $("scen-list").innerHTML = Object.keys(groups).map(function (g) {
      return '<li role="presentation" class="dd-group">' + esc(g) + '</li>' + groups[g].map(function (x) {
        var o = outcome(x), on = x.scenario_id === S.scen;
        return '<li role="option" tabindex="-1" aria-selected="' + on + '" data-scen="' + x.scenario_id + '" class="' + (on ? "on" : "") + '">' +
          '<i class="oc ' + o.cls + '">' + o.ic + '</i><span>' + esc(x.label) + '</span><small>' + x.edge_ids.length + '단계</small></li>';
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
      (o.chain && o.chain !== "-" ? '<i class="chip">chain ' + esc(o.chain) + '</i>' : "") +
      '<i class="chip ' + (ext ? "warn" : "") + '" title="' + esc(extDetail(s)) + '">외부 호출 ' + ext + '회</i>' +
      '<i class="chip off" title="' + esc(D.release.notes) + '">정적 시각화</i>';
    $("st-desc").textContent = s.description;
    $("st-desc").hidden = !S.more;
    $("st-more").textContent = S.more ? "설명 접기" : "설명 보기";
    $("st-more").setAttribute("aria-expanded", S.more);
    var v = D.release.verification, pass = v.filter(function (x) { return x.status === "PASS"; }).length;
    $("open-verify").innerHTML = '<i class="chip ok">검증 PASS ' + pass + '</i><i class="chip warn">미검증 ' + (v.length - pass) + '</i><span>' +
      esc(D.release.release_id + " · " + D.release.release_status) + '</span>';
  }

  // ---------- 실행 흐름 ----------
  // 레인별 폭: 브라우저·백엔드는 넓게, 외부 서비스는 좁게. 상자 오른쪽 GUT 만큼은 같은 레인 안 화살표 자리.
  var LANE_W = { BROWSER: 360, BACKEND: 400, EXTERNAL: 250 }, GAP = 34, GUT = 54;
  var BH = 38, ROWH = 50, TOP = 46, LEFT = 12, IND = 16;
  var layoutCache = null;

  function laneX() {
    var x = LEFT, out = {};
    D.flow.lanes.forEach(function (l) { out[l.lane_id] = x; x += (LANE_W[l.lane_id] || 300) + GAP; });
    out._W = x - GAP + LEFT;
    return out;
  }
  function layout() {
    var occs = D.flow.occurrences.filter(function (o) { return o.pipeline_id === S.pipe; })
      .sort(function (a, b) { return a.order - b.order; });
    if (S.hideSkip) occs = occs.filter(function (o) { return inScen(o.occurrence_id); });
    var LX = laneX(), pos = {};
    occs.forEach(function (o, i) {
      var lw = LANE_W[o.lane] || 300;
      pos[o.occurrence_id] = { x: LX[o.lane] + 10 + o.depth * IND, y: TOP + i * ROWH, w: lw - 10 - GUT - o.depth * IND, h: BH, lane: o.lane, occ: o };
    });
    return { occs: occs, pos: pos, LX: LX, W: LX._W, H: TOP + occs.length * ROWH + 16 };
  }

  function route(a, b, e) {
    var ay = a.y + a.h / 2, by = b.y + b.h / 2, pts, ret = e.direction === "RETURN" ? 4 : 0;
    if (a.lane === b.lane) {
      // 같은 레인: 오른쪽 여백에서 괄호처럼 감싼다. 길게 건너뛸수록 바깥쪽.
      var lvl = Math.min(5, Math.round(Math.abs(by - ay) / ROWH) - 1);
      var vx = Math.max(a.x + a.w, b.x + b.w) + 9 + Math.max(0, lvl) * 7 + ret;
      pts = [[a.x + a.w, ay], [vx, ay], [vx, by], [b.x + b.w, by]];
    } else if (b.x > a.x) {
      var mx = a.x + a.w + (b.x - a.x - a.w) / 2 - 6 + ret * 2;
      pts = [[a.x + a.w, ay], [mx, ay], [mx, by], [b.x, by]];
    } else {
      var mx2 = b.x + b.w + (a.x - b.x - b.w) / 2 + 6 - ret * 2;
      pts = [[a.x, ay], [mx2, ay], [mx2, by], [b.x + b.w, by]];
    }
    return pts;
  }

  function renderFlow() {
    var L = layoutCache = layout(), s = scen(), steps = s.edge_ids, cur = S.step;
    var selBlock = S.block;
    var errTargets = {};
    steps.forEach(function (id) { var e = D.edge[id]; if (e && e.kind === "ERROR") errTargets[e.to] = 1; });

    var lanes = D.flow.lanes.map(function (ln) {
      var x = L.LX[ln.lane_id];
      return '<rect x="' + x + '" y="0" width="' + (LANE_W[ln.lane_id] || 300) + '" height="' + L.H + '" class="lane-bg"/>' +
        '<text x="' + (x + 10) + '" y="26" class="lane-t">' + esc(ln.label) + '</text>';
    }).join("");

    var edges = "", tags = "", placed = [];
    steps.forEach(function (id, i) {
      var e = D.edge[id]; if (!e) return;
      var a = L.pos[e.from], b = L.pos[e.to]; if (!a || !b) return;
      var n = i + 1, pts = route(a, b, e);
      var d = "M" + pts.map(function (p) { return p[0] + " " + p[1]; }).join(" L");
      var grp = (EDGE[e.kind] || ["", "call"])[1];
      var st = !cur ? "" : n === cur ? " cur" : n < cur ? " past" : " future";
      edges += '<g class="edge g-' + grp + st + (e.direction === "RETURN" ? " ret" : "") + '" data-step="' + n + '">' +
        '<path d="' + d + '" class="hit"/><path d="' + d + '" class="ln" marker-end="url(#ah-' + grp + ')"/>' +
        '<title>' + esc(n + ". " + (EDGE[e.kind] || [e.kind])[0] + " · " + (e.label || "")) + '</title></g>';
      // 번호 태그: 꺾이는 세로선 위에 두되, 이미 놓인 태그와 겹치면 아래로 비킨다.
      var tw = n > 9 ? 22 : 16, th = 15;
      var tx = pts[1][0] - tw / 2, ty = (pts[1][1] + pts[2][1]) / 2 - th / 2;
      if (Math.abs(pts[1][1] - pts[2][1]) < 18) { tx = (pts[0][0] + pts[1][0]) / 2 - tw / 2; ty = pts[0][1] - th - 3; }
      for (var guard = 0; guard < 12 && placed.some(function (r) { return tx < r[0] + r[2] + 1 && r[0] < tx + tw + 1 && ty < r[1] + r[3] + 1 && r[1] < ty + th + 1; }); guard++) ty += th + 2;
      placed.push([tx, ty, tw, th]);
      tags += '<g class="tag' + st + '" data-step="' + n + '"><rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="' + th + '"/>' +
        '<text x="' + (tx + tw / 2) + '" y="' + (ty + 11) + '" text-anchor="middle">' + n + '</text></g>';
    });

    var curEdge = cur ? D.edge[steps[cur - 1]] : null;
    var boxes = L.occs.map(function (o) {
      var p = L.pos[o.occurrence_id], sym = symOf(o), run = inScen(o.occurrence_id);
      var cls = "box " + (run ? "run" : "skip") + (errTargets[o.occurrence_id] ? " err" : "") +
        (S.node === o.occurrence_id ? " sel" : "") +
        (curEdge && (curEdge.from === o.occurrence_id || curEdge.to === o.occurrence_id) ? " step" : "") +
        (selBlock && blocksOfOcc(o).indexOf(selBlock) !== -1 ? " hl" : "") +
        (sym.kind === "DECISION" ? " dec" : "") + (sym.kind === "EXTERNAL_SERVICE" ? " ext" : "");
      var max = Math.floor((p.w - 16) / 7.2), name = o.label.length > max ? o.label.slice(0, max - 1) + "…" : o.label;
      return '<g class="' + cls + '" data-occ="' + o.occurrence_id + '" tabindex="0" role="button" aria-label="' + esc(o.label) + '">' +
        '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '"/>' +
        '<text x="' + (p.x + 8) + '" y="' + (p.y + 14) + '" class="kd">' + esc(KIND[sym.kind] || sym.kind || "") + (run ? "" : " · 미실행") + '</text>' +
        '<text x="' + (p.x + 8) + '" y="' + (p.y + 30) + '" class="nm">' + esc(name) + '</text>' +
        '<title>' + esc(o.label + (o.note ? " — " + o.note : "")) + '</title></g>';
    }).join("");

    var markers = EDGE_GROUPS.map(function (g) {
      return '<marker id="ah-' + g[0] + '" viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="mk g-' + g[0] + '"/></marker>';
    }).join("");

    $("flow").innerHTML = '<svg id="flow-svg" viewBox="0 0 ' + L.W + ' ' + L.H + '" width="' + Math.round(L.W * S.zoom) + '" height="' + Math.round(L.H * S.zoom) + '" role="img" aria-label="실제 실행 흐름">' +
      '<defs>' + markers + '</defs>' + lanes + edges + boxes + tags + '</svg>';
    $("z-val").textContent = Math.round(S.zoom * 100) + "%";

    var n = steps.length;
    $("p-count").textContent = cur ? "단계 " + cur + " / " + n : "전체 경로 (" + n + "단계)";
    if (cur && curEdge) {
      var f = D.occ[curEdge.from], t = D.occ[curEdge.to];
      $("step-line").innerHTML = '<b>단계 ' + cur + ' / ' + n + '</b> ' + esc(f ? f.label : curEdge.from) + ' → ' + esc(t ? t.label : curEdge.to) +
        ' <span class="muted">· ' + esc((EDGE[curEdge.kind] || [curEdge.kind])[0]) + (curEdge.label ? " · " + esc(curEdge.label) : "") + '</span>';
    } else {
      $("step-line").innerHTML = '<span class="muted">전체 경로를 보고 있습니다. ▶ 다음을 누르면 한 단계씩 따라갑니다. 상자나 화살표를 누르면 오른쪽에 자세히 나옵니다.</span>';
    }
    $("p-play").textContent = S.playing ? "❚❚ 정지" : "▶ 재생";
  }

  function scrollToStep() {
    var el = document.querySelector("#flow .edge.cur") || document.querySelector("#flow .box.sel");
    if (!el) return;
    var wrap = $("flow-wrap"), r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    if (r.top < w.top + 30 || r.bottom > w.bottom - 30) wrap.scrollTop += r.top - w.top - wrap.clientHeight / 3;
    if (r.left < w.left || r.right > w.right) wrap.scrollLeft += r.left - w.left - 40;
  }

  // ---------- 빌딩블록 ----------
  function selectedBlocks() {
    if (S.block) return [S.block];
    if (S.node && D.occ[S.node]) return blocksOfOcc(D.occ[S.node]);
    return [];
  }
  function renderBlocks() {
    var sel = selectedBlocks();
    $("blocks").innerHTML = TIER.map(function (t) {
      var items = D.blocks.blocks.filter(function (b) { return b.tier === t[0]; });
      return '<div class="bg-row"><div class="bg-name">' + t[1] + '</div><div class="bg-items">' + items.map(function (b) {
        var en = engagement(b), im = IMPL[b.implementation_state] || [b.implementation_state, "off"], ex = execState(b);
        return '<button type="button" class="bb l-' + b.learning_state + (sel.indexOf(b.block_id) !== -1 ? " on" : "") + '" data-block="' + b.block_id + '" aria-pressed="' + (S.block === b.block_id) + '">' +
          (en ? '<span class="eng e-' + en.cls + '">' + en.lv + '</span>' : "") +
          '<strong>' + esc(b.label) + '</strong><span class="sub">' + esc(b.sublabel) + '</span>' +
          '<span class="st"><i class="chip ' + im[1] + '">' + im[0] + '</i><i class="chip ' + ex[1] + '">' + ex[0] + '</i></span></button>';
      }).join("") + '</div></div>';
    }).join("");
  }

  // ---------- 상세 ----------
  function edgeBtn(e, n) {
    var f = D.occ[e.from], t = D.occ[e.to];
    return '<button type="button" class="linkbtn" data-step="' + n + '"><span class="num">' + n + '</span>' +
      esc((f ? f.label : e.from) + " → " + (t ? t.label : e.to)) + ' <span class="muted">· ' + esc((EDGE[e.kind] || [e.kind])[0]) + '</span></button>';
  }
  function renderDetail() {
    var box = $("detail"), s = scen();
    if (S.block && D.blk[S.block]) {
      var b = D.blk[S.block], en = engagement(b), im = IMPL[b.implementation_state] || [b.implementation_state, "off"], ex = execState(b);
      var occs = D.flow.occurrences.filter(function (o) { return o.pipeline_id === S.pipe && blocksOfOcc(o).indexOf(b.block_id) !== -1; })
        .sort(function (x, y) { return x.order - y.order; });
      box.innerHTML = '<p class="kicker">Building Block · ' + esc(LEARN[b.learning_state] || b.learning_state) + '</p>' +
        '<h3>' + esc(b.label) + ' <span class="muted">' + esc(b.sublabel) + '</span></h3>' +
        '<div class="chips">' + (en ? '<i class="chip eng-c e-' + en.cls + '">관여: ' + en.lv + '</i>' : "") +
        '<i class="chip ' + im[1] + '">' + im[0] + '</i><i class="chip ' + ex[1] + '">' + ex[0] + '</i></div>' +
        (en ? '<p class="desc">' + esc(en.why) + '</p>' : "") +
        '<dl class="facts"><dt>구현 내용</dt><dd>' + esc(b.implementation_note) + '</dd></dl>' +
        '<div class="label">이 경로에서 맞물리는 상자 (' + occs.length + '개)</div>' +
        (occs.length ? '<ul class="plain">' + occs.map(function (o) {
          return '<li><button type="button" class="linkbtn" data-occ="' + o.occurrence_id + '"><span class="dot ' + (inScen(o.occurrence_id) ? "run" : "") + '"></span>' + esc(o.label) + '</button></li>';
        }).join("") + '</ul>' : '<p class="muted">이 경로에는 이 블록의 상자가 없습니다. 다른 경로를 골라 보세요.</p>');
      return;
    }

    var html = "";
    if (S.step) {
      var e = D.edge[s.edge_ids[S.step - 1]];
      if (e) {
        html += '<div class="this-step"><p class="kicker">이 단계 · ' + S.step + ' / ' + s.edge_ids.length + '</p>' +
          '<p class="sline"><i class="eline g-' + (EDGE[e.kind] || ["", "call"])[1] + (e.direction === "RETURN" ? " ret" : "") + '"></i>' +
          esc((EDGE[e.kind] || [e.kind])[0]) + (e.direction === "RETURN" ? " (반환)" : "") + '</p>' +
          (e.label ? '<p class="desc">' + esc(e.label) + '</p>' : "") +
          (e.data ? '<p class="meta">주고받는 값: <code>' + esc(e.data) + '</code></p>' : "") +
          (e.condition ? '<p class="meta">조건: <code>' + esc(e.condition) + '</code></p>' : "") + '</div>';
      }
    }
    var occ = S.node && D.occ[S.node];
    if (!occ) {
      box.innerHTML = html + '<p class="kicker">사용 방법</p><h3>상자나 블록을 눌러 보세요</h3>' +
        '<p class="desc">왼쪽 상자는 실제 완료 코드의 함수와 요소입니다. 오른쪽 블록을 누르면 맞물리는 상자가 강조됩니다. 모드를 바꾸면 실행되는 상자와 단계 수가 바뀝니다.</p>';
      return;
    }
    var sym = symOf(occ), run = inScen(occ.occurrence_id), src = sym.source || {}, ver = sym.verification || {};
    var lane = D.flow.lanes.filter(function (l) { return l.lane_id === occ.lane; })[0];
    var inE = [], outE = [];
    s.edge_ids.forEach(function (id, i) {
      var x = D.edge[id]; if (!x) return;
      if (x.to === occ.occurrence_id) inE.push(edgeBtn(x, i + 1));
      if (x.from === occ.occurrence_id) outE.push(edgeBtn(x, i + 1));
    });
    html += '<p class="kicker">' + esc(lane ? lane.label : occ.lane) + '</p>' +
      '<h3>' + esc(sym.display_name || occ.label) + '</h3>' +
      '<div class="chips"><i class="chip">' + esc(KIND[sym.kind] || sym.kind) + '</i>' +
      (run ? '<i class="chip ok">이 시나리오에서 실행</i>' : '<i class="chip off">이 시나리오에서 실행 안 됨</i>') +
      (sym.chapter_role ? '<i class="chip">' + esc(ROLE[sym.chapter_role] || sym.chapter_role) + '</i>' : "") + '</div>' +
      (sym.description ? '<p class="desc">' + esc(sym.description) + '</p>' : "") +
      (occ.note ? '<p class="meta">' + esc(occ.note) + '</p>' : "") +
      '<dl class="facts">' +
        (sym.input ? '<dt>입력</dt><dd>' + esc(sym.input) + '</dd>' : "") +
        (sym.output ? '<dt>출력</dt><dd>' + esc(sym.output) + '</dd>' : "") +
        (sym.condition ? '<dt>실행 조건</dt><dd>' + esc(sym.condition) + '</dd>' : "") +
        '<dt>실행 모드</dt><dd>' + esc(sym.modes || occ.executed_in_modes.join(" · ")) + '</dd>' +
        ((sym.lesson_ref || []).length ? '<dt>강의 실습</dt><dd>' + esc(sym.lesson_ref.join(", ")) + '</dd>' : "") +
        (ver.status ? '<dt>검증</dt><dd><i class="chip ' + (/VERIFIED/.test(ver.status) && !/NOT/.test(ver.status) ? "ok" : "warn") + '">' + esc(ver.status) + '</i> ' + esc(ver.note || "") + '</dd>' : "") +
      '</dl>' +
      (src.url ? '<a class="btn src" href="' + esc(src.url) + '" target="_blank" rel="noopener">GitHub 소스 보기 (' + esc((src.path || "").split("/").pop() + (src.start_line ? " L" + src.start_line + "–" + src.end_line : "")) + ')</a>' :
        src.status ? '<p class="meta">소스: ' + esc(src.status) + '</p>' : "") +
      '<div class="label">이 상자로 들어오는 흐름</div>' + (inE.length ? inE.join("") : '<p class="muted">없음</p>') +
      '<div class="label">이 상자에서 나가는 흐름</div>' + (outE.length ? outE.join("") : '<p class="muted">없음</p>') +
      ((sym.block_ids || []).length ? '<div class="label">연결된 Building Block</div>' + sym.block_ids.map(function (id) {
        var b = D.blk[id]; return '<button type="button" class="linkbtn" data-block="' + id + '">' + esc(b ? b.label + " · " + b.sublabel : id) + '</button>';
      }).join("") : "");
    box.innerHTML = html;
  }

  function renderLegends() {
    $("legend").innerHTML = EDGE_GROUPS.map(function (g) { return '<li><i class="eline g-' + g[0] + '"></i>' + g[1] + '</li>'; }).join("") +
      '<li><i class="eline g-call ret"></i>점선 = 반환</li><li><i class="lbox skip"></i>이 시나리오에서 실행 안 됨</li>';
    $("block-legend").innerHTML = '<li><i class="lb l-PREVIOUS"></i>이전 학습</li><li><i class="lb l-CURRENT"></i>오늘 학습</li><li><i class="lb l-FUTURE"></i>후속 학습</li>' +
      '<li class="sep">관여: <span class="eng e-core">핵심</span> 새로 배움 · <span class="eng e-link">연결</span> 이번 챕터 코드 있음 · <span class="eng e-ref">참고</span> 선택·인계만</li>';
  }

  function renderExplorer() {
    renderTier2(); renderTier3(); renderFlow(); renderBlocks(); renderDetail();
    writeHash();
  }

  // ---------- 상태 바꾸기 ----------
  function setPipe(p) {
    S.pipe = p;
    var avail = modesFor(p);
    if (avail.indexOf(S.mode) === -1) S.mode = avail.indexOf(D.flow.default_mode) !== -1 ? D.flow.default_mode : avail[0];
    S.scen = defaultScenario(p, S.mode).scenario_id;
    S.step = 0; S.node = null; S.block = null; stop();
    renderExplorer();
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
  function setScen(id) { S.scen = id; S.step = 0; stop(); closeDD(); renderExplorer(); }
  function setStep(n) {
    var N = scen().edge_ids.length;
    S.step = Math.max(0, Math.min(N, n));
    if (S.step) { var e = D.edge[scen().edge_ids[S.step - 1]]; if (e) { S.node = e.to; S.block = null; } }
    renderFlow(); renderBlocks(); renderDetail(); writeHash(); scrollToStep();
  }
  function stop() { S.playing = false; clearInterval(timer); }
  function togglePlay() {
    if (S.playing) { stop(); renderFlow(); return; }
    S.playing = true;
    if (S.step >= scen().edge_ids.length) S.step = 0;
    timer = setInterval(function () {
      if (S.step >= scen().edge_ids.length) { stop(); renderFlow(); return; }
      setStep(S.step + 1);
    }, 1000);
    renderFlow();
  }
  function fit() {
    var w = $("flow-wrap").clientWidth - 8;
    S.zoom = Math.max(0.35, Math.min(1.4, w / layoutCache.W));
    renderFlow();
  }

  // ---------- 시나리오 드롭다운 ----------
  function openDD() {
    $("scen-list").hidden = false; $("scen-btn").setAttribute("aria-expanded", "true");
    var on = $("scen-list").querySelector('[aria-selected="true"]') || $("scen-list").querySelector('[role="option"]');
    if (on) on.focus();
  }
  function closeDD() { $("scen-list").hidden = true; $("scen-btn").setAttribute("aria-expanded", "false"); }

  // ---------- 모달 ----------
  function modal(html) { $("modal-body").innerHTML = html; if (!$("modal").open) $("modal").showModal(); }
  function verifyModal() {
    var r = D.release, groups = {};
    r.verification.forEach(function (v) { (groups[v.axis] = groups[v.axis] || []).push(v); });
    modal('<p class="kicker">검증 상태 · ' + esc(r.release_id) + ' · ' + esc(r.release_status) + '</p><h2 id="modal-title">' + esc(r.title) + '</h2>' +
      '<p class="desc">' + esc(r.notes) + '</p>' +
      Object.keys(groups).map(function (ax) {
        return '<div class="label">' + esc(ax) + '</div><ul class="vlist">' + groups[ax].map(function (v) {
          return '<li><i class="chip ' + (VSTAT[v.status] || "off") + '">' + esc(v.status) + '</i><b>' + esc(v.item) + '</b><span>' + esc(v.note) + '</span></li>';
        }).join("") + '</ul>';
      }).join("") +
      (r.public_source ? '<p class="meta">공개 완료 코드: <a href="https://github.com/' + esc(r.public_source.repo) + '/tree/' + esc(r.public_source.commit) + '/' + esc(r.public_source.base_path) + '" target="_blank" rel="noopener">' +
        esc(r.public_source.base_path + " @ " + r.public_source.commit.slice(0, 12)) + '</a></p>' : ""));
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
  function helpModal() {
    modal('<p class="kicker">도움말</p><h2 id="modal-title">이 탐색기 보는 법</h2><ul class="plain help">' +
      '<li><b>1층</b> 챕터와 보기(탐색기 · 지식지도)를 고릅니다. 준비 중인 챕터를 누르면 지식지도에서 그 챕터를 보여 줍니다.</li>' +
      '<li><b>2층</b> 경로와 모드, 시나리오를 고릅니다. 모드 버튼에는 단계 수와 외부 호출 수가 미리 나옵니다. 그 경로에서 쓸 수 없는 모드는 이유와 함께 잠겨 있습니다.</li>' +
      '<li><b>3층</b> 지금 결과입니다. 결과, chain, 외부 호출, 검증 상태를 칸으로 보여 줍니다.</li>' +
      '<li><b>MOCK</b> 검색과 모델을 실행하지 않고 화면·API 계약만 확인합니다. <b>FIXTURE</b> 합성 근거와 가짜 모델로 실제 LCEL 체인을 끝까지 실행합니다. <b>LIVE</b> 승인된 실제 DB·임베딩·모델 경로를 코드 기준으로 설명합니다.</li>' +
      '<li><b>단계</b> ▶ 다음으로 한 단계씩 따라가고, 화살표의 번호 태그가 순서입니다. 키보드 ←/→ 로도 움직입니다.</li>' +
      '<li><b>블록</b> 관여 배지는 튜터님 데이터에서 계산합니다. 핵심 = 오늘 학습, 연결 = 이번 챕터 코드가 있는 블록, 참고 = 선택 실습·이전 인계만.</li>' +
      '<li><b>주소</b> 주소의 # 뒤를 복사하면 같은 화면을 다시 열 수 있습니다.</li>' +
      '<li>데이터 출처: <a href="' + BASE + '" target="_blank" rel="noopener">튜터님 Architecture Explorer</a> 공개 JSON. 이 페이지는 외부 서비스에 요청을 보내지 않습니다.</li></ul>');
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
    if (info.status !== "PUBLISHED") { S.focus = ch; S.ch = S.ch || ch; renderChapters(); setView("map"); return; }
    S.ch = ch; renderChapters();
    $("loading").hidden = false;
    loadChapter(ch).then(function (d) {
      D = d; $("loading").hidden = true;
      var h = opts.hash || {};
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
      renderLegends();
      setView(opts.view || "explorer");
      renderExplorer();
      requestAnimationFrame(function () { if (!h.zoom) fit(); });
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
  $("view-map").addEventListener("click", function () { S.focus = S.ch; setView("map"); });
  $("brand").addEventListener("click", function (ev) { ev.preventDefault(); openChapter("ch02"); });
  $("open-help").addEventListener("click", helpModal);
  $("open-verify").addEventListener("click", verifyModal);
  $("open-changes").addEventListener("click", changesModal);
  $("modal-close").addEventListener("click", function () { $("modal").close(); });
  $("modal").addEventListener("click", function (ev) {
    if (ev.target === $("modal")) { $("modal").close(); return; }
    var a = ev.target.closest("[data-act]"); if (!a) return;
    $("modal").close();
    if (a.dataset.act === "explore") openChapter(a.dataset.ch, { block: a.dataset.block });
    if (a.dataset.act === "focus") { S.focus = a.dataset.ch; KMapView.render(); writeHash(); }
  });
  $("st-more").addEventListener("click", function () { S.more = !S.more; renderTier3(); });

  $("pipelines").addEventListener("click", function (ev) { var b = ev.target.closest("[data-pipe]"); if (b) setPipe(b.dataset.pipe); });
  $("modes").addEventListener("click", function (ev) { var b = ev.target.closest("[data-mode]"); if (b && !b.disabled) setMode(b.dataset.mode); });

  $("scen-btn").addEventListener("click", function () { if ($("scen-list").hidden) openDD(); else closeDD(); });
  $("scen-btn").addEventListener("keydown", function (ev) { if (ev.key === "ArrowDown") { ev.preventDefault(); openDD(); } });
  $("scen-list").addEventListener("click", function (ev) { var li = ev.target.closest("[data-scen]"); if (li) setScen(li.dataset.scen); });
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
  $("p-prev").addEventListener("click", function () { stop(); setStep(S.step - 1); });
  $("p-next").addEventListener("click", function () { stop(); setStep(S.step + 1); });
  $("p-play").addEventListener("click", togglePlay);
  $("z-in").addEventListener("click", function () { S.zoom = Math.min(1.6, S.zoom + 0.1); renderFlow(); });
  $("z-out").addEventListener("click", function () { S.zoom = Math.max(0.3, S.zoom - 0.1); renderFlow(); });
  $("z-fit").addEventListener("click", fit);
  $("hide-skip").addEventListener("change", function () { S.hideSkip = $("hide-skip").checked; renderFlow(); });

  $("flow").addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-step]");
    if (t) { stop(); setStep(Number(t.dataset.step)); return; }
    var g = ev.target.closest("[data-occ]");
    if (g) { S.node = g.dataset.occ; S.block = null; renderFlow(); renderBlocks(); renderDetail(); writeHash(); }
  });
  $("flow").addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    var g = ev.target.closest("[data-occ]");
    if (g) { ev.preventDefault(); S.node = g.dataset.occ; S.block = null; renderFlow(); renderBlocks(); renderDetail(); writeHash(); }
  });
  $("blocks").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-block]"); if (!b) return;
    S.block = S.block === b.dataset.block ? null : b.dataset.block; S.node = null;
    renderFlow(); renderBlocks(); renderDetail(); writeHash();
  });
  $("detail").addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-step]"); if (t) { stop(); setStep(Number(t.dataset.step)); return; }
    var o = ev.target.closest("[data-occ]"); if (o) { S.node = o.dataset.occ; S.block = null; renderFlow(); renderBlocks(); renderDetail(); writeHash(); scrollToStep(); return; }
    var b = ev.target.closest("[data-block]"); if (b) { S.block = b.dataset.block; S.node = null; renderFlow(); renderBlocks(); renderDetail(); writeHash(); }
  });
  document.addEventListener("keydown", function (ev) {
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || $("modal").open) return;
    if (S.view === "map" && ev.key === "/") { ev.preventDefault(); $("map-q").focus(); return; }
    if (S.view !== "explorer" || !D || !$("scen-list").hidden) return;
    if (ev.key === "ArrowRight") { ev.preventDefault(); stop(); setStep(S.step + 1); }
    if (ev.key === "ArrowLeft") { ev.preventDefault(); stop(); setStep(S.step - 1); }
  });

  // ---------- 지식지도 ----------
  var KMapView = (function () {
    var vb = null, drag = null, nodes = [], byId = {};
    var C = { x: 0, y: 0 };

    function chap(id) { return S.chapters.filter(function (c) { return c.chapter_id === id; })[0]; }
    function chNum(id) { var c = chap(id); return c ? c.number : 0; }

    function build() {
      nodes = []; byId = {};
      var F = S.focus, fNum = chNum(F);
      var others = S.chapters.filter(function (c) { return c.chapter_id !== F; });
      var add = function (n) { nodes.push(n); byId[n.id] = n; };
      add({ id: F, type: "ch", ch: F, x: 0, y: 0, role: "focus" });
      // 다른 챕터: 바깥 고리. 앞 챕터는 왼쪽 위, 뒤 챕터는 오른쪽으로 이어지게.
      // 바로 앞 챕터는 왼쪽(π), 그다음부터 시계 방향(위 → 오른쪽 → 아래)으로 이어진다.
      others.forEach(function (c) {
        var a = Math.PI + (c.number - (fNum - 1)) * (2 * Math.PI / S.chapters.length);
        var role = c.number < fNum ? "prev" : (c.status === "PUBLISHED" ? "pub" : "next");
        var hasK = KMAP.concepts.some(function (k) { return k.ch === c.chapter_id; });
        var R = hasK ? 1.4 : 1;
        add({ id: c.chapter_id, type: "ch", ch: c.chapter_id, x: 620 * R * Math.cos(a), y: 400 * R * Math.sin(a), ang: a, role: role });
      });
      // 개념
      var groups = {};
      KMAP.concepts.forEach(function (k) { (groups[k.ch] = groups[k.ch] || []).push(k); });
      Object.keys(groups).forEach(function (ch) {
        var list = groups[ch], host = byId[ch]; if (!host) return;
        if (ch === F) {
          list.forEach(function (k, i) {
            var a = -Math.PI / 2 + (i + 0.5) * (2 * Math.PI / list.length);
            add({ id: k.id, type: "k", ch: ch, k: k, x: 290 * Math.cos(a), y: 235 * Math.sin(a), ang: a, role: "focus" });
          });
        } else {
          var base = host.ang, spread = Math.PI * 1.1;
          list.forEach(function (k, i) {
            var a = base - spread / 2 + spread * (list.length === 1 ? 0.5 : i / (list.length - 1));
            add({ id: k.id, type: "k", ch: ch, k: k, x: host.x + 300 * Math.cos(a), y: host.y + 250 * Math.sin(a), ang: a, role: chNum(ch) < fNum ? "prev" : "other" });
          });
        }
      });
    }

    function label(n) {
      if (n.type === "ch") { var c = chap(n.ch); return "Chapter " + (c.number < 10 ? "0" : "") + c.number + " · " + c.title; }
      return n.k.label;
    }

    function render() {
      build();
      renderFocus(); renderList();
      var F = S.focus, sel = S.mapSel, q = ($("map-q").value || "").trim();
      var lines = "";
      // 챕터 순서선
      S.chapters.forEach(function (c, i) {
        var nx = S.chapters[i + 1]; if (!nx) return;
        var a = byId[c.chapter_id], b = byId[nx.chapter_id];
        lines += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" class="m-seq"/>';
      });
      // 개념 → 챕터
      nodes.forEach(function (n) {
        if (n.type !== "k") return;
        var h = byId[n.ch];
        lines += '<line x1="' + n.x + '" y1="' + n.y + '" x2="' + h.x + '" y2="' + h.y + '" class="m-own r-' + n.role + (sel === n.id ? " on" : "") + '" marker-end="url(#mh-' + n.role + ')"/>';
      });
      // 챕터를 넘는 연결 (붉은 선)
      KMAP.links.forEach(function (l) {
        var a = byId[l[0]], b = byId[l[1]]; if (!a || !b) return;
        var hot = a.ch === F || b.ch === F;
        lines += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" class="m-cross' + (hot ? " hot" : "") + ((sel === a.id || sel === b.id) ? " on" : "") + '" marker-end="url(#mh-cross)"/>';
      });
      var ns = nodes.map(function (n) {
        var size = n.type === "ch" ? (n.role === "focus" ? 30 : 16) : (n.role === "focus" ? 14 : 10);
        var match = q && label(n).toLowerCase().indexOf(q.toLowerCase()) !== -1;
        var cls = "mn t-" + n.type + " r-" + n.role + (sel === n.id ? " sel" : "") + (match ? " match" : "") +
          (n.type === "ch" && chap(n.ch).status !== "PUBLISHED" ? " prep" : "");
        var lb = label(n), tx = n.x, ty = n.y - size / 2 - 7, anchor = "middle";
        // 개념 노드는 바깥 방향으로 글자를 붙인다: 좌우에 있으면 옆, 위아래에 있으면 위·아래.
        if (n.type === "k" && n.ang != null) {
          var cx = Math.cos(n.ang), cy = Math.sin(n.ang);
          if (Math.abs(cx) > 0.2) { anchor = cx > 0 ? "start" : "end"; tx = n.x + (cx > 0 ? 1 : -1) * (size / 2 + 6); ty = n.y + 5; }
          else if (cy > 0) { ty = n.y + size / 2 + 17; }
        }
        return '<g class="' + cls + '" data-id="' + n.id + '" tabindex="0" role="button" aria-label="' + esc(lb) + '">' +
          '<rect x="' + (n.x - size / 2) + '" y="' + (n.y - size / 2) + '" width="' + size + '" height="' + size + '"/>' +
          '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anchor + '">' + esc(lb) + '</text></g>';
      }).join("");
      var mk = ["focus", "prev", "other", "cross"].map(function (r) {
        return '<marker id="mh-' + r + '" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" class="mk-' + r + '"/></marker>';
      }).join("");
      if (!vb) focusView();
      var svg = $("map");
      svg.setAttribute("viewBox", vb.join(" "));
      svg.innerHTML = '<defs>' + mk + '</defs>' + lines + ns;
      $("map-legend").innerHTML =
        '<li><i class="ms r-focus big"></i>가운데 챕터</li><li><i class="ms r-focus"></i>이 챕터의 개념</li>' +
        '<li><i class="ms r-prev"></i>이전 챕터와 개념</li><li><i class="ms r-next"></i>준비 중 챕터</li>' +
        '<li><i class="eline cross"></i>앞 챕터에서 이어지는 개념</li><li class="muted">노드를 누르면 블로그·GitHub로 갈 수 있습니다. 끌어서 이동, 휠로 확대합니다.</li>';
    }

    // 서말처럼 처음에는 지금 챕터를 가운데 두고 가까이 보여 준다. 전체는 "화면 맞춤".
    function focusView() {
      var el = $("map"), ar = (el.clientHeight || 600) / (el.clientWidth || 1000);
      var w = 1800, h = w * ar;
      if (h < 820) { h = 820; w = h / ar; }
      var hasPrev = nodes.some(function (n) { return n.type === "k" && n.role === "prev"; });
      vb = [hasPrev ? -w * 0.62 : -w / 2, -h / 2, w, h];
    }
    function fitMap(silent) {
      var xs = nodes.map(function (n) { return n.x; }), ys = nodes.map(function (n) { return n.y; });
      var x0 = Math.min.apply(null, xs) - 260, x1 = Math.max.apply(null, xs) + 260;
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

  // ---------- 시작 ----------
  getJSON(BASE + "chapters.json").then(function (c) {
    S.chapters = c.chapters.slice().sort(function (a, b) { return a.number - b.number; });
    var h = readHash();
    S.focus = h.focus || h.ch || "ch02";
    renderChapters();
    var target = h.ch && S.chapters.some(function (x) { return x.chapter_id === h.ch && x.status === "PUBLISHED"; }) ? h.ch :
      (S.chapters.filter(function (x) { return x.status === "PUBLISHED"; }).pop() || {}).chapter_id;
    if (h.view === "map") { S.ch = h.ch || target; loadChapter(target).then(function (d) { D = d; }).catch(function () {}); $("loading").hidden = true; setView("map"); return; }
    openChapter(target, { hash: h });
  }).catch(function (err) {
    $("loading").textContent = "튜터님 탐색기 데이터를 불러오지 못했습니다 (" + err.message + "). 잠시 뒤 새로고침해 주세요.";
  });
})();
