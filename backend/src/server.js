import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { calculateOrder, giftCatalog } from "./catalog.js";
import { buildStaticPixPayload } from "./pix.js";

export const prisma = new PrismaClient();
const app = express();
const production = process.env.NODE_ENV === "production";
const allowedOrigins = (process.env.CORS_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
const sessionSecret = process.env.ADMIN_SESSION_SECRET;

app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
app.use((req, res, next) => {
  const startedAt = performance.now();
  req.requestId = crypto.randomUUID();
  res.setHeader("x-request-id", req.requestId);
  res.on("finish", () => console.log(JSON.stringify({
    level: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
    event: "http_request", requestId: req.requestId, method: req.method,
    path: req.path, status: res.statusCode, durationMs: Math.round(performance.now() - startedAt)
  })));
  next();
});
app.use(helmet());
app.use(cors({ origin(origin, callback) {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error("Origin not allowed"));
}, credentials: true }));
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false }));
const publicWriteLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false });
const adminLoginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-8", legacyHeaders: false });

const text = (max, min = 1) => z.string().trim().min(min).max(max);
const rsvpSchema = z.object({
  nome: text(120), telefone: text(40), presenca: z.enum(["Sim", "Não"]),
  adultos: z.coerce.number().int().min(1).max(5).default(1),
  criancas: z.coerce.number().int().min(0).max(4).default(0),
  acompanhantes: z.coerce.number().int().min(0).max(10).default(0),
  acompanhante: z.string().trim().max(120).optional().default(""),
  crianca: z.string().trim().max(120).optional().default(""),
  observacoes: z.string().trim().max(1000).optional().default("")
});
const messageSchema = z.object({ name: text(120), body: text(400) });
const orderSchema = z.object({
  giverName: text(120), note: z.string().trim().max(300).optional().default(""),
  items: z.array(z.object({ id: text(80), quantity: z.coerce.number().int() })).min(1).max(30)
});

function asyncRoute(handler) { return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next); }
function requireSession(req, res, next) {
  if (!sessionSecret || sessionSecret.length < 32) return res.status(503).json({ error: "Autenticação administrativa não configurada." });
  const token = req.cookies.mg_admin;
  try {
    if (!token) throw new Error("missing");
    req.admin = jwt.verify(token, sessionSecret, { algorithms: ["HS256"] });
    return next();
  } catch { return res.status(401).json({ error: "Autenticação necessária." }); }
}

app.get("/health", asyncRoute(async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok", database: "connected" });
}));

app.get("/api/gifts", asyncRoute(async (_req, res) => {
  const gifts = await prisma.gift.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  res.json(gifts.map(({ id, name, amount }) => ({ id, name, amount: amount / 100 })));
}));

app.post("/api/rsvps", publicWriteLimit, asyncRoute(async (req, res) => {
  const parsed = rsvpSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Confira os dados da confirmação.", details: parsed.error.flatten().fieldErrors });
  const data = parsed.data;
  const phone = data.telefone.replace(/[^\d+]/g, "").slice(0, 20);
  if (phone.replace(/\D/g, "").length < 8) return res.status(400).json({ error: "Informe um telefone válido." });
  const guest = await prisma.guest.upsert({ where: { phone }, create: { fullName: data.nome, phone }, update: { fullName: data.nome } });
  await prisma.rsvp.upsert({
    where: { phone },
    create: { guestId: guest.id, name: data.nome, phone, attending: data.presenca === "Sim", adults: data.adultos, children: data.criancas, companions: data.acompanhantes, companionName: data.acompanhante || null, childName: data.crianca || null, notes: data.observacoes || null },
    update: { guestId: guest.id, name: data.nome, attending: data.presenca === "Sim", adults: data.adultos, children: data.criancas, companions: data.acompanhantes, companionName: data.acompanhante || null, childName: data.crianca || null, notes: data.observacoes || null }
  });
  res.status(201).json({ saved: true });
}));

app.post("/api/messages", publicWriteLimit, asyncRoute(async (req, res) => {
  const parsed = messageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Confira seu nome e sua mensagem." });
  await prisma.message.create({ data: parsed.data });
  res.status(201).json({ saved: true });
}));

