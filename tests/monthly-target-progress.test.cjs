const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/monthly-target-progress.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const { recordMonthlyTargetProgress } = loaded.exports;

test("monthly branch progress shows cumulative sales without duplicating target", () => {
  const cumulativeSalesByScope = new Map();
  const progressByDate = new Map();
  const scopeKey = "2026-11:26:STORE_CODE:LT05069";

  recordMonthlyTargetProgress(cumulativeSalesByScope, progressByDate, {
    date: "2026-11-04",
    scopeKey,
    targetQty: 156,
    creditedSales: 10,
    campaignName: "BA Lotus Nov'26",
  });
  recordMonthlyTargetProgress(cumulativeSalesByScope, progressByDate, {
    date: "2026-11-11",
    scopeKey,
    targetQty: 156,
    creditedSales: 5,
    campaignName: "BA Lotus Nov'26",
  });

  assert.equal(progressByDate.get("2026-11-04").targetQty, 156);
  assert.equal(progressByDate.get("2026-11-11").targetQty, 156);
  assert.equal(progressByDate.get("2026-11-11").creditedSales, 15);
});

test("monthly progress combines scopes on a date and de-duplicates repeat reports", () => {
  const cumulativeSalesByScope = new Map();
  const progressByDate = new Map();
  const date = "2026-11-19";

  recordMonthlyTargetProgress(cumulativeSalesByScope, progressByDate, {
    date,
    scopeKey: "2026-11:27:STORE_CODE:TO00139",
    targetQty: 156,
    creditedSales: 8,
  });
  recordMonthlyTargetProgress(cumulativeSalesByScope, progressByDate, {
    date,
    scopeKey: "2026-11:27:STORE_CODE:TO00139",
    targetQty: 156,
    creditedSales: 2,
  });
  recordMonthlyTargetProgress(cumulativeSalesByScope, progressByDate, {
    date,
    scopeKey: "2026-11:27:STORE_CODE:TO00711",
    targetQty: 156,
    creditedSales: 5,
  });

  assert.equal(progressByDate.get(date).targetQty, 312);
  assert.equal(progressByDate.get(date).creditedSales, 15);
});
