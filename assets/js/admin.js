(() => {
  const $ = selector => document.querySelector(selector);
  const config = window.WEDDING_CONFIG || {};
  const apiUrl = path => `${(config.apiBaseUrl || "").replace(/\/$/, "")}${path}`;
  const loginPanel = $("#loginPanel"), dashboard = $("#dashboard"), panel = $("#panelContent");
  let activeTab = "rsvps";
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const money = cents => (Number(cents) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  async function request(url, options = {}) {
    const response = await fetch(apiUrl(url), { credentials: "include", ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    if (response.status === 401) { showLogin(); throw new Error("Sua sessão terminou. Entre novamente."); }
    const body = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(body?.error || "Não foi possível carregar os dados.");
    return body;
  }
  function showLogin() { dashboard.hidden = true; loginPanel.hidden = false; }
  function showDashboard() { loginPanel.hidden = true; dashboard.hidden = false; }
  $("#loginForm").addEventListener("submit", async event => {
    event.preventDefault(); const feedback = $("#loginFeedback"), button = event.currentTarget.querySelector("button"); button.disabled = true;
    try { await request("/api/admin/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); showDashboard(); await loadTab(activeTab); }
    catch (error) { feedback.textContent = error.message; }
    finally { button.disabled = false; }
  });
  $("#logoutButton").addEventListener("click", async () => { await request("/api/admin/logout", { method: "POST" }).catch(() => {}); showLogin(); });
  async function loadMetrics() {
    const stats = await request("/api/admin/overview");
    $("#metrics").innerHTML = Object.entries({ "Convidados": stats.guests, "Respostas": stats.rsvps, "Presentes": stats.attending, "Mensagens a moderar": stats.pendingMessages, "Pedidos": stats.orders, "Pagos": stats.paidOrders }).map(([label, value]) => `<div class="admin-metric"><strong>${value}</strong><span>${label}</span></div>`).join("");
  }
  const table = (headers, rows) => rows.length ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>${headers.map(header => `<th>${header}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : `<p class="admin-empty">Nenhum registro encontrado.</p>`;
  async function loadTab(name) {
    activeTab = name; $(".admin-tabs .active")?.classList.remove("active"); $(`[data-panel="${name}"]`)?.classList.add("active");
    $("#adminFeedback").textContent = ""; panel.innerHTML = "<p>Carregando…</p>";
    try {
      await loadMetrics();
      if (name === "rsvps") {
        const data = await request("/api/admin/rsvps"); panel.innerHTML = table(["Nome", "Contato", "Presença", "Adultos", "Crianças", "Observações"], data.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.phone)}</td><td>${row.attending ? "Sim" : "Não"}</td><td>${row.adults + row.companions}</td><td>${row.children}</td><td>${escapeHtml(row.notes)}</td></tr>`));
      } else if (name === "guests") {
        const data = await request("/api/admin/guests"); panel.innerHTML = `<h2>Convidados</h2><form id="guestForm" class="admin-inline"><input name="fullName" required placeholder="Nome completo"><input name="phone" required placeholder="Telefone"><input name="groupName" placeholder="Grupo ou família"><button type="submit">Adicionar</button></form>${table(["Nome", "Telefone", "Grupo", "Ação"], data.map(row => `<tr><td>${escapeHtml(row.fullName)}</td><td>${escapeHtml(row.phone)}</td><td>${escapeHtml(row.groupName)}</td><td><button data-edit-guest="${escapeHtml(row.id)}" data-name="${escapeHtml(row.fullName)}" data-phone="${escapeHtml(row.phone)}" data-group="${escapeHtml(row.groupName)}">Editar</button></td></tr>`))}`;
        $("#guestForm").addEventListener("submit", async event => { event.preventDefault(); try { await request("/api/admin/guests", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) }); await loadTab(name); } catch (error) { $("#adminFeedback").textContent = error.message; } });
        panel.querySelectorAll("[data-edit-guest]").forEach(button => button.addEventListener("click", async () => {
          const fullName = prompt("Nome completo", button.dataset.name); if (fullName === null) return;
          const phone = prompt("Telefone", button.dataset.phone); if (phone === null) return;
          const groupName = prompt("Grupo ou família", button.dataset.group) ?? button.dataset.group;
          try { await request(`/api/admin/guests/${button.dataset.editGuest}`, { method: "PATCH", body: JSON.stringify({ fullName, phone, groupName: groupName || null }) }); await loadTab(name); }
          catch (error) { $("#adminFeedback").textContent = error.message; }
        }));
      } else if (name === "messages") {
        const data = await request("/api/admin/messages?all=true"); panel.innerHTML = table(["Nome", "Mensagem", "Estado", "Ação"], data.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.body)}</td><td>${row.approved ? "Publicada" : "Pendente"}</td><td><button data-message="${escapeHtml(row.id)}" data-approved="${!row.approved}">${row.approved ? "Ocultar" : "Aprovar"}</button></td></tr>`));
        panel.querySelectorAll("[data-message]").forEach(button => button.addEventListener("click", async () => { try { await request(`/api/admin/messages/${button.dataset.message}`, { method: "PATCH", body: JSON.stringify({ approved: button.dataset.approved === "true" }) }); await loadTab(name); } catch (error) { $("#adminFeedback").textContent = error.message; } }));
      } else if (name === "orders") {
        const data = await request("/api/admin/orders"); panel.innerHTML = table(["Pedido", "Nome", "Itens", "Total", "Estado", "Criado"], data.map(row => `<tr><td>${escapeHtml(row.publicId)}</td><td>${escapeHtml(row.giverName)}</td><td>${row.items.map(item => `${escapeHtml(item.name)} × ${item.quantity}`).join("<br>")}</td><td>${money(row.totalAmount)}</td><td>${escapeHtml(row.status)}</td><td>${new Date(row.createdAt).toLocaleString("pt-BR")}</td></tr>`));
      } else if (name === "payments") {
        const data = await request("/api/admin/payments"); panel.innerHTML = table(["Pedido", "Referência Pix", "Pagador", "Provedor", "Valor", "Estado"], data.map(row => `<tr><td>${escapeHtml(row.order.publicId)}</td><td>${escapeHtml(row.reference || "—")}</td><td>${escapeHtml(row.order.giverName)}</td><td>${escapeHtml(row.provider)}</td><td>${money(row.amount)}</td><td>${escapeHtml(row.status)}</td></tr>`));
      } else {
        const data = await request("/api/admin/gifts"); panel.innerHTML = table(["ID", "Presente", "Valor", "Disponível", "Salvar"], data.map(row => `<tr><td>${escapeHtml(row.id)}</td><td><input data-name="${escapeHtml(row.id)}" value="${escapeHtml(row.name)}"></td><td><input data-amount="${escapeHtml(row.id)}" type="number" min="1" step="0.01" value="${(row.amount / 100).toFixed(2)}"></td><td><input data-active="${escapeHtml(row.id)}" type="checkbox" ${row.active ? "checked" : ""}></td><td><button data-save-gift="${escapeHtml(row.id)}">Salvar</button></td></tr>`));
        panel.querySelectorAll("[data-save-gift]").forEach(button => button.addEventListener("click", async () => { const id = button.dataset.saveGift; try { await request(`/api/admin/gifts/${id}`, { method: "PATCH", body: JSON.stringify({ name: panel.querySelector(`[data-name="${id}"]`).value, amount: Math.round(Number(panel.querySelector(`[data-amount="${id}"]`).value) * 100), active: panel.querySelector(`[data-active="${id}"]`).checked }) }); $("#adminFeedback").textContent = "Presente atualizado."; await loadTab(name); } catch (error) { $("#adminFeedback").textContent = error.message; } }));
      }
    } catch (error) { panel.innerHTML = `<p class="admin-empty">${escapeHtml(error.message)}</p>`; }
  }
  document.querySelectorAll("[data-panel]").forEach(button => button.addEventListener("click", () => loadTab(button.dataset.panel)));
  request("/api/admin/me").then(() => { showDashboard(); return loadTab(activeTab); }).catch(() => showLogin());
})();
