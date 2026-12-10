import { Alert, Box, Button, Chip, FormControl, InputLabel, MenuItem, Paper, Select, Stack, TextField, Typography } from "@mui/material";
import MedicalServicesOutlinedIcon from "@mui/icons-material/MedicalServicesOutlined";
import { Link } from "react-router-dom";
import FamilyRelationshipsPanel from "./FamilyRelationshipsPanel";
import MemberLeaderTransition from "./MemberLeaderTransition";
import MemberSectionChecklist from "./MemberSectionChecklist";
import MemberYouthRoleControls from "./MemberYouthRoleControls";
import { automaticDisplayName, type MemberConsentSummary, type MemberLifecycleHistoryRecord, type MemberRecord, type MemberStatus } from "../../services/memberAdmin";
import { lifecycleChangeLabel } from "../../services/memberLifecycleLogic";
import { MEMBER_PROGRAMME_SECTIONS } from "../../services/memberSectionCore.mjs";
import { formatSiteDate, formatSiteDateTime } from "../../services/siteDateFormat";

const statuses: MemberStatus[] = ["active", "inactive", "left"];
const statusLabel = (status: MemberStatus) => status === "active" ? "Active" : status === "inactive" ? "Inactive" : "Left";
const formatDate = (value: Date | null) => value ? formatSiteDateTime(value) : "Date unavailable";
const cardSx = { p: { xs: 1.5, sm: 2 }, minWidth: 0, overflowWrap: "anywhere", "& .MuiButton-root": { minHeight: 44, whiteSpace: "normal" }, "& .MuiFormControl-root": { minWidth: 0 }, "& .MuiFormControlLabel-label": { overflowWrap: "anywhere" } } as const;

type Props = {
  member: MemberRecord;
  draft: MemberRecord;
  members: MemberRecord[];
  history: MemberLifecycleHistoryRecord[];
  consents: MemberConsentSummary[];
  historyError: string;
  consentError: string;
  memberPath: string;
  saving: boolean;
  roverSaving: boolean;
  canEndRoverMembership: boolean;
  setDraft: (draft: MemberRecord) => void;
  save: () => void;
  endRoverMembership: () => void;
  refreshFamily: () => Promise<void>;
};

