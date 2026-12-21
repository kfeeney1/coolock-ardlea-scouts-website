import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";

const projectId = "coolock-ardlea-scouts";
let testEnv;
async function seed(entries) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [path, data] of entries) await setDoc(doc(db, path), data);
  });
}
before(async () => { testEnv = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } }); });
beforeEach(async () => testEnv.clearFirestore());
after(async () => testEnv.cleanup());

const consent = { status: "active", source: "website", section: "Cubs", formType: "youth-activity-consent", formVersion: "stage2-2026-08", childName: "Alex Scout", childDOB: "2015-01-02", consentFrom: "2026-10-11", consentTo: "2027-08-31", submittedAt: serverTimestamp() };

test("public consent creation cannot forge a canonical member relationship", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(db, "consentApplications/public-ok"), consent));
  await assertFails(setDoc(doc(db, "consentApplications/public-forged"), { ...consent, memberId: "member-other" }));
  await assertFails(setDoc(doc(db, "consentApplications/public-reversed"), { ...consent, consentFrom: "2027-09-01" }));
  await assertFails(setDoc(doc(db, "consentApplications/public-impossible-end"), { ...consent, consentTo: "2026-02-30" }));
  await assertFails(setDoc(doc(db, "consentApplications/public-non-leap-day"), { ...consent, consentFrom: "2025-02-29", consentTo: "2025-03-01" }));
  await assertSucceeds(setDoc(doc(db, "consentApplications/public-leap-day"), { ...consent, consentFrom: "2024-02-29", consentTo: "2024-02-29" }));
  const missingStart = { ...consent };
  delete missingStart.consentFrom;
  await assertFails(setDoc(doc(db, "consentApplications/public-missing-start"), missingStart));
});

test("Scouter consent persistence rejects invalid validity ranges", async () => {
  await seed([["adminUsers/scouter-range", { active: true, role: "leader", sections: ["Scouts"] }]]);
  const db = testEnv.authenticatedContext("scouter-range", { email: "scouter@example.com" }).firestore();
  const scouterConsent = {
    status: "active", source: "website", section: "Scouts", formType: "scouter-es3-medical-advice",
    formVersion: "stage2-2026-08", submittedByUid: "scouter-range", submittedAt: serverTimestamp(),
    validityFrom: "2026-10-13", validityTo: "2027-08-31"
  };
  await assertSucceeds(setDoc(doc(db, "consentApplications/scouter-valid-range"), scouterConsent));
  await assertFails(setDoc(doc(db, "consentApplications/scouter-reversed-range"), { ...scouterConsent, validityFrom: "2027-09-01" }));
  await assertFails(setDoc(doc(db, "consentApplications/scouter-impossible-range"), { ...scouterConsent, validityFrom: "2026-02-30" }));
});

test("SW-309 profile sources are readable by UID owner only", async () => {
  await seed([
    ["adminUsers/scouter-1", { active: true, role: "leader", sections: ["Scouts"] }],
    ["adminUsers/scouter-2", { active: true, role: "leader", sections: ["Beavers"] }],
    ["leaderRegistrationRequests/scouter-1", { uid: "scouter-1", mobileNumber: "0861234567" }],
    ["leaderRegistrationRequests/scouter-2", { uid: "scouter-2", mobileNumber: "0869999999" }],
    ["members/member-own", { accountUid: "scouter-1", displayName: "Own Scouter", dateOfBirth: "1985-04-12", section: "Scouts", status: "active" }],
    ["members/member-other", { accountUid: "scouter-2", displayName: "Other Scouter", dateOfBirth: "1980-03-02", section: "Beavers", status: "active" }]
  ]);
  const db = testEnv.authenticatedContext("scouter-1", { email: "scouter-1@example.com" }).firestore();
  await assertSucceeds(getDoc(doc(db, "leaderRegistrationRequests/scouter-1")));
  await assertFails(getDoc(doc(db, "leaderRegistrationRequests/scouter-2")));
  const ownMembers = await assertSucceeds(getDocs(query(collection(db, "members"), where("accountUid", "==", "scouter-1"))));
  assert.equal(ownMembers.size, 1);
  assert.equal(ownMembers.docs[0].id, "member-own");
  await assertFails(getDoc(doc(db, "members/member-other")));
});

test("approved parent can create consent only for an explicitly linked member", async () => {
  await seed([
    ["members/member-own", { displayName: "Alex Scout", dateOfBirth: "2015-01-02", section: "Cubs", status: "active" }],
    ["members/member-other", { displayName: "Other Scout", dateOfBirth: "2015-02-03", section: "Cubs", status: "active" }],
    ["parentAccounts/parent-1", { uid: "parent-1", status: "approved", memberIds: ["member-own"], linkedSections: ["Cubs"] }]
  ]);
  const db = testEnv.authenticatedContext("parent-1", { email: "parent@example.com" }).firestore();
  await assertSucceeds(setDoc(doc(db, "consentApplications/parent-own"), { ...consent, memberId: "member-own" }));
  await assertFails(setDoc(doc(db, "consentApplications/parent-other"), { ...consent, memberId: "member-other" }));
});

