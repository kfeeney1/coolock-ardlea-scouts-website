import { memberForm, renderMemberResults, consentIndicators, RoverMembershipDialog, memberStatuses, statusLabel } from "../components/admin/MemberManagementPanels";
import { reportApplicationError, applicationErrorMessage } from "../services/applicationErrors.ts";
import LeaderDashboardHeader from "../components/admin/LeaderDashboardHeader";
import LeaderPageHeader from "../components/admin/LeaderPageHeader";
import FamilyRelationshipsPanel from "../components/admin/FamilyRelationshipsPanel";
import MemberStatusLifecycleDialog from "../components/admin/MemberStatusLifecycleDialog";
import BulkMemberSectionTransfer from "../components/admin/BulkMemberSectionTransfer";
import { Alert, Box, Button, Container, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Paper, Select, Stack, TextField, Typography } from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { createMember, loadMemberConsentSummaries, loadMembers, updateMember } from "../services/memberAdmin";
import type { CreateMemberInput, MemberConsentSummary, MemberRecord, MemberStatus } from "../services/memberAdmin";
import { loadRoverManagementCandidates, setManagedRoverMembership, type RoverManagementCandidate } from "../services/roverMembershipManagement";
import { matchesRoverAdultIdentity } from "../services/roverMembershipLogic";
import { filterMemberRecords } from "../services/memberManagementLogic";
import { disableParentPortalAccess } from "../services/parentManagement";
import { parentLifecycleCandidates } from "../services/parentLifecycleLogic";
import type { ParentLifecycleCandidate } from "../services/parentLifecycleLogic";
import { loadParentAccounts } from "../services/parentPortal";
import { moveToUiTargetAfterRender } from "../services/uiTargeting";
import { YOUTH_ROLES_BY_SECTION, filterMembersBySectionRole } from "../services/memberYouthRoles";
import { loadConsentAdminRecords } from "../services/consentAdmin";

const sections = ["all", "Beavers", "Cubs", "Scouts", "Ventures", "Rovers", "Group", "Other"];
const emptyMember: CreateMemberInput = { firstName: "", lastName: "", displayName: "", dateOfBirth: "", section: "", sections: [], sectionRoles: {}, parentName: "", emailAddress: "", mobileNumber: "", emergencyContactName: "", emergencyContactPhone: "", status: "active", displayNameMode: "auto" };