export default function MemberRecordLayout({
  member, draft, members, history, consents, historyError, consentError, memberPath,
  saving, roverSaving, canEndRoverMembership, setDraft, save, endRoverMembership, refreshFamily
}: Props) {
  const quickMedicalConsent = consents.find((consent) => consent.hasMedicalAlert || consent.hasMedicationManagement);
  const field = (key: keyof MemberRecord, label: string, type = "text") => (
    <TextField label={label} type={type} value={String(draft[key] ?? "")} slotProps={type === "date" ? { inputLabel: { shrink: true } } : undefined} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
  );

  return <Stack spacing={2} data-testid="member-record-layout">
    <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
      <Typography component="h1" variant="h4" color="secondary" sx={{ fontSize: { xs: "1.5rem", sm: "2rem" }, fontWeight: 800 }}>{member.displayName}</Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1, alignItems: "center" }}>
        <Chip label={statusLabel(member.status)} color={member.status === "active" ? "success" : member.status === "inactive" ? "warning" : "default"} />
        {member.sections.map((section) => <Chip key={section} label={section === member.section ? section + " · Primary" : section} variant="outlined" />)}
      </Stack>
      {quickMedicalConsent && <Button component={Link} to={`/leader/medical/${quickMedicalConsent.consentId}`} state={{ returnTo: memberPath, returnLabel: "Back to member" }} color="warning" variant="outlined" startIcon={<MedicalServicesOutlinedIcon />} aria-label={`Open quick medical information for ${member.displayName}`} data-testid="member-quick-medical" sx={{ mt: 1.5, minHeight: 44, width: { xs: "100%", sm: "auto" }, justifyContent: "flex-start", whiteSpace: "normal" }}>Medical information</Button>}
    </Box>
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 3fr) minmax(0, 2fr)" }, gap: 2, alignItems: "start" }}>
      <Stack spacing={2} sx={{ minWidth: 0 }}>
        <Paper variant="outlined" sx={{ ...cardSx, '& [aria-label="Member sections"]': { gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" } } }} data-testid="member-record-details">
          <Typography component="h2" variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 2 }}>Member Details</Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
            <TextField label="First name" value={draft.firstName} onChange={(event) => { const firstName = event.target.value; setDraft({ ...draft, firstName, displayName: draft.displayNameMode === "auto" ? automaticDisplayName(firstName, draft.lastName) : draft.displayName }); }} />
            <TextField label="Last name" value={draft.lastName} onChange={(event) => { const lastName = event.target.value; setDraft({ ...draft, lastName, displayName: draft.displayNameMode === "auto" ? automaticDisplayName(draft.firstName, lastName) : draft.displayName }); }} />
            <Box><TextField fullWidth label="Display name" value={draft.displayNameMode === "auto" ? automaticDisplayName(draft.firstName, draft.lastName) : draft.displayName} onChange={(event) => setDraft({ ...draft, displayName: event.target.value, displayNameMode: "custom" })} helperText={draft.displayNameMode === "auto" ? "Automatically follows First name + Last name." : "Custom display name."} />{draft.displayNameMode === "custom" && <Button size="small" onClick={() => setDraft({ ...draft, displayName: automaticDisplayName(draft.firstName, draft.lastName), displayNameMode: "auto" })}>Reset to automatic</Button>}</Box>
            {field("dateOfBirth", "Date of birth", "date")}
            <MemberSectionChecklist availableSections={MEMBER_PROGRAMME_SECTIONS} sections={draft.sections} primarySection={draft.section} onChange={(selectedSections, primarySection) => setDraft({ ...draft, sections: selectedSections, section: primarySection })} />
            <MemberYouthRoleControls sections={draft.sections} roles={draft.sectionRoles} onChange={(sectionRoles) => setDraft({ ...draft, sectionRoles })} />
            <FormControl><InputLabel id="member-record-status-label">Status</InputLabel><Select labelId="member-record-status-label" label="Status" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as MemberStatus })}>{statuses.map((status) => <MenuItem key={status} value={status}>{statusLabel(status)}</MenuItem>)}</Select></FormControl>
            {field("parentName", "Parent / Guardian")}{field("emailAddress", "Email address", "email")}{field("mobileNumber", "Mobile number")}{field("emergencyContactName", "Emergency contact")}{field("emergencyContactPhone", "Emergency contact phone")}
          </Box>
          <Button variant="contained" color="primary" disabled={saving} onClick={save} sx={{ mt: 2, minHeight: 44, width: { xs: "100%", sm: "auto" } }}>{saving ? "Saving…" : "Save Member"}</Button>
        </Paper>
        <Paper variant="outlined" sx={cardSx}>
          <Typography component="h2" variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 2 }}>Family / Siblings</Typography>
          <FamilyRelationshipsPanel member={member} members={members} onChanged={refreshFamily} />
        </Paper>
      </Stack>
      <Stack spacing={2} sx={{ minWidth: 0 }}>
        <Paper variant="outlined" sx={cardSx} data-testid="member-consent-medical-indicators">
          <Typography component="h2" variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 2 }}>Consent & Medical Indicators</Typography>
          {consentError && <Alert severity="warning" sx={{ mb: 2 }}>{consentError}</Alert>}
          {!consentError && consents.length === 0 ? <Alert severity="info">No linked consent records were found for this member.</Alert> : <Stack spacing={1.5}>{consents.map((consent) => <Paper key={consent.consentId} variant="outlined" sx={{ p: 2 }}><Typography sx={{ fontWeight: 800 }}>{consent.consentTo ? `Consent valid to ${formatSiteDate(consent.consentTo)}` : "General consent"}</Typography><Typography color="text.secondary">Submitted {formatDate(consent.submittedAt)}</Typography><Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, flexWrap: "wrap", minWidth: 0 }}><Chip component={Link} to={`/leader/consents/${consent.consentId}`} state={{ fromMemberPath: memberPath }} clickable size="small" label={consent.hasMedicalAlert ? "Medical information recorded" : "No medical alert"} color={consent.hasMedicalAlert ? "warning" : "default"} aria-label={`Open consent and medical details${consent.consentTo ? ` valid to ${formatSiteDate(consent.consentTo)}` : ""}`} data-testid={`open-consent-medical-${consent.consentId}`} sx={{ maxWidth: "100%", height: "auto", minHeight: 44, "& .MuiChip-label": { display: "block", whiteSpace: "normal", overflowWrap: "anywhere", py: 0.5 } }} /><Chip component={Link} to={`/leader/consents/${consent.consentId}`} state={{ fromMemberPath: memberPath }} clickable size="small" label={consent.hasMedicationManagement ? "Medication management" : "No medication management"} color={consent.hasMedicationManagement ? "warning" : "default"} aria-label={`Open medication and consent details${consent.consentTo ? ` valid to ${formatSiteDate(consent.consentTo)}` : ""}`} data-testid={`open-medication-${consent.consentId}`} sx={{ maxWidth: "100%", height: "auto", minHeight: 44, "& .MuiChip-label": { display: "block", whiteSpace: "normal", overflowWrap: "anywhere", py: 0.5 } }} /></Stack></Paper>)}</Stack>}
        </Paper>

        <Paper variant="outlined" sx={cardSx} data-testid="member-history-detail">
          <Typography component="h2" variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 1 }}>Member History</Typography>
          {historyError && <Alert severity="warning" sx={{ mb: 2 }}>{historyError}</Alert>}
          <Typography color="text.secondary" sx={{ mb: 2 }}>Section transfers and membership status changes are append-only and remain with this member.</Typography>
          {!historyError && history.length === 0 ? <Alert severity="info">No section transfers or membership status changes have been recorded yet.</Alert> : <Stack spacing={1.5}>{history.map((entry) => <Paper key={entry.id} variant="outlined" sx={{ p: 2 }}><Typography sx={{ fontWeight: 800 }}>{lifecycleChangeLabel(entry.changeType)}</Typography><Typography color="text.secondary" sx={{ mt: 0.5 }}>{entry.fromSection || "No section"} / {entry.fromStatus} → {entry.toSection || "No section"} / {entry.toStatus}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{formatDate(entry.changedAt)}</Typography></Paper>)}</Stack>}
        </Paper>
        <Paper variant="outlined" sx={cardSx} data-testid="member-record-lifecycle">
          <Typography component="h2" variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 1 }}>Membership actions</Typography>
          {canEndRoverMembership && <Paper variant="outlined" sx={{ mt: 3, p: 2 }} data-testid="member-rover-membership-actions"><Typography sx={{ fontWeight: 700, mb: 1 }}>Rover membership</Typography><Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>End this member's Rover membership while preserving their member record, history and any other section memberships.</Typography><Button variant="outlined" color="warning" disabled={roverSaving} onClick={endRoverMembership}>{roverSaving ? "Saving..." : "End Rover Membership"}</Button></Paper>}
          <Typography variant="body2" color="text.secondary">Membership actions use saved member details.</Typography>
          <MemberLeaderTransition member={member} disabled={saving} />
        </Paper>
      </Stack>
    </Box>
  </Stack>;
}