test("SW-643 linked parent can save the optional second guardian mobile on an existing consent", async () => {
  const record = { ...consent, submittedAt: new Date(), memberId: "member-own", gpName: "Original GP" };
  await seed([
    ["members/member-own", { displayName: "Alex Scout", dateOfBirth: "2015-01-02", section: "Cubs", status: "active" }],
    ["members/member-other", { displayName: "Other Scout", dateOfBirth: "2015-02-03", section: "Cubs", status: "active" }],
    ["parentAccounts/parent-1", { uid: "parent-1", status: "approved", memberIds: ["member-own"], linkedSections: ["Cubs"] }],
    ["parentAccounts/parent-pending", { uid: "parent-pending", status: "pending", memberIds: ["member-own"], linkedSections: ["Cubs"] }],
    ["consentApplications/own-existing", record],
    ["consentApplications/other-existing", { ...record, memberId: "member-other" }]
  ]);
  const db = testEnv.authenticatedContext("parent-1").firestore();
  const own = doc(db, "consentApplications/own-existing");
  const audit = { parentUpdatedBy: "parent-1", updatedByParent: true, parentUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() };
  // Older consent records lack mobile2. Saving any existing form must accept
  // the editor's explicitly editable second-guardian contact field.
  await assertSucceeds(updateDoc(own, { ...audit, gpName: "Updated GP", mobile2: "" }));
  await assertSucceeds(updateDoc(own, { ...audit, parent2Name: "Second guardian", mobile2: "0861234567" }));
  const saved = await assertSucceeds(getDoc(own));
  assert.equal(saved.data().mobile2, "0861234567");
  assert.equal(saved.data().gpName, "Updated GP");
  await assertSucceeds(updateDoc(own, { ...audit, parent2Name: "", mobile2: "" }));
  await assertFails(updateDoc(doc(db, "consentApplications/other-existing"), { ...audit, mobile2: "0861234567" }));
  const pending = testEnv.authenticatedContext("parent-pending").firestore();
  await assertFails(updateDoc(doc(pending, "consentApplications/own-existing"), { ...audit, parentUpdatedBy: "parent-pending", mobile2: "0861234567" }));
  for (const forbidden of [{ childName: "Changed identity" }, { memberId: "member-other" }, { section: "Scouts" }, { status: "reviewed" }, { consentTo: "2025-01-01" }, { parentUpdatedBy: "another-parent" }]) {
    await assertFails(updateDoc(own, { ...audit, mobile2: "0861234567", ...forbidden }));
  }
});

test("only Super Admin can replace an existing canonical relationship with reconciliation metadata", async () => {
  await seed([
    ["members/member-old", { displayName: "Old Scout", dateOfBirth: "2015-01-02", section: "Cubs", status: "active" }],
    ["members/member-new", { displayName: "Alex Scout", dateOfBirth: "2015-01-02", section: "Cubs", status: "active" }],
    ["adminUsers/admin-1", { active: true, role: "admin", sections: ["Cubs"] }],
    ["adminUsers/super-1", { active: true, role: "super-admin", sections: ["Group"] }],
    ["consentApplications/consent-1", { ...consent, submittedAt: new Date(), memberId: "member-old" }]
  ]);
  const update = { memberId: "member-new", linkedBy: "super-1", linkedAt: serverTimestamp(), updatedAt: serverTimestamp(), reconciliationReason: "Verified against parent and DOB.", reconciledBy: "super-1", reconciledAt: serverTimestamp() };
  const adminDb = testEnv.authenticatedContext("admin-1", { email: "admin@example.com" }).firestore();
  await assertFails(updateDoc(doc(adminDb, "consentApplications/consent-1"), { ...update, linkedBy: "admin-1", reconciledBy: "admin-1" }));
  const superDb = testEnv.authenticatedContext("super-1", { email: "super@example.com" }).firestore();
  await assertSucceeds(updateDoc(doc(superDb, "consentApplications/consent-1"), update));
});


