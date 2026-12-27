(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Code: tiny highlighter + line wrapping ---------- */
  const KW = /\b(export|async|function|const|await|for|of|return|new|type|let|if)\b/g;
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function highlight(line) {
    // split out comments and strings first, then colour the rest
    const parts = [];
    const re = /(\/\/.*$)|(`[^`]*`?|"[^"]*"|'[^']*')/g;
    let last = 0, m;
    while ((m = re.exec(line))) {
      parts.push({ t: "code", v: line.slice(last, m.index) });
      parts.push({ t: m[1] ? "c" : "s", v: m[0] });
      last = re.lastIndex;
    }
    parts.push({ t: "code", v: line.slice(last) });
    return parts.map(({ t, v }) => {
      const e = esc(v);
      if (t === "c") return `<span class="tok-c">${e}</span>`;
      if (t === "s") return `<span class="tok-s">${e}</span>`;
      return e
        .replace(KW, '<span class="tok-k">$1</span>')
        .replace(/\b(\d+)\b/g, '<span class="tok-n">$1</span>')
        .replace(/\b([a-zA-Z_]\w*)(?=\()/g, '<span class="tok-f">$1</span>');
    }).join("");
  }
  function parseLines(spec) {
    const out = [];
    spec.split(",").forEach((p) => {
      const [a, b] = p.split("-").map(Number);
      for (let i = a; i <= (b || a); i++) out.push(i);
    });
    return out;
  }
  $$(".pane").forEach((pane) => {
    const code = $("code", pane);
    const text = code.textContent;
    const hits = new Map();
    $$("li[data-lines]", pane).forEach((li, i) => {
      parseLines(li.dataset.lines).forEach((n, j) => { if (!hits.has(n)) hits.set(n, j === 0 ? i + 1 : 0); });
    });
    code.innerHTML = text.split("\n").map((l, i) => {
      const n = i + 1, hit = hits.has(n), badge = hits.get(n);
      return `<span class="ln${hit ? " hit" : ""}">${highlight(l) || " "}${badge ? `<span class="badge" aria-hidden="true">${badge}</span>` : ""}</span>`;
    }).join("");
  });

  /* ---------- Before/after slider ---------- */
  const stage = $("#stage"), slider = $("#slider"), state = $("#annealState");
  function setSplit(v) {
    stage.style.setProperty("--split", v + "%");
    $(".handle", stage).style.setProperty("--split", v + "%");
    state.textContent = v > 80 ? "Prototype: 4 problems" : v < 20 ? "Production: 4 fixes" : "Before and after";
  }
  slider.addEventListener("input", () => setSplit(+slider.value));
  // one orchestrated moment: when the comparison first scrolls into view, sweep from prototype to a split view
  const settle = 50;
  if (!reduce && "IntersectionObserver" in window) {
    const from = 100, dur = 1600;
    slider.value = from; setSplit(from);
    let touched = false;
    slider.addEventListener("pointerdown", () => (touched = true), { once: true });
    slider.addEventListener("keydown", () => (touched = true), { once: true });
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      let start = null;
      const step = (t) => {
        if (touched) return;
        start ??= t;
        const p = Math.min(1, (t - start) / dur);
        const v = Math.round(from + (settle - from) * (1 - Math.pow(1 - p, 3)));
        slider.value = v; setSplit(v);
        if (p < 1) requestAnimationFrame(step);
      };
      setTimeout(() => requestAnimationFrame(step), 300);
    }, { threshold: 0.5 });
    io.observe(stage);
  } else {
    slider.value = settle; setSplit(settle);
  }

  /* ---------- Symptom checklist ---------- */
  const SERVICES = {
    scale:      { name: "Scale",         c: "--t1", why: "Slow pages and timeouts are usually a handful of queries and one missing queue." },
    production: { name: "Productionize", c: "--t2", why: "Scary deploys go away with CI, staging and one-click rollbacks." },
    optimize:   { name: "Optimize",      c: "--t3", why: "Cloud and LLM bills usually hide easy savings: idle capacity, oversized instances and repeated model calls." },
    modernize:  { name: "Modernize",     c: "--t4", why: "We upgrade in slices so the product keeps shipping during the move." },
    robust:     { name: "Robustify",     c: "--t5", why: "Alerts, retries and a security pass mean you hear about problems first." },
    mature:     { name: "Mature",        c: "--t6", why: "Tests around the money paths and clear boundaries make change safe again." },
  };
  const verdict = $("#verdict");
  const empty = verdict.innerHTML;
  $("#checklist").addEventListener("change", () => {
    const counts = {};
    $$("#checklist input:checked").forEach((i) => (counts[i.dataset.k] = (counts[i.dataset.k] || 0) + 1));
    const picked = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k]) => SERVICES[k]);
    const n = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!n) { verdict.innerHTML = empty; return; }
    const top = picked[0];
    const also = picked.slice(1, 3).map((s) => s.name);
    const plan = n >= 4 ? "a one-week teardown, then a hardening sprint" : "a one-week teardown";
    verdict.innerHTML = `
      <h3><span class="sw" style="background:var(${top.c})"></span>Start with ${top.name}${also.length ? `, then ${also.join(" and ")}` : ""}</h3>
      <p>${top.why} With ${n} of 8 ticked, we'd suggest ${plan}. <a href="#contact">Book the call</a></p>`;
  });

  /* ---------- Contact form: opens a pre-filled email ---------- */
  const TO = "reachout@decurix.computer";
  const form = $("#form"), err = $("#formError");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const missing = [];
    $$("[required]", form).forEach((f) => {
      const bad = !f.value.trim() || (f.type === "email" && !/^\S+@\S+\.\S+$/.test(f.value));
      f.setAttribute("aria-invalid", bad);
      if (bad) missing.push(f.dataset.label);
    });
    if (missing.length) {
      const list = missing.length > 1 ? missing.slice(0, -1).join(", ") + " and " + missing.at(-1) : missing[0];
      err.textContent = `Add your ${list} so we can reply.`;
      return;
    }
    err.textContent = "";
    const d = Object.fromEntries(new FormData(form));
    const body = `${d.msg}\n\nProduct: ${d.url || "(not given)"}\n\n${d.name}\n${d.email}`;
    location.href = `mailto:${TO}?subject=${encodeURIComponent("Call request: " + (d.url || d.name))}&body=${encodeURIComponent(body)}`;
  });

  const copy = $("#copyMail");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(copy.dataset.mail); copy.textContent = "Copied"; }
    catch (e) { copy.textContent = "Select and copy"; }
    setTimeout(() => (copy.textContent = "Copy"), 1800);
  });

  /* ---------- Nav border, theme, year ---------- */
  const nav = $(".nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  $("#theme").addEventListener("click", () => {
    const root = document.documentElement;
    const cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("decurix-theme", next); } catch (e) {}
  });
  $("#year").textContent = new Date().getFullYear();
})();
