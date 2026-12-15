const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/unique-stores.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const { deduplicateStoresByCode } = loaded.exports;

test("duplicate store codes keep the first canonical row", () => {
  const stores = [
    { id: 1, store_code: "SC00001", store_name: "SCG" },
    { id: 2, store_code: "SC00001", store_name: "SCG" },
    { id: 3, store_code: "TM00015", store_name: "The Mall" },
  ];

  assert.deepEqual(deduplicateStoresByCode(stores), [stores[0], stores[2]]);
});

test("store code de-duplication ignores whitespace and letter case", () => {
  assert.deepEqual(
    deduplicateStoresByCode([
      { store_code: " sc00001 " },
      { store_code: "SC00001" },
    ]),
    [{ store_code: " sc00001 " }],
  );
});
