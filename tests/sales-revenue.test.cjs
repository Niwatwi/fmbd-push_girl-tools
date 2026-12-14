const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../utils/sales-revenue.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = typescript.transpileModule(source, {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = module.paths;
loaded._compile(compiled, filename);
const { calculateSalesRevenue } = loaded.exports;

test("reported revenue equals sold quantity times the entered price", () => {
  assert.equal(calculateSalesRevenue(22, 94.09), 2069.98);
  assert.equal(calculateSalesRevenue(0, 94.09), 0);
});
