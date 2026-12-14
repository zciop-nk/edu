/* 탐색기를 학습 공간의 강의 화면 탭처럼 보이게 하는 머리말. 탐색기 상태는 app.js가 그대로 관리한다. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var list = $("chapters"), btn = $("xs-switch");
  if (!list || !btn) return;

  function currentCh() {
    var h = new URLSearchParams(location.hash.slice(1)).get("ch"), on = list.querySelector("[aria-current]");
    return h || (on && on.dataset.ch) || "ch02";
  }
  function sync() {
    var ch = currentCh(), cur = list.querySelector('[data-ch="' + ch + '"]');
    var title = cur ? (cur.getAttribute("title") || "").replace(/^Chapter\s+\d+\s*·\s*/, "").replace(/\s*\(준비 중.*\)$/, "") : "";
    $("xs-kicker").textContent = "CH" + ch.slice(2);
    if (title) { $("xs-title").textContent = title; document.title = "실행 흐름 · " + title + " · Learning Workspace"; }
    var q = "&ch=" + encodeURIComponent(ch);
    $("xs-tab-concepts").href = "index.html#view=concepts" + q;
    $("xs-tab-map").href = "index.html#view=map" + q;
    $("xs-tab-lab").href = "index.html#view=lab" + q;
    Array.prototype.forEach.call(list.querySelectorAll("[data-ch]"), function (b) {
      if (!b.querySelector(".xs-ch-name")) {
        var name = (b.getAttribute("title") || "").replace(/^Chapter\s+\d+\s*·\s*/, "").replace(/\s*\(준비 중.*\)$/, "");
        var s = document.createElement("span"); s.className = "xs-ch-name"; s.textContent = name; b.appendChild(s);
        if (b.classList.contains("prep")) { var m = document.createElement("span"); m.className = "xs-ch-meta"; m.textContent = "준비 중"; b.appendChild(m); }
      }
    });
  }
  function close(focus) { list.hidden = true; btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus(); }
  btn.addEventListener("click", function () {
    if (!list.hidden) { close(false); return; }
    list.hidden = false; btn.setAttribute("aria-expanded", "true");
    var r = btn.getBoundingClientRect();
    list.style.top = (r.bottom + 4) + "px";
    list.style.left = Math.max(16, Math.min(r.right - list.offsetWidth, innerWidth - list.offsetWidth - 16)) + "px";
    (list.querySelector("[aria-current]") || list.querySelector("button")).focus({ preventScroll: true });
  });
  list.addEventListener("click", function (e) { if (e.target.closest("[data-ch]")) close(false); });
  document.addEventListener("pointerdown", function (e) { if (!list.hidden && !list.contains(e.target) && !btn.contains(e.target)) close(false); }, true);
  document.addEventListener("keydown", function (e) {
    if (list.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      var items = Array.prototype.slice.call(list.querySelectorAll("button")), at = items.indexOf(document.activeElement);
      e.preventDefault(); e.stopPropagation();
      items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
    }
  }, true);
  addEventListener("scroll", function () { if (!list.hidden) close(false); }, { passive: true });
  new MutationObserver(sync).observe(list, { childList: true });
  addEventListener("hashchange", sync);
  sync();
})();
