// Load the app's physics scripts into this test process, exactly as the page loads them.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Run the given js/ files in this process and return the EI namespace they build. */
export function loadEI(files = ["core.js", "devices.js", "circuits.js"]) {
  for (const f of files) vm.runInThisContext(fs.readFileSync(path.join(root, "js", f), "utf8"), { filename: f });
  return globalThis.EI;
}

/** Assert |a − b| ≤ tol, with a readable message. */
export function near(assert, a, b, tol, what) {
  assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b} ± ${tol}`);
}