app.post("/api/orders", publicWriteLimit, asyncRoute(async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Confira os dados do pedido.", details: parsed.error.flatten().fieldErrors });
  let normalized;
  try { normalized = calculateOrder(parsed.data.items); }
  catch { return res.status(400).json({ error: "Há um presente indisponível ou um valor inválido no pedido." }); }

  const pixEnabled = process.env.PIX_QR_ENABLED === "true";
  const created = await prisma.$transaction(async tx => {
    const order = await tx.order.create({ data: {
      giverName: parsed.data.giverName, note: parsed.data.note || null, totalAmount: normalized.totalAmount,
      items: { create: normalized.items }
    }, select: { id: true, publicId: true, totalAmount: true, status: true } });
    if (!pixEnabled) return { order, payment: null };

    const reference = order.publicId.replace(/[^A-Za-z0-9]/g, "").slice(0, 25);
    const pixCopyPaste = buildStaticPixPayload({
      key: process.env.PIX_KEY, amountCents: order.totalAmount, txid: reference,
      merchantName: process.env.PIX_MERCHANT_NAME, merchantCity: process.env.PIX_MERCHANT_CITY
    });
    const qrCodeDataUrl = await QRCode.toDataURL(pixCopyPaste, { errorCorrectionLevel: "M", margin: 2, width: 360 });
    await tx.payment.create({ data: {
      orderId: order.id, provider: "PIX_STATIC", reference, amount: order.totalAmount
    } });
    return { order, payment: { method: "PIX", status: "PENDING", reference, pixCopyPaste, qrCodeDataUrl } };
  });
  console.log(JSON.stringify({ event: "order_created", requestId: req.requestId, orderId: created.order.publicId, amountCents: created.order.totalAmount, pixQrCreated: Boolean(created.payment) }));
  res.status(201).json({
    orderId: created.order.publicId, total: created.order.totalAmount / 100,
    status: created.order.status, paymentAvailable: Boolean(created.payment), payment: created.payment
  });
}));

app.post("/api/payments/mercadopago/webhook", asyncRoute(async (req, res) => {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: "Webhook ainda não configurado." });
  const signature = req.get("x-signature") || "";
  const requestId = req.get("x-request-id") || "";
  const parts = Object.fromEntries(signature.split(",").map(part => part.trim().split("=", 2)));
  const dataId = String(req.query["data.id"] || req.body?.data?.id || "").toLowerCase();
  if (!parts.ts || !parts.v1 || !requestId || !dataId || !Number.isFinite(Number(parts.ts)) || Math.abs(Date.now() / 1000 - Number(parts.ts)) > 300) return res.status(401).json({ error: "Assinatura inválida ou expirada." });
  const manifest = `id:${dataId};request-id:${requestId};ts:${parts.ts};`;
  const expected = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  const supplied = Buffer.from(parts.v1, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  if (supplied.length !== expectedBuffer.length || !crypto.timingSafeEqual(supplied, expectedBuffer)) return res.status(401).json({ error: "Assinatura inválida." });
  // Assinatura válida autoriza receber a notificação; o pagamento é mantido pendente
  // até consultar a API oficial do Mercado Pago com credenciais do servidor.
  res.sendStatus(202);
}));

app.post("/api/admin/login", adminLoginLimit, asyncRoute(async (req, res) => {
  const parsed = z.object({ email: z.string().email().max(254), password: text(200) }).safeParse(req.body);
  if (!sessionSecret || sessionSecret.length < 32) return res.status(503).json({ error: "Autenticação administrativa não configurada." });
  if (!parsed.success) return res.status(401).json({ error: "Credenciais inválidas." });
  const admin = await prisma.adminUser.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  if (!admin || !(await bcrypt.compare(parsed.data.password, admin.passwordHash))) return res.status(401).json({ error: "Credenciais inválidas." });
  const token = jwt.sign({ sub: admin.email, role: "admin" }, sessionSecret, { expiresIn: "8h", algorithm: "HS256" });
  res.cookie("mg_admin", token, { httpOnly: true, secure: production, sameSite: production ? "none" : "strict", maxAge: 8 * 60 * 60 * 1000, path: "/" });
  res.json({ authenticated: true });
}));
app.post("/api/admin/logout", (_req, res) => { res.clearCookie("mg_admin", { httpOnly: true, secure: production, sameSite: production ? "none" : "strict", path: "/" }); res.sendStatus(204); });
app.get("/api/admin/me", requireSession, (req, res) => res.json({ email: req.admin.sub }));

