const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/target-account-rule.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const { resolveTargetAccountRuleName } = loaded.exports;

const stores = [
  {
    account: "BigC",
    company_tag: "BC11110",
    store_code: "BC11110",
    store_name: "BigC ขอนแก่น",
  },
  {
    account: "HFM",
    company_tag: "TM00015",
    store_code: "TM00015",
    store_name: "HFM เดอะมอลล์",
  },
];

test("promotion account determines rule name even when target scope differs", () => {
  assert.equal(
    resolveTargetAccountRuleName(
      { target_type: "ACCOUNT", target_value: "BigC" },
      "EMPLOYEE",
      "42",
      stores,
    ),
    "BigC",
  );
});

test("legacy company-tag promotions resolve through their store account", () => {
  assert.equal(
    resolveTargetAccountRuleName(
      { target_type: "COMPANY_TAG", target_value: "BC11110" },
      "STORE_CODE",
      "TM00015",
      stores,
    ),
    "BigC",
  );
});

test("target scope account determines rule when no account promotion is linked", () => {
  assert.equal(
    resolveTargetAccountRuleName(null, "ACCOUNT", "HFM", stores),
    "HFM",
  );
});

test("employee targets without an account-scoped promotion have no rule name", () => {
  assert.equal(
    resolveTargetAccountRuleName(null, "EMPLOYEE", "42", stores),
    null,
  );
});
