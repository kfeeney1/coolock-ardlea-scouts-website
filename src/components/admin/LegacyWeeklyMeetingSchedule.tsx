import { Alert, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import type { WeeklyMeetingRecord } from "../../services/weeklyTracker";
import { displayWeeklyDate, sortOpenWeeklyMeetings } from "../../services/weeklyTrackerLogic";

export default function LegacyWeeklyMeetingSchedule({ records, onOpen }: {
  records: WeeklyMeetingRecord[]; onOpen: (record: WeeklyMeetingRecord) => void;
}) {
  const openRecords = sortOpenWeeklyMeetings(records.filter(record => record.status === "open"));
  return <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 } }}>
    <Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>Open Meeting</Typography>
    {!openRecords.length ? <Alert severity="info">No meetings are currently open.</Alert> : <Stack spacing={1}>
      {openRecords.map(record => <Button key={record.id} data-weekly-meeting-origin={`legacy:${record.id}`} variant="contained" onClick={() => onOpen(record)} sx={{ justifyContent: "space-between", gap: 1, textAlign: "left", minWidth: 0, minHeight: 44, whiteSpace: "normal", overflowWrap: "anywhere" }}>
        <span>{displayWeeklyDate(record.meetingDate)} · {record.section}</span><Chip size="small" label="Open"/>
      </Button>)}
    </Stack>}
  </Paper>;
}
