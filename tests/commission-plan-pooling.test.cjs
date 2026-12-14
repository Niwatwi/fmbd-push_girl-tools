const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/commission-plan-pooling.ts");
const source = require("node:fs").readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const {
  aggregateCommissionPlanReports,
  allocateCommissionByStore,
} = loaded.exports;

test("monthly commission pools different promotions once per employee and plan", () => {
  const rules = { tiers: [{ min_credited_qty: 780, payout: 8000 }] };
  const result = aggregateCommissionPlanReports([
    {
      userId: 31,
      planId: 4,
      planName: "BA Monthly",
      monthKey: "2026-12",
      creditedSales: 400,
      targetQty: 780,
      rules,
      reportDate: "2026-12-10",
      storeCode: "TOPS-1",
    },
    {
      userId: 31,
      planId: 4,
      planName: "BA Monthly",
      monthKey: "2026-12",
      creditedSales: 380,
      targetQty: 780,
      rules,
      reportDate: "2026-12-14",
      storeCode: "HFM-1",
    },
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].creditedSales, 780);
  assert.equal(result[0].targetQty, 780);
  assert.equal(result[0].lastDateKey, "2026-12-14");
  assert.equal(result[0].creditedSalesByStore.get("TOPS-1"), 400);
  assert.equal(result[0].creditedSalesByStore.get("HFM-1"), 380);
});

test("commission allocation by stores sums back to the full employee commission", () => {
  const allocations = allocateCommissionByStore(
    8000,
    new Map([
      ["TOPS-1", 400],
      ["HFM-1", 380],
    ]),
  );

  assert.equal(allocations.get("TOPS-1"), 4102.56);
  assert.equal(allocations.get("HFM-1"), 3897.44);
  assert.equal(
    Array.from(allocations.values()).reduce((sum, amount) => sum + amount, 0),
    8000,
  );
});

test("monthly commission keeps separate employees, plans, and calendar months", () => {
  const result = aggregateCommissionPlanReports([
    {
      userId: 31,
      planId: 4,
      monthKey: "2026-12",
      creditedSales: 100,
      targetQty: 780,
      rules: {},
      reportDate: "2026-12-14",
    },
    {
      userId: 32,
      planId: 4,
      monthKey: "2026-12",
      creditedSales: 200,
      targetQty: 780,
      rules: {},
      reportDate: "2026-12-14",
    },
    {
      userId: 31,
      planId: 5,
      monthKey: "2026-12",
      creditedSales: 300,
      targetQty: 500,
      rules: {},
      reportDate: "2026-12-14",
    },
    {
      userId: 31,
      planId: 4,
      monthKey: "2027-01",
      creditedSales: 400,
      targetQty: 780,
      rules: {},
      reportDate: "2027-01-01",
    },
  ]);

  assert.equal(result.length, 4);
});
