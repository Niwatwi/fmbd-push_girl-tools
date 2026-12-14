const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/promotion-matching.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const {
  matchesPromotionStaffGroup,
  matchesPromotionStoreTarget,
} = loaded.exports;

test("company promotions match either the store account or company tag", () => {
  assert.equal(
    matchesPromotionStoreTarget(
      { target_type: "ACCOUNT", target_value: "BigC" },
      { account: " bigc " },
    ),
    true,
  );
  assert.equal(
    matchesPromotionStoreTarget(
      { target_type: "COMPANY_TAG", target_value: "BigC" },
      { account: " bigc " },
    ),
    true,
  );
  const promotion = { target_type: "COMPANY_TAG", target_value: "bc11110" };
  assert.equal(
    matchesPromotionStoreTarget(promotion, { account: "BigC" }),
    false,
  );
  assert.equal(
    matchesPromotionStoreTarget(promotion, { company_tag: " BC11110 " }),
    true,
  );
});

test("store-code promotions match the exact normalized store code", () => {
  assert.equal(
    matchesPromotionStoreTarget(
      { target_type: "STORE_CODE", target_value: "M000001" },
      { store_code: " m000001 " },
    ),
    true,
  );
  assert.equal(
    matchesPromotionStoreTarget(
      { target_type: "STORE_CODE", target_value: "M000002" },
      { store_code: "M000001" },
    ),
    false,
  );
});

test("all-store promotions match without a store and empty tags never match", () => {
  assert.equal(
    matchesPromotionStoreTarget({ target_type: "ALL" }, undefined),
    true,
  );
  assert.equal(
    matchesPromotionStoreTarget(
      { target_type: "COMPANY_TAG", target_value: "" },
      { account: "", company_tag: "" },
    ),
    false,
  );
});

test("promotion staff groups match the same rule used by report submission", () => {
  assert.equal(
    matchesPromotionStaffGroup({ staff_group: "PG" }, "PG_CHEER"),
    true,
  );
  assert.equal(
    matchesPromotionStaffGroup({ staff_group: "BA" }, "PG"),
    false,
  );
  assert.equal(matchesPromotionStaffGroup({}, ""), true);
});