app.use("/api/admin", requireSession);
app.get("/api/admin/overview", asyncRoute(async (_req, res) => {
  const [guests, rsvps, attending, messages, orders, paid] = await Promise.all([
    prisma.guest.count(), prisma.rsvp.count(), prisma.rsvp.count({ where: { attending: true } }),
    prisma.message.count({ where: { approved: false } }), prisma.order.count(), prisma.order.count({ where: { status: "PAID" } })
  ]);
  res.json({ guests, rsvps, attending, pendingMessages: messages, orders, paidOrders: paid });
}));
app.get("/api/admin/rsvps", asyncRoute(async (_req, res) => res.json(await prisma.rsvp.findMany({ orderBy: { createdAt: "desc" } }))));
app.get("/api/admin/guests", asyncRoute(async (_req, res) => res.json(await prisma.guest.findMany({ orderBy: { fullName: "asc" } }))));
app.post("/api/admin/guests", asyncRoute(async (req, res) => {
  const parsed = z.object({ fullName: text(120), phone: text(40), groupName: text(100, 0).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados do convidado inválidos." });
  res.status(201).json(await prisma.guest.create({ data: parsed.data }));
}));
app.patch("/api/admin/guests/:id", asyncRoute(async (req, res) => {
  const parsed = z.object({ fullName: text(120).optional(), phone: text(40).optional(), groupName: text(100, 0).nullable().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados do convidado inválidos." });
  res.json(await prisma.guest.update({ where: { id: req.params.id }, data: parsed.data }));
}));
app.get("/api/admin/messages", asyncRoute(async (req, res) => res.json(await prisma.message.findMany({ where: req.query.all === "true" ? {} : { approved: false }, orderBy: { createdAt: "desc" } }))));
app.patch("/api/admin/messages/:id", asyncRoute(async (req, res) => {
  const parsed = z.object({ approved: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Estado de moderação inválido." });
  res.json(await prisma.message.update({ where: { id: req.params.id }, data: parsed.data }));
}));
app.get("/api/admin/orders", asyncRoute(async (_req, res) => res.json(await prisma.order.findMany({ include: { items: true, payments: true }, orderBy: { createdAt: "desc" } }))));
app.get("/api/admin/payments", asyncRoute(async (_req, res) => res.json(await prisma.payment.findMany({ include: { order: { select: { publicId: true, giverName: true } } }, orderBy: { createdAt: "desc" } }))));
app.get("/api/admin/gifts", asyncRoute(async (_req, res) => res.json(await prisma.gift.findMany({ orderBy: { id: "asc" } }))));
app.patch("/api/admin/gifts/:id", asyncRoute(async (req, res) => {
  const parsed = z.object({ name: text(120).optional(), amount: z.number().int().min(100).max(10000000).optional(), active: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados do presente inválidos." });
  res.json(await prisma.gift.update({ where: { id: req.params.id }, data: parsed.data }));
}));

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
app.get("/", (_req, res) => res.sendFile(path.join(projectRoot, "index.html")));
app.get("/admin.html", (_req, res) => res.sendFile(path.join(projectRoot, "admin.html")));
app.use("/assets", express.static(path.join(projectRoot, "assets"), { dotfiles: "deny", index: false }));
app.use((req, res) => res.status(404).json({ error: "Rota não encontrada." }));
app.use((error, req, res, _next) => {
  if (error?.code === "P2002") return res.status(409).json({ error: "Este registro já existe." });
  if (error?.code === "P2025") return res.status(404).json({ error: "Registro não encontrado." });
  if (error?.message === "Origin not allowed") return res.status(403).json({ error: "Origem não autorizada." });
  console.error(JSON.stringify({ level: "error", event: "api_error", requestId: req.requestId, name: error?.name, code: error?.code }));
  res.status(500).json({ error: "Ocorreu um erro interno." });
});

export { app };

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT) || 3000;
  async function start() {
    if (process.env.PIX_QR_ENABLED === "true") {
      if (!process.env.PIX_KEY) throw Object.assign(new Error(), { code: "PIX_KEY_REQUIRED" });
      try {
        buildStaticPixPayload({ key: process.env.PIX_KEY, amountCents: 100, txid: "configcheck", merchantName: process.env.PIX_MERCHANT_NAME, merchantCity: process.env.PIX_MERCHANT_CITY });
      } catch { throw Object.assign(new Error(), { code: "PIX_CONFIG_INVALID" }); }
    }
    for (const gift of giftCatalog) await prisma.gift.upsert({ where: { id: gift.id }, create: gift, update: {} });
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD_HASH) {
      await prisma.adminUser.upsert({ where: { email: process.env.ADMIN_EMAIL.toLowerCase() }, create: { email: process.env.ADMIN_EMAIL.toLowerCase(), passwordHash: process.env.ADMIN_PASSWORD_HASH }, update: { passwordHash: process.env.ADMIN_PASSWORD_HASH } });
    }
    const server = app.listen(port, () => console.log(JSON.stringify({ event: "api_listening", port, pixQrEnabled: process.env.PIX_QR_ENABLED === "true" })));
    for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    }));
  }
  start().catch(async error => {
    console.error(JSON.stringify({ level: "error", event: "startup_failed", name: error?.name, code: error?.code }));
    await prisma.$disconnect();
    process.exit(1);
  });
}
