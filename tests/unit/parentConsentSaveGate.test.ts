import test from "node:test";
import assert from "node:assert/strict";
import { createParentConsentSaveGate } from "../../src/components/parent/parentConsentSaveGate.ts";

test("failed consent write does not mark the draft saved and can be retried", async () => {
    const gate = createParentConsentSaveGate();
    const failure = new Error("synthetic write failure");
    let committed = 0;
    let refreshed = 0;
    const commit = () => { committed++; };
    const refresh = () => { refreshed++; };
    assert.deepEqual(await gate.run(async () => { throw failure; }, commit, refresh), { status: "failed", error: failure });
    assert.equal(committed, 0);
    assert.equal(refreshed, 0);
    assert.equal(gate.isSaving(), false);
    assert.deepEqual(await gate.run(async () => {}, commit, refresh), { status: "saved" });
    assert.equal(committed, 1);
    assert.equal(refreshed, 1);
});

test("simultaneous creation or update is blocked until persistence and refresh settle", async () => {
    const gate = createParentConsentSaveGate();
    let settle!: () => void;
    const pending = new Promise<void>(resolve => { settle = resolve; });
    let writes = 0;
    let successes = 0;
    const persist = async () => { writes++; await pending; };
    const commit = () => { successes++; };
    const first = gate.run(persist, commit, () => {});
    assert.equal(gate.isSaving(), true);
    assert.deepEqual(await gate.run(persist, commit, () => {}), { status: "busy" });
    assert.equal(writes, 1);
    settle();
    assert.deepEqual(await first, { status: "saved" });
    assert.equal(successes, 1);
});

test("refresh failure reports a successful write separately rather than retrying creation", async () => {
    const gate = createParentConsentSaveGate();
    const failure = new Error("synthetic refresh failure");
    let committed = false;
    const result = await gate.run(async () => {}, () => { committed = true; }, async () => { throw failure; });
    assert.deepEqual(result, { status: "refresh-failed", error: failure });
    assert.equal(committed, true);
    assert.equal(gate.isSaving(), false);
});
