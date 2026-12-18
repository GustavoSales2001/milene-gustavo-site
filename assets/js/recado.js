/* Seção "Deixe um recado": tons de mensagem, digitação animada, validação e envio. */
(() => {
  'use strict';

  const siteConfig = window.WEDDING_CONFIG || {};
  const apiBaseUrl = (siteConfig.apiBaseUrl || '').replace(/\/$/, '');
  const CONFIG = {
    noivos: 'Milene e Gustavo',
    maxCaracteres: 400,
    velocidadeDigitacao: 16, // ms por caractere
    endpoint: `${apiBaseUrl}/api/messages`,
  };

  // Cada mensagem junta uma abertura, um corpo e um fecho (sorteados). {noivos} vira o nome do casal.
  const MENSAGENS = {
    romantica: {
      a: ['{noivos}, é lindo ver o amor de vocês virar casa, família e promessa.', 'Querido casal, o amor de vocês faz a gente acreditar que finais felizes são só começos.'],
      b: ['Que cada dia ao lado um do outro seja leve, cheio de risos e de cumplicidade.', 'Que o amor de vocês seja abrigo nos dias difíceis e festa nos dias bons.'],
      c: ['Que a vida a dois seja ainda mais bonita do que sonharam. Com todo o meu carinho.', 'Estou muito feliz de fazer parte desse dia. Amo vocês!'],
    },
    divertida: {
      a: ['Quem diria, {noivos}: da primeira troca de mensagens direto para o altar!', 'Atenção, {noivos}: a partir de hoje, a coberta é compartilhada (boa sorte!).'],
      b: ['Que nunca falte pizza na sexta, série no sofá e paciência para escolher o que assistir.', 'Que o Wi-Fi seja forte, a briga pelo ar-condicionado seja curta e o amor seja eterno.'],
      c: ['Já estou treinando o pé de valsa para a pista. Parabéns!', 'Que a vida a dois tenha mais risadas do que boletos. Um beijo!'],
    },
    emocionante: {
      a: ['{noivos}, escrevo com o coração cheio: acompanhar a história de vocês é um presente.', 'Hoje meu coração transborda de alegria por vocês, {noivos}.'],
      b: ['Vocês provaram que o amor é escolha diária, paciência e uma mão segurando a outra na hora certa.', 'Que as lembranças de hoje aqueçam o coração de vocês nos anos que vêm pela frente.'],
      c: ['Sejam muito, muito felizes. Vocês merecem tudo de bom.', 'Gratidão por me deixarem viver esse dia com vocês. Contem sempre comigo.'],
    },
    poetica: {
      a: ['Há amores que chegam como a primavera: devagar, e depois cobrem tudo de flores.', '{noivos}, dois caminhos que se encontram viram uma estrada só.'],
      b: ['Que haja lua cheia nas noites longas, sol nas manhãs lentas e abrigo em cada tempestade.', 'Que a casa de vocês tenha janelas largas, mesa posta e silêncio bom.'],
      c: ['Que a vida escreva para vocês um poema longo. Com carinho.', 'Brindo ao que já foram e ao que ainda vão ser juntos.'],
    },
    formal: {
      a: ['Prezados {noivos}, recebam meus sinceros cumprimentos pelo casamento.', 'Caros {noivos}, é com grande satisfação que celebro a união de vocês.'],
      b: ['Desejo que a vida em comum seja marcada por respeito, parceria e muita saúde.', 'Que a união de vocês seja fonte de realizações, harmonia e felicidades duradouras.'],
      c: ['Com estima e votos de muitas felicidades.', 'Recebam meu abraço e meus melhores votos.'],
    },
  };

  const root = document.getElementById('recado');
  if (!root) return;

  const $ = (s) => root.querySelector(s);
  const card = $('#rc-card'), form = $('#rc-form'), track = $('#rc-tones'), pill = $('.rc-tones__pill');
  const paper = $('#rc-paper'), ta = $('#rc-mensagem'), gerar = $('#rc-gerar'), copiar = $('#rc-copiar');
  const count = $('#rc-count'), countText = $('#rc-count-text'), ring = $('.rc-ring__fg');
  const nome = $('#rc-nome'), campoNome = $('#rc-field'), enviar = $('#rc-enviar'), erro = $('#rc-erro');
  const sucesso = $('#rc-sucesso'), sucessoNome = $('#rc-sucesso-nome'), novo = $('#rc-novo');

  const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
  const ultima = {};
  let digitando = null, enviando = false;

  root.querySelectorAll('[data-noivos]').forEach((el) => (el.textContent = CONFIG.noivos));

  /* ---------- texto, contador e altura ---------- */
  function atualizar() {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
    const n = ta.value.length;
    countText.textContent = `${n}/${CONFIG.maxCaracteres}`;
    ring.style.strokeDashoffset = 100 - (n / CONFIG.maxCaracteres) * 100;
    count.classList.toggle('is-near', n >= CONFIG.maxCaracteres * 0.9);
  }

  /* ---------- seletor de tom (pílula deslizante) ---------- */
  function posicionarPilula(instantaneo) {
    const marcado = track.querySelector('input:checked');
    if (!marcado) return;
    const chip = marcado.closest('.rc-chip');
    if (instantaneo) pill.style.transition = 'none';
    pill.style.setProperty('--x', chip.offsetLeft + 'px');
    pill.style.setProperty('--y', chip.offsetTop + 'px');
    pill.style.setProperty('--w', chip.offsetWidth + 'px');
    pill.style.setProperty('--h', chip.offsetHeight + 'px');
    if (instantaneo) { void pill.offsetWidth; pill.style.transition = ''; }
    track.classList.add('is-ready');
  }

  /* ---------- gerar mensagem com efeito de digitação ---------- */
  function montarMensagem(tom) {
    const banco = MENSAGENS[tom] || MENSAGENS.romantica;
    let txt = '';
    for (let i = 0; i < 12; i++) {
      txt = [sortear(banco.a), sortear(banco.b), sortear(banco.c)].join(' ').replaceAll('{noivos}', CONFIG.noivos);
      if (txt.length <= CONFIG.maxCaracteres && txt !== ultima[tom]) break;
    }
    ultima[tom] = txt;
    return txt.slice(0, CONFIG.maxCaracteres);
  }

  function digitar(texto) {
    return new Promise((resolve) => {
      if (reduzir) { ta.value = texto; atualizar(); return resolve(); }
      const inicio = performance.now();
      let raf;
      paper.classList.add('is-typing');
      ta.readOnly = true;
      const fim = () => {
        cancelAnimationFrame(raf);
        ta.value = texto; ta.readOnly = false; digitando = null;
        paper.classList.remove('is-typing');
        atualizar(); resolve();
      };
      const passo = (agora) => {
        const n = Math.min(texto.length, Math.floor((agora - inicio) / CONFIG.velocidadeDigitacao));
        ta.value = texto.slice(0, n); atualizar();
        n >= texto.length ? fim() : (raf = requestAnimationFrame(passo));
      };
      digitando = fim; // clicar no texto pula a animação
      raf = requestAnimationFrame(passo);
    });
  }

  async function aoGerar() {
    const rotulo = gerar.querySelector('.rc-ghost__text');
    limparErro();
    gerar.disabled = true; gerar.classList.add('is-busy');
    rotulo.textContent = 'Pensando…';
    await esperar(reduzir ? 0 : 650);
    rotulo.textContent = 'Escrevendo…';
    await digitar(montarMensagem(form.elements.tom.value));
    gerar.disabled = false; gerar.classList.remove('is-busy');
    rotulo.textContent = 'Gerar outra';
  }

  /* ---------- copiar ---------- */
  async function aoCopiar() {
    const txt = ta.value.trim();
    if (!txt) return mostrarErro('Escreva ou gere uma mensagem antes de copiar.', paper);
    try { await navigator.clipboard.writeText(txt); }
    catch { ta.select(); document.execCommand('copy'); ta.setSelectionRange(txt.length, txt.length); }
    const rotulo = copiar.querySelector('span');
    copiar.classList.add('is-done'); rotulo.textContent = 'Copiado';
    setTimeout(() => { copiar.classList.remove('is-done'); rotulo.textContent = 'Copiar mensagem'; }, 2000);
  }

  /* ---------- erros ---------- */
  function mostrarErro(msg, alvo, campo) {
    erro.textContent = msg; erro.classList.add('is-visible');
    if (campo) campo.classList.add('is-invalid');
    if (alvo && !reduzir) {
      alvo.classList.remove('rc-shake'); void alvo.offsetWidth; alvo.classList.add('rc-shake');
      setTimeout(() => alvo.classList.remove('rc-shake'), 500);
    }
  }
  function limparErro() { erro.classList.remove('is-visible'); campoNome.classList.remove('is-invalid'); }

  /* ---------- envio ---------- */
  async function enviarRecado(dados) {
    if (CONFIG.endpoint) {
      const r = await fetch(CONFIG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: dados.nome, body: dados.mensagem }) });
      const result = await r.json();
      if (!r.ok || result.saved !== true) throw new Error(result.error || 'Não foi possível salvar o recado.');
    } else {
      await esperar(1100); // simulado: ligue ao seu backend em CONFIG.endpoint
    }
    document.dispatchEvent(new CustomEvent('recado:enviado', { detail: dados }));
  }

  function petalas() {
    if (reduzir || !card.animate) return;
    const c = card.getBoundingClientRect(), b = enviar.getBoundingClientRect();
    const x0 = b.left + b.width / 2 - c.left, y0 = b.top + b.height / 2 - c.top;
    const cores = ['#dcc399', '#f7f3ea', '#c9a878', '#e9d9bd'];
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('span');
      p.className = 'rc-petal'; p.style.background = cores[i % cores.length];
      card.appendChild(p);
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
      const d = 140 + Math.random() * 180, dx = Math.cos(ang) * d, dy = Math.sin(ang) * d;
      const queda = 140 + Math.random() * 120, giro = (Math.random() - 0.5) * 720;
      p.animate([
        { transform: `translate(${x0}px,${y0}px) rotate(0deg) scale(.4)`, opacity: 0 },
        { transform: `translate(${x0 + dx * 0.7}px,${y0 + dy * 0.7}px) rotate(${giro / 2}deg) scale(1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${x0 + dx}px,${y0 + dy + queda}px) rotate(${giro}deg) scale(.9)`, opacity: 0 },
      ], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
    }
  }

  async function aoEnviar(e) {
    e.preventDefault();
    if (enviando) return;
    if (digitando) digitando();
    const mensagem = ta.value.trim(), autor = nome.value.trim();
    if (mensagem.length < 5) { mostrarErro('Escreva uma mensagem para os noivos antes de enviar.', paper); return ta.focus(); }
    if (!autor) { mostrarErro('Diga seu nome para os noivos saberem de quem é o recado.', campoNome, campoNome); return nome.focus(); }

    enviando = true; limparErro(); enviar.classList.add('is-loading'); enviar.disabled = true;
    try {
      await enviarRecado({ nome: autor, mensagem, tom: form.elements.tom.value, enviadoEm: new Date().toISOString() });
      sucessoNome.textContent = autor;
      petalas();
      card.classList.add('is-sent');
      requestAnimationFrame(() => sucesso.focus({ preventScroll: true }));
    } catch (err) {
      console.error(err);
      mostrarErro('Não foi possível enviar agora. Tente de novo em instantes.');
    } finally {
      enviando = false; enviar.classList.remove('is-loading'); enviar.disabled = false;
    }
  }

  function recomecar() {
    card.classList.remove('is-sent');
    ta.value = ''; atualizar();
    gerar.querySelector('.rc-ghost__text').textContent = 'Gerar mensagem';
    setTimeout(() => ta.focus({ preventScroll: true }), 450);
  }

  /* ---------- eventos ---------- */
  form.addEventListener('submit', aoEnviar);
  gerar.addEventListener('click', aoGerar);
  copiar.addEventListener('click', aoCopiar);
  novo.addEventListener('click', recomecar);
  ta.addEventListener('input', () => { atualizar(); limparErro(); });
  ta.addEventListener('pointerdown', () => digitando && digitando());
  nome.addEventListener('input', limparErro);
  track.addEventListener('change', () => posicionarPilula(false));
  window.addEventListener('resize', atualizar);

  posicionarPilula(true);
  atualizar();
  if ('ResizeObserver' in window) new ResizeObserver(() => posicionarPilula(true)).observe(track);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { posicionarPilula(true); atualizar(); });

  /* ---------- entrada ao rolar ---------- */
  if ('IntersectionObserver' in window && !reduzir) {
    root.classList.add('rc-anim');
    const io = new IntersectionObserver((itens) => {
      if (itens.some((i) => i.isIntersecting)) { root.classList.add('is-in'); io.disconnect(); }
    }, { threshold: 0.08 });
    io.observe(root);
  }
})();
