import { applicationErrorMessage } from "../services/applicationErrors.ts";
import LeaderDashboardHeader from "../components/admin/LeaderDashboardHeader";
import LeaderPageHeader from "../components/admin/LeaderPageHeader";
import {
    Alert, Box, Button, CircularProgress, Container, Dialog,
    DialogActions, DialogContent, DialogContentText, DialogTitle, Paper, Stack, TextField, Typography
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { recordAuditEvent } from "../services/auditLog";
import { loadMembers } from "../services/memberAdmin";
import type { MemberRecord } from "../services/memberAdmin";
import { linkConsentRecordsToMembers } from "../services/parentConsent";
import { loadParentAccounts, updateParentAccess } from "../services/parentPortal";
import type { ParentAccount, ParentAccessStatus } from "../services/parentPortal";
import { sortParentAccessRecords } from "../services/parentAccessLogic.ts";
import ParentAccessCard from "../components/admin/ParentAccessCard";
import { watchAttendanceExperience } from "../services/attendanceExperienceSettings";

type ParentDecision = { parent: ParentAccount; status: "approved" | "rejected" };

export default function ParentAccessManagement() {
    const [searchParams] = useSearchParams();
    const [redesigned, setRedesigned] = useState(false);
    useEffect(() => watchAttendanceExperience(version => setRedesigned(version === "redesigned"), () => setRedesigned(false), "parentAccessExperience"), []);
    const requestedParentUid = searchParams.get("parent") || "";
    const [parents, setParents] = useState<ParentAccount[]>([]);
    const [members, setMembers] = useState<MemberRecord[]>([]);
    const [selected, setSelected] = useState<Record<string, string[]>>({});
    const [activeParentUid, setActiveParentUid] = useState("");
    const [memberSearch, setMemberSearch] = useState("");
    const [parentSearch, setParentSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [workingUid, setWorkingUid] = useState("");
    const [decisionTarget, setDecisionTarget] = useState<ParentDecision | null>(null);
    const [revokeTarget, setRevokeTarget] = useState<ParentAccount | null>(null);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const load = async () => {
        setLoading(true); setError("");
        try {
            const [loadedParents, loadedMembers] = await Promise.all([loadParentAccounts(), loadMembers()]);
            setParents(loadedParents);
            setMembers(loadedMembers);
            setSelected(Object.fromEntries(loadedParents.map((parent) => [parent.uid, parent.memberIds])));
        } catch (loadError) {
            setError(applicationErrorMessage(loadError, "Unable to load parent management.", "ParentAccessManagement"));
        } finally { setLoading(false); }
    };
    useEffect(() => { void load(); }, []);
    useEffect(() => {
        if (requestedParentUid && parents.some((parent) => parent.uid === requestedParentUid)) {
            setActiveParentUid(requestedParentUid);
        }
    }, [parents, requestedParentUid]);
    useEffect(() => {
        if (!requestedParentUid || activeParentUid !== requestedParentUid) return;
        const frame = window.requestAnimationFrame(() => {
            document.getElementById(`parent-access-${requestedParentUid}`)?.scrollIntoView({ block: "center" });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [activeParentUid, requestedParentUid]);
    const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
    const filteredParents = useMemo(() => {
        const query = parentSearch.trim().toLowerCase();
        const matches = !query ? parents : parents.filter((parent) => {
            const children = parent.memberIds.map((id) => memberById.get(id)).filter((member): member is MemberRecord => Boolean(member));
            return [
                parent.displayName,
                parent.email,
                parent.status,
                parent.hasLeaderAccess ? "leader" : "",
                ...children.flatMap((member) => [member.displayName, member.section, member.status])
            ].join(" ").toLowerCase().includes(query);
        });
        return sortParentAccessRecords(matches);
    }, [parents, parentSearch, memberById]);

    const toggleParent = (uid: string) => { setActiveParentUid((current) => current === uid ? "" : uid); setMemberSearch(""); setError(""); };
    const toggleMember = (uid: string, memberId: string) => setSelected((current) => {
        const ids = current[uid] || [];
        return { ...current, [uid]: ids.includes(memberId) ? ids.filter((id) => id !== memberId) : [...ids, memberId] };
    });

    const save = async (parent: ParentAccount, status: ParentAccessStatus) => {
        const memberIds = selected[parent.uid] || [];
        if (status === "approved" && (memberIds.length === 0 || memberIds.some(id => !memberById.has(id)))) { setError("Confirm at least one member before approving parent access."); return; }
        const linkedSections = [...new Set(members.filter((member) => memberIds.includes(member.id)).map((member) => member.section).filter(Boolean))];
        setWorkingUid(parent.uid); setError(""); setMessage("");
        try {
            const linked = status === "approved" ? await linkConsentRecordsToMembers(memberIds) : 0;
            await updateParentAccess(parent.uid, status, memberIds, linkedSections);
            const action = status === "approved"
                ? parent.matchingLeaderStatus ? "Parent access approved and leader login linked" : "Parent access approved"
                : status === "revoked" ? "Parent access disabled" : "Parent access rejected";
            const description = status === "approved"
                ? parent.matchingLeaderStatus
                    ? `Approved parent access and linked ${memberIds.length} authoritative member record${memberIds.length === 1 ? "" : "s"} after explicitly confirming the matching Leader registration for the same login.`
                    : `Approved parent access and linked ${memberIds.length} authoritative member record${memberIds.length === 1 ? "" : "s"}. Requested-child matching was used only as review assistance.`
                : status === "revoked" ? "Disabled Parent Portal access while preserving the authoritative child relationships and all Leader access." : "Rejected parent access.";
            await recordAuditEvent({ category: "parent-access", action, targetId: parent.uid, targetLabel: parent.displayName || parent.email, section: linkedSections.join(", "), description });
            setMessage(`${parent.displayName || parent.email} access updated.${status === "approved" && parent.matchingLeaderStatus ? " Parent access is now attached to the same login as the matching Leader registration." : ""}${status === "approved" ? ` ${linked} existing consent record${linked === 1 ? " was" : "s were"} linked.` : ""}`);
            void load();
        } catch (saveError) {
            setError(applicationErrorMessage(saveError, "Unable to update parent access or link the consent records.", "ParentAccessManagement"));
        } finally { setWorkingUid(""); }
    };

    const requestDecision = (parent: ParentAccount, status: "approved" | "rejected") => {
        if (status === "approved" && ((selected[parent.uid] || []).length === 0 || (selected[parent.uid] || []).some(id => !memberById.has(id)))) { setError("Confirm at least one member before approving parent access."); return; }
        setError(""); setMessage(""); setDecisionTarget({ parent, status });
    };
    const confirmDecision = () => { if (!decisionTarget) return; const { parent, status } = decisionTarget; setDecisionTarget(null); void save(parent, status); };
    const confirmRevoke = () => { if (!revokeTarget) return; const parent = revokeTarget; setRevokeTarget(null); void save(parent, "revoked"); };
    const decisionMemberIds = decisionTarget ? selected[decisionTarget.parent.uid] || [] : [];
    const decisionSections = [...new Set(members.filter((member) => decisionMemberIds.includes(member.id)).map((member) => member.section).filter(Boolean))];

    return <Box sx={{ minHeight: "100vh", backgroundColor: "background.default", py: { xs: 4, md: 6 } }}>
        <Container maxWidth="xl" data-testid={redesigned ? "parent-management-redesigned" : "parent-management-existing"} sx={redesigned ? { px: { xs: 1.5, sm: 3 } } : undefined}>
            <LeaderDashboardHeader />
            <LeaderPageHeader title="Parent Management" />
            {message && <Alert severity="success" role="status" sx={{ mb: 3 }}>{message}</Alert>}
            {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
            <Alert severity="warning" sx={{ mb: 3 }}>Family relationships and matching emails never grant Parent Portal access. Only explicitly approved parent-child links are authoritative for Parent access.</Alert>
            <Paper variant="outlined" sx={{ p: redesigned ? 0 : 2.5, mb: redesigned ? 2 : 3, border: redesigned ? 0 : undefined }}>
                <TextField fullWidth label="Search parents" value={parentSearch} onChange={(event) => setParentSearch(event.target.value)} placeholder={redesigned ? "Parent, child, section or status" : "Parent name, child name, section or status"} />
            </Paper>
            {loading ? <Box sx={{ minHeight: 300, display: "grid", placeItems: "center" }}><CircularProgress aria-label="Loading parent accounts" /></Box> : <Box sx={{ display: "grid", gap: 2 }}>
                {requestedParentUid && !parents.some((parent) => parent.uid === requestedParentUid) && <Alert severity="warning" data-testid="parent-access-link-fallback">This parent access request is no longer available or is outside your authorised scope. Review the current Parent Access list instead.</Alert>}
                {parents.length === 0 && <Alert severity="info">No parent accounts have registered yet.</Alert>}
                {parents.length > 0 && filteredParents.length === 0 && <Alert severity="info">No parent accounts match this search.</Alert>}
                {filteredParents.map((parent) => {
                    return <ParentAccessCard key={parent.uid} {...{ parent, members, memberById, selected, activeParentUid, memberSearch, setMemberSearch, workingUid, redesigned, toggleParent, toggleMember, requestDecision, setRevokeTarget }} />;
                })}
            </Box>}
        </Container>
        <Dialog open={Boolean(decisionTarget)} onClose={() => setDecisionTarget(null)} aria-labelledby="parent-decision-dialog-title" fullWidth maxWidth="sm">
            <DialogTitle id="parent-decision-dialog-title">{decisionTarget?.status === "approved" ? decisionTarget.parent.matchingLeaderStatus ? "Approve and merge Parent access?" : "Approve parent access?" : "Reject parent access?"}</DialogTitle>
            <DialogContent>{decisionTarget?.status === "approved" ? <Stack spacing={2} sx={{ pt: 1 }}><Typography>Approve <strong>{decisionTarget.parent.displayName || decisionTarget.parent.email}</strong> for {decisionMemberIds.length} confirmed child record{decisionMemberIds.length === 1 ? "" : "s"}{decisionSections.length ? ` across ${decisionSections.join(", ")}` : ""}?</Typography>{redesigned && <Stack spacing={1}>{decisionMemberIds.map(id => { const member = memberById.get(id); return <Paper key={id} variant="outlined" sx={{ p: 1.5, overflowWrap: "anywhere" }}>{member ? `${member.displayName} · ${member.section} · ${member.status}` : "Unavailable member record"}</Paper>; })}</Stack>}{decisionTarget.parent.matchingLeaderStatus && <Alert severity="info"><strong>Leader registration match:</strong> status {decisionTarget.parent.matchingLeaderStatus}. Confirm this is the same person before attaching Parent access to the shared login.</Alert>}<Alert severity="warning">{decisionTarget.parent.matchingLeaderStatus ? "This explicitly attaches Parent access and the selected child links to the same authenticated login. Leader permissions are unchanged." : "Approval grants access only to the selected authoritative member records. Family membership and requested-child matches alone never grant access."}</Alert><Typography color="text.secondary">Only continue after verifying the parent/guardian identity and every selected child. A matching email never approves either access type automatically.</Typography></Stack> : <Stack spacing={2} sx={{ pt: 1 }}><Typography>Reject the access request from <strong>{decisionTarget?.parent.displayName || decisionTarget?.parent.email}</strong>?</Typography><Alert severity="warning">No child or section access will be granted.</Alert></Stack>}</DialogContent>
            <DialogActions sx={redesigned ? { flexWrap: "wrap", "& .MuiButton-root": { minHeight: 44 } } : undefined}><Button onClick={() => setDecisionTarget(null)}>Back to review</Button><Button variant="contained" color={decisionTarget?.status === "approved" ? "success" : "error"} onClick={confirmDecision}>{decisionTarget?.status === "approved" ? decisionTarget.parent.matchingLeaderStatus ? "Confirm Approval & Merge" : "Approve Access" : "Reject Access"}</Button></DialogActions>
        </Dialog>
        <Dialog open={Boolean(revokeTarget)} onClose={() => setRevokeTarget(null)} aria-labelledby="parent-revoke-dialog-title"><DialogTitle id="parent-revoke-dialog-title">Disable Parent access?</DialogTitle><DialogContent><DialogContentText>Disable Parent Portal access for {revokeTarget?.displayName || revokeTarget?.email}? Child relationships and audit history will be retained. {revokeTarget?.hasLeaderAccess ? "This person also has active Leader access, which will remain active." : "The Firebase identity will not be deleted."}</DialogContentText></DialogContent><DialogActions sx={redesigned ? { flexWrap: "wrap", "& .MuiButton-root": { minHeight: 44 } } : undefined}><Button onClick={() => setRevokeTarget(null)}>Cancel</Button><Button color="error" variant="contained" onClick={confirmRevoke}>Disable Parent Access</Button></DialogActions></Dialog>
    </Box>;
}
