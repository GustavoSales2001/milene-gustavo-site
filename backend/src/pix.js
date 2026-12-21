const utf8Length = value => Buffer.byteLength(value, "utf8");

function field(id, value) {
  const length = utf8Length(value);
  if (length > 99) throw new Error(`Campo Pix ${id} excede 99 bytes.`);
  return `${id}${String(length).padStart(2, "0")}${value}`;
}

function crc16(payload) {
  let crc = 0xffff;
  for (const byte of Buffer.from(payload, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function merchantText(value, fallback, maxBytes) {
  const safe = String(value || fallback).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxBytes);
  return safe || fallback;
}

export function buildStaticPixPayload({ key, amountCents, txid, merchantName, merchantCity }) {
  const pixKey = String(key || "").trim();
  if (!pixKey || utf8Length(pixKey) > 77 || /[\u0000-\u001f\u007f]/.test(pixKey)) throw new Error("Chave Pix inválida para QR estático.");
  if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 100000000) throw new Error("Valor Pix inválido.");
  const reference = String(txid || "");
  if (!/^[A-Za-z0-9]{1,25}$/.test(reference)) throw new Error("Referência Pix inválida.");

  const account = field("00", "br.gov.bcb.pix") + field("01", pixKey);
  const additional = field("05", reference);
  const amount = (amountCents / 100).toFixed(2);
  const payload = [
    field("00", "01"),
    field("26", account),
    field("52", "0000"),
    field("53", "986"),
    field("54", amount),
    field("58", "BR"),
    field("59", merchantText(merchantName, "MILENE E GUSTAVO", 25)),
    field("60", merchantText(merchantCity, "SAO PAULO", 15)),
    field("62", additional),
    "6304"
  ].join("");
  return `${payload}${crc16(payload)}`;
}
