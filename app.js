// Chapter 02 explorer v3.
// Left: the request as numbered steps joined by arrows, in three lanes (A browser, B FastAPI, C external).
// Right: the building-block map and the detail card. Choosing a step highlights its block; choosing a block highlights its steps.
// The Fixture run is a browser-side simulation. It does not call LangChain or any service.
(function () {
  "use strict";

  var state = { scen: "normal", cur: 0, block: null, view: "node", playing: false, q: "안전대 실제 수량", run: null };
  var timer = null;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  };
  var SCOPE = { prev: "이전 챕터에서 구현", today: "지금 배우는 것", next: "뒤 챕터" };

  // ---------- helpers ----------
  function scenarioOf(key) {
    for (var i = 0; i < SCENARIOS.length; i++) if (SCENARIOS[i].key === key) return SCENARIOS[i];
    return SCENARIOS[0];
  }
  function flagNow() { return scenarioOf(state.scen).flag; }
  function stateOf(node) {
    var f = flagNow();
    if (node.err && node.err === f) return "err";
    if (node.flags.indexOf(f) !== -1) return "run";
    return "skip";
  }
  function findBlock(id) {
    var out = null;
    BLOCK_GROUPS.forEach(function (g) { g.items.forEach(function (b) { if (b.id === id) out = b; }); });
    return out;
  }
  function nodeIndex(id) {
    for (var i = 0; i < NODES.length; i++) if (NODES[i].id === id) return i;
    return -1;
  }

  // ---------- fixture run ----------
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
    out.trace.status = abstain ? "HTTP 200 · 보류 (근거 없음) · chain lcel" : "HTTP 200 · 답변 + 출처 인용 · chain lcel";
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
    if (!node.trace || !state.run || stateOf(node) === "skip") return "";
    return state.run.trace[node.trace] || "";
  }

  // ---------- flow (SVG, three lanes) ----------
  var LANE_W = 280, BOX_W = 232, BOX_H = 40, ROW = 58, TOP = 44, PAD = 14;

  function layout() {
    var rowOf = {}, count = { A: 0, B: 0, C: 0 };
    NODES.forEach(function (n, i) {
      rowOf[i] = count[n.lane];
      count[n.lane]++;
    });
    var maxRows = Math.max(count.A, count.B, count.C);
    var laneIndex = { A: 0, B: 1, C: 2 };
    var pos = NODES.map(function (n, i) {
      return { x: PAD + laneIndex[n.lane] * LANE_W, y: TOP + rowOf[i] * ROW };
    });
    return { pos: pos, width: PAD * 2 + LANE_W * 3 - (LANE_W - BOX_W), height: TOP + maxRows * ROW + 20 };
  }

  function renderFlow() {
    var L = layout();
    var sel = state.cur;
    var blockId = state.block;

    var lanes = LANES.map(function (ln, li) {
      return '<g><text x="' + (PAD + li * LANE_W) + '" y="22" class="lane-t">' + esc(ln.name) + '</text>' +
        '<line x1="' + (PAD + li * LANE_W) + '" y1="30" x2="' + (PAD + li * LANE_W + BOX_W) + '" y2="30" class="lane-rule"/></g>';
    }).join("");

    // arrows between consecutive steps; number = step order
    var arrows = "";
    for (var i = 0; i < NODES.length - 1; i++) {
      var a = L.pos[i], b = L.pos[i + 1];
      var na = NODES[i], nb = NODES[i + 1];
      var both = stateOf(na) !== "skip" && stateOf(nb) !== "skip";
      var x1 = a.x + BOX_W / 2, y1 = a.y + BOX_H;
      var x2 = b.x + BOX_W / 2, y2 = b.y;
      if (na.lane !== nb.lane) {
        x1 = a.x + BOX_W; y1 = a.y + BOX_H / 2;
        x2 = b.x; y2 = b.y + BOX_H / 2;
      }
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      var d = na.lane === nb.lane
        ? "M" + x1 + " " + y1 + " L" + x2 + " " + y2
        : "M" + x1 + " " + y1 + " C" + (x1 + 40) + " " + y1 + " " + (x2 - 40) + " " + y2 + " " + x2 + " " + y2;
      arrows += '<path d="' + d + '" class="arr ' + (both ? "on" : "off") + '" marker-end="url(#ah)"/>';
      if (both || i < 4) {
        arrows += '<g class="num"><circle cx="' + mx + '" cy="' + my + '" r="8"/><text x="' + mx + '" y="' + (my + 3.5) + '" text-anchor="middle">' + (i + 1) + '</text></g>';
      }
    }

    var boxes = NODES.map(function (n, i) {
      var p = L.pos[i];
      var st = stateOf(n);
      var cls = "box " + st + (i === sel ? " cur" : "") + (blockId && n.block === blockId ? " hl" : "") + (n.kind === "분기" ? " br" : "");
      return '<g class="' + cls + '" data-i="' + i + '" tabindex="0" role="button" aria-label="' + esc(n.name) + '">' +
        '<rect x="' + p.x + '" y="' + p.y + '" width="' + BOX_W + '" height="' + BOX_H + '" rx="' + (n.kind === "분기" ? 2 : 8) + '"/>' +
        '<text x="' + (p.x + 10) + '" y="' + (p.y + 16) + '" class="kind">' + esc(n.kind) + '</text>' +
        '<text x="' + (p.x + 10) + '" y="' + (p.y + 31) + '" class="nm">' + esc(n.name.length > 30 ? n.name.slice(0, 29) + "…" : n.name) + '</text>' +
        '</g>';
    }).join("");

    $("flow").innerHTML =
      '<svg viewBox="0 0 ' + L.width + ' ' + L.height + '" width="' + L.width + '" height="' + L.height + '" role="img" aria-label="요청 한 번이 지나가는 실행 흐름">' +
      '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" class="ah"/></marker></defs>' +
      lanes + arrows + boxes + '</svg>';

    var curEl = $("flow").querySelector(".box.cur");
    if (curEl && curEl.scrollIntoView) curEl.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  // ---------- run status + step bar ----------
  function renderTop() {
    var n = NODES[state.cur];
    $("step-count").textContent = (state.cur + 1) + " / " + NODES.length;
    $("step-name").textContent = n.name;
    var r = state.run;
    $("run-status").innerHTML = r
      ? '<i class="chip ' + (r.ok ? "ok" : "err") + '">' + esc(r.status) + '</i> <span class="muted">외부 호출 0 · model_api_calls=0</span>'
      : '<span class="muted">질문을 넣고 실행하면 각 단계가 주고받는 값이 보입니다. 실행 전에도 단계는 눌러 볼 수 있습니다.</span>';
    $("play").textContent = state.playing ? "일시정지" : "자동 재생";
  }

  // ---------- building blocks (right top) ----------
  function renderBlocks() {
    var active = state.block;
    $("blocks").innerHTML = BLOCK_GROUPS.map(function (g) {
      return '<div class="bg-row"><div class="bg-name">' + esc(g.name) + '</div><div class="bg-items">' +
        g.items.map(function (b) {
          var impl = { "구현됨": "ok", "부분 구현": "warn", "미구현": "off" }[b.impl];
          var exe = { "실행": "ok", "조건부": "warn", "미실행": "off" }[b.exec];
          var here = b.scope === "today";
          return '<button class="bb ' + b.scope + (active === b.id ? " on" : "") + '" type="button" data-block="' + b.id + '" aria-pressed="' + (active === b.id) + '">' +
            (here ? '<span class="here">지금 여기</span>' : '') +
            '<strong>' + esc(b.name) + '</strong><span class="sub">' + esc(b.sub) + '</span>' +
            '<span class="scope">' + esc(SCOPE[b.scope]) + '</span>' +
            '<span class="st"><i class="chip ' + impl + '">' + esc(b.impl) + '</i><i class="chip ' + exe + '">' + esc(b.exec) + '</i></span>' +
          '</button>';
        }).join("") + '</div></div>';
    }).join("");
  }

  // ---------- detail card (right) ----------
  function renderDetail() {
    var box = $("detail");
    if (state.view === "block" && state.block) {
      var b = findBlock(state.block);
      var linked = NODES.map(function (n, i) { return { n: n, i: i }; }).filter(function (x) { return x.n.block === b.id; });
      box.innerHTML =
        '<p class="kicker">강의 빌딩블록 · ' + esc(SCOPE[b.scope]) + '</p>' +
        '<h2>' + esc(b.name) + '</h2>' +
        '<p class="desc">' + esc(b.note) + '</p>' +
        '<div class="chips"><i class="chip ' + ({ "구현됨": "ok", "부분 구현": "warn", "미구현": "off" }[b.impl]) + '">구현: ' + esc(b.impl) + '</i>' +
        '<i class="chip ' + ({ "실행": "ok", "조건부": "warn", "미실행": "off" }[b.exec]) + '">실행: ' + esc(b.exec) + '</i></div>' +
        '<div class="label">이 블록이 맞물리는 단계 (' + linked.length + '개)</div>' +
        (linked.length ? '<ul class="links-list">' + linked.map(function (x) {
          return '<li><button type="button" class="linkbtn" data-goto="' + x.i + '"><span class="dot ' + stateOf(x.n) + '"></span>' + (x.i + 1) + '. ' + esc(x.n.name) + '</button></li>';
        }).join("") + '</ul>' : '<p class="muted">이 블록에 직접 묶인 단계는 없습니다.</p>');
      return;
    }

    var n = NODES[state.cur];
    var st = stateOf(n);
    var stLabel = st === "run" ? '<i class="chip ok">이번 실행에서 함</i>' :
      st === "err" ? '<i class="chip err">여기서 실패</i>' : '<i class="chip off">이번 실행에서는 건너뜀</i>';
    var blk = findBlock(n.block);
    var prev = NODES[state.cur - 1], next = NODES[state.cur + 1];
    var t = traceText(n);
    box.innerHTML =
      '<p class="kicker">' + (state.cur + 1) + '번째 단계 · ' + esc(n.where) + '</p>' +
      '<h2>' + esc(n.name) + '</h2>' +
      '<div class="chips"><i class="chip tagc">' + esc(n.kind) + '</i>' + stLabel + (n.kind === "분기" ? '<i class="chip warn">분기</i>' : '') + '</div>' +
      '<p class="desc">' + esc(n.desc) + '</p>' +
      '<dl class="facts">' +
        '<dt>하는 일</dt><dd>' + esc(n.fn) + '</dd>' +
        '<dt>입력</dt><dd>' + esc(n.input) + '</dd>' +
        '<dt>출력</dt><dd>' + esc(n.output) + '</dd>' +
        '<dt>실행 조건</dt><dd>' + esc(n.cond) + '</dd>' +
      '</dl>' +
      (n.code ? '<div class="label">실제 코드 (실습 기준)</div><pre class="code">' + esc(n.code) + '</pre>' : '') +
      (t ? '<div class="label">이번 실행에서 주고받은 값</div><pre class="out">' + esc(t) + '</pre>' : '') +
      '<div class="label">앞뒤 단계</div>' +
      '<div class="neigh">' +
        (prev ? '<button type="button" class="linkbtn" data-goto="' + (state.cur - 1) + '">← ' + esc(prev.name) + '</button>' : '<span class="muted">처음 단계</span>') +
        (next ? '<button type="button" class="linkbtn" data-goto="' + (state.cur + 1) + '">' + esc(next.name) + ' →</button>' : '<span class="muted">마지막 단계</span>') +
      '</div>' +
      (blk ? '<div class="label">연결된 강의 블록</div><button type="button" class="linkbtn block-link" data-block="' + blk.id + '">' + esc(blk.name) + ' · ' + esc(blk.sub) + '</button>' : '');
  }

  // ---------- radial knowledge map (Seomal-style) ----------
  function renderKmap() {
    var W = 760, H = 520, cx = W / 2, cy = H / 2, R = 190;
    var centre = null, others = [];
    MAP_NODES.forEach(function (n) { if (n.state === "now") centre = n; else others.push(n); });
    var pts = {};
    others.forEach(function (n, i) {
      var a = -Math.PI / 2 + (2 * Math.PI * i) / others.length;
      pts[n.id] = { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
    });
    var lines = others.map(function (n) {
      var p = pts[n.id];
      return '<line x1="' + cx + '" y1="' + cy + '" x2="' + p.x + '" y2="' + p.y + '" class="rl ' + n.state + '"/>';
    }).join("");
    var nodes = others.map(function (n) {
      var p = pts[n.id];
      return nodeSvg(n, p.x, p.y, false);
    }).join("");
    var c = nodeSvg(centre, cx, cy, true);
    $("kmap").innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="radial" role="img" aria-label="강의 지식지도 (방사형)">' +
      lines + nodes + c + '</svg>' +
      '<ul class="kmap-legend"><li><i class="lg-done"></i>이전 학습 ✓</li><li><i class="lg-now"></i>지금</li><li><i class="lg-next"></i>준비 중</li></ul>';
  }

  function nodeSvg(n, x, y, isCentre) {
    var w = isCentre ? 176 : 150, h = isCentre ? 62 : 50;
    var tag = n.state === "done" ? '✓ ' : '';
    return '<g class="rn ' + n.state + (isCentre ? ' centre' : '') + '" data-node="' + n.id + '" tabindex="0" role="button" aria-label="' + esc(n.title + ' ' + n.sub) + '">' +
      '<rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '"/>' +
      '<text x="' + x + '" y="' + (y - 4) + '" text-anchor="middle" class="rt">' + esc(tag + n.title) + '</text>' +
      '<text x="' + x + '" y="' + (y + 13) + '" text-anchor="middle" class="rs">' + esc(n.sub) + '</text></g>';
  }

  function openNode(id) {
    var n = MAP_NODES.filter(function (m) { return m.id === id; })[0];
    if (!n) return;
    var st = { done: "이전 학습 ✓", now: "지금 배우는 중", next: "준비 중" }[n.state];
    $("modal-body").innerHTML =
      '<p class="kicker">' + esc(st) + '</p>' +
      '<h2 id="modal-title">' + esc(n.title) + ' · ' + esc(n.sub) + '</h2>' +
      '<p class="desc">' + esc(n.desc) + '</p>' +
      '<div class="chips">' + n.tags.map(function (t) { return '<i class="chip tagc">' + esc(t) + '</i>'; }).join("") + '</div>' +
      '<div class="modal-links">' +
        (n.blog ? '<a class="btn primary" href="' + esc(n.blog) + '" target="_blank" rel="noopener">블로그 글 열기</a>' : '<span class="btn" aria-disabled="true">블로그 글 준비 중</span>') +
        (n.gh ? '<a class="btn" href="' + esc(n.gh) + '" target="_blank" rel="noopener">GitHub 저장소</a>' : '<span class="btn" aria-disabled="true">GitHub 준비 중</span>') +
      '</div>';
    $("modal").showModal();
  }

  // ---------- links ----------
  function renderLinks() {
    $("links").innerHTML = CHAPTER.links.map(function (l) {
      return '<a href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>';
    }).join("");
  }

  // ---------- controls ----------
  function renderAll() {
    renderTop();
    renderBlocks();
    renderFlow();
    renderDetail();
    $("scen-note").textContent = "시나리오: " + scenarioOf(state.scen).label;
    var runs = NODES.filter(function (x) { return stateOf(x) !== "skip"; }).length;
    $("run-count").textContent = "이번 실행: " + runs + " / " + NODES.length + "단계";
  }

  function goto(i) {
    if (i < 0 || i >= NODES.length) return;
    state.cur = i;
    state.view = "node";
    state.block = NODES[i].block || null;
    renderAll();
  }
  function pickBlock(id) {
    if (state.block === id && state.view === "block") { state.view = "node"; state.block = null; renderAll(); return; }
    state.block = id;
    state.view = "block";
    var first = NODES.findIndex(function (n) { return n.block === id; });
    if (first !== -1) state.cur = first;
    renderAll();
  }
  function togglePlay() {
    state.playing = !state.playing;
    if (state.playing) {
      timer = setInterval(function () {
        if (state.cur >= NODES.length - 1) { togglePlay(); return; }
        goto(state.cur + 1);
      }, 1100);
    } else {
      clearInterval(timer);
    }
    renderTop();
  }

  // ---------- wiring ----------
  var scen = $("scen");
  scen.innerHTML = SCENARIOS.map(function (s) { return '<option value="' + s.key + '">' + esc(s.label) + '</option>'; }).join("");
  scen.value = state.scen;
  scen.addEventListener("change", function () { state.scen = scen.value; state.run = null; renderAll(); });

  $("q").value = state.q;
  $("q").addEventListener("input", function () { state.q = $("q").value; });
  $("run").addEventListener("click", function () { state.q = $("q").value; state.run = runFixture(); renderAll(); });

  $("first").addEventListener("click", function () { goto(0); });
  $("prev").addEventListener("click", function () { goto(state.cur - 1); });
  $("next").addEventListener("click", function () { goto(state.cur + 1); });
  $("play").addEventListener("click", togglePlay);

  $("flow").addEventListener("click", function (ev) {
    var g = ev.target.closest("[data-i]");
    if (g) goto(Number(g.dataset.i));
  });
  $("flow").addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    var g = ev.target.closest("[data-i]");
    if (g) { ev.preventDefault(); goto(Number(g.dataset.i)); }
  });
  $("blocks").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-block]");
    if (b) pickBlock(b.dataset.block);
  });
  $("detail").addEventListener("click", function (ev) {
    var g = ev.target.closest("[data-goto]");
    if (g) { goto(Number(g.dataset.goto)); return; }
    var b = ev.target.closest("[data-block]");
    if (b) pickBlock(b.dataset.block);
  });
  document.addEventListener("keydown", function (ev) {
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") { goto(state.cur + 1); ev.preventDefault(); }
    if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") { goto(state.cur - 1); ev.preventDefault(); }
  });

  $("kmap").addEventListener("click", function (ev) {
    var g = ev.target.closest("[data-node]");
    if (g) openNode(g.dataset.node);
  });
  $("kmap").addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter") return;
    var g = ev.target.closest("[data-node]");
    if (g) openNode(g.dataset.node);
  });
  $("modal-close").addEventListener("click", function () { $("modal").close(); });

  renderLinks();
  renderKmap();
  renderAll();
})();
