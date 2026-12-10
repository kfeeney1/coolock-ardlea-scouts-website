import { applicationErrorMessage, reportApplicationError } from "../services/applicationErrors.ts";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { Alert, Box, Button, CircularProgress, Container, Stack } from "@mui/material";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import LeaderDashboardHeader from "../components/admin/LeaderDashboardHeader";
import LeaderPageHeader from "../components/admin/LeaderPageHeader";
import MemberRecordLayout from "../components/admin/MemberRecordLayout";
import MemberStatusLifecycleDialog from "../components/admin/MemberStatusLifecycleDialog";
import { loadMemberConsentSummaries, loadMemberLifecycleHistory, loadMembers, updateMember, type MemberConsentSummary, type MemberLifecycleHistoryRecord, type MemberRecord, type MemberStatus } from "../services/memberAdmin";
import { disableParentPortalAccess } from "../services/parentManagement";
import { parentLifecycleCandidates, type ParentLifecycleCandidate } from "../services/parentLifecycleLogic";
import { loadParentAccounts } from "../services/parentPortal";
import { loadRoverManagementCandidates, setManagedRoverMembership, type RoverManagementCandidate } from "../services/roverMembershipManagement";
import { matchesRoverAdultIdentity } from "../services/roverMembershipLogic";

export default function MemberRecordPage() {
  const { memberId = "" } = useParams();
  const location = useLocation();
  const returnTo = typeof (location.state as { familyReturnTo?: unknown } | null)?.familyReturnTo === "string" ? (location.state as { familyReturnTo: string }).familyReturnTo : "/leader/members";
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [draft, setDraft] = useState<MemberRecord | null>(null);
  const [history, setHistory] = useState<MemberLifecycleHistoryRecord[]>([]);
  const [consents, setConsents] = useState<MemberConsentSummary[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [consentError, setConsentError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusConfirmationOpen, setStatusConfirmationOpen] = useState(false);
  const [lifecycleCandidates, setLifecycleCandidates] = useState<ParentLifecycleCandidate[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [roverCandidates, setRoverCandidates] = useState<RoverManagementCandidate[]>([]);
  const [roverSaving, setRoverSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    setHistoryError("");
    setConsentError("");
    setStatusConfirmationOpen(false);
    setLifecycleCandidates([]);
    try {
      const loadedMembers = await loadMembers();
      setMembers(loadedMembers);
      const found = loadedMembers.find((item) => item.id === memberId) ?? null;
      if (!found) {
        setMember(null);
        setDraft(null);
        setError("This member record is unavailable or outside your assigned sections.");
        return;
      }
      setMember(found);
      setDraft({ ...found });
      const [historyResult, consentResult] = await Promise.allSettled([
        loadMemberLifecycleHistory(found.id),
        loadMemberConsentSummaries(found)
      ]);
      if (historyResult.status === "fulfilled") {
        setHistory(historyResult.value);
        setHistoryError("");
      } else {
        setHistory([]);
        setHistoryError(applicationErrorMessage(historyResult.reason, "Membership history could not be loaded.", "MemberRecordPage"));
        reportApplicationError(historyResult.reason, { area: "MemberRecordPage", operation: "Load member lifecycle history" });
      }
      if (consentResult.status === "fulfilled") {
        setConsents(consentResult.value);
        setConsentError("");
      } else {
        setConsents([]);
        setConsentError(applicationErrorMessage(consentResult.reason, "Consent indicators could not be loaded.", "MemberRecordPage"));
        reportApplicationError(consentResult.reason, { area: "MemberRecordPage", operation: "Load member consent summaries" });
      }
    } catch (loadError) {
      setError(applicationErrorMessage(loadError, "Unable to load this member record.", "MemberRecordPage"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [memberId]);

  useEffect(() => {
    void loadRoverManagementCandidates()
      .then(setRoverCandidates)
      .catch((candidateError) => {
        reportApplicationError(candidateError, { area: "MemberRecordPage", operation: "Load Rover management candidates" });
        setRoverCandidates([]);
      });
  }, []);

  const endRoverMembership = async () => {
    if (!member) return;
    const candidate = roverCandidates.find((item) => matchesRoverAdultIdentity(
      member,
      { displayName: item.displayName, email: item.email }
    ));
    const targetUid = member.accountUid || candidate?.uid;
    if (!targetUid) {
      setError("This Rover membership cannot be managed from the current account or permission scope.");
      return;
    }

    setRoverSaving(true);
    setError("");
    setMessage("");
    try {
      await setManagedRoverMembership(targetUid, false, member.id);
      const refreshed = await loadMembers();
      setMembers(refreshed);
      const updated = refreshed.find((item) => item.id === member.id);
      if (!updated) {
        setMember(null);
        setDraft(null);
        setMessage("Rover membership ended and the member record is no longer in your section scope.");
        return;
      }
      setMember(updated);
      setDraft({ ...updated });
      setMessage("Rover membership ended. The member record, history and unrelated roles are preserved.");
      const [historyResult, consentResult] = await Promise.allSettled([
        loadMemberLifecycleHistory(updated.id),
        loadMemberConsentSummaries(updated)
      ]);
      if (historyResult.status === "fulfilled") {
        setHistory(historyResult.value);
        setHistoryError("");
      } else {
        setHistory([]);
        setHistoryError(applicationErrorMessage(historyResult.reason, "Membership history could not be loaded.", "MemberRecordPage"));
        reportApplicationError(historyResult.reason, { area: "MemberRecordPage", operation: "Refresh member lifecycle history" });
      }
      if (consentResult.status === "fulfilled") {
        setConsents(consentResult.value);
        setConsentError("");
      } else {
        setConsents([]);
        setConsentError(applicationErrorMessage(consentResult.reason, "Consent indicators could not be loaded.", "MemberRecordPage"));
        reportApplicationError(consentResult.reason, { area: "MemberRecordPage", operation: "Refresh member consent summaries" });
      }
    } catch (failure) {
      setError(applicationErrorMessage(failure, "Unable to end Rover membership.", "MemberRecordPage"));
    } finally {
      setRoverSaving(false);
    }
  };

  const refreshFamily = async () => {
    const loadedMembers = await loadMembers();
    setMembers(loadedMembers);
    const found = loadedMembers.find((item) => item.id === memberId) ?? null;
    if (!found) {
      setMember(null);
      setDraft(null);
      setError("This member record is unavailable or outside your assigned sections.");
      return;
    }
    setMember(found);
    setDraft({ ...found });
    setMessage("Family relationship updated.");
  };

  const prepareLifecycleCandidates = async (nextStatus: MemberStatus) => {
    if (!member || nextStatus === "active") return [];
    try {
      const parents = await loadParentAccounts();
      return parentLifecycleCandidates(parents, members, member.id, nextStatus);
    } catch (parentError) {
      reportApplicationError(parentError, { area: "MemberRecordPage", operation: "Unable to evaluate linked parent lifecycle" });
      return [];
    }
  };

  const save = async (statusConfirmed = false, disableParents = false) => {
    if (!member || !draft) return;
    if (draft.displayNameMode === "custom" && !draft.displayName.trim()) return setError("Custom display name is required.");
    if (!statusConfirmed && draft.status !== member.status) {
      setError("");
      setMessage("");
      setLifecycleCandidates(await prepareLifecycleCandidates(draft.status));
      setStatusConfirmationOpen(true);
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await updateMember(member.id, {
        firstName: draft.firstName, lastName: draft.lastName, displayName: draft.displayName,
        dateOfBirth: draft.dateOfBirth, section: draft.section, sections: draft.sections, parentName: draft.parentName,
        sectionRoles: draft.sectionRoles,
        emailAddress: draft.emailAddress, mobileNumber: draft.mobileNumber,
        emergencyContactName: draft.emergencyContactName, emergencyContactPhone: draft.emergencyContactPhone,
        status: draft.status, displayNameMode: draft.displayNameMode
      });
      const persistedMembers = await loadMembers();
      const updated = persistedMembers.find((item) => item.id === member.id);
      if (!updated) {
        // A source-section leader legitimately loses visibility after transferring
        // the member wholly out of their assigned section. updateMember only
        // resolves after Firestore confirms the authoritative write/history batch.
        setMembers(persistedMembers);
        setMember(null);
        setDraft(null);
        setHistory([]);
        setConsents([]);
        setLifecycleCandidates([]);
        setMessage("Member transferred successfully. The member is now outside your assigned sections.");
        return;
      }
      setMember(updated);
      setDraft(updated);
      setMembers(persistedMembers);
      const [historyResult, consentResult] = await Promise.allSettled([
        loadMemberLifecycleHistory(member.id),
        loadMemberConsentSummaries(updated)
      ]);
      if (historyResult.status === "fulfilled") {
        setHistory(historyResult.value);
        setHistoryError("");
      } else {
        setHistory([]);
        setHistoryError(applicationErrorMessage(historyResult.reason, "Membership history could not be loaded.", "MemberRecordPage"));
        reportApplicationError(historyResult.reason, { area: "MemberRecordPage", operation: "Refresh member lifecycle history" });
      }
      if (consentResult.status === "fulfilled") {
        setConsents(consentResult.value);
        setConsentError("");
      } else {
        setConsents([]);
        setConsentError(applicationErrorMessage(consentResult.reason, "Consent indicators could not be loaded.", "MemberRecordPage"));
        reportApplicationError(consentResult.reason, { area: "MemberRecordPage", operation: "Refresh member consent summaries" });
      }

      if (disableParents && lifecycleCandidates.length > 0) {
        const results = await Promise.allSettled(lifecycleCandidates.map(({ parent }) => disableParentPortalAccess(
          parent,
          `Parent access disabled after ${updated.displayName} changed from ${member.status} to ${updated.status} and no other explicitly linked active child remained.`
        )));
        const failed = results.filter((result) => result.status === "rejected").length;
        if (failed > 0) {
          setMessage("Member details updated.");
          setError(`Member status was updated, but ${failed} linked parent account${failed === 1 ? " could" : "s could"} not be disabled. Review Parent Management.`);
          setLifecycleCandidates([]);
          return;
        }
      }
      setMessage(disableParents && lifecycleCandidates.length > 0 ? "Member status and selected Parent Portal access updated." : "Member details updated.");
      setLifecycleCandidates([]);
    } catch (saveError) {
      setError(applicationErrorMessage(saveError, "Unable to update the member record.", "MemberRecordPage"));
    } finally {
      setSaving(false);
    }
  };

  const confirmStatusChange = (disableParents: boolean) => {
    setStatusConfirmationOpen(false);
    void save(true, disableParents);
  };

  return <Box sx={{ minHeight: "100vh", backgroundColor: "background.default", py: { xs: 2, md: 3 } }}>
    <Container maxWidth="xl">
      <LeaderDashboardHeader />
      <Button component={Link} to={returnTo} startIcon={<ArrowBackIcon />} sx={{ mb: 2, minHeight: 44 }}>Back to Member Management</Button>
      {(loading || !draft || !member) && <LeaderPageHeader title="Member Record" />}
      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
      {message && <Alert severity="success" sx={{ mb: 3 }}>{message}</Alert>}
      {loading ? <Box sx={{ minHeight: 300, display: "grid", placeItems: "center" }}><CircularProgress color="success" aria-label="Loading member record" /></Box> : draft && member && <Stack spacing={3}>
        <MemberRecordLayout member={member} draft={draft} members={members} history={history} consents={consents}
          historyError={historyError} consentError={consentError} memberPath={location.pathname}
          saving={saving} roverSaving={roverSaving}
          canEndRoverMembership={Boolean(member.sections.includes("Rovers") && member.status === "active" && (member.accountUid || roverCandidates.some((candidate) => matchesRoverAdultIdentity(member, { displayName: candidate.displayName, email: candidate.email }))))}
          setDraft={setDraft} save={() => void save()} endRoverMembership={() => void endRoverMembership()} refreshFamily={refreshFamily} />
      </Stack>}

      <MemberStatusLifecycleDialog
        open={Boolean(statusConfirmationOpen && member && draft)}
        member={draft}
        previousStatus={member?.status || null}
        candidates={lifecycleCandidates}
        saving={saving}
        onCancel={() => setStatusConfirmationOpen(false)}
        onMemberOnly={() => confirmStatusChange(false)}
        onMemberAndParents={() => confirmStatusChange(true)}
      />
    </Container>
  </Box>;
}
