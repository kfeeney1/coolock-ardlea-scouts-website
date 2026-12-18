import { Button } from "@mui/material";
import type { Ref } from "react";
import { Link } from "react-router-dom";
import LeaderPageHeader from "./LeaderPageHeader";

export default function WeeklyMeetingsPageHeader({ showCreate, showMatrix, headingRef }: {
  showCreate: boolean; showMatrix: boolean; headingRef: Ref<HTMLHeadingElement>;
}) {
  const actions = showCreate || showMatrix ? <>
    {showCreate && <Button component={Link} to="/leader/weekly/create" variant="contained" color="success">Create Meeting</Button>}
    {showMatrix && <Button component={Link} to="/leader/attendance?view=matrix" variant="outlined" color="secondary" data-testid="weekly-attendance-matrix-link">Attendance Matrix</Button>}
  </> : undefined;
  return <LeaderPageHeader inlineActions title="Weekly Meetings" description="Plan a meeting, continue a session, or revisit past meetings." actions={actions} headingRef={headingRef} />;
}
