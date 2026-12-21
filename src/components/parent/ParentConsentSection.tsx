import { formatSiteDateTime } from "../../services/siteDateFormat";
import { reportApplicationError } from "../../services/applicationErrors.ts";
import { Alert, Box, Button, Chip, Collapse, Paper, Stack, TextField, Typography } from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  OperationalEmptyState,
  OperationalErrorState,
  OperationalLoading,
  OperationalPermissionState,
  OperationalUnavailableState
} from "../admin/OperationalStates";
import { useParentConsentDraftGuard } from "./ParentConsentDraftGuard";
import ParentConsentEditor from "./ParentConsentEditor";
import ParentConsentSummary from "./ParentConsentSummary";
import { consentSearchEnabled } from "./parentConsentSectionLogic.ts";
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
  const sectionExperience = useExperienceVersion("parentConsentSectionExperience");
  const redesigned = sectionExperience === "redesigned";
  const showSearch = consentSearchEnabled(redesigned, memberIds.length);
  const requestSequence = useRef(0);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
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
    const request = ++requestSequence.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedRecords, loadedMembers] = await Promise.all([
        loadParentConsents(requestedMemberIds),
        loadLinkedMembers(requestedMemberIds)
      ]);
      if (request !== requestSequence.current) return false;
      setRecords(loadedRecords.filter(record => requestedMemberIds.includes(record.memberId)));
      setMembers(loadedMembers.filter(member => requestedMemberIds.includes(member.id)));
      setLoadedScope(memberIdsKey);
      return true;
    } catch (error) {
      reportApplicationError(error, { area: "ParentConsentSection", operation: "Unable to load linked parent consent records" });
      if (request === requestSequence.current) {
        if (classifyFirestoreFailure(error) === "permission") {
          setMembers([]);
          setRecords([]);
          setOpenMemberId("");
        }
        setLoadError(error);
        setLoadedScope(memberIdsKey);
      }
      return false;
    } finally {
      if (request === requestSequence.current) setLoading(false);
    }
  }, [memberIdsKey]);

  useEffect(() => {
    setMembers([]);
    setRecords([]);
    setOpenMemberId("");
    setSearch("");
    setSaveMessage("");
    void load();
    return () => { requestSequence.current += 1; };
  }, [load]);

  const handleSaved = async () => {
    setSaveMessage("Consent and medical details updated successfully.");
    const [refreshed] = await Promise.all([load(), Promise.resolve(onSaved?.())]);
    if (!refreshed) throw new Error("Unable to refresh consent records.");
  };

  const recordsByMember = useMemo(() => {
    const grouped = new Map<string, ParentConsentRecord[]>();
    for (const record of records) grouped.set(record.memberId, [...(grouped.get(record.memberId) || []), record]);
    return grouped;
  }, [records]);

  const visibleMembers = useMemo(() => {
    const query = showSearch ? search.trim().toLowerCase() : "";
    return query
      ? members.filter((member) => [member.displayName, member.section].join(" ").toLowerCase().includes(query))
      : members;
  }, [members, search, showSearch]);

  // Keep an open consent editor mounted during background refreshes. Replacing the
  // entire section with a spinner loses in-progress edits and the Save action.
  if (experience === null || sectionExperience === null || loadedScope !== memberIdsKey || (loading && members.length === 0)) {
    return <OperationalLoading minHeight={160} label="Loading linked consent and medical forms" />;
  }

  if (loadError && (members.length === 0 || classifyFirestoreFailure(loadError) === "permission")) {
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
      {Boolean(loadError) && <Alert severity="error" action={<Button color="inherit" sx={{ minHeight: 44 }} onClick={() => void load()}>Retry</Button>}>Unable to refresh the consent forms. Your open form has been retained.</Alert>}
      {loading && <Typography role="status" variant="body2" color="text.secondary">Refreshing consent forms…</Typography>}
      {showSearch && <><Typography color="text.secondary">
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
      </Typography></>}
      <Box
        sx={{ display: "grid", gridTemplateColumns: redesigned ? "minmax(0, 1fr)" : { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}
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
            <Paper key={member.id} variant="outlined" sx={{ overflow: redesigned || experience === "redesigned" ? "visible" : "hidden", minWidth: 0 }} data-testid={`parent-consent-tile-${member.id}`}>
              {redesigned ? <ParentConsentSummary member={member} recordCount={memberRecords.length} latest={latest} open={open} onToggle={toggle} /> : <Box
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
              </Box>}
              <Collapse id={`parent-consent-editor-${member.id}`} in={open} unmountOnExit>
                <Stack spacing={2} sx={{ px: redesigned || experience === "redesigned" ? { xs: 1, sm: 2.5 } : 2.5, pb: 2.5, pt: redesigned ? 2 : 0, borderTop: redesigned ? 1 : 0, borderColor: "divider", minWidth: 0 }}>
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
      {redesigned && <Typography variant="body2" color="text.secondary">Child identity and leader-only fields are read-only.</Typography>}
      {visibleMembers.length === 0 && (
        <OperationalEmptyState title="No matching linked children">
          No linked children match that search.
        </OperationalEmptyState>
      )}
    </Stack>
  );
}
