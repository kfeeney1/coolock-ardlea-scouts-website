import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const guard = resolve("scripts/report-source-complexity.mjs");

test("source complexity guard rejects elevated ceilings and historical exemptions", () => {
  const root = mkdtempSync(join(tmpdir(), "source-complexity-"));
  try {
    for (const dir of ["src/pages", "src/components", "src/services", "e2e", "scripts"]) {
      mkdirSync(join(root, dir), { recursive: true });
    }
    const file = "src/pages/Example.tsx";
    const run = (baseline: object, bytes: number) => {
      writeFileSync(join(root, file), "x".repeat(bytes));
      writeFileSync(join(root, "scripts/source-complexity-baseline.json"), JSON.stringify(baseline));
      const result = spawnSync(process.execPath, [guard, "--check"], { cwd: root, encoding: "utf8" });
      assert.ifError(result.error);
      return result;
    };
    const standard = { thresholdBytes: 25000 };
    assert.equal(run(standard, 25000).status, 0);
    assert.equal(run(standard, 25001).status, 1);
    assert.equal(run({ thresholdBytes: 30000 }, 25001).status, 1);
    assert.equal(run({ ...standard, knownLargeFiles: { [file]: 30000 } }, 25001).status, 1);
    assert.equal(run({ ...standard, growthAllowanceBytes: 2048 }, 100).status, 1);
    assert.equal(run({ ...standard, headroomCeilings: { [file]: 30000 } }, 100).status, 1);
    assert.equal(run({ ...standard, headroomCeilings: { [file]: 20000 } }, 20000).status, 0);
    assert.equal(run({ ...standard, headroomCeilings: { [file]: 20000 } }, 20001).status, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
