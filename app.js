// Chapter 02 explorer: left = map of the flow, right = where the selected step sits in the whole sequence.
// The "run" button is a browser-side Fixture simulation. It does NOT call LangChain or any service.
(function () {
  "use strict";

  var state = { scen: "normal", sel: 0, topic: "all", q: "안전대 실제 수량", run: null };

  var TOPICS = [
    { key: "all", label: "전체", match: [] },
    { key: "ui", label: "UI/UX", match: ["UI/UX"] },
    { key: "api", label: "API", match: ["API"] },
    { key: "rag", label: "RAG", match: ["RAG"] },
    { key: "lc", label: "LangChain · LCEL", match: ["LangChain", "LCEL", "프롬프트", "메시지", "실행 방식"] },
    { key: "schema", label: "스키마 · 검증", match: ["스키마", "검증"] },
    { key: "ext", label: "외부 · DB", match: ["외부", "DB"] }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  };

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

  // ---------- Fixture pipeline (browser-side simulation) ----------
  function runFixture() {
    var q = (state.q || "").trim();
    var sc = state.scen;
    var out = { status: "", trace: {}, ok: true };

    if (sc === "http-422" || q === "") {
      out.ok = false;
      out.status = "HTTP 422 · 입력 오류 (question 누락 또는 빈 값)";
      out.trace.answer = "입력 검증 실패. 모델과 검색은 실행되지 않았습니다.";
      out.trace.response = JSON.stringify({ error: "validation", mode: "FIXTURE", model_api_calls: 0 }, null, 2);
      return out;
    }
    if (sc === "network-error") {
      out.ok = false;
      out.status = "네트워크 연결 실패 · fetch 단계에서 중단";
      out.trace.answer = "서버에 도달하지 못했습니다. 화면은 오류 상태만 보여줍니다.";
      return out;
    }

    var hit = null;
    for (var i = 0; i < EVIDENCE.length && !hit; i++) {
      var e = EVIDENCE[i];
      if (e.match.some(function (m) { return q.indexOf(m) !== -1; })) hit = e;
    }
    var abstain = sc === "no-evidence" || !hit;
    var answer = abstain ? "근거 부족으로 보류" : hit.answer;
    var sources = abstain ? [] : [hit.id];

    out.trace.evidence = abstain
      ? "근거 후보 없음 (단어 겹침 0)"
      : "후보: " + hit.id + " · " + hit.text;
    out.trace.prompt = "system: 교육용 합성 자료만 사용. 근거 부족 시 보류.\nhuman: " + q;
    out.trace.model = "AIMessage content='" + answer + "'  (FIXTURE 가상 응답)";
    out.trace.parser = JSON.stringify({ answer: answer, sources: sources, abstained: abstain }, null, 2);
    out.trace.response = JSON.stringify({ answer: answer, sources: sources, abstained: abstain, mode: "FIXTURE", model_api_calls: 0 }, null, 2);
    out.trace.answer = answer + (sources.length ? "  · 출처 " + sources.join(", ") : "  · 출처 없음 (보류)");
    out.trace.status = abstain
      ? "HTTP 200 · 보류 (근거 없음, 출처 없음) · chain lcel"
      : "HTTP 200 · 답변 + 출처 인용 · chain lcel";
    if (sc === "body-read") {
      out.ok = false;
      out.status = "HTTP 200 수신 후 본문 읽기 실패 · 화면은 오류 상태";
      out.trace.answer = "응답 본문을 읽지 못했습니다. (" + answer + "는 서버 쪽에서 만들어졌지만 화면에는 도달하지 않았습니다)";
      return out;
    }
    out.status = out.trace.status;
    return out;
  }

  function traceText(node) {
    if (!node.trace || !state.run) return "";
    // Only show values for steps that actually ran (or failed) in this scenario.
    if (stateOf(node) === "skip") return "";
    return state.run.trace[node.trace] || "";
  }

  // ---------- render ----------
  function renderRun() {
    var box = $("run-status");
    if (!state.run) {
      box.innerHTML = '<span class="muted">질문을 입력하고 <strong>Fixture로 실행</strong>을 누르면, 아래 단계들이 어떤 값을 주고받는지 보입니다.</span>';
      return;
    }
    var r = state.run;
    box.innerHTML = '<span class="pill ' + (r.ok ? "ok" : "err") + '">' + esc(r.status) + '</span>' +
      ' <span class="muted">외부 호출 0 · model_api_calls=0</span>';
  }

  function renderMap() {
    var topicsHtml = TOPICS.map(function (t) {
      return '<button class="chip' + (state.topic === t.key ? " on" : "") + '" type="button" data-topic="' + t.key + '" aria-pressed="' + (state.topic === t.key) + '">' + esc(t.label) + '</button>';
    }).join("");
    $("topics").innerHTML = topicsHtml;

    var html = "";
    ["A", "B", "C"].forEach(function (lane) {
      var items = NODES.map(function (n, i) { return { n: n, i: i }; })
        .filter(function (x) { return x.n.lane === lane && topicOk(x.n); });
      if (items.length === 0) return;
      html += '<section class="lane"><h3><span class="pill ' + LANES[lane].pill + '">' + lane + '</span> ' + esc(LANES[lane].name) + '</h3><div class="nodes">';
      items.forEach(function (x) {
        var st = stateOf(x.n);
        html += '<button class="node ' + st + (x.i === state.sel ? " sel" : "") + '" type="button" data-i="' + x.i + '">' +
          '<span class="dot ' + st + '"></span>' +
          '<span class="nm">' + esc(x.n.name) + '</span>' +
          '<span class="pill small">' + esc(x.n.area) + '</span>' +
          '</button>';
      });
      html += "</div></section>";
    });
    $("map").innerHTML = html || '<p class="muted">이 주제에 해당하는 단계가 없습니다.</p>';
  }

  function renderRail() {
    var total = NODES.length;
    $("rail").innerHTML = NODES.map(function (n, i) {
      var st = stateOf(n);
      return '<li><button class="step ' + st + (i === state.sel ? " cur" : "") + '" type="button" data-i="' + i + '" aria-current="' + (i === state.sel) + '">' +
        '<span class="idx">' + String(i + 1).padStart(2, "0") + '</span>' +
        '<span class="lanebar lane-' + n.lane + '"></span>' +
        '<span class="nm">' + esc(n.name) + '</span>' +
        '<span class="dot ' + st + '"></span>' +
        '</button></li>';
    }).join("");
    var cur = document.querySelector("#rail .cur");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
    $("rail-count").textContent = (state.sel + 1) + " / " + total;
    $("rail-bar").style.width = ((state.sel + 1) / total * 100) + "%";
  }

  function renderDetail() {
    var n = NODES[state.sel];
    var st = stateOf(n);
    var stLabel = st === "run" ? '<span class="pill ok">이 시나리오에서 실행</span>' :
      st === "err" ? '<span class="pill err">실패 지점</span>' :
      '<span class="pill">이 시나리오에서는 미실행</span>';
    var t = traceText(n);
    var traceHtml = t ? '<div class="label">Fixture 실행 값</div><pre class="out">' + esc(t) + '</pre>' : "";
    var codeHtml = n.code ? '<div class="label">실제 코드 (블로그 실습 기준)</div><pre class="code">' + esc(n.code) + '</pre>' : "";
    $("detail").innerHTML =
      '<div class="lane-line"><span class="pill ' + LANES[n.lane].pill + '">' + n.lane + ' · ' + esc(LANES[n.lane].name) + '</span></div>' +
      '<h2>' + esc(n.name) + '</h2>' +
      '<div class="tags"><span class="pill today">' + esc(n.area) + '</span>' + stLabel + '</div>' +
      '<p>' + esc(n.desc) + '</p>' +
      codeHtml + traceHtml +
      '<div class="pos">' +
        '<span class="muted">전체 ' + NODES.length + '단계 중</span> <strong>' + (state.sel + 1) + '번째</strong>' +
        '<div class="btns"><button class="btn" type="button" id="d-prev"' + (state.sel === 0 ? " disabled" : "") + '>이전</button>' +
        '<button class="btn primary" type="button" id="d-next"' + (state.sel === NODES.length - 1 ? " disabled" : "") + '>다음</button></div>' +
      '</div>';
  }

  function renderAll() {
    renderRun();
    renderMap();
    renderRail();
    renderDetail();
  }

  function select(i) {
    if (i < 0 || i >= NODES.length) return;
    state.sel = i;
    renderAll();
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
    renderMap();
  });

  $("map").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-i]");
    if (b) select(Number(b.dataset.i));
  });

  $("rail").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-i]");
    if (b) select(Number(b.dataset.i));
  });

  $("detail").addEventListener("click", function (ev) {
    if (ev.target.id === "d-prev") select(state.sel - 1);
    if (ev.target.id === "d-next") select(state.sel + 1);
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.target.tagName === "TEXTAREA" || ev.target.tagName === "SELECT" || ev.target.tagName === "INPUT") return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") { select(state.sel + 1); ev.preventDefault(); }
    if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") { select(state.sel - 1); ev.preventDefault(); }
  });

  // Blocks in the header
  $("blocks").innerHTML = BLOCKS.map(function (b) {
    var scopeLabel = { prev: "이전 학습 / 준비", today: "오늘 학습", next: "후속 학습" }[b[3]];
    var impl = { "구현됨": "ok", "부분 구현": "warn", "미구현": "err" }[b[5]];
    var exe = { "실행": "ok", "조건부": "warn", "미실행": "err" }[b[6]];
    return '<div class="bcard' + (b[3] === "today" ? " today" : "") + '">' +
      '<span class="muted small">' + esc(b[0]) + '</span>' +
      '<strong>' + esc(b[1]) + '</strong>' +
      '<span class="muted small">' + esc(b[2]) + '</span>' +
      '<div class="row"><span class="pill ' + b[3] + '">' + esc(scopeLabel) + '</span><span class="area">' + esc(b[4]) + '</span></div>' +
      '<div class="row"><span class="pill ' + impl + '">' + esc(b[5]) + '</span><span class="pill ' + exe + '">' + esc(b[6]) + '</span></div>' +
    '</div>';
  }).join("");

  renderAll();
})();
