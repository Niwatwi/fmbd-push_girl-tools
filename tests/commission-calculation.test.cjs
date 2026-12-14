const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/commission-calculation.ts");
const source = require("node:fs").readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const { calculatePromotionCommission } = loaded.exports;

const rules = {
  tiers: [
    { min_credited_qty: 624, achievement_percent: 80, payout: 6400 },
    { min_credited_qty: 702, achievement_percent: 90, payout: 7200 },
    { min_credited_qty: 780, achievement_percent: 100, payout: 8000 },
  ],
  step: { start_qty: 780, step_qty: 1, payout: 10 },
};

test("BA monthly commission tiers pay the configured amounts", () => {
  assert.equal(calculatePromotionCommission(624, 780, rules).incentiveAmount, 6400);
  assert.equal(calculatePromotionCommission(702, 780, rules).incentiveAmount, 7200);
  assert.equal(calculatePromotionCommission(780, 780, rules).incentiveAmount, 8000);
  assert.equal(calculatePromotionCommission(781, 780, rules).incentiveAmount, 8010);
});

test("BA monthly commission does not pay before the first quantity tier", () => {
  assert.equal(calculatePromotionCommission(623, 780, rules).incentiveAmount, 0);
});
