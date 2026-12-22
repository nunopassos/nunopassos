import test from "node:test";
import assert from "node:assert/strict";
import { GROW_MS, readEconomy, readWarehouse, unlockWarehouse, transferWarehouse, plotState, plant, harvest, trade } from "./economy.js";
import { SAVE_KEY, OLD_SAVE_KEY, readProgress } from "./world.js";

test("planting consumes a seed and only a ready crop can be harvested", () => {
  const economy = readEconomy(null, 1000);
  assert.equal(plant(economy, 0, 1000).ok, true);
  assert.equal(economy.inventory.seeds, 2);
  assert.equal(plant(economy, 0, 1000).ok, false);
  assert.equal(plotState(economy.plots[0], 1000 + GROW_MS - 1), "growing");
  assert.equal(harvest(economy, 0, 1000 + GROW_MS - 1).ok, false);
  assert.equal(plotState(economy.plots[0], 1000 + GROW_MS), "ready");
  assert.equal(harvest(economy, 0, 1000 + GROW_MS).ok, true);
  assert.equal(economy.inventory.turnips, 3);
  assert.equal(economy.plots[0], null);
  assert.equal(harvest(economy, 0, 1000 + GROW_MS).ok, false);
});

test("invalid planting and trades with insufficient resources do not mutate inventory", () => {
  const economy = readEconomy({ inventory: { seeds: 0, turnips: 0, coins: 0 } }, 1000);
  const before = structuredClone(economy);
  assert.equal(plant(economy, 0, 1000).ok, false);
  assert.equal(plant(economy, -1, 1000).ok, false);
  assert.equal(harvest(economy, 3, 1000).ok, false);
  for (const offer of ["buySeed", "buyTurnip", "sellTurnip", "barter", "unknown"]) assert.equal(trade(economy, offer).ok, false);
  assert.deepEqual(economy, before);
});

test("coin sales, purchases and barter use the stated terms", () => {
  const economy = readEconomy(null);
  for (const offer of ["buySeed", "buyTurnip", "sellTurnip", "barter"]) assert.equal(trade(economy, offer).ok, true);
  assert.deepEqual(economy.inventory, { seeds: 6, turnips: 1, coins: 3 });
  economy.inventory.seeds = Number.MAX_SAFE_INTEGER;
  const before = structuredClone(economy);
  assert.equal(trade(economy, "buySeed").ok, false);
  assert.deepEqual(economy, before);
});

test("existing saves migrate and planted crops survive reload with elapsed time", () => {
  const old = JSON.stringify({ version: 2, identity: { palette: "rose" } });
  const storage = new Map([[OLD_SAVE_KEY, old], [SAVE_KEY, JSON.stringify({ x: -4, z: 5, traces: [0], waypoint: 2, improvements: [true] })]]);
  const access = { getItem: (key) => storage.get(key) };
  const progress = readProgress(access);
  assert.deepEqual(progress.economy.inventory, { seeds: 3, turnips: 2, coins: 6 });
  assert.equal(plant(progress.economy, 1, 1000).ok, true);
  storage.set(SAVE_KEY, JSON.stringify(progress));
  const reloaded = readProgress(access);
  assert.equal(reloaded.improvements[0], true);
  assert.deepEqual(reloaded.traces, [0]);
  assert.equal(reloaded.waypoint, 2);
  assert.equal(plotState(reloaded.economy.plots[1], 1000 + GROW_MS), "ready");
  assert.equal(harvest(reloaded.economy, 1, 1000 + GROW_MS).ok, true);
  assert.equal(storage.get(OLD_SAVE_KEY), old);
});

test("malformed inventory and future timestamps are bounded on load", () => {
  const economy = readEconomy({ inventory: { seeds: -1, turnips: "4", coins: 0 }, plots: [5000, -1, null] }, 1000);
  assert.deepEqual(economy, { inventory: { seeds: 3, turnips: 2, coins: 0 }, plots: [1000, null, null] });
});

test("warehouse unlock and transfers preserve supplies and reject invalid actions", () => {
  const economy = readEconomy(null), warehouse = readWarehouse(null);
  assert.equal(transferWarehouse(economy, warehouse, "seeds", "store").ok, false);
  assert.equal(unlockWarehouse(warehouse, "3315").ok, false);
  assert.equal(warehouse.unlocked, false);
  assert.equal(unlockWarehouse(warehouse, "3314").ok, true);
  for (const item of ["seeds", "turnips", "coins"]) {
    const before = economy.inventory[item];
    assert.equal(transferWarehouse(economy, warehouse, item, "store").ok, true);
    assert.equal(economy.inventory[item], before - 1);
    assert.equal(warehouse.inventory[item], 1);
    assert.equal(transferWarehouse(economy, warehouse, item, "withdraw").ok, true);
    assert.equal(economy.inventory[item], before);
    assert.equal(transferWarehouse(economy, warehouse, item, "withdraw").ok, false);
  }
  assert.equal(transferWarehouse(economy, warehouse, "seeds", "invalid").ok, false);
  assert.equal(transferWarehouse(economy, warehouse, "unknown", "store").ok, false);
  warehouse.inventory.seeds = Number.MAX_SAFE_INTEGER;
  assert.equal(transferWarehouse(economy, warehouse, "seeds", "store").ok, false);
  assert.equal(economy.inventory.seeds, 3);
  economy.inventory.seeds = Number.MAX_SAFE_INTEGER;
  assert.equal(transferWarehouse(economy, warehouse, "seeds", "withdraw").ok, false);
  assert.equal(warehouse.inventory.seeds, Number.MAX_SAFE_INTEGER);
});

test("warehouse state validates malformed saves and persists with village progress", () => {
  assert.deepEqual(readWarehouse({ unlocked: "true", inventory: { seeds: -1, turnips: "4", coins: 3 } }),
    { unlocked: false, inventory: { seeds: 0, turnips: 0, coins: 3 } });
  const saved = { x: -4, z: 11.8, waypoint: 10, improvements: [true, false, true], economy: readEconomy(null), warehouse: { unlocked: true, inventory: { seeds: 7, turnips: 2, coins: 5 } } };
  const loaded = readProgress({ getItem: (key) => key === SAVE_KEY ? JSON.stringify(saved) : null });
  assert.deepEqual(loaded.warehouse, saved.warehouse);
  assert.deepEqual(loaded.economy, saved.economy);
  assert.deepEqual(loaded.improvements, saved.improvements);
  assert.equal(loaded.waypoint, 10);
});
