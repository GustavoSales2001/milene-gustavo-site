(() => {
  const cfg = window.WEDDING_CONFIG || {};
  const apiUrl = path => `${(cfg.apiBaseUrl || "").replace(/\/$/, "")}${path}`;
  const $ = (selector, root = document) => root.querySelector(selector);
  const money = value => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  window.addEventListener("load", () => setTimeout(() => $("#preloader")?.classList.add("done"), 450));

  const menu = $("#nav"), toggle = $("#menuToggle");
  const topbar = $(".topbar");
  const updateTopbar = () => topbar?.classList.toggle("scrolled", window.scrollY > 36);
  updateTopbar();
  window.addEventListener("scroll", updateTopbar, { passive: true });
  const backdropImages = [...document.querySelectorAll(".site-backdrop img")];
  const backdropSections = [...document.querySelectorAll("[data-backdrop]")];
  if ("IntersectionObserver" in window && backdropImages.length > 1) {
    const visibleSections = new Map();
    const backdropObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => entry.isIntersecting
        ? visibleSections.set(entry.target, entry.intersectionRatio)
        : visibleSections.delete(entry.target));
      const currentSection = [...visibleSections].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (!currentSection) return;
      const path = currentSection.dataset.backdrop;
      if (backdropImages.some(image => image.classList.contains("is-visible") && new URL(image.src, location.href).pathname.endsWith(path))) return;
      const nextImage = backdropImages.find(image => !image.classList.contains("is-visible"));
      if (!nextImage) return;
      nextImage.onload = () => {
        nextImage.classList.add("is-visible");
        backdropImages.filter(image => image !== nextImage).forEach(image => image.classList.remove("is-visible"));
      };
      nextImage.src = path;
    }, { threshold: [0, .1, .25, .4, .6], rootMargin: "-10% 0px -10% 0px" });
    backdropSections.forEach(section => backdropObserver.observe(section));
  }
  toggle?.addEventListener("click", () => {
    const open = menu.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  });
  menu?.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
    menu.classList.remove("open"); toggle?.setAttribute("aria-expanded", "false");
  }));

  const target = new Date(cfg.weddingDate || "2027-11-19T15:00:00-03:00").getTime();
  function tick() {
    let diff = Math.max(0, target - Date.now());
    const days = Math.floor(diff / 86400000); diff %= 86400000;
    const hours = Math.floor(diff / 3600000); diff %= 3600000;
    const mins = Math.floor(diff / 60000); const secs = Math.floor((diff % 60000) / 1000);
    [["#days", days, 3], ["#hours", hours, 2], ["#minutes", mins, 2], ["#seconds", secs, 2]].forEach(([id, n, pad]) => { const el = $(id); if (el) el.textContent = String(n).padStart(pad, "0"); });
  }
  tick(); setInterval(tick, 1000);

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add("visible"); observer.unobserve(entry.target); }
    }), { threshold: .12 });
    document.querySelectorAll(".reveal").forEach(el => observer.observe(el));
  } else document.querySelectorAll(".reveal").forEach(el => el.classList.add("visible"));

  const lightbox = $("#photoLightbox"), lightboxImage = $("#lightboxImage");
  const galleryPhotos = [...document.querySelectorAll(".gallery-photo[data-full]")];
  let activePhoto = 0;
  function showPhoto(index) {
    activePhoto = (index + galleryPhotos.length) % galleryPhotos.length;
    const button = galleryPhotos[activePhoto], img = $("img", button);
    lightboxImage.src = button.dataset.full; lightboxImage.alt = img.alt;
    $("#lightboxCaption").textContent = `${img.alt} · ${activePhoto + 1} de ${galleryPhotos.length}`;
  }
  galleryPhotos.forEach((button, index) => button.addEventListener("click", () => {
    showPhoto(index); lightbox.showModal(); $("#photoLightbox .lightbox-close")?.focus();
  }));
  $("#lightboxPrev")?.addEventListener("click", () => showPhoto(activePhoto - 1));
  $("#lightboxNext")?.addEventListener("click", () => showPhoto(activePhoto + 1));
  lightbox?.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") showPhoto(activePhoto - 1);
    if (event.key === "ArrowRight") showPhoto(activePhoto + 1);
  });
  $(".lightbox-close")?.addEventListener("click", () => lightbox.close());
  lightbox?.addEventListener("click", event => { if (event.target === lightbox) lightbox.close(); });

  const mapButton = $("#showMap"), mapFrame = $("#mapPreview iframe"), mapPreview = $("#mapPreview");
  mapButton?.addEventListener("click", () => {
    const opening = mapPreview.hidden;
    mapPreview.hidden = !opening;
    mapButton.setAttribute("aria-expanded", String(opening));
    mapButton.innerHTML = opening ? "Ocultar mapa <span>⌃</span>" : "Visualizar mapa <span>⌄</span>";
    if (opening) {
      mapPreview.classList.add("open");
      if (!mapFrame.src) {
        const address = "Buffet Kasa de Campo, Alameda dos Palmeiras, Residencial Iporã, Mairiporã - SP";
        mapFrame.src = `https://maps.google.com/maps?q=${encodeURIComponent(address)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
      }
    } else mapPreview.classList.remove("open");
  });

  const pixEl = $("#pixKey"), copyPix = $("#copyPix"), pixFeedback = $("#pixFeedback");
  if (cfg.pixKey && pixEl && copyPix) {
    pixEl.textContent = cfg.pixKey;
    pixFeedback.textContent = cfg.pixReceiver ? `Recebedor: ${cfg.pixReceiver}` : "Confira o recebedor no seu aplicativo bancário.";
    copyPix.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(cfg.pixKey); pixFeedback.textContent = "Chave Pix copiada. Confira o recebedor antes de pagar."; }
      catch { pixFeedback.textContent = "Não foi possível copiar automaticamente. Selecione a chave acima."; }
    });
  } else copyPix?.addEventListener("click", () => { pixFeedback.textContent = "A chave Pix ainda não foi cadastrada pelos noivos."; });

  const giftButtons = [...document.querySelectorAll(".gift-button")];
  const catalog = new Map(giftButtons.map(button => [button.dataset.giftId, {
    id: button.dataset.giftId, name: button.dataset.name, value: Number(button.dataset.value),
    icon: button.closest(".gift-card").querySelector(".gift-product-photo")
  }]));
  const giftDetails = {
    "sofa-3-lugares": ["Um sofá de três lugares para compor a sala e criar um cantinho confortável para conversas, descanso e bons momentos em casa.", "Sala de estar · Conforto e convivência"],
    "mesa-jantar": ["Um conjunto para reunir todos à mesa nas refeições do dia a dia e nos encontros com família e amigos.", "Sala de jantar · Refeições compartilhadas"],
    microondas: ["Um aliado para aquecer e preparar refeições com praticidade na rotina da cozinha.", "Cozinha · Praticidade no dia a dia"],
    "tv-40": ["Uma tela para curtir filmes, séries e programas juntos, na sala ou em outro cantinho da casa.", "Sala de estar · Momentos de lazer"],
    "fogao-5-bocas": ["Um fogão de cinco bocas para preparar receitas, do almoço cotidiano às ocasiões especiais.", "Cozinha · Novas receitas para compartilhar"],
    "rack-suspenso": ["Um rack suspenso para organizar a área da televisão e deixar a sala mais funcional.", "Sala de estar · Organização e aconchego"],
    "balcao-pia": ["Um balcão para compor a área da pia e ajudar a manter utensílios e itens da cozinha organizados.", "Cozinha · Um espaço mais organizado"],
    "armario-6-portas": ["Um armário de seis portas para guardar roupas e ajudar a manter o quarto em ordem.", "Quarto · Mais espaço para organizar"]
  };
  const giftDetailDialog = $("#giftDetailDialog");
  let selectedGiftButton = null;
  document.querySelectorAll("[data-gift-detail]").forEach(trigger => trigger.addEventListener("click", () => {
    const giftId = trigger.dataset.giftDetail;
    selectedGiftButton = giftButtons.find(button => button.dataset.giftId === giftId);
    const card = trigger.closest(".gift-card"), photo = card?.querySelector(".gift-product-photo");
    const details = giftDetails[giftId];
    if (!selectedGiftButton || !photo || !details || !giftDetailDialog) return;
    $("#giftDetailImage").src = photo.src;
    $("#giftDetailImage").alt = photo.alt;
    $("#giftDetailCategory").textContent = card.querySelector(".gift-category").textContent;
    $("#giftDetailTitle").textContent = selectedGiftButton.dataset.name;
    $("#giftDetailDescription").textContent = details[0];
    $("#giftDetailNote").textContent = details[1];
    $("#giftDetailPrice").textContent = card.querySelector(".gift-price strong").textContent;
    giftDetailDialog.showModal();
  }));
  $("#closeGiftDetail")?.addEventListener("click", () => giftDetailDialog.close());
  $("#giftDetailPresent")?.addEventListener("click", () => {
    if (selectedGiftButton) selectedGiftButton.click();
    giftDetailDialog.close();
  });
  giftDetailDialog?.addEventListener("click", event => {
    if (event.target === giftDetailDialog) giftDetailDialog.close();
  });
  const cart = [];
  fetch(apiUrl("/api/gifts")).then(response => response.ok ? response.json() : Promise.reject()).then(gifts => {
    gifts.forEach(gift => {
      const button = giftButtons.find(candidate => candidate.dataset.giftId === gift.id);
      if (!button) return;
      button.dataset.value = String(gift.amount);
      const price = button.closest(".gift-card")?.querySelector(".gift-price strong");
      if (price) price.textContent = money(gift.amount);
      const item = catalog.get(gift.id);
      if (item) {
        item.value = gift.amount;
        cart.filter(entry => entry.id === gift.id).forEach(entry => { entry.value = gift.amount; entry.name = gift.name; });
      }
    });
    renderCart();
  }).catch(() => { /* A vitrine estática continua disponível se a API estiver fora. */ });
  const cartDialog = $("#cartDialog");
  const openCart = () => { if (!cartDialog.open) cartDialog.showModal(); };
  $("#openCart")?.addEventListener("click", openCart);
  $("#closeCart")?.addEventListener("click", () => cartDialog.close());
  $("#continueShopping")?.addEventListener("click", () => cartDialog.close());
  cartDialog?.addEventListener("click", event => { if (event.target === cartDialog) cartDialog.close(); });
  const cartItems = $("#cartItems"), cartTotal = $("#cartTotal"), cartCount = $("#cartCount"), cartBadge = $("#cartBadge");
  const CART_STORAGE_KEY = "mg-wedding-cart-v1";
  function saveCart() {
    try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart.map(({ id, quantity, value }) => ({ id, quantity, value })))); }
    catch { /* O carrinho continua funcionando enquanto esta página estiver aberta. */ }
  }
  function restoreCart() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]"); } catch { saved = []; }
    if (!Array.isArray(saved)) return;
    saved.slice(0, 30).forEach(entry => {
      if (!entry || !Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 99) return;
      if (entry.id === "contribuicao-livre") {
        const value = Number(entry.value);
        if (Number.isFinite(value) && value >= 1 && value <= 100000) cart.push({ id: entry.id, name: "Contribuição livre", value, quantity: entry.quantity, icon: null });
        return;
      }
      const product = catalog.get(entry.id);
      if (product) cart.push({ ...product, quantity: entry.quantity });
    });
  }
  function formatItemSubtotal(item) { return money(item.value * item.quantity); }
  function renderCart() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    const total = cart.reduce((sum, item) => sum + item.value * item.quantity, 0);
    cartCount.textContent = `${count} ${count === 1 ? "item" : "itens"}`;
    cartTotal.textContent = money(total);
    cartBadge.textContent = String(count);
    $(".cart-shortcut").setAttribute("aria-label", `Abrir carrinho; ${count} ${count === 1 ? "item" : "itens"}`);
    cartItems.replaceChildren();
    if (!cart.length) {
      const empty = document.createElement("p"); empty.className = "cart-empty"; empty.textContent = "Seu carrinho está vazio. Escolha uma contribuição simbólica para começar.";
      cartItems.append(empty);
      $("#clearCart").disabled = true;
      saveCart(); return;
    }
    $("#clearCart").disabled = false;
    cart.forEach((item, index) => {
      const row = document.createElement("article"); row.className = "cart-item";
      const picture = document.createElement("div"); picture.className = "cart-item-picture";
      if (item.icon) picture.append(item.icon.cloneNode(true));
      else { picture.classList.add("free-gift-icon"); picture.textContent = "✧"; }
      const details = document.createElement("div"); details.className = "cart-item-details";
      const name = document.createElement("strong"); name.textContent = item.name;
      const unit = document.createElement("small"); unit.textContent = `${money(item.value)} por contribuição`;
      const sub = document.createElement("small"); sub.className = "cart-item-subtotal"; sub.textContent = `Subtotal: ${formatItemSubtotal(item)}`;
      details.append(name, unit, sub);
      const controls = document.createElement("div"); controls.className = "cart-controls";
      const minus = document.createElement("button"); minus.type = "button"; minus.dataset.cartAction = "minus"; minus.dataset.index = String(index); minus.setAttribute("aria-label", `Diminuir quantidade de ${item.name}`); minus.textContent = "−";
      const quantity = document.createElement("span"); quantity.textContent = String(item.quantity); quantity.setAttribute("aria-label", `Quantidade ${item.quantity}`);
      const plus = document.createElement("button"); plus.type = "button"; plus.dataset.cartAction = "plus"; plus.dataset.index = String(index); plus.setAttribute("aria-label", `Aumentar quantidade de ${item.name}`); plus.textContent = "+";
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "remove-item"; remove.dataset.cartAction = "remove"; remove.dataset.index = String(index); remove.textContent = "Remover";
      controls.append(minus, quantity, plus, remove); row.append(picture, details, controls); cartItems.append(row);
    });
    saveCart();
  }
  function announce(message) {
    const toast = $("#cartToast"); toast.textContent = message; toast.classList.add("visible");
    clearTimeout(announce.timer); announce.timer = setTimeout(() => toast.classList.remove("visible"), 2600);
    $("#giftFeedback").textContent = message;
  }
  function addItem(item) {
    const existing = cart.find(current => current.id === item.id && current.value === item.value);
    if (existing) existing.quantity = Math.min(99, existing.quantity + 1);
    else cart.push({ ...item, quantity: 1 });
    renderCart(); announce(`${item.name} adicionado ao carrinho.`);
  }
  restoreCart(); renderCart();
  giftButtons.forEach(button => button.addEventListener("click", () => {
    const item = catalog.get(button.dataset.giftId); if (!item) return;
    addItem(item);
    button.classList.add("added"); setTimeout(() => button.classList.remove("added"), 550);
  }));
  cartItems.addEventListener("click", event => {
    const button = event.target.closest("button[data-cart-action]"); if (!button) return;
    const index = Number(button.dataset.index), item = cart[index]; if (!item) return;
    if (button.dataset.cartAction === "plus") item.quantity = Math.min(99, item.quantity + 1);
    if (button.dataset.cartAction === "minus") item.quantity -= 1;
    if (button.dataset.cartAction === "remove" || item.quantity < 1) cart.splice(index, 1);
    renderCart();
  });
  $("#clearCart")?.addEventListener("click", () => {
    if (!cart.length || !window.confirm("Deseja remover todos os itens do carrinho?")) return;
    cart.splice(0, cart.length); renderCart(); announce("Carrinho limpo.");
  });
  $("#addFreeGift")?.addEventListener("click", () => {
    const input = $("#freeAmount"), amount = Number(input.value);
    if (!input.value.trim() || !Number.isFinite(amount) || amount < 1 || amount > 100000) { input.setCustomValidity("Informe um valor entre R$ 1,00 e R$ 100.000,00."); input.reportValidity(); return; }
    input.setCustomValidity(""); addItem({ id: "contribuicao-livre", name: "Contribuição livre", value: Math.round(amount * 100) / 100, icon: null }); input.value = "";
  });
  let orderRecorded = false;
  $("#giftCheckout")?.addEventListener("click", () => {
    if (!cart.length) { announce("Adicione um presente ao carrinho para continuar."); return; }
    const giver = $("#giverName");
    if (!giver.value.trim()) { giver.setCustomValidity("Informe seu nome para revisar a contribuição."); giver.reportValidity(); return; }
    giver.setCustomValidity("");
    const summary = $("#checkoutSummary"); summary.replaceChildren();
    cart.forEach(item => {
      const row = document.createElement("div"); row.className = "checkout-line";
      const title = document.createElement("span"); title.textContent = `${item.name} × ${item.quantity}`;
      const value = document.createElement("strong"); value.textContent = formatItemSubtotal(item);
      row.append(title, value); summary.append(row);
    });
    const totalLine = document.createElement("div"); totalLine.className = "checkout-line checkout-grand-total";
    const totalLabel = document.createElement("strong"); totalLabel.textContent = "Total";
    const totalValue = document.createElement("strong"); totalValue.textContent = cartTotal.textContent;
    totalLine.append(totalLabel, totalValue); summary.append(totalLine);
    const note = $("#giftNote").value.trim();
    $("#checkoutIdentity").textContent = note ? `${giver.value.trim()} · “${note}”` : giver.value.trim();
    $("#checkoutOrderFeedback").textContent = "";
    $("#pixPayment").hidden = true;
    $("#pixQrImage").removeAttribute("src");
    $("#pixCopyPaste").value = "";
    $("#createOrder").disabled = false;
    $("#createOrder").textContent = "Gerar QR Code Pix";
    orderRecorded = false;
    $("#checkoutDialog").showModal();
  });
  $("#createOrder")?.addEventListener("click", async event => {
    const button = event.currentTarget, feedback = $("#checkoutOrderFeedback");
    if (orderRecorded) return;
    button.disabled = true; feedback.textContent = "Registrando pedido…";
    try {
      const response = await fetch(apiUrl("/api/orders"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ giverName: $("#giverName").value.trim(), note: $("#giftNote").value.trim(), items: cart.map(item => ({ id: item.id, quantity: item.quantity, amount: Math.round(item.value * 100) })) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível registrar o pedido.");
      orderRecorded = true;
      if (result.paymentAvailable && result.payment?.qrCodeDataUrl && result.payment?.pixCopyPaste) {
        $("#pixQrImage").src = result.payment.qrCodeDataUrl;
        $("#pixCopyPaste").value = result.payment.pixCopyPaste;
        $("#pixPayment").hidden = false;
        feedback.textContent = `Pedido ${result.orderId} registrado. Total ${money(result.total)}. Aguarde a confirmação manual do Pix.`;
      } else {
        feedback.textContent = `Pedido ${result.orderId} registrado. Total ${money(result.total)}. QR Pix ainda não está habilitado no servidor.`;
      }
      button.textContent = "Pedido registrado";
    } catch (error) { feedback.textContent = `${error.message} Confira a conexão e tente novamente.`; }
    finally { button.disabled = orderRecorded; }
  });
  $("#copyPixCode")?.addEventListener("click", async () => {
    const code = $("#pixCopyPaste").value;
    if (!code) return;
    try { await navigator.clipboard.writeText(code); $("#checkoutOrderFeedback").textContent = "Pix copia e cola copiado."; }
    catch { $("#pixCopyPaste").select(); document.execCommand("copy"); $("#checkoutOrderFeedback").textContent = "Pix copia e cola selecionado para copiar."; }
  });
  $("#closeCheckout")?.addEventListener("click", () => $("#checkoutDialog").close());
  $(".checkout-close")?.addEventListener("click", () => $("#checkoutDialog").close());
  $("#checkoutDialog")?.addEventListener("click", event => { if (event.target === event.currentTarget) event.currentTarget.close(); });

  $("#rsvpForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget, feedback = $("#rsvpFeedback"), submit = form.querySelector('[type="submit"]');
    const endpoint = cfg.rsvpEndpoint || apiUrl("/api/rsvps");
    const data = Object.fromEntries(new FormData(form).entries());
    submit.disabled = true; feedback.textContent = "Enviando sua confirmação…";
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error("Falha no envio");
      const result = await response.json();
      if (result.saved !== true) throw new Error("O servidor não confirmou o armazenamento");
      feedback.textContent = "Sua resposta foi registrada. Muito obrigado!"; form.reset();
    } catch { feedback.textContent = "Não foi possível confirmar o armazenamento da resposta. Tente novamente mais tarde."; }
    finally { submit.disabled = false; }
  });
})();
/* Navegação transparente sobre o hero e sólida ao rolar. */
(() => { const on = () => document.body.classList.toggle("scrolled", window.scrollY > 60); on(); window.addEventListener("scroll", on, { passive: true }); })();

/* Faz a troca suave entre os fundos de Como Chegar e Presentes ao rolar. */
(() => {
  const sections = [...document.querySelectorAll("main>section.location-section, main>section.gifts")];
  if (!("IntersectionObserver" in window) || !sections.length) {
    sections.forEach(section => section.classList.add("background-active"));
    return;
  }
  const visible = new Map();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => entry.isIntersecting
      ? visible.set(entry.target, entry.intersectionRatio)
      : visible.delete(entry.target));
    const active = [...visible].sort((a, b) => b[1] - a[1])[0]?.[0];
    sections.forEach(section => section.classList.toggle("background-active", section === active));
  }, { threshold: [0, .1, .25, .4, .6], rootMargin: "-10% 0px -10% 0px" });
  sections.forEach(section => observer.observe(section));
})();
