/* Animações: carregar DEPOIS de main.js (<script src="assets/js/animacoes.js" defer>) */
(() => {
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // 1. títulos: palavra por palavra
  if (!rm) $$(".hero h1,.section-heading h2,.welcome h2,.story-note h3,.editorial-copy h2,.event-card h2,.reception h2,.message-card h2,.rsvp h2,.story-copy h2").forEach(el => {
    let i = 0, n, nodes = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while ((n = walk.nextNode())) nodes.push(n);
    nodes.forEach(node => {
      const f = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(t => {
        if (!t) return;
        if (/^\s+$/.test(t)) return f.append(" ");
        const w = document.createElement("span"), s = document.createElement("span");
        w.className = "w"; s.textContent = t; s.style.setProperty("--i", i++); w.append(s); f.append(w);
      });
      node.replaceWith(f);
    });
    el.classList.add("split");
  });
  // 2. fotos com máscara
  if (!rm) $$(".story-image,.welcome-photo,.editorial-photo,.reception-photo").forEach(el => el.classList.add("mask"));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .2 });
  $$(".split,.mask").forEach(el => io.observe(el));
  // 3. contagem: números que “viram”
  ["days", "hours", "minutes", "seconds"].forEach(id => { const el = document.getElementById(id); if (el && !rm) new MutationObserver(() => { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }).observe(el, { childList: true, characterData: true, subtree: true }); });
  // 4. scroll: barra, parallax e galeria de fundo
  const bar = document.createElement("div"); bar.className = "scroll-bar"; document.body.append(bar);
  const par = $$(".story-image img,.welcome-photo img,.reception-photo img"), track = $(".story-track"), imgs = $$(".story-img"), caps = $$(".story-captions li"), prog = $(".story-progress span"), cnt = $(".story-count b");
  let busy = false;
  const update = () => {
    busy = false; const vh = innerHeight;
    bar.style.setProperty("--sp", scrollY / Math.max(1, document.documentElement.scrollHeight - vh));
    if (!rm) par.forEach(img => { const r = img.parentElement.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return; img.style.transform = `translate3d(0,${((r.top + r.height / 2 - vh / 2) / vh) * -40}px,0) scale(1.14)`; });
    if (track) {
      const r = track.getBoundingClientRect(), p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh))), idx = Math.min(imgs.length - 1, Math.floor(p * imgs.length));
      imgs.forEach((im, i) => im.classList.toggle("on", i <= idx));
      caps.forEach((c, i) => c.classList.toggle("on", i === idx));
      prog.style.setProperty("--p", p); cnt.textContent = "0" + (idx + 1);
    }
  };
  addEventListener("scroll", () => { if (!busy) { busy = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener("resize", update); update();
})();
