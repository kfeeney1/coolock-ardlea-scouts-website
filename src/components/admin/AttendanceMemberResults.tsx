import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import type { RefObject } from "react";
import type { buildMemberAttendanceInsights } from "../../services/attendanceInsightsLogic";
import { formatSiteDate } from "../../services/siteDateFormat";

type Props = {
    insights: ReturnType<typeof buildMemberAttendanceInsights>;
    restoreMemberFocus: RefObject<string | null>;
    onOpenMember: (memberId: string) => void;
};

function rateLabel(rate: number | null): string {
    return rate === null ? "—" : `${rate}%`;
}

export default function AttendanceMemberResults({ insights, restoreMemberFocus, onOpenMember }: Props) {
    return (
        <Box sx={{ display: "grid", gap: 2 }}>
            {insights.map((item) => (
                <Paper key={item.memberId} variant="outlined" sx={{ borderRadius: 3, p: 2.5 }} data-testid="attendance-member-card">
                    <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between", gap: 2 }}>
                        <Box sx={{ minWidth: 0 }}>
                            <Typography component="h2" variant="h5" color="secondary" sx={{ overflowWrap: "anywhere" }}>{item.displayName}</Typography>
                            <Typography color="text.secondary">{item.section}</Typography>
                            <Typography variant="body2" sx={{ mt: 1 }}>
                                Last recorded attendance: {item.lastRecordedDate ? formatSiteDate(item.lastRecordedDate) : "No recorded attendance"}
                                {item.lastRecordedSource ? ` · ${item.lastRecordedSource === "meeting" ? "Weekly Meeting" : "Event"}` : ""}
                                {item.lastAttendanceStatus !== "unrecorded" ? ` · ${item.lastAttendanceStatus === "attended" ? "Attended" : "Did not attend"}` : ""}
                            </Typography>
                        </Box>
                        <Stack spacing={1} sx={{ alignItems: { md: "flex-end" } }}>
                            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", justifyContent: { md: "flex-end" } }}>
                                <Chip label={`Meetings ${rateLabel(item.meeting.rate)}`} color={item.meeting.rate !== null && item.meeting.rate < 60 ? "warning" : "default"} variant="outlined" />
                                <Chip label={`Events ${rateLabel(item.event.rate)}`} color={item.event.rate !== null && item.event.rate < 60 ? "warning" : "default"} variant="outlined" />
                                <Chip label={`Combined ${rateLabel(item.combined.rate)}`} color={item.combined.rate !== null && item.combined.rate < 60 ? "warning" : "success"} variant="outlined" />
                                <Chip label={`${item.combined.recorded} recorded · ${item.combined.unrecorded} unrecorded`} variant="outlined" />
                            </Stack>
                            <Button variant="outlined" ref={button => {
                                if (button && restoreMemberFocus.current === item.memberId) {
                                    button.focus();
                                    restoreMemberFocus.current = null;
                                }
                            }} onClick={() => onOpenMember(item.memberId)}>
                                View attendance
                            </Button>
                        </Stack>
                    </Box>
                </Paper>
            ))}
        </Box>
    );
}
