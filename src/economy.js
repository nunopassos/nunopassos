export const GROW_MS = 30_000;
export const PLOT_COUNT = 3;
export const WAREHOUSE_ITEMS = ["seeds", "turnips", "coins"];
export const TRADES = {
  buySeed: { label: "Buy 1 seed · 2 coins", cost: { coins: 2 }, gain: { seeds: 1 } },
  buyTurnip: { label: "Buy 1 turnip · 4 coins", cost: { coins: 4 }, gain: { turnips: 1 } },
  sellTurnip: { label: "Sell 1 turnip · get 3 coins", cost: { turnips: 1 }, gain: { coins: 3 } },
  barter: { label: "Barter 1 turnip · get 2 seeds", cost: { turnips: 1 }, gain: { seeds: 2 } },
};

export function readEconomy(saved, now = Date.now()) {
  const starter = { seeds: 3, turnips: 2, coins: 6 };
  const inventory = Object.fromEntries(Object.entries(starter).map(([key, fallback]) => [
    key, Number.isSafeInteger(saved?.inventory?.[key]) && saved.inventory[key] >= 0 ? saved.inventory[key] : fallback,
  ]));
  const plots = Array.from({ length: PLOT_COUNT }, (_, index) => {
    const time = Array.isArray(saved?.plots) ? saved.plots[index] : null;
    return Number.isFinite(time) && time >= 0 ? Math.min(time, now) : null;
  });
  return { inventory, plots };
}
export function readWarehouse(saved) {
  const inventory = Object.fromEntries(WAREHOUSE_ITEMS.map((item) => [
    item, Number.isSafeInteger(saved?.inventory?.[item]) && saved.inventory[item] >= 0 ? saved.inventory[item] : 0,
  ]));
  return { unlocked: saved?.unlocked === true, inventory };
}
export function unlockWarehouse(warehouse, passcode) {
  if (passcode !== "3314") return { ok: false, message: "That code doesn't fit. Mara by the well has a clue." };
  warehouse.unlocked = true;
  return { ok: true, message: "The warehouse is open." };
}
export function transferWarehouse(economy, warehouse, item, direction) {
  if (!warehouse.unlocked) return { ok: false, message: "Unlock the warehouse first." };
  if (!WAREHOUSE_ITEMS.includes(item) || !["store", "withdraw"].includes(direction)) return { ok: false, message: "That transfer isn't available." };
  const from = direction === "store" ? economy.inventory : warehouse.inventory;
  const to = direction === "store" ? warehouse.inventory : economy.inventory;
  if (from[item] < 1) return { ok: false, message: `No ${item} to ${direction}.` };
  if (to[item] >= Number.MAX_SAFE_INTEGER) return { ok: false, message: `There is no room for more ${item}.` };
  from[item]--; to[item]++;
  return { ok: true, message: `${direction === "store" ? "Stored" : "Withdrew"} 1 ${item === "seeds" ? "seed" : item === "turnips" ? "turnip" : "coin"}.` };
}
export function plotState(plantedAt, now = Date.now()) {
  if (plantedAt === null) return "empty";
  return now - plantedAt >= GROW_MS ? "ready" : "growing";
}
export function plant(economy, index, now = Date.now()) {
  if (!Number.isInteger(index) || index < 0 || index >= PLOT_COUNT) return { ok: false, message: "That plot doesn't exist." };
  if (economy.plots[index] !== null) return { ok: false, message: "This plot is already planted." };
  if (economy.inventory.seeds < 1) return { ok: false, message: "You need a seed to plant." };
  if (!Number.isFinite(now) || now < 0) return { ok: false, message: "The clock is unavailable; planting is paused." };
  economy.inventory.seeds -= 1;
  economy.plots[index] = now;
  return { ok: true, message: "Planted a turnip. It will be ready in 30 seconds." };
}
export function harvest(economy, index, now = Date.now()) {
  if (!Number.isInteger(index) || index < 0 || index >= PLOT_COUNT) return { ok: false, message: "That plot doesn't exist." };
  const state = plotState(economy.plots[index], now);
  if (state !== "ready") return { ok: false, message: state === "empty" ? "This plot is empty." : "This turnip is still growing." };
  if (economy.inventory.turnips >= Number.MAX_SAFE_INTEGER) return { ok: false, message: "Your turnip inventory is full." };
  economy.plots[index] = null;
  economy.inventory.turnips += 1;
  return { ok: true, message: "Harvested 1 turnip." };
}
export function trade(economy, name) {
  const offer = Object.hasOwn(TRADES, name) ? TRADES[name] : null;
  if (!offer) return { ok: false, message: "That trade isn't available." };
  for (const [item, amount] of Object.entries(offer.cost)) {
    if (economy.inventory[item] < amount) return { ok: false, message: `Not enough ${item} for this trade.` };
  }
  for (const [item, amount] of Object.entries(offer.gain)) {
    if (economy.inventory[item] > Number.MAX_SAFE_INTEGER - amount) return { ok: false, message: `Your ${item} inventory is full.` };
  }
  for (const [item, amount] of Object.entries(offer.cost)) economy.inventory[item] -= amount;
  for (const [item, amount] of Object.entries(offer.gain)) economy.inventory[item] += amount;
  return { ok: true, message: offer.label + "." };
}
