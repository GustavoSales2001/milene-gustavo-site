export const giftCatalog = [
  { id: "sofa", name: "Sofá para dois", amount: 25000 },
  { id: "lavadora", name: "Máquina de lavar", amount: 18000 },
  { id: "geladeira", name: "Geladeira nova", amount: 30000 },
  { id: "televisao", name: "TV para nossas noites", amount: 22000 },
  { id: "cama", name: "Cama e descanso", amount: 35000 },
  { id: "guarda-roupa", name: "Guarda-roupa", amount: 28000 },
  { id: "jantar", name: "Jantar especial", amount: 15000 },
  { id: "lua-de-mel", name: "Lua de mel", amount: 50000 },
  { id: "decoracao", name: "Decoração da casa", amount: 12000 },
  { id: "eletrodomesticos", name: "Eletrodomésticos", amount: 20000 },
  { id: "sofa-3-lugares", name: "Sofá de 3 lugares", amount: 102951 },
  { id: "mesa-jantar", name: "Conjunto de mesa de jantar", amount: 76959 },
  { id: "microondas", name: "Micro-ondas", amount: 40900 },
  { id: "tv-40", name: "TV de 40 polegadas", amount: 137655 },
  { id: "fogao-5-bocas", name: "Fogão de 5 bocas", amount: 113990 },
  { id: "rack-suspenso", name: "Rack suspenso", amount: 17900 },
  { id: "balcao-pia", name: "Balcão para pia", amount: 33999 },
  { id: "armario-6-portas", name: "Armário de 6 portas", amount: 53657 }
];

export function calculateOrder(items, catalog = giftCatalog) {
  const byId = new Map(catalog.filter(gift => gift.active !== false).map(gift => [gift.id, gift]));
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) throw new Error("Carrinho inválido.");
  const normalized = items.map(item => {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Quantidade inválida.");
    if (item.id === "contribuicao-livre") {
      const amount = Number(item.amount);
      if (!Number.isInteger(amount) || amount < 100 || amount > 10000000) throw new Error("Valor livre inválido.");
      return { giftId: null, name: "Contribuição livre", unitAmount: amount, quantity };
    }
    const gift = byId.get(item.id);
    if (!gift) throw new Error("Presente indisponível.");
    return { giftId: gift.id, name: gift.name, unitAmount: gift.amount, quantity };
  });
  const totalAmount = normalized.reduce((sum, item) => sum + item.unitAmount * item.quantity, 0);
  if (!Number.isSafeInteger(totalAmount) || totalAmount > 100000000) throw new Error("Total inválido.");
  return { items: normalized, totalAmount };
}
