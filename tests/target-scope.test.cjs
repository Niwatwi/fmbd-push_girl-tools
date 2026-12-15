const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/target-scope.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const {
  findApplicableTarget,
  getApplicableTargetPromotionIds,
  matchesPromotionTarget,
} = loaded.exports;

test("target scope uses employee then store then account precedence", () => {
  const targets = [
    { scope_type: "ACCOUNT", scope_value: "bigc", promotion_id: "p1" },
    { scope_type: "STORE_CODE", scope_value: "bc01", promotion_id: "p1" },
    { scope_type: "EMPLOYEE", scope_value: "23", promotion_id: "p1" },
  ];

  assert.equal(
    findApplicableTarget(
      targets,
      {
        user_id: 23,
        store_code: "BC01",
        account: "BigC",
      },
      "p1",
    ),
    targets[2],
  );
});

test("scope resolution uses a standard target only when no campaign target exists", () => {
  const targets = [
    { scope_type: "EMPLOYEE", scope_value: "23", promotion_id: "" },
    { scope_type: "STORE_CODE", scope_value: "bc01", promotion_id: "p1" },
  ];

  assert.equal(
    findApplicableTarget(
      targets,
      { user_id: 23, store_code: "bc01" },
      "p1",
    ),
    targets[0],
  );
});

test("campaign candidates include only targets applicable at the winning scope", () => {
  const targets = [
    { scope_type: "EMPLOYEE", scope_value: "23", promotion_id: "" },
    { scope_type: "STORE_CODE", scope_value: "bc01", promotion_id: "p1" },
    { scope_type: "ACCOUNT", scope_value: "bigc", promotion_id: "p2" },
  ];

  assert.deepEqual(
    getApplicableTargetPromotionIds(targets, {
      user_id: 23,
      store_code: "bc01",
      account: "BigC",
    }),
    [],
  );
  assert.deepEqual(
    getApplicableTargetPromotionIds(targets.slice(1), {
      user_id: 23,
      store_code: "bc01",
      account: "BigC",
    }),
    ["p1", "p2"],
  );
  assert.deepEqual(
    getApplicableTargetPromotionIds(
      [{ scope_type: "STORE_CODE", scope_value: "bc01", promotion_id: "P1" }],
      { store_code: "BC01" },
    ),
    ["P1"],
  );
});

test("promotions can target an employee, store, or account", () => {
  const context = {
    user_id: 23,
    store_code: "BC01",
    account: "BigC",
  };
  assert.equal(
    matchesPromotionTarget({ target_type: "EMPLOYEE", target_value: "23" }, context),
    true,
  );
  assert.equal(
    matchesPromotionTarget({ target_type: "STORE_CODE", target_value: "BC01" }, context),
    true,
  );
  assert.equal(
    matchesPromotionTarget({ target_type: "ACCOUNT", target_value: "bigc" }, context),
    true,
  );
  assert.equal(
    matchesPromotionTarget(
      { target_type: "COMPANY_TAG", target_value: "pg-west" },
      { company_tag: "PG-West" },
    ),
    true,
  );
});
