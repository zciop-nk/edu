// Chapter 02 explorer v2.
// Left: the request as a connected chain of steps. Right: the selected step and where it sits in the whole path.
// The Fixture run is a browser-side simulation. It does not call LangChain or any service.
(function () {
  "use strict";

  var state = { scen: "normal", sel: 0, topic: "all", q: "안전대 실제 수량", run: null };

  var TOPICS = [
    { key: "all", label: "전체", match: [] },
    { key: "rag", label: "RAG · 근거", match: ["RAG"] },
    { key: "lc", label: "LangChain · LCEL", match: ["LangChain", "LCEL", "프롬프트", "메시지", "실행 방식"] },
    { key: "check", label: "검증 · 스키마", match: ["스키마", "검증"] },
    { key: "ui", label: "화면 · API", match: ["UI/UX", "API"] },
    { key: "ext", label: "외부 · DB", match: ["외부", "DB"] }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  };
  var SCOPE_LABEL = { prev: "이전 챕터 구현", today: "지금 학습", next: "뒤 챕터" };

  function scenarioOf(key) {
    for (var i = 0; i < SCENARIOS.length; i++) if (SCENARIOS[i].key === key) return SCENARIOS[i];
    return SCENARIOS[0];
  }
  function stateOf(node) {
    var f = scenarioOf(state.scen).flag;
    if (node.err && node.err === f) return "err";
    if (node.flags.indexOf(f) !== -1) return "run";
    return "skip";
  }
  function topicOk(node) {
    var t = TOPICS.filter(function (x) { return x.key === state.topic; })[0];
    if (!t || t.match.length === 0) return true;
    return t.match.some(function (m) { return node.area.indexOf(m) !== -1; });
  }
  function phaseIndex(key) {
    for (var i = 0; i < PHASES.length; i++) if (PHASES[i].key === key) return i;
    return 0;
  }

  // ---------- Fixture run (simulation) ----------
  function runFixture() {
    var q = (state.q || "").trim();
    var sc = state.scen;
    var out = { ok: true, status: "", trace: {} };

    if (sc === "http-422" || q === "") {
      out.ok = false;
      out.status = "HTTP 422 · 입력 오류 (질문이 비어 있음)";
      out.trace.answer = "입력 검사에서 멈췄습니다. 검색과 모델은 실행되지 않았습니다.";
      out.trace.response = JSON.stringify({ error: "validation", mode: "FIXTURE", model_api_calls: 0 }, null, 2);
      return out;
    }
    if (sc === "network-error") {
      out.ok = false;
      out.status = "네트워크 연결 실패 · 서버에 닿지 못함";
      out.trace.answer = "요청이 서버까지 가지 못했습니다. 화면에는 연결 실패만 보입니다.";
      return out;
    }

    var hit = null;
    EVIDENCE.forEach(function (e) {
      if (!hit && e.match.some(function (m) { return q.indexOf(m) !== -1; })) hit = e;
    });
    var abstain = sc === "no-evidence" || !hit;
    var answer = abstain ? "근거 부족으로 보류" : hit.answer;
    var sources = abstain ? [] : [hit.id];

    out.trace.evidence = abstain ? "후보 없음 (단어 겹침 0)" : "후보: " + hit.id + " · " + hit.text;
    out.trace.prompt = "system: 교육용 합성 자료만 사용. 근거 부족 시 보류.\nhuman: " + q;
    out.trace.model = "AIMessage content='" + answer + "'  (가상 응답)";
    out.trace.parser = JSON.stringify({ answer: answer, sources: sources, abstained: abstain }, null, 2);
    out.trace.response = JSON.stringify({ answer: answer, sources: sources, abstained: abstain, mode: "FIXTURE", model_api_calls: 0 }, null, 2);
    out.trace.answer = answer + (sources.length ? "  · 출처 " + sources.join(", ") : "  · 출처 없음");
    out.trace.status = abstain
      ? "HTTP 200 · 보류 (근거 없음) · chain lcel"
      : "HTTP 200 · 답변 + 출처 인용 · chain lcel";

    if (sc === "body-read") {
      out.ok = false;
      out.status = "서버 응답은 왔지만 본문을 읽지 못함";
      out.trace.answer = "본문 읽기에 실패했습니다. (서버에서는 '" + answer + "'가 만들어졌지만 화면에는 닿지 않았습니다)";
      return out;
    }
    out.status = out.trace.status;
    return out;
  }

  function traceText(node) {
    if (!node.trace || !state.run) return "";
    if (stateOf(node) === "skip") return "";
    return state.run.trace[node.trace] || "";
  }

  // ---------- building blocks (top) ----------
  function renderBlocks() {
    $("blocks").innerHTML = BLOCK_GROUPS.map(function (g) {
      return '<div class="bg-row">' +
        '<div class="bg-name">' + esc(g.name) + '</div>' +
        '<div class="bg-items">' + g.items.map(function (b) {
          var here = b[2] === "today";
          var impl = { "구현됨": "ok", "부분 구현": "warn", "미구현": "off" }[b[4]];
          var exe = { "실행": "ok", "조건부": "warn", "미실행": "off" }[b[5]];
          return '<div class="bb ' + b[2] + '">' +
            (here ? '<span class="here">지금 여기</span>' : '') +
            '<strong>' + esc(b[0]) + '</strong>' +
            '<span class="sub">' + esc(b[1]) + '</span>' +
            '<span class="scope">' + esc(SCOPE_LABEL[b[2]]) + ' · ' + esc(b[3]) + '</span>' +
            '<span class="st"><i class="chip ' + impl + '">' + esc(b[4]) + '</i><i class="chip ' + exe + '">' + esc(b[5]) + '</i></span>' +
          '</div>';
        }).join("") + '</div>' +
      '</div>';
    }).join("");
  }

  // ---------- knowledge map (SVG) ----------
  function renderKmap() {
    var pos = { c01: [60, 70], c02: [250, 70], c34: [440, 70], c56: [630, 70], c7: [630, 170] };
    var W = 820, H = 230, bw = 170, bh = 64;
    var edges = KEDGES.map(function (e) {
      var a = pos[e[0]], b = pos[e[1]];
      var x1 = a[0] + bw, y1 = a[1] + bh / 2, x2 = b[0], y2 = b[1] + bh / 2;
      if (e[0] === "c56" && e[1] === "c7") { x1 = a[0] + bw / 2; y1 = a[1] + bh; x2 = b[0] + bw / 2; y2 = b[1]; }
      var mx = (x1 + x2) / 2;
      return '<path d="M' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" class="edge" marker-end="url(#arr)"/>';
    }).join("");
    var nodes = KMAP.map(function (k) {
      var p = pos[k.id];
      return '<g class="kn ' + k.scope + '" transform="translate(' + p[0] + ',' + p[1] + ')">' +
        '<rect width="' + bw + '" height="' + bh + '" rx="10"/>' +
        '<text x="12" y="24" class="kt">' + esc(k.title) + '</text>' +
        '<text x="12" y="45" class="ks">' + esc(k.sub) + '</text>' +
        (k.scope === "today" ? '<text x="' + (bw - 10) + '" y="18" text-anchor="end" class="kh">여기</text>' : '') +
      '</g>';
    }).join("");
    $("kmap").innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="강의 지식지도: Chapter 01부터 Chapter 07 이후까지의 연결">' +
      '<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="arrow"/></marker></defs>' +
      edges + nodes + '</svg>';
  }

  // ---------- flow (left) ----------
  function renderRun() {
    var box = $("run-status");
    if (!state.run) {
      box.innerHTML = '<span class="muted">질문을 넣고 실행하면, 아래 흐름의 각 단계가 주고받는 값을 볼 수 있습니다.</span>';
      return;
    }
    box.innerHTML = '<i class="chip ' + (state.run.ok ? "ok" : "err") + '">' + esc(state.run.status) + '</i>' +
      ' <span class="muted">외부 호출 0 · model_api_calls=0</span>';
  }

  function renderFlow() {
    var topics = TOPICS.map(function (t) {
      return '<button class="chip-btn' + (state.topic === t.key ? " on" : "") + '" type="button" data-topic="' + t.key + '" aria-pressed="' + (state.topic === t.key) + '">' + esc(t.label) + '</button>';
    }).join("");
    $("topics").innerHTML = topics;

    var html = '<div class="prior"><strong>이전 챕터에서 이미 되어 있는 것</strong>' +
      '<span>PDF 적재 · 청킹 · 검색 · 근거 · 답변 흐름은 Chapter 01에서 구현했습니다. 이번 흐름은 그 위에 LangChain 체인을 얹는 자리입니다.</span></div>';

    PHASES.forEach(function (ph, pi) {
      var items = NODES.map(function (n, i) { return { n: n, i: i }; })
        .filter(function (x) { return x.n.phase === ph.key && topicOk(x.n); });
      if (items.length === 0) return;
      html += '<section class="phase ' + (ph.key === "external" ? "ext" : "") + '">' +
        '<header><span class="pno">' + (ph.key === "external" ? "·" : (pi + 1)) + '</span>' +
        '<div><h3>' + esc(ph.name) + '</h3><span class="where">' + esc(ph.where) + '</span></div></header>' +
        '<ol class="chain">';
      items.forEach(function (x) {
        var st = stateOf(x.n);
        html += '<li><button class="step ' + st + (x.i === state.sel ? " sel" : "") + (x.n.branch ? " br" : "") + '" type="button" data-i="' + x.i + '" aria-current="' + (x.i === state.sel) + '">' +
          '<span class="node-dot ' + st + '">' + (x.n.branch ? "◇" : "") + '</span>' +
          '<span class="nm">' + esc(x.n.name) + '</span>' +
          '<span class="tag">' + esc(x.n.area) + '</span>' +
        '</button></li>';
      });
      html += '</ol></section>';
    });
    $("flow").innerHTML = html || '<p class="muted">이 주제에 해당하는 단계가 없습니다.</p>';
  }

  // ---------- detail + position (right) ----------
  function renderDetail() {
    var n = NODES[state.sel];
    var st = stateOf(n);
    var stLabel = st === "run" ? '<i class="chip ok">이번 실행에서 함</i>' :
      st === "err" ? '<i class="chip err">여기서 실패</i>' :
      '<i class="chip off">이번 실행에서는 건너뜀</i>';
    var t = traceText(n);
    var pi = phaseIndex(n.phase);
    var segs = PHASES.map(function (p, i) {
      var cls = i === pi ? "seg cur" : (i < pi ? "seg past" : "seg");
      return '<div class="' + cls + '" title="' + esc(p.name) + '"><span>' + (i + 1) + '</span></div>';
    }).join("");
    var codeHtml = n.code ? '<div class="label">실제 코드 (실습 기준)</div><pre class="code">' + esc(n.code) + '</pre>' : "";
    var traceHtml = t ? '<div class="label">이번 실행에서 주고받은 값</div><pre class="out">' + esc(t) + '</pre>' : "";

    $("detail").innerHTML =
      '<p class="kicker">' + esc(PHASES[pi].name) + ' · ' + esc(PHASES[pi].where) + '</p>' +
      '<h2>' + esc(n.name) + '</h2>' +
      '<div class="chips"><i class="chip tagc">' + esc(n.area) + '</i>' + stLabel + (n.branch ? '<i class="chip warn">분기</i>' : '') + '</div>' +
      '<p class="desc">' + esc(n.desc) + '</p>' +
      codeHtml + traceHtml +
      '<div class="where-box">' +
        '<div class="wb-top"><span>전체 ' + NODES.length + '단계 중</span><strong>' + (state.sel + 1) + '번째</strong></div>' +
        '<div class="track" aria-label="요청이 지나가는 순서">' + segs + '</div>' +
        '<div class="track-labels">' + PHASES.slice(0, 7).map(function (p) { return '<span>' + esc(p.name) + '</span>'; }).join("") + '</div>' +
        '<div class="btns"><button class="btn" type="button" id="d-prev"' + (state.sel === 0 ? " disabled" : "") + '>이전</button>' +
        '<button class="btn primary" type="button" id="d-next"' + (state.sel === NODES.length - 1 ? " disabled" : "") + '>다음</button></div>' +
      '</div>';

    $("scen-note").textContent = "시나리오: " + scenarioOf(state.scen).label;
    var runs = NODES.filter(function (x) { return stateOf(x) !== "skip"; }).length;
    $("run-count").textContent = "이번 실행 " + runs + " / " + NODES.length + "단계";
  }

  function renderAll() {
    renderRun();
    renderFlow();
    renderDetail();
  }

  function select(i) {
    if (i < 0 || i >= NODES.length) return;
    state.sel = i;
    renderAll();
    var cur = document.querySelector("#flow .sel");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }

  // ---------- wiring ----------
  var scenSel = $("scen");
  scenSel.innerHTML = SCENARIOS.map(function (s) {
    return '<option value="' + s.key + '">' + esc(s.label) + '</option>';
  }).join("");
  scenSel.value = state.scen;
  scenSel.addEventListener("change", function () {
    state.scen = scenSel.value;
    state.run = null;
    renderAll();
  });

  $("q").value = state.q;
  $("q").addEventListener("input", function () { state.q = $("q").value; });
  $("run").addEventListener("click", function () {
    state.q = $("q").value;
    state.run = runFixture();
    renderAll();
  });

  $("topics").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-topic]");
    if (!b) return;
    state.topic = b.dataset.topic;
    renderFlow();
  });
  $("flow").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-i]");
    if (b) select(Number(b.dataset.i));
  });
  $("detail").addEventListener("click", function (ev) {
    if (ev.target.id === "d-prev") select(state.sel - 1);
    if (ev.target.id === "d-next") select(state.sel + 1);
  });
  document.addEventListener("keydown", function (ev) {
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") { select(state.sel + 1); ev.preventDefault(); }
    if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") { select(state.sel - 1); ev.preventDefault(); }
  });

  // links
  $("links").innerHTML = Object.keys(CHAPTER.links).map(function (k) {
    var l = CHAPTER.links[k];
    return '<a href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>';
  }).join("");

  renderBlocks();
  renderKmap();
  renderAll();
})();
