(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* progress of a tall pinned section: 0 when its top hits the viewport top, 1 when its bottom reaches the viewport bottom */
  const pinProgress = (el) => {
    const r = el.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - innerHeight));
  };

  /* ================= Hero line: tangled → engineered ================= */
  const canvas = $("#line");
  const ctx = canvas.getContext("2d");
  const hero = $("#top"), caption = $("#heroCaption"), hint = $("#scrollHint");
  let W = 0, H = 0, dpr = 1, grain = null, heroVisible = true;
  const band = { top: 0, bot: 0, cy: 0, amp: 100 };
  const N = 700;
  const mouse = { x: -9999, y: -9999, sx: -9999, sy: -9999 };

  function makeGrain() {
    // a speckled ink tile, so the stroke reads like a printed, textured line
    const g = document.createElement("canvas");
    g.width = g.height = 96;
    const gc = g.getContext("2d");
    const img = gc.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const r = Math.random();
      const shade = r > 0.93 ? 70 : 16 + Math.random() * 14;
      img.data[i] = shade; img.data[i + 1] = shade + 7; img.data[i + 2] = shade + 14;
      img.data[i + 3] = r > 0.97 ? 120 : 255;
    }
    gc.putImageData(img, 0, 0);
    return ctx.createPattern(g, "repeat");
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    grain = makeGrain();
    // the line lives in its own band: below the caption, above the headline, on any screen
    const pin = canvas.parentElement.getBoundingClientRect();
    const capB = caption.getBoundingClientRect().bottom - pin.top;
    const textT = $(".hero-text").getBoundingClientRect().top - pin.top;
    const gap = Math.max(20, H * 0.035);
    band.top = capB + gap; band.bot = Math.max(band.top + 100, textT - gap);
    band.cy = (band.top + band.bot) / 2; band.amp = (band.bot - band.top) / 2;
  }
  // smooth pseudo-noise from a few sines (deterministic, no library)
  const wob = (x, s) => Math.sin(x * 1.7 + s) * 0.5 + Math.sin(x * 3.1 + s * 1.9) * 0.3 + Math.sin(x * 5.3 + s * 0.7) * 0.2;

  function point(t, p, time) {
    const narrow = W < 700;
    const cy = band.cy, amp = band.amp;
    const x0 = lerp(-0.06 * W, 1.06 * W, t);

    // tangled: loops of uneven size and spacing that bunch into knots, on a wandering baseline
    const loops = narrow ? 5 : Math.max(6, W / 190);
    const knot = 0.5 + 0.5 * Math.sin(t * 9.4 + 0.8) * Math.sin(t * 3.7 + 2.0);
    // loop size is capped by the band (worst case: 1.3 × 0.47 × 1.28 + 0.2 ≈ 0.98 of the half-band)
    const R = Math.min(amp * 0.47, narrow ? 48 : 92) * (0.35 + 0.8 * knot + 0.15 * wob(t * 6, 3.1));
    const th = Math.PI * 2 * (loops * t + 0.85 * wob(t * 1.3, 0.6)) + 0.6 * Math.sin(time * 0.35 + t * 4) + time * 0.45;
    const drift = amp * 0.2 * wob(t * 1.1, 2.1 + time * 0.1);
    const tx = x0 + R * 1.25 * Math.cos(th) + R * 0.32 * Math.cos(th * 2.6 + 1.1);
    const ty = cy + R * Math.sin(th) + R * 0.28 * Math.sin(th * 1.9 + 0.4) + drift;

    // engineered: a straight trace with two clean 45° steps
    const h = Math.min(amp * 0.32, H * 0.07);
    const ramp = (a, b) => clamp((t - a) / (b - a));
    const cx = x0;
    const cyy = cy - h * ramp(0.3, 0.3 + (h / W) * 1.0) + h * ramp(0.66, 0.66 + (h / W) * 1.0);

    // untangle from left to right
    const q = ease(clamp((p * 1.45 - t * 0.35) / 0.9));
    let x = lerp(tx, cx, q), y = lerp(ty, cyy, q);

    // the line shies away from the cursor, more while it's still tangled
    const dx = x - mouse.sx, dy = y - mouse.sy, d2 = dx * dx + dy * dy, rad = 140;
    if (d2 < rad * rad) {
      const d = Math.sqrt(d2) || 1, f = (1 - d / rad) ** 2 * (34 - 24 * q);
      x += (dx / d) * f; y += (dy / d) * f;
    }
    y = clamp(y, band.top, band.bot);
    return [x, y];
  }

  function draw(time) {
    const raw = reduce ? 0 : pinProgress(hero);
    const p = clamp((raw - 0.1) / 0.42); // untangling happens in 10–52% of the pinned scroll; the rest holds "After Decurix"
    mouse.sx = lerp(mouse.sx, mouse.x, 0.12); mouse.sy = lerp(mouse.sy, mouse.y, 0.12);
    ctx.clearRect(0, 0, W, H);
    const lw = clamp(W / 105, 8, 15);
    ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const [x, y] = point(i / N, p, time);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    const P = ease(clamp((p - 0.25) / 0.6));
    ctx.globalAlpha = 1 - P;
    ctx.strokeStyle = grain; ctx.stroke();
    if (P > 0) {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      ["#c9a23c", "#c07a32", "#b0583c", "#7e4a8e", "#4a5fb0", "#2f80b8"].forEach((c, i) => g.addColorStop(i / 5, c));
      ctx.globalAlpha = P; ctx.strokeStyle = g; ctx.stroke();
      ctx.globalAlpha = P * 0.35; ctx.strokeStyle = grain; ctx.lineWidth = lw * 0.5; ctx.stroke();
    }
    // once the line is straight, mark what changed along it
    const L = clamp((p - 0.78) / 0.14);
    if (L > 0) {
      const marks = W < 700 ? [[0.15, "Scales"], [0.5, "Stays up"], [0.8, "Costs less"]] : [[0.14, "Scales with your users"], [0.48, "Stays up, fails safely"], [0.84, "Costs less to run"]];
      ctx.font = `italic 400 ${W < 700 ? 15 : 18}px Newsreader, Georgia, serif`;
      ctx.textAlign = "center";
      marks.forEach(([t, label], i) => {
        const a = clamp(L * 3 - i * 0.8);
        if (a <= 0) return;
        const [x, y] = point(t, 1, time);
        ctx.globalAlpha = a;
        ctx.fillStyle = "#e8ebed"; ctx.strokeStyle = "#10171e"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, lw * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#3a4652"; ctx.fillText(label, x, y - lw - 16 + (1 - a) * 8);
      });
    }
    ctx.globalAlpha = 1;
    const after = p > 0.62;
    if (after !== caption.classList.contains("after")) {
      caption.classList.toggle("after", after);
      if (after) { caption.classList.remove("pop"); void caption.offsetWidth; caption.classList.add("pop"); }
    }
    hint.style.opacity = raw > 0.03 ? 0 : 1;
  }

  let rafId = 0;
  const loop = (ms) => { draw(ms / 1000); rafId = heroVisible ? requestAnimationFrame(loop) : 0; };
  resize();
  addEventListener("resize", resize);
  document.fonts?.ready.then(resize);
  if (reduce) { draw(0); addEventListener("resize", () => draw(0)); }
  else {
    new IntersectionObserver(([e]) => {
      heroVisible = e.isIntersecting;
      if (heroVisible && !rafId) rafId = requestAnimationFrame(loop);
    }).observe(hero);
    addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      if (mouse.sx < -1000) { mouse.sx = mouse.x; mouse.sy = mouse.y; }
    }, { passive: true });
    document.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
  }

  /* ================= Nav: solid after scrolling, light text over dark bands ================= */
  const nav = $("#nav");
  const darkBands = $$(".services, .contact, .footer");
  function navState() {
    nav.classList.toggle("solid", scrollY > innerHeight * 0.6);
    const y = 34;
    nav.classList.toggle("on-dark", darkBands.some((el) => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom >= y; }));
  }

  /* ================= Strengths: one staggered reveal ================= */
  const strengths = $("#strengths");
  if (reduce || !("IntersectionObserver" in window)) strengths.classList.add("in");
  else new IntersectionObserver(([e], o) => { if (e.isIntersecting) { strengths.classList.add("in"); o.disconnect(); } }, { threshold: 0.35 }).observe(strengths);

  /* ================= Services accordion ================= */
  $$(".svc-row").forEach((btn) => {
    btn.addEventListener("click", () => {
      const li = btn.closest(".svc"), open = !li.classList.contains("open");
      $$(".svc.open").forEach((o) => { o.classList.remove("open"); $(".svc-row", o).setAttribute("aria-expanded", "false"); });
      li.classList.toggle("open", open); btn.setAttribute("aria-expanded", open);
    });
  });

  /* ================= Code story ================= */
  const KW = /\b(export|async|function|const|await|for|of|return|new|type|let|if)\b/g;
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function highlight(line) {
    const parts = []; const re = /(\/\/.*$)|(`[^`]*`?|"[^"]*"|'[^']*')/g; let last = 0, m;
    while ((m = re.exec(line))) { parts.push(["code", line.slice(last, m.index)]); parts.push([m[1] ? "c" : "s", m[0]]); last = re.lastIndex; }
    parts.push(["code", line.slice(last)]);
    return parts.map(([t, v]) => {
      const e = esc(v);
      if (t === "c") return `<span class="tok-c">${e}</span>`;
      if (t === "s") return `<span class="tok-s">${e}</span>`;
      return e.replace(KW, '<span class="tok-k">$1</span>').replace(/\b(\d+)\b/g, '<span class="tok-n">$1</span>').replace(/\b([a-zA-Z_]\w*)(?=\()/g, '<span class="tok-f">$1</span>');
    }).join("");
  }
  $$(".pane code").forEach((code) => {
    code.innerHTML = code.textContent.split("\n").map((l) => `<span class="ln">${highlight(l) || " "}</span>`).join("");
  });
  // which lines each fix touches, before and after
  const HITS = [
    { before: [4, 10], after: [11, 12] },
    { before: [6], after: [13] },
    { before: [8, 9], after: [14] },
    { before: [5, 7], after: [3, 4, 5] },
  ];
  const beforeLines = $$(".pane-before .ln"), afterLines = $$(".pane-after .ln");
  const steps = $$("#steps li"), stage = $("#stage"), slider = $("#slider"), codeState = $("#codeState"), story = $("#story");
  let lastStep = -2, dragging = false;
  function setSplit(v) { stage.style.setProperty("--split", v + "%"); slider.value = v; }
  function storyState() {
    if (reduce) {
      if (lastStep !== 99) { lastStep = 99; setSplit(50); steps.forEach((li) => li.classList.add("on")); codeState.textContent = "Before and after"; }
      return;
    }
    const pinned = getComputedStyle($(".story-pin")).position === "sticky";
    let p;
    if (pinned) p = pinProgress(story);
    else { const r = stage.getBoundingClientRect(); p = clamp((innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.5)); }
    const step = p < 0.08 ? -1 : Math.min(3, Math.floor((p - 0.08) / 0.2));
    if (!dragging) setSplit(Math.round(100 - clamp((p - 0.06) / 0.78) * 100));
    if (step === lastStep) return;
    lastStep = step;
    steps.forEach((li, i) => { li.classList.toggle("on", i === step); li.classList.toggle("done", i < step); });
    beforeLines.forEach((l) => l.classList.remove("hit")); afterLines.forEach((l) => l.classList.remove("hit"));
    if (step >= 0) {
      HITS[step].before.forEach((n) => beforeLines[n - 1]?.classList.add("hit"));
      HITS[step].after.forEach((n) => afterLines[n - 1]?.classList.add("hit"));
    }
    codeState.textContent = step < 0 ? "Prototype" : step === 3 && p > 0.9 ? "Production" : `Fix ${step + 1} of 4`;
  }
  slider.addEventListener("input", () => { dragging = true; setSplit(+slider.value); });
  slider.addEventListener("change", () => { dragging = false; });

  /* ================= Work tabs + count-up ================= */
  const tabs = $$('[role="tab"]');
  function countUp(panel) {
    $$("[data-count]", panel).forEach((dd) => {
      const to = +dd.dataset.count, pre = dd.dataset.prefix || "", suf = dd.dataset.suffix || "";
      if (reduce) { dd.textContent = pre + to + suf; return; }
      const t0 = performance.now(), dur = 1100;
      const tick = (now) => {
        const k = clamp((now - t0) / dur);
        dd.textContent = pre + Math.round(to * (1 - Math.pow(1 - k, 3))) + suf;
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  function select(tab) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
    });
    countUp($("#" + tab.getAttribute("aria-controls")));
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!k) return;
      e.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; n.focus(); select(n);
    });
  });
  const stats = $(".stats");
  if (stats) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { countUp(stats); o.disconnect(); } }, { threshold: 0.6 }).observe(stats);

  /* ================= Scroll loop ================= */
  let ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { navState(); storyState(); ticking = false; });
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();

  /* ================= Contact ================= */
  // Submissions go to FormSubmit's AJAX endpoint, which emails them to our inbox.
  // The very first submission triggers a one-time activation email to this address.
  // FormSubmit alias for reachout@decurix.computer (keeps the raw address out of the endpoint)
  const TO = "reachout@decurix.computer";
  const ENDPOINT = "https://formsubmit.co/ajax/408229a4701cfcce927f67a295eee429";
  const form = $("#form"), err = $("#formError"), btn = $("#submitBtn"), done = $("#formDone");
  const fail = (why) => {
    err.innerHTML = `${why} Email us directly at <a href="mailto:${TO}">${TO}</a> and we'll pick it up from there.`;
  };
  form.addEventListener("submit", async (e) => {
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
    const d = Object.fromEntries(new FormData(form));
    if (d._honey) return; // a bot filled the hidden field
    err.textContent = "";
    btn.disabled = true; btn.querySelector("span").textContent = "Sending…";
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: d.name.trim(),
          email: d.email.trim(),
          product: d.url.trim() || "(not given)",
          message: d.msg.trim(),
          _subject: `New call request from ${d.name.trim()}${d.url.trim() ? " (" + d.url.trim() + ")" : ""}`,
          _template: "table",
          _captcha: "false",
          _honey: "",
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || String(out.success) !== "true") throw new Error(out.message || res.statusText);
      form.hidden = true; done.hidden = false;
      $("#formDoneText").textContent = `Thanks, ${d.name.trim().split(/\s+/)[0]}. We'll reply to ${d.email.trim()} within one working day.`;
      done.focus();
      form.reset();
    } catch (ex) {
      fail("That didn't go through.");
    } finally {
      btn.disabled = false; btn.querySelector("span").textContent = "Request a call";
    }
  });
  $("#sendAnother").addEventListener("click", () => { done.hidden = true; form.hidden = false; form.querySelector("input").focus(); });
  const copy = $("#copyMail");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(copy.dataset.mail); copy.textContent = "Copied"; }
    catch (e) { copy.textContent = "Select the address to copy it"; }
    setTimeout(() => (copy.textContent = "Copy address"), 1800);
  });
  $("#year").textContent = new Date().getFullYear();
})();
