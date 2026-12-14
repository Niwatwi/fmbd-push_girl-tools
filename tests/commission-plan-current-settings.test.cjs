const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(
  __dirname,
  "../utils/commission-plan-current-settings.ts",
);
const source = require("node:fs").readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const {
  getCurrentPromotionCreditFactor,
  resolveCommissionPlanSettings,
} = loaded.exports;

test("current plan settings override report snapshots retroactively", () => {
  const settings = resolveCommissionPlanSettings(
    {
      commission_plan_id: 4,
      commission_plan_target_qty: 780,
      commission_plan_commission_rules: { old: true },
    },
    { commission_plan_id: 4 },
    {
      name: "Updated BA Plan",
      target_qty: 720,
      commission_rules: { current: true },
    },
  );

  assert.equal(settings.planId, 4);
  assert.equal(settings.name, "Updated BA Plan");
  assert.equal(settings.targetQty, 720);
  assert.deepEqual(settings.rules, { current: true });
});

test("current promotion assignment overrides an old report plan snapshot", () => {
  const settings = resolveCommissionPlanSettings(
    {
      commission_plan_id: 4,
      commission_plan_name: "Old Plan",
      commission_plan_target_qty: 780,
      commission_plan_commission_rules: { old: true },
    },
    { commission_plan_id: null },
    null,
  );

  assert.equal(settings.planId, null);
  assert.equal(settings.name, "");
  assert.equal(settings.targetQty, 0);
  assert.equal(settings.rules, null);
});

test("missing current plan settings do not fall back to stale report values", () => {
  const settings = resolveCommissionPlanSettings(
    {
      commission_plan_id: 4,
      commission_plan_name: "Old Plan",
      commission_plan_target_qty: 780,
      commission_plan_commission_rules: { old: true },
    },
    { commission_plan_id: 9 },
    null,
  );

  assert.equal(settings.planId, 9);
  assert.equal(settings.targetQty, 0);
  assert.equal(settings.rules, null);
});

test("legacy report snapshots remain a fallback when no current promotion exists", () => {
  const settings = resolveCommissionPlanSettings(
    {
      commission_plan_id: 4,
      commission_plan_name: "Legacy Plan",
      commission_plan_target_qty: 780,
      commission_plan_commission_rules: { legacy: true },
    },
    null,
    null,
  );

  assert.equal(settings.planId, 4);
  assert.equal(settings.name, "Legacy Plan");
  assert.equal(settings.targetQty, 780);
  assert.deepEqual(settings.rules, { legacy: true });
});

test("current promotion unit factors apply to historical product sales", () => {
  const promotion = {
    items: [
      {
        product_code: "SKU-1",
        credit_factor: 0.5,
        products: { barcode: "111" },
      },
    ],
  };

  assert.equal(
    getCurrentPromotionCreditFactor(
      { barcode: "111", credit_factor: 1 },
      promotion,
    ),
    0.5,
  );
  assert.equal(
    getCurrentPromotionCreditFactor(
      { barcode: "222", credit_factor: 1 },
      promotion,
    ),
    0,
  );
});
