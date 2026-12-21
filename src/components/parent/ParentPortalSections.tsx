import { Alert, Box, Button, FormControl, InputLabel, MenuItem, Select, Typography } from "@mui/material";
import { Link, useNavigate } from "react-router-dom";
import { useMemo, useRef } from "react";
import { useParentConsentDraftGuard } from "./ParentConsentDraftGuard";
import ParentAdventureSkillsSection from "./ParentAdventureSkillsSection";
import ParentConsentSection from "./ParentConsentSection";
import ParentEventConsentSection from "./ParentEventConsentSection";
import ParentThingsToDo from "./ParentThingsToDo";
import ParentPollsSection from "./ParentPollsSection";
import type { ParentLinkedMember } from "../../services/parentConsent";

type Props = {
  linkedChildren: ParentLinkedMember[];
  selectedChild: ParentLinkedMember | null;
  pendingChildId: string | null;
  childrenLoadError: boolean;
  consentFlowsEnabled: boolean;
  taskSummaryVersion: number;
  onRememberChildSelection: (childId: string) => void;
  onCommitChildSelectionAfterClose: () => void;
  onSectionNavigate: () => void;
  onConsentSaved: () => void;
};

export default function ParentPortalSections({
  linkedChildren,
  selectedChild,
  pendingChildId,
  childrenLoadError,
  consentFlowsEnabled,
  taskSummaryVersion,
  onRememberChildSelection,
  onCommitChildSelectionAfterClose,
  onSectionNavigate,
  onConsentSaved
}: Props) {
  const guard = useParentConsentDraftGuard();
  const navigate = useNavigate();
  const deferredChild = useRef<string | null>(null);
  const selectedChildId = selectedChild?.id;
  // Keep the selected-child input stable across unrelated portal updates.
  const memberIds = useMemo(() => selectedChildId ? [selectedChildId] : [], [selectedChildId]);
  const sections = selectedChild?.sections ?? [];
  const pollSections = [...new Set(linkedChildren.flatMap((child) => child.sections))];
  const portalLinks = [
    ["Things to do", "parent-things-to-do"],
    ["Badgework", "parent-adventure-skills"],
    ...(consentFlowsEnabled ? [["Consent & Medical", "parent-medical-consent"] as const] : []),
    ["Meetings & Events", "parent-event-consent"]
  ] as const;

  return <>
    {childrenLoadError && <Alert severity="warning" sx={{ mb: 3 }}>Child details could not be loaded. Portal navigation remains limited to the approved linked records.</Alert>}
    {!childrenLoadError && linkedChildren.length > 0 && <FormControl fullWidth sx={{ mb: 2, borderRadius: 2, bgcolor: "action.selected" }}>
      <InputLabel id="parent-child-context-label">Viewing information for</InputLabel>
      <Select labelId="parent-child-context-label" label="Viewing information for" value={pendingChildId ?? selectedChild?.id ?? ""} onChange={(event) => {
        if (guard?.hasDrafts()) deferredChild.current = event.target.value;
        else onRememberChildSelection(event.target.value);
      }} onClose={() => {
        const childId = deferredChild.current;
        deferredChild.current = null;
        if (childId && guard) guard.request(() => { onRememberChildSelection(childId); onCommitChildSelectionAfterClose(); });
        else onCommitChildSelectionAfterClose();
      }} data-testid="parent-child-context" sx={{
        bgcolor: "background.paper",
        "& .MuiSelect-select": { minHeight: "44px", boxSizing: "border-box", whiteSpace: "normal", overflowWrap: "anywhere" },
        "&.Mui-focused": { outline: "2px solid", outlineColor: "secondary.main", outlineOffset: 2 }
      }}>
        {linkedChildren.map((child) => <MenuItem key={child.id} value={child.id} sx={{ minHeight: 44, whiteSpace: "normal", overflowWrap: "anywhere" }}>{child.displayName} · {child.sections.join(", ")}</MenuItem>)}
      </Select>
    </FormControl>}
    {selectedChild && <Typography role="status" aria-live="polite" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" }}>Viewing {selectedChild.displayName} · {selectedChild.sections.join(", ")}</Typography>}
    <Box id="parent-things-to-do" sx={{ scrollMarginTop: 24 }}><ParentThingsToDo memberIds={memberIds} sections={sections} refreshVersion={taskSummaryVersion} consentFlowsEnabled={consentFlowsEnabled} /></Box>
    <Box component="nav" aria-label="Parent Portal sections" sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(4, minmax(0, 1fr))" }, gap: 1, mb: 3 }} data-testid="parent-portal-menu">
      {portalLinks.map(([label, id]) => <Button
        key={id}
        component={Link}
        to={`/parent?child=${encodeURIComponent(selectedChild?.id || "")}#${id}`}
        onPointerDown={(event) => {
          // A loading card above the menu can resize between pointer down and
          // up. Keep the primary mouse activation on the link the parent
          // pressed, even if the link moves. Touch already captures implicitly.
          if (event.pointerType === "mouse" && event.isPrimary && event.button === 0 &&
              !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey) {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onClick={(event) => {
          if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey) {
            if (guard?.hasDrafts()) {
              event.preventDefault();
              guard.request(() => { onSectionNavigate(); navigate(`/parent?child=${encodeURIComponent(selectedChild?.id || "")}#${id}`); });
            } else onSectionNavigate();
          }
        }} variant="outlined" color="secondary" sx={{
        minHeight: 44, justifyContent: "flex-start", textAlign: "left", overflowWrap: "anywhere",
        "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: 2 }
      }}>{label}</Button>)}
    </Box>
    <Box id="parent-dashboard-polls" sx={{ mb: 3 }}><Typography variant="h5" color="secondary" sx={{ mb: 2, fontWeight: 800 }}>Group Polls</Typography><ParentPollsSection key={pollSections.join("|")} sections={pollSections} /></Box>
    <Box id="parent-adventure-skills" sx={{ mt: 4, scrollMarginTop: 24 }}><Typography variant="h5" color="secondary" sx={{ mb: 2, fontWeight: 800 }}>Adventure Skills Progress</Typography><ParentAdventureSkillsSection key={selectedChild?.id} memberIds={memberIds} /></Box>
    <Box id="parent-event-consent" sx={{ mt: 4, scrollMarginTop: 24 }}><Typography variant="h5" color="secondary" sx={{ mb: 2, fontWeight: 800 }}>{consentFlowsEnabled ? "Upcoming Events & Event Consent" : "Upcoming Events & Galleries"}</Typography><ParentEventConsentSection key={selectedChild?.id} memberIds={memberIds} sections={sections} consentFlowsEnabled={consentFlowsEnabled} /></Box>
    {consentFlowsEnabled && <Box id="parent-medical-consent" sx={{ mt: 4, scrollMarginTop: 24 }}><Typography variant="h5" color="secondary" sx={{ mb: 2, fontWeight: 800 }}>Consent & Medical Forms</Typography><ParentConsentSection key={selectedChild?.id} memberIds={memberIds} onSaved={onConsentSaved} /></Box>}
  </>;
}