export default function MemberManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get("status");
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [medicalConsentByMember, setMedicalConsentByMember] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [memberLoadError, setMemberLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [sectionFilter, setSectionFilter] = useState(searchParams.get("section") || "all");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<MemberStatus | "all">(initialStatus === "all" || memberStatuses.includes(initialStatus as MemberStatus) ? initialStatus as MemberStatus | "all" : "active");
  const [selected, setSelected] = useState<MemberRecord | null>(null);
  const [draft, setDraft] = useState<MemberRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusConfirmationOpen, setStatusConfirmationOpen] = useState(false);
  const [lifecycleCandidates, setLifecycleCandidates] = useState<ParentLifecycleCandidate[]>([]);
  const [consents, setConsents] = useState<MemberConsentSummary[]>([]);
  const [loadingConsents] = useState(false);
  const [consentLoadError] = useState<unknown>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addDraft, setAddDraft] = useState<CreateMemberInput>({ ...emptyMember });
  const [creating, setCreating] = useState(false);
  const [addError, setAddError] = useState("");
  const [roverCandidates, setRoverCandidates] = useState<RoverManagementCandidate[]>([]);
  const [roverOpen, setRoverOpen] = useState(false);
  const [roverSavingUid, setRoverSavingUid] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setMemberLoadError(null);
    try {
      const loadedMembers = await loadMembers();
      setMembers(loadedMembers);
      try {
        const consentRecords = await loadConsentAdminRecords();
        const medicalMap: Record<string, string> = {};
        consentRecords.forEach((record) => {
          if (record.memberId && (record.hasMedicalAlert || record.hasMedicationManagement) && !medicalMap[record.memberId]) medicalMap[record.memberId] = record.id;
        });
        setMedicalConsentByMember(medicalMap);
      } catch (medicalError) {
        reportApplicationError(medicalError, { area: "MemberManagement", operation: "Load medical quick-access status" });
        setMedicalConsentByMember({});
      }
    } catch (error) {
      reportApplicationError(error, { area: "MemberManagement", operation: "Unable to load members" }); setMemberLoadError(error);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const loadRoverCandidates = useCallback(async () => {
    try { setRoverCandidates(await loadRoverManagementCandidates()); }
    catch (error) { reportApplicationError(error, { area: "MemberManagement", operation: "Load Rover management candidates" }); setRoverCandidates([]); }
  }, []);
  useEffect(() => { void loadRoverCandidates(); }, [loadRoverCandidates]);
  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set("q", search);
    if (sectionFilter !== "all") next.set("section", sectionFilter);
    if (statusFilter !== "active") next.set("status", statusFilter);
    setSearchParams(next, { replace: true });
  }, [search, sectionFilter, statusFilter, setSearchParams]);
  const visibleMembers = useMemo(() => filterMembersBySectionRole(filterMemberRecords(members, sectionFilter, statusFilter, search), sectionFilter, roleFilter), [members, sectionFilter, statusFilter, search, roleFilter]);
  const counts = useMemo(() => ({ total: members.length, active: members.filter((m) => m.status === "active").length, inactive: members.filter((m) => m.status === "inactive").length, left: members.filter((m) => m.status === "left").length }), [members]);
  const summary: Array<[string, number, MemberStatus | "all"]> = [["Total", counts.total, "all"], ["Active", counts.active, "active"], ["Inactive", counts.inactive, "inactive"], ["Left", counts.left, "left"]];
  const selectStatus = (status: MemberStatus | "all") => {
    setStatusFilter(status);
    moveToUiTargetAfterRender("member-results", { focus: true });
    window.setTimeout(() => moveToUiTargetAfterRender("member-results", { focus: true }), 100);
  };
  const closeMember = () => { setStatusConfirmationOpen(false); setLifecycleCandidates([]); setSelected(null); setDraft(null); };
  const refreshSelectedMember = async () => { if (!selected) return; const refreshed = await loadMembers(); setMembers(refreshed); const next = refreshed.find((member) => member.id === selected.id) || null; if (next) { setSelected(next); setDraft({ ...next }); setMessage("Family relationship updated."); } else closeMember(); };
  const prepareLifecycleCandidates = async (memberId: string, nextStatus: MemberStatus) => { if (nextStatus === "active") return []; try { return parentLifecycleCandidates(await loadParentAccounts(), members, memberId, nextStatus); } catch (failure) { reportApplicationError(failure, { area: "Members", operation: "Check optional parent lifecycle actions" }); return []; } };
  const save = async (statusConfirmed = false, disableParents = false) => { if (!selected || !draft) return; if (draft.displayNameMode === "custom" && !draft.displayName.trim()) return setSaveError("Custom display name is required."); if (!statusConfirmed && draft.status !== selected.status) { setLifecycleCandidates(await prepareLifecycleCandidates(selected.id, draft.status)); setStatusConfirmationOpen(true); return; } setSaving(true); setSaveError(""); setMessage(""); try { await updateMember(selected.id, { firstName: draft.firstName, lastName: draft.lastName, displayName: draft.displayName, dateOfBirth: draft.dateOfBirth, section: draft.section, sections: draft.sections, sectionRoles: draft.sectionRoles, parentName: draft.parentName, emailAddress: draft.emailAddress, mobileNumber: draft.mobileNumber, emergencyContactName: draft.emergencyContactName, emergencyContactPhone: draft.emergencyContactPhone, status: draft.status, displayNameMode: draft.displayNameMode }); const persistedMembers = await loadMembers(); const updated = persistedMembers.find((member) => member.id === selected.id); if (!updated) { setMembers(persistedMembers); setSelected(null); setDraft(null); setConsents([]); setLifecycleCandidates([]); setMessage("Member transferred successfully. The member is now outside your assigned sections."); return; } setMembers(persistedMembers); setSelected(updated); setDraft(updated); setConsents(await loadMemberConsentSummaries(updated)); if (disableParents && lifecycleCandidates.length > 0) await Promise.allSettled(lifecycleCandidates.map(({ parent }) => disableParentPortalAccess(parent, `Parent access disabled after ${updated.displayName} changed status and no other explicitly linked active child remained.`))); setMessage("Member details updated and verified."); setLifecycleCandidates([]); } catch (error) { setSaveError(applicationErrorMessage(error, "Unable to update the member record.", "MemberManagement")); } finally { setSaving(false); } };
  const confirmStatusChange = (disableParents: boolean) => { setStatusConfirmationOpen(false); void save(true, disableParents); };
  const manageRover = async (candidate: RoverManagementCandidate) => {
    setRoverSavingUid(candidate.uid); setSaveError(""); setMessage("");
    try {
      await setManagedRoverMembership(candidate.uid, !candidate.roverActive);
      setRoverCandidates((current) => current.map((item) => item.uid === candidate.uid
        ? { ...item, roverActive: !candidate.roverActive }
        : item));
      void Promise.all([load(), loadRoverCandidates()]);
      setMessage(candidate.roverActive ? "Rover membership ended without changing unrelated roles." : "Rover membership added without changing unrelated roles.");
    } catch (error) {
      setSaveError(applicationErrorMessage(error, "Unable to update Rover membership.", "MemberManagement"));
    } finally { setRoverSavingUid(""); }
  };
  const endRoverMembershipFromMember = async () => {
    if (!selected || !draft) return;
    const candidate = roverCandidates.find((item) => matchesRoverAdultIdentity(
      draft,
      { displayName: item.displayName, email: item.email }
    ));
    const targetUid = draft.accountUid || candidate?.uid;
    if (!targetUid) {
      setSaveError("This Rover membership cannot be managed from the current account or permission scope.");
      return;
    }
    setRoverSavingUid(targetUid); setSaveError(""); setMessage("");
    try {
      await setManagedRoverMembership(targetUid, false, selected.id);
      const refreshed = await loadMembers();
      setMembers(refreshed);
      const updated = refreshed.find((member) => member.id === selected.id);
      if (!updated) {
        closeMember();
        setMessage("Rover membership ended and the member record is no longer in your section scope.");
        return;
      }
      setSelected(updated); setDraft({ ...updated });
      setConsents(await loadMemberConsentSummaries(updated));
      await loadRoverCandidates();
      setMessage("Rover membership ended. The member record, history and unrelated roles are preserved.");
    } catch (error) {
      setSaveError(applicationErrorMessage(error, "Unable to end Rover membership.", "MemberManagement"));
    } finally { setRoverSavingUid(""); }
  };
  const addMember = async () => { setAddError(""); if (addDraft.displayNameMode === "custom" && !addDraft.displayName.trim()) return setAddError("Custom display name is required."); if (!addDraft.section) return setAddError("Select the member's section."); setCreating(true); try { await createMember(addDraft); setAddOpen(false); setAddDraft({ ...emptyMember }); await load(); } catch (failure) { setAddError(applicationErrorMessage(failure, "Unable to create the member record.", "MemberManagement")); } finally { setCreating(false); } };
  return <Box data-testid="page-member-management" sx={{ minHeight: "100vh", backgroundColor: "background.default", py: { xs: 4, md: 6 } }}><Container maxWidth="xl"><LeaderDashboardHeader /><LeaderPageHeader title="Member Management" actions={<Stack direction={{ xs: "column", sm: "row" }} spacing={1}>{roverCandidates.length > 0 && <Button variant="outlined" color="secondary" onClick={() => setRoverOpen(true)}>Manage Rovers</Button>}<Button variant="contained" color="secondary" onClick={() => { setAddDraft({ ...emptyMember }); setAddError(""); setAddOpen(true); }}>Add Member</Button></Stack>} />{message && !selected && <Alert severity="success" sx={{ mb: 3 }}>{message}</Alert>}<Box role="group" aria-label="Member status summary" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" }, gap: 2, mb: 3 }}>{summary.map(([label, value, status]) => <Paper key={label} variant="outlined" role="button" tabIndex={0} aria-pressed={statusFilter === status} onClick={() => selectStatus(status)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectStatus(status); } }} sx={{ p: 2.5, textAlign: "center", cursor: "pointer", borderWidth: statusFilter === status ? 2 : 1 }}><Typography variant="h4" color="secondary">{value}</Typography><Typography variant="body2">{label}</Typography></Paper>)}</Box><Paper elevation={2} sx={{ p: 3, mb: 3 }}><Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "2fr 1fr 1fr" }, gap: 2 }}><TextField label="Search members" value={search} onChange={(e) => setSearch(e.target.value)} /><FormControl><InputLabel id="member-section-filter-label">Section</InputLabel><Select labelId="member-section-filter-label" label="Section" value={sectionFilter} onChange={(e) => { setSectionFilter(e.target.value); setRoleFilter(""); }}>{sections.map((s) => <MenuItem key={s} value={s}>{s === "all" ? "All Sections" : s}</MenuItem>)}</Select></FormControl>{sectionFilter !== "all" && YOUTH_ROLES_BY_SECTION[sectionFilter] && <FormControl><InputLabel id="member-role-filter-label">Role</InputLabel><Select labelId="member-role-filter-label" label="Role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}><MenuItem value="">All {sectionFilter}</MenuItem>{YOUTH_ROLES_BY_SECTION[sectionFilter].map((role) => <MenuItem key={role} value={role}>{role}{role === "Executive Committee" ? "" : role.endsWith("s") ? "" : "s"}</MenuItem>)}</Select></FormControl>}<FormControl><InputLabel id="member-status-filter-label">Status</InputLabel><Select labelId="member-status-filter-label" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as MemberStatus | "all")}><MenuItem value="all">All Statuses</MenuItem>{memberStatuses.map((s) => <MenuItem key={s} value={s}>{statusLabel(s)}</MenuItem>)}</Select></FormControl></Box></Paper>{!loading && !memberLoadError && members.length > 0 && <BulkMemberSectionTransfer members={members} visibleMembers={visibleMembers} onTransferred={load} />}<Box id="member-results" role="region" aria-label="Member results" tabIndex={-1}>{renderMemberResults({ loading, memberLoadError, load, members, visibleMembers, roverCandidates, medicalConsentByMember, searchParams })}</Box><Dialog open={Boolean(selected && draft)} onClose={closeMember} maxWidth="lg" fullWidth>{selected && draft && <><DialogTitle>Member — {draft.displayName}</DialogTitle><DialogContent dividers>{saveError && <Alert severity="error" sx={{ mb: 2 }}>{saveError}</Alert>}{message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}<Typography variant="h5" color="secondary" sx={{ mb: 2 }}>Member Details</Typography>{memberForm(draft, (value) => setDraft({ ...draft, ...value }))}{selected.sections.includes("Rovers") && selected.status === "active" && <Paper variant="outlined" sx={{ mt: 3, p: 2 }} data-testid="member-rover-membership-actions"><Typography sx={{ fontWeight: 700, mb: 1 }}>Rover membership</Typography><Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>End this member's Rover membership while preserving their member record, history and any other section memberships.</Typography><Button variant="outlined" color="warning" disabled={Boolean(roverSavingUid)} onClick={() => void endRoverMembershipFromMember()}>{roverSavingUid === (draft.accountUid || roverCandidates.find((candidate) => matchesRoverAdultIdentity(draft, { displayName: candidate.displayName, email: candidate.email }))?.uid) ? "Saving..." : "End Rover Membership"}</Button></Paper>}<Typography variant="h5" color="secondary" sx={{ mt: 4, mb: 2 }}>Family / Siblings</Typography><FamilyRelationshipsPanel member={selected} members={members} onChanged={refreshSelectedMember} /><Typography variant="h5" color="secondary" sx={{ mt: 4, mb: 2 }}>Consent Indicators</Typography>{consentIndicators({ loadingConsents, consentLoadError, consents })}</DialogContent><DialogActions><Button onClick={closeMember}>Close</Button><Button variant="contained" color="success" disabled={saving} onClick={() => void save()}>{saving ? "Saving..." : "Save Member"}</Button></DialogActions></>}</Dialog><MemberStatusLifecycleDialog open={Boolean(statusConfirmationOpen && selected && draft)} member={draft} previousStatus={selected?.status || null} candidates={lifecycleCandidates} saving={saving} onCancel={() => setStatusConfirmationOpen(false)} onMemberOnly={() => confirmStatusChange(false)} onMemberAndParents={() => confirmStatusChange(true)} /><Dialog open={addOpen} onClose={() => !creating && setAddOpen(false)} maxWidth="md" fullWidth><DialogTitle>Add Existing Member</DialogTitle><DialogContent dividers>{addError && <Alert severity="error" sx={{ mb: 3 }}>{addError}</Alert>}{memberForm(addDraft, setAddDraft)}</DialogContent><DialogActions><Button disabled={creating} onClick={() => setAddOpen(false)}>Cancel</Button><Button variant="contained" color="success" disabled={creating} onClick={() => void addMember()}>{creating ? "Adding..." : "Add Member"}</Button></DialogActions></Dialog><RoverMembershipDialog roverOpen={roverOpen} roverSavingUid={roverSavingUid} setRoverOpen={setRoverOpen} saveError={saveError} roverCandidates={roverCandidates} manageRover={manageRover} /></Container></Box>;
}
