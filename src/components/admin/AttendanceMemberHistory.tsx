import { Alert, Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { AttendanceHistoryRow, AttendanceInsightMember, buildMemberAttendanceHistory } from "../../services/attendanceInsightsLogic";
import { formatSiteDate } from "../../services/siteDateFormat";

function statusLabel(status: AttendanceHistoryRow["status"]): string {
    if (status === "present" || status === "attending") return "Attended";
    if (status === "absent" || status === "not-attending") return "Did not attend";
    return "Unrecorded";
}

type Props = {
    member: AttendanceInsightMember;
    history: ReturnType<typeof buildMemberAttendanceHistory>;
    onBack: () => void;
};

export default function AttendanceMemberHistory({ member, history, onBack }: Props) {
    const [historyType, setHistoryType] = useState<"meetings" | "events">("meetings");
    const backButton = useRef<HTMLButtonElement>(null);
    const historyRows = history[historyType];

    useEffect(() => { backButton.current?.focus(); }, []);

    return (
        <Stack spacing={2} data-testid="attendance-member-detail">
            <Paper variant="outlined" sx={{ borderRadius: 3, p: { xs: 2, md: 2.5 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
                    <Box>
                        <Typography component="h2" variant="h4" color="secondary" sx={{ overflowWrap: "anywhere" }}>{member.displayName}</Typography>
                        <Typography color="text.secondary">{member.section} · Attendance history</Typography>
                    </Box>
                    <Button ref={backButton} variant="outlined" onClick={onBack}>Back to members</Button>
                </Stack>
            </Paper>

            <Paper variant="outlined" sx={{ borderRadius: 3, p: 2.5 }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 2 }}>
                    <Button aria-pressed={historyType === "meetings"} variant={historyType === "meetings" ? "contained" : "outlined"} onClick={() => setHistoryType("meetings")}>
                        Meetings ({history.meetings.length})
                    </Button>
                    <Button aria-pressed={historyType === "events"} variant={historyType === "events" ? "contained" : "outlined"} onClick={() => setHistoryType("events")}>
                        Events ({history.events.length})
                    </Button>
                </Stack>
                {historyRows.length === 0 ? (
                    <Alert severity="info">No {historyType} attendance is recorded for this member in the selected date range.</Alert>
                ) : (
                    <Stack spacing={1} data-testid="attendance-history-list">
                        {historyRows.map((row) => (
                            <Paper key={`${historyType}-${row.id}`} variant="outlined" sx={{ borderRadius: 3, p: 2 }}>
                                <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
                                    <Box>
                                        <Typography sx={{ fontWeight: 800 }}>{row.title}</Typography>
                                        <Typography color="text.secondary">{row.date ? formatSiteDate(row.date) : "No recorded attendance"}</Typography>
                                    </Box>
                                    <Chip
                                        label={statusLabel(row.status)}
                                        color={row.status === "present" || row.status === "attending" ? "success" : row.status === "unrecorded" ? "default" : "warning"}
                                        variant="outlined"
                                    />
                                </Stack>
                            </Paper>
                        ))}
                    </Stack>
                )}
            </Paper>
        </Stack>
    );
}
