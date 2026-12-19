import { formatSiteDateTime } from "../../services/siteDateFormat";
import { reportApplicationError } from "../../services/applicationErrors.ts";
import { Alert, Box, Chip, Collapse, Paper, Stack, TextField, Typography } from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  OperationalEmptyState,
  OperationalErrorState,
  OperationalLoading,
  OperationalPermissionState,
  OperationalUnavailableState
} from "../admin/OperationalStates";
import { useParentConsentDraftGuard } from "./ParentConsentDraftGuard";
import ParentConsentEditor from "./ParentConsentEditor";
import { useExperienceVersion } from "../../hooks/useAttendanceExperience";
import { classifyFirestoreFailure, firestoreFailureMessage } from "../../services/firestoreErrors";
import { createParentConsentDraft, loadLinkedMembers, loadParentConsents } from "../../services/parentConsent";
import type { ParentConsentRecord, ParentLinkedMember } from "../../services/parentConsent";

type Props = { memberIds: string[]; onSaved?: () => Promise<void> | void; };

function formatDate(date: Date | null): string {
  if (!date) return "Not updated yet";
  return formatSiteDateTime(date);
}

export default function ParentConsentSection({ memberIds, onSaved }: Props) {
  const guard = useParentConsentDraftGuard();
  const experience = useExperienceVersion("parentConsentEditorExperience");
  const [records, setRecords] = useState<ParentConsentRecord[]>([]);
  const [members, setMembers] = useState<ParentLinkedMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [search, setSearch] = useState("");
  const [openMemberId, setOpenMemberId] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  // ParentPortal can re-render while committing child-selection/router state. Depend on
  // the member IDs themselves rather than the caller's array identity so an unrelated
  // parent render cannot reload and unmount an in-progress consent editor.
  const memberIdsKey = memberIds.join("\u0000");

  const load = useCallback(async () => {
    const requestedMemberIds = memberIdsKey ? memberIdsKey.split("\u0000") : [];
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedRecords, loadedMembers] = await Promise.all([
        loadParentConsents(requestedMemberIds),
        loadLinkedMembers(requestedMemberIds)
      ]);
      setRecords(loadedRecords);
      setMembers(loadedMembers);
    } catch (error) {
      reportApplicationError(error, { area: "ParentConsentSection", operation: "Unable to load linked parent consent records" });
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, [memberIdsKey]);

  useEffect(() => { void load(); }, [load]);

  const handleSaved = async () => {
    setSaveMessage("Consent and medical details updated successfully.");
    await Promise.all([load(), Promise.resolve(onSaved?.())]);
  };

  const recordsByMember = useMemo(() => {
    const grouped = new Map<string, ParentConsentRecord[]>();
    for (const record of records) grouped.set(record.memberId, [...(grouped.get(record.memberId) || []), record]);
    return grouped;
  }, [records]);

  const visibleMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? members.filter((member) => [member.displayName, member.section].join(" ").toLowerCase().includes(query))
      : members;
  }, [members, search]);

  // Keep an open consent editor mounted during background refreshes. Replacing the
  // entire section with a spinner loses in-progress edits and the Save action.
  if (experience === null || (loading && members.length === 0)) {
    return <OperationalLoading minHeight={160} label="Loading linked consent and medical forms" />;
  }

  if (loadError) {
    const message = firestoreFailureMessage(loadError, "Unable to load the linked consent and medical forms.");
    if (classifyFirestoreFailure(loadError) === "permission") {
      return (
        <OperationalPermissionState
          title="Consent forms access restricted"
          actionLabel="Retry"
          onAction={() => void load()}
          testId="parent-consent-permission"
        >
          {message}
        </OperationalPermissionState>
      );
    }
    return (
      <OperationalErrorState
        title="Consent forms could not be loaded"
        actionLabel="Retry"
        onAction={() => void load()}
        testId="parent-consent-error"
      >
        {message}
      </OperationalErrorState>
    );
  }

  if (members.length === 0) {
    return (
      <OperationalUnavailableState title="Consent forms not available yet" testId="parent-consent-unavailable">
        Your account is approved but no linked member records are available. Please ask a leader to review Parent Access.
      </OperationalUnavailableState>
    );
  }

  return (
    <Stack spacing={3}>
      {saveMessage && <Alert severity="success">{saveMessage}</Alert>}
      <Typography color="text.secondary">
        Find a linked child and select their record to complete or update consent and medical details. Identity and leader-only fields remain locked.
      </Typography>
      <TextField
        fullWidth
        label="Search children"
        placeholder="Name or section"
        value={search}
        onChange={(event) => { const value = event.target.value; if (guard) guard.request(() => setSearch(value)); else setSearch(value); }}
        slotProps={{ htmlInput: { "data-testid": "parent-consent-search" } }}
      />
      <Typography variant="body2" color="text.secondary" role="status" aria-live="polite">
        Showing {visibleMembers.length} of {members.length} linked child{members.length === 1 ? "" : "ren"}.
      </Typography>
      <Box
        sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" }, gap: 2 }}
        data-testid="parent-consent-tiles"
      >
        {visibleMembers.map((member) => {
          const memberRecords = recordsByMember.get(member.id) || [];
          const latest = memberRecords
            .map((record) => record.parentUpdatedAt)
            .filter((date): date is Date => Boolean(date))
            .sort((a, b) => b.getTime() - a.getTime())[0] || null;
          const open = openMemberId === member.id;
          const draft = memberRecords.length === 0 ? createParentConsentDraft(member) : null;
          const toggle = () => {
            const change = () => setOpenMemberId(open ? "" : member.id);
            if (guard) guard.request(change); else change();
          };

          return (
            <Paper key={member.id} variant="outlined" sx={{ overflow: experience === "redesigned" ? "visible" : "hidden", minWidth: 0 }} data-testid={`parent-consent-tile-${member.id}`}>
              <Box
                role="button"
                tabIndex={0}
                aria-expanded={open}
                aria-label={`${open ? "Close" : memberRecords.length > 0 ? "Review" : "Complete"} consent for ${member.displayName}`}
                onClick={toggle}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggle();
                  }
                }}
                sx={{
                  p: 2.5,
                  cursor: "pointer",
                  "&:hover": { bgcolor: "action.hover" },
                  "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: -3 }
                }}
              >
                <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                  <Typography variant="h6" color="secondary" sx={{ fontWeight: 800 }}>{member.displayName}</Typography>
                  {member.section && <Chip size="small" variant="outlined" label={member.section} />}
                  <Chip
                    size="small"
                    color={memberRecords.length > 0 ? "success" : "warning"}
                    label={memberRecords.length > 0 ? "Consent linked" : "Consent not started"}
                  />
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {memberRecords.length > 0
                    ? (latest
                        ? `Last updated by parent ${formatDate(latest)}`
                        : "Linked consent found. Select this child to review or update it.")
                    : "No consent is on file yet. Select this child to complete the consent form."}
                </Typography>
              </Box>
              <Collapse in={open} unmountOnExit>
                <Stack spacing={2} sx={{ px: experience === "redesigned" ? { xs: 1, sm: 2.5 } : 2.5, pb: 2.5, minWidth: 0 }}>
                  {memberRecords.map((record) => (
                    <Box key={record.id}>
                      <Alert severity={record.updatedByParent ? "success" : "info"} sx={{ mb: 1.5 }}>
                        {record.updatedByParent
                          ? `This form was last updated by a parent on ${formatDate(record.parentUpdatedAt || record.updatedAt)}.`
                          : "This linked form has not yet been updated through the Parent Portal."}
                      </Alert>
                      <ParentConsentEditor member={member} redesigned={experience === "redesigned"} consent={record} onSaved={handleSaved} />
                    </Box>
                  ))}
                  {draft && (
                    <Box>
                      <Alert severity="info" sx={{ mb: 1.5 }}>
                        No consent is on file for this child yet. Complete the form below and save it to create the linked consent record.
                      </Alert>
                      <ParentConsentEditor member={member} redesigned={experience === "redesigned"} consent={draft} onSaved={handleSaved} />
                    </Box>
                  )}
                </Stack>
              </Collapse>
            </Paper>
          );
        })}
      </Box>
      {visibleMembers.length === 0 && (
        <OperationalEmptyState title="No matching linked children">
          No linked children match that search.
        </OperationalEmptyState>
      )}
    </Stack>
  );
}