test("SW-605 linked consent follows the member's current authorized section after a transfer", async () => {
  await seed([
    ["members/member-other-cub", { section: "Cubs", sections: ["Cubs"], status: "active" }],
    ["members/member-moved", { displayName: "Alex Scout", dateOfBirth: "2015-01-02", section: "Cubs", sections: ["Cubs"], status: "active" }],
    ["adminUsers/cub-leader", { active: true, role: "leader", sections: ["Cubs"] }],
    ["adminUsers/beaver-leader", { active: true, role: "leader", sections: ["Beavers"] }],
    ["adminUsers/super-1", { active: true, role: "super-admin", sections: ["Group"] }],
    ["consentApplications/consent-moved", { ...consent, section: "Beavers", submittedAt: new Date(), memberId: "member-moved" }]
  ]);

  const cubDb = testEnv.authenticatedContext("cub-leader", { email: "cub@example.com" }).firestore();
  const record = await assertSucceeds(getDoc(doc(cubDb, "consentApplications/consent-moved")));
  assert.equal(record.data().section, "Beavers");
  assert.equal(record.data().consentTo, consent.consentTo);
  const linkedQuery = db => query(collection(db, "consentApplications"), where("memberId", "==", "member-moved"));
  assert.deepEqual((await assertSucceeds(getDocs(linkedQuery(cubDb)))).docs.map(item => item.id), ["consent-moved"]);

  const batchQuery = db => query(collection(db, "consentApplications"), where("memberId", "in", ["member-moved", "member-other-cub"]));
  assert.deepEqual((await assertSucceeds(getDocs(batchQuery(cubDb)))).docs.map(item => item.id), ["consent-moved"]);

  const oldSectionDb = testEnv.authenticatedContext("beaver-leader", { email: "beaver@example.com" }).firestore();
  await assertFails(getDoc(doc(oldSectionDb, "consentApplications/consent-moved")));
  await assertFails(getDocs(linkedQuery(oldSectionDb)));
  await assertFails(getDocs(batchQuery(oldSectionDb)));
  await assertFails(getDocs(query(collection(oldSectionDb, "consentApplications"), where("section", "==", "Beavers"))));
  await assertFails(updateDoc(doc(oldSectionDb, "consentApplications/consent-moved"), { status: "reviewed" }));

  const superDb = testEnv.authenticatedContext("super-1", { email: "super@example.com" }).firestore();
  await assertSucceeds(getDoc(doc(superDb, "consentApplications/consent-moved")));
});

test("SW-156 linked consent supports concurrent current sections and denies unrelated leaders", async () => {
  await seed([
    ["members/member-shared", { displayName: "Alex Scout", dateOfBirth: "2015-01-02", section: "Cubs", sections: ["Cubs", "Scouts"], status: "active" }],
    ["adminUsers/scout-leader", { active: true, role: "leader", sections: ["Scouts"] }],
    ["adminUsers/venture-leader", { active: true, role: "leader", sections: ["Ventures"] }],
    ["consentApplications/consent-shared", { ...consent, section: "Beavers", submittedAt: new Date(), memberId: "member-shared" }]
  ]);

  const scoutDb = testEnv.authenticatedContext("scout-leader", { email: "scout@example.com" }).firestore();
  await assertSucceeds(getDoc(doc(scoutDb, "consentApplications/consent-shared")));

  const ventureDb = testEnv.authenticatedContext("venture-leader", { email: "venture@example.com" }).firestore();
  await assertFails(getDoc(doc(ventureDb, "consentApplications/consent-shared")));
});


test("section lists expose unlinked youth consent and Scouter forms within scope", async () => {
  await seed([
    ["adminUsers/cub-leader", { active: true, role: "leader", sections: ["Cubs"] }],
    ["adminUsers/beaver-leader", { active: true, role: "leader", sections: ["Beavers"] }],
    ["consentApplications/unlinked", { ...consent, section: "Cubs", memberId: "", submittedAt: new Date() }],
    ["consentApplications/scouter", { formType: "scouter-es3-medical-advice", section: "Cubs", submittedByUid: "another-leader" }]
  ]);
  const cubs = testEnv.authenticatedContext("cub-leader").firestore();
  const beavers = testEnv.authenticatedContext("beaver-leader").firestore();
  const sectionQuery = (db, field, value) => query(collection(db, "consentApplications"),
    where("section", "==", "Cubs"), where(field, "==", value));
  for (const [field, value, expected] of [["memberId", "", "unlinked"], ["formType", "scouter-es3-medical-advice", "scouter"]]) {
    assert.deepEqual((await assertSucceeds(getDocs(sectionQuery(cubs, field, value)))).docs.map(item => item.id), [expected]);
    await assertFails(getDocs(sectionQuery(beavers, field, value)));
  }
});

test("SW-657 consent section experience is readable when signed in and writable only by Super Admin", async () => {
  await seed([
    ["adminUsers/super-settings", { active: true, role: "super-admin", sections: ["Group"] }],
    ["adminUsers/ordinary-settings", { active: true, role: "admin", sections: ["Group"] }]
  ]);
  const path = "siteSettings/parentConsentSectionExperience";
  const superDb = testEnv.authenticatedContext("super-settings").firestore();
  const ordinaryDb = testEnv.authenticatedContext("ordinary-settings").firestore();
  const parentDb = testEnv.authenticatedContext("parent-settings").firestore();
  await assertSucceeds(setDoc(doc(superDb, path), { version: "redesigned", updatedAt: serverTimestamp(), updatedBy: "super-settings" }));
  await assertSucceeds(getDoc(doc(parentDb, path)));
  await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), path)));
  await assertFails(setDoc(doc(parentDb, path), { version: "existing", updatedAt: serverTimestamp(), updatedBy: "parent-settings" }));
  await assertFails(setDoc(doc(ordinaryDb, path), { version: "existing", updatedAt: serverTimestamp(), updatedBy: "ordinary-settings" }));
  await assertFails(setDoc(doc(superDb, path), { version: "invalid", updatedAt: serverTimestamp(), updatedBy: "super-settings" }));
  await assertSucceeds(setDoc(doc(superDb, path), { version: "existing", updatedAt: serverTimestamp(), updatedBy: "super-settings" }));
});
