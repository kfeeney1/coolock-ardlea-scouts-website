import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, Paper, Stack, TextField, Typography } from "@mui/material";
import type { MemberRecord } from "../../services/memberAdmin";
import type { ParentAccount } from "../../services/parentPortal";
import { matchParentChildRequest } from "../../services/parentChildMatching";
import { formatDateOnly } from "../../services/consentManagementLogic";

const memberStatusColor = (status: MemberRecord["status"]): "success" | "warning" | "default" =>
    status === "active" ? "success" : status === "inactive" ? "warning" : "default";

type Props = {
    parent: ParentAccount; members: MemberRecord[]; memberById: Map<string, MemberRecord>;
    selected: Record<string, string[]>; activeParentUid: string; memberSearch: string;
    setMemberSearch: (value: string) => void; workingUid: string; redesigned: boolean;
    toggleParent: (uid: string) => void; toggleMember: (uid: string, memberId: string) => void;
    requestDecision: (parent: ParentAccount, status: "approved" | "rejected") => void;
    setRevokeTarget: (parent: ParentAccount) => void;
};
export default function ParentAccessCard({ parent, members, memberById, selected, activeParentUid, memberSearch, setMemberSearch, workingUid, redesigned, toggleParent, toggleMember, requestDecision, setRevokeTarget }: Props) {
    const isActive = activeParentUid === parent.uid;
    const linkedIds = selected[parent.uid] || [];
    const canApprove = linkedIds.length > 0 && linkedIds.every(id => memberById.has(id));
    const query = isActive ? memberSearch.trim().toLowerCase() : "";
    const manualMatches = query ? members.filter((member) => `${member.displayName} ${member.section}`.toLowerCase().includes(query)).slice(0, 30) : [];
    const childMatches = parent.requestedChildren.map((request) => matchParentChildRequest(request, members));
    const actions = <Stack direction={redesigned ? { xs: "column", sm: "row" } : "column"} useFlexGap={redesigned} spacing={1} sx={{ minWidth: redesigned ? 0 : 190, width: redesigned ? "100%" : undefined, flexWrap: redesigned ? "wrap" : undefined, "& .MuiButton-root": redesigned ? { minHeight: 44 } : undefined }}>
                {!redesigned && <Button variant={isActive ? "contained" : "outlined"} color="secondary" aria-expanded={isActive} onClick={() => toggleParent(parent.uid)}>{isActive ? "Close Child Linking" : "Manage Linked Children"}</Button>}
                {parent.status !== "approved" && <><Button variant="contained" color="success" disabled={workingUid === parent.uid || !canApprove} aria-describedby={!canApprove ? `parent-approval-help-${parent.uid}` : undefined} onClick={() => requestDecision(parent, "approved")}>{parent.matchingLeaderStatus ? "Approve & Merge Access" : parent.status === "revoked" ? "Re-enable Parent Access" : "Approve Access"}</Button>{!canApprove && <Typography id={`parent-approval-help-${parent.uid}`} variant="caption" color="text.secondary">{linkedIds.length ? "Review unavailable child records before approving access." : "Link at least one child before approving access."}</Typography>}</>}
                {parent.status === "approved" ? <Button variant="outlined" color="error" disabled={workingUid === parent.uid} onClick={() => setRevokeTarget(parent)}>Disable Parent Access</Button> : parent.status !== "revoked" && <Button variant="outlined" color="error" disabled={workingUid === parent.uid} onClick={() => requestDecision(parent, "rejected")}>Reject Access</Button>}
            </Stack>;
    return <Paper id={`parent-access-${parent.uid}`} data-testid={`parent-access-${parent.uid}`} variant="outlined" sx={{ p: redesigned ? { xs: 1.5, md: 2 } : 2.5, minWidth: 0, overflowWrap: "anywhere", ...(redesigned && isActive ? { borderColor: "secondary.main", borderWidth: 2 } : {}), ...(redesigned ? { "& .MuiChip-root": { maxWidth: "100%", height: "auto" }, "& .MuiChip-label": { whiteSpace: "normal", py: 0.5 }, "& .MuiFormControlLabel-root": { minHeight: 44, minWidth: 0 }, "& .MuiAlert-message": { minWidth: 0, overflowWrap: "anywhere" }, "& .MuiButton-root": { minHeight: 44, whiteSpace: "normal" } } : {}) }}>
        <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between", gap: 2 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}><Typography variant={redesigned ? "h6" : "h5"} color="secondary">{parent.displayName || "Unnamed parent"}</Typography><Chip label={parent.status === "revoked" ? "parent disabled" : parent.status} size="small" color={parent.status === "approved" ? "success" : parent.status === "pending" ? "warning" : "error"} />{parent.hasLeaderAccess && <Chip label="Leader access active" size="small" color="info" />}</Stack>
                <Typography sx={{ mt: 0.75 }}>{parent.email}</Typography>
                {parent.mobileNumber && <Typography color="text.secondary">{parent.mobileNumber}</Typography>}
                {parent.matchingLeaderStatus && <Alert severity="info" sx={{ mt: 1.5 }}><strong>Matching Leader registration found.</strong> Leader status: {parent.matchingLeaderStatus}. The email/login matches, but Parent access and child links still require separate approval.</Alert>}
                <Typography color="text.secondary" sx={{ mt: 1 }}>{parent.memberIds.length} {redesigned ? "saved linked" : "linked"} child{parent.memberIds.length === 1 ? "" : "ren"}</Typography>
                {parent.memberIds.length > 0 && <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1 }}>{parent.memberIds.map((id) => { const member = memberById.get(id); return <Chip key={id} size="small" color={member ? memberStatusColor(member.status) : "default"} label={member ? `${member.displayName} · ${member.section} · ${member.status}` : id} />; })}</Stack>}
            </Box>
            {!redesigned && actions}

        </Box>
        {redesigned && <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2, alignItems: { sm: "center" } }}>{isActive && <Typography sx={{ flex: 1, fontWeight: 700 }}>Manage Linked Children</Typography>}<Button variant={isActive ? "contained" : "outlined"} color="secondary" aria-expanded={isActive} onClick={() => toggleParent(parent.uid)}>{isActive ? "Close Child Linking" : "Manage Linked Children"}</Button></Stack>}
        {isActive && <Box data-testid={`parent-child-linking-${parent.uid}`} sx={{ mt: 3, pt: 2.5, borderTop: "1px solid", borderColor: "divider" }}>
            <Typography variant="h6" sx={{ mb: 0.5 }}>{redesigned ? "1 · Verify requested children" : "Requested children"}</Typography>
            {childMatches.length === 0 ? <Alert severity="info" sx={{ mb: 2 }}>This is a legacy parent request with no supplied child identity. Use manual member search.</Alert> : <Stack spacing={1.5} sx={{ mb: 3 }}>
                {childMatches.map((match, index) => {
                    const candidate = match.candidateMemberId ? memberById.get(match.candidateMemberId) : null;
                    const alreadyApproved = Boolean(candidate && parent.memberIds.includes(candidate.id));
                    const selectedForApproval = Boolean(candidate && linkedIds.includes(candidate.id));
                    return <Paper key={`${match.request.firstName}-${match.request.lastName}-${match.request.dateOfBirth}-${index}`} variant="outlined" sx={{ p: 2 }} data-testid={`requested-child-${parent.uid}-${index}`}>
                        <Typography sx={{ fontWeight: 800 }}>{match.request.firstName} {match.request.lastName}</Typography>
                        <Typography color="text.secondary">DOB supplied by parent: {formatDateOnly(match.request.dateOfBirth)}</Typography>
                        {match.outcome === "matched" && candidate && <Stack spacing={1.25} sx={{ mt: 1.5 }}><Alert severity={alreadyApproved || selectedForApproval ? "success" : "info"}><strong>Likely existing member:</strong> {candidate.displayName} · {candidate.section}{redesigned ? ` · ${candidate.status}` : ""}. {alreadyApproved ? "Already approved and linked." : selectedForApproval ? redesigned ? "Confirmed — not saved." : "Confirmed for this approval." : "Verify the relationship, then confirm this link."}</Alert>{!alreadyApproved && <Button variant={selectedForApproval ? "outlined" : "contained"} color={selectedForApproval ? "secondary" : "success"} onClick={() => toggleMember(parent.uid, candidate.id)}>{selectedForApproval ? "Remove Confirmed Link" : "Confirm & Link"}</Button>}</Stack>}
                        {match.outcome === "none" && <Alert severity="warning" sx={{ mt: 1.5 }}>No exact existing member match. Manual review is required; no new member will be created.</Alert>}
                        {match.outcome === "ambiguous" && <Alert severity="warning" sx={{ mt: 1.5 }}>Multiple existing records match these details. Do not guess; use manual review.</Alert>}
                    </Paper>;
                })}
            </Stack>}
            <Typography variant="h6" sx={{ mb: 0.5 }}>{redesigned ? "2 · Manual member review" : "Manual member review"}</Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>Use manual search for no-match, ambiguous or corrected links. A family relationship never preselects or grants Parent access.</Typography>
            <TextField fullWidth label={`Search members for ${parent.displayName || parent.email}`} value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Start typing a name or section" />
            {!query && <Alert severity="info" sx={{ mt: 2 }}>Enter a name or section to find a child member record manually.</Alert>}
            {query && manualMatches.length === 0 && <Alert severity="info" sx={{ mt: 2 }}>No member records match this search.</Alert>}
            {manualMatches.length > 0 && <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 0.5, mt: 2 }}>{manualMatches.map((member) => <FormControlLabel key={member.id} control={<Checkbox checked={linkedIds.includes(member.id)} onChange={() => toggleMember(parent.uid, member.id)} />} label={`${member.displayName} (${member.section} · ${member.status})${redesigned ? parent.memberIds.includes(member.id) ? " · Saved link" : linkedIds.includes(member.id) ? " · Confirmed — not saved" : "" : ""}`} />)}</Box>}
        </Box>}
        {redesigned && <Box sx={{ mt: 2, pt: 2, borderTop: "1px solid", borderColor: "divider" }}>
            {isActive && <><Typography variant="h6" sx={{ mb: 1 }}>3 · Review decision</Typography>
            <Alert severity="info" sx={{ mb: 1 }} role="status">{parent.status === "approved" ? "Selections are not saved for already-approved accounts." : `${linkedIds.length} child record(s) confirmed for approval`}</Alert></>}
            {actions}
        </Box>}
    </Paper>;
}
