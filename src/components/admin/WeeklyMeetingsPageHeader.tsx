import { Box, Button, Typography } from "@mui/material";
import type { Ref } from "react";
import { Link } from "react-router-dom";

export default function WeeklyMeetingsPageHeader({ showCreate, showMatrix, headingRef }: {
  showCreate: boolean; showMatrix: boolean; headingRef: Ref<HTMLHeadingElement>;
}) {
  const actions = showCreate || showMatrix ? <>
    {showCreate && <Button component={Link} to="/leader/weekly/create" variant="contained" color="success">Create Meeting</Button>}
    {showMatrix && <Button component={Link} to="/leader/attendance?view=matrix" variant="outlined" color="secondary" data-testid="weekly-attendance-matrix-link">Attendance Matrix</Button>}
  </> : undefined;
  return <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "stretch", md: "flex-end" }, justifyContent: "space-between", gap: 1.5, mb: { xs: 2, md: 3 }, minWidth: 0 }}>
        <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
            <Typography ref={headingRef} component="h1" tabIndex={-1} variant="h4" color="secondary" sx={{ fontSize: { xs: "1.5rem", md: "2rem" }, fontWeight: 800, overflowWrap: "anywhere", "&:focus-visible": { outline: "3px solid", outlineColor: "secondary.main", outlineOffset: 2 } }}>Weekly Meetings</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5, overflowWrap: "anywhere" }}>Plan a meeting, continue a session, or revisit past meetings.</Typography>
        </Box>
        {actions && <Box data-testid="leader-page-actions" role="group" aria-label="Page actions" sx={{ display: "flex", flexWrap: "wrap", gap: 1, flex: { md: "0 0 auto" }, maxWidth: "100%", minWidth: 0, "& > *": { flex: { xs: "1 1 124px", md: "0 1 auto" }, minWidth: 0, minHeight: 44, whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "center" } }}>{actions}</Box>}
    </Box>;
}
