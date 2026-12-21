import test from "node:test";
import assert from "node:assert/strict";
import { buildStaticPixPayload } from "../src/pix.js";

function fields(payload) {
  const result = {};
  for (let offset = 0; offset < payload.length;) {
    const id = payload.slice(offset, offset + 2);
    const length = Number(payload.slice(offset + 2, offset + 4));
    const value = payload.slice(offset + 4, offset + 4 + length);
    result[id] = value;
    offset += 4 + length;
  }
  return result;
}

function crc16(value) {
  let crc = 0xffff;
  for (const byte of Buffer.from(value, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

test("monta payload Pix estático com valor, referência e CRC corretos", () => {
  const payload = buildStaticPixPayload({
    key: "chave-teste@example.com", amountCents: 1234, txid: "pedido123",
    merchantName: "Milene & Gustavo", merchantCity: "São Paulo"
  });
  const data = fields(payload.slice(0, -8));
  assert.equal(data["00"], "01");
  assert.equal(data["26"], "0014br.gov.bcb.pix0123chave-teste@example.com");
  assert.equal(data["53"], "986");
  assert.equal(data["54"], "12.34");
  assert.equal(data["58"], "BR");
  assert.equal(data["59"], "MILENE GUSTAVO");
  assert.equal(data["60"], "SAO PAULO");
  assert.equal(data["62"], "0509pedido123");
  assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));
});

test("rejeita valor ou referência fora do padrão", () => {
  const base = { key: "chave@example.com", amountCents: 100, txid: "pedido1" };
  assert.throws(() => buildStaticPixPayload({ ...base, amountCents: 0 }), /Valor Pix inválido/);
  assert.throws(() => buildStaticPixPayload({ ...base, txid: "pedido-1" }), /Referência Pix inválida/);
});
