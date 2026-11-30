import { Box, Chip, Paper, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import type { EventRecord } from "../../services/eventAdmin";
import { eventAudienceSummary, eventStatusLabel, type eventCounts } from "../../services/eventManagementLogic";
import { formatSiteDate } from "../../services/siteDateFormat";

function statusColor(status: EventRecord["status"]): "default" | "success" | "warning" | "secondary" {
    if (status === "open") return "success";
    if (status === "closed") return "warning";
    if (status === "completed") return "secondary";
    return "default";
}

type Props = {
    event: EventRecord;
    redesigned: boolean;
    hallDraftDirty: boolean;
    attendanceAction: ReactNode;
    editAction: ReactNode;
    consentAction: ReactNode;
    summary: ReturnType<typeof eventCounts> | null;
    programmeActions: ReactNode;
};

export default function EventRecordDetails({ event, redesigned, hallDraftDirty, attendanceAction, editAction, consentAction, summary, programmeActions }: Props) {
    return (
        <Paper variant="outlined" sx={{ p: redesigned ? 0 : { xs: 2.5, md: 3 }, mb: 3, ...(redesigned && { border: 0, bgcolor: "transparent" }) }} data-testid={`event-record-${event.id}`}>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mb: 2, ...(redesigned && { "& .MuiChip-root": { maxWidth: "100%", height: "auto" }, "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere", py: 0.5 } }) }}>
                        <Chip label={eventStatusLabel(event.status)} color={statusColor(event.status)} />
                        <Chip label={event.section} variant="outlined" />
                        {event.audience && <Chip data-testid="event-record-audience" label={eventAudienceSummary(event.audience.sectionIds, event.audience.memberIds, event.audience.resolvedMemberIds.length)} variant="outlined" />}
                        <Chip label={event.eventType} variant="outlined" />
                        {event.consentRequired && <Chip label="Consent required" color="warning" variant="outlined" />}
                    </Stack>
                    {redesigned && (
                        <Box component="fieldset" disabled={hallDraftDirty} sx={{ border: 0, p: 0, m: 0, minWidth: 0, display: "grid", gap: 1.25, mb: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, max-content)" } }}>
                            {attendanceAction}
                            {editAction}
                            {consentAction}
                        </Box>
                    )}
                    <Box sx={{ display: redesigned ? "grid" : "contents", gridTemplateColumns: {xs: "1fr", md: "minmax(0, 3fr) minmax(0, 2fr)"}, gap: 2, alignItems: "start" }}>
                        <Box sx={{ display: redesigned ? "block" : "contents", p: redesigned ? 2 : 0, border: redesigned ? 1 : 0, borderColor: "divider", borderRadius: 2, bgcolor: "background.paper", overflowWrap: "anywhere" }}>
                            {redesigned && <Typography component="h2" variant="h6" color="secondary" sx={{ mb: 1 }}>Event details</Typography>}
                            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
                                <Box><Typography variant="overline" color="text.secondary">Dates</Typography><Typography>{formatSiteDate(event.startDate)}{event.endDate && event.endDate !== event.startDate ? ` to ${formatSiteDate(event.endDate)}` : ""}</Typography></Box>
                                <Box><Typography variant="overline" color="text.secondary">Location</Typography><Typography>{event.location || "Not set"}</Typography></Box>
                                <Box><Typography variant="overline" color="text.secondary">Meeting point</Typography><Typography>{event.meetingPoint || "Not set"}</Typography></Box>
                                <Box><Typography variant="overline" color="text.secondary">Return details</Typography><Typography>{event.returnDetails || "Not set"}</Typography></Box>
                            </Box>
                            {event.description && <Box sx={{ mt: 2.5 }}><Typography variant="overline" color="text.secondary">Description</Typography><Typography sx={{ whiteSpace: "pre-wrap" }}>{event.description}</Typography></Box>}
                            {event.leaderNotes && <Box sx={{ mt: 2.5 }}><Typography variant="overline" color="text.secondary">Leader notes</Typography><Typography sx={{ whiteSpace: "pre-wrap" }}>{event.leaderNotes}</Typography></Box>}
                        </Box>
                        <Stack spacing={2} useFlexGap sx={{ display: redesigned ? "flex" : "contents", minWidth: 0 }}>
                            <Box sx={{ display: redesigned ? "block" : "contents", p: redesigned ? 2 : 0, border: redesigned ? 1 : 0, borderColor: "divider", borderRadius: 2, bgcolor: "background.paper" }}>
                                {redesigned && <Typography component="h2" variant="h6" color="secondary">Attendance and consent</Typography>}
                                {summary && <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: redesigned ? 1 : 2.5 }}>
                                    <Chip label={`${summary.attending} attending`} color="success" variant="outlined" />
                                    <Chip label={`${summary.notAttending} not attending`} variant="outlined" />
                                    <Chip label={`${summary.invited} invited`} variant="outlined" />
                                    {event.consentRequired && <Chip label={`${summary.consentReceived} consent received`} color="success" variant="outlined" />}
                                    {event.consentRequired && summary.consentOutstanding > 0 && <Chip label={`${summary.consentOutstanding} consent outstanding`} color="error" />}
                                </Stack>}
                            </Box>
                            {redesigned && programmeActions}
                        </Stack>
                    </Box>
                </Paper>
    );
}
