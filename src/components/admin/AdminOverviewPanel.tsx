import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography
} from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { loadAdminOverview, type AdminOverview } from "../../services/adminOverview";
import { useAdminAuth } from "./AdminAuthProvider";
import { leaderMedicalNeedsDashboardAction, loadOwnLeaderMedicalState, type LeaderMedicalState } from "../../services/leaderMedicalLifecycle";
import { formatSiteDate } from "../../services/siteDateFormat";

import LeaderPollsPanel from "./LeaderPollsPanel";

const emptyOverview: AdminOverview = {
  pendingParents: 0,
  pendingLeaders: 0,
  newJoinApplications: 0,
  newJoinApplicationsVisible: false,
  activeMembers: 0,
  outstandingConsent: 0,
  membersBySection: [],
  upcomingEvents: [],
  nextMeeting: null,
  attentionItems: []
};

export default function AdminOverviewPanel() {
  const { adminProfile } = useAdminAuth();
  const { hash } = useLocation();
  const pollsRef = useRef<HTMLDivElement>(null);
  const [overview, setOverview] = useState<AdminOverview>(emptyOverview);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [medicalState, setMedicalState] = useState<LeaderMedicalState | null>(null);

  const isAdmin = adminProfile?.role === "admin" || adminProfile?.role === "super-admin";

  const refresh = useCallback(async () => {
    if (!adminProfile) return;
    setLoading(true);
    setError("");
    try {
      const [nextOverview, nextMedicalState] = await Promise.all([loadAdminOverview(adminProfile), loadOwnLeaderMedicalState()]);
      setOverview(nextOverview);
      setMedicalState(nextMedicalState);
    } catch (overviewError) {
      setError(applicationErrorMessage(overviewError, "Unable to load the operations overview right now.", "AdminOverviewPanel"));
    } finally {
      setLoading(false);
    }
  }, [adminProfile]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (hash !== "#group-polls") return;
    const frame = requestAnimationFrame(() => pollsRef.current?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [hash, loading]);

  const scopeLabel = useMemo(() => {
    if (isAdmin) return "All sections";
    if (!adminProfile?.sections.length) return "No sections assigned";
    return adminProfile.sections.join(", ");
  }, [adminProfile, isAdmin]);

  if (!adminProfile) return null;

  const cards = [
    ...(overview.newJoinApplicationsVisible ? [["New Join Applications", overview.newJoinApplications, "/leader/join"]] : []),
    ["Active Members", overview.activeMembers, "/leader/members"],
    ["Outstanding Event Consent", overview.outstandingConsent, "/leader/event-consent"],
    ["Upcoming Events", overview.upcomingEvents.length, "/leader/events"]
  ];

  if (isAdmin) {
    cards.unshift(
      ["Pending Parent Requests", overview.pendingParents, "/leader/parent-access"],
      ["Pending Leader Requests", overview.pendingLeaders, "/leader/requests"]
    );
  }

  return (
    <Box sx={{ mb: 3 }} data-testid="admin-overview">
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "stretch", md: "center" }, justifyContent: "space-between", gap: 2, mb: 2 }}>
        <Box>
          <Chip size="small" variant="outlined" label={`Scope: ${scopeLabel}`} />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {error ? null : loading ? (
        <Paper variant="outlined" sx={{ minHeight: 160, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <CircularProgress color="secondary" />
        </Paper>
      ) : (
        <>
          {!isAdmin && adminProfile.sections.length === 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>No sections are assigned to this leader account. Ask an administrator to update Leader Access before using section data.</Alert>
          )}

          {medicalState && leaderMedicalNeedsDashboardAction(medicalState.status) && (
            <Alert severity="warning" data-testid="leader-medical-action" sx={{ mb: 2, flexWrap: "wrap", overflowWrap: "anywhere", "& .MuiAlert-action": { ml: { xs: 0, sm: "auto" }, pl: { xs: 0, sm: 2 } } }}
              action={<Button component={Link} to="/leader/profile/consent" variant="contained" color="warning" size="small" sx={{ minWidth: 128, whiteSpace: "nowrap" }}>Open My Form</Button>}>
              {medicalState.status === "lapsed" ? "Your Scouter Consent & Medical Form has lapsed. Review and renew it now." : "Complete your Scouter Consent & Medical Form."}
            </Alert>
          )}
          <Typography variant="h5" color="secondary" sx={{ fontWeight: 800, mb: 1.5 }}>Today &amp; Needs Attention</Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1.4fr)" }, gap: 2, mb: 3 }}>
            <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0, overflowWrap: "anywhere" }} data-testid="next-meeting-card">
              <Typography variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 1.5 }}>Next Meeting</Typography>
              {overview.nextMeeting ? (
                <Stack spacing={1.25}>
                  <Typography sx={{ fontWeight: 800 }}>{overview.nextMeeting.section} · {formatSiteDate(overview.nextMeeting.meetingDate)}</Typography>
                  <Typography color="text.secondary">{overview.nextMeeting.location || "Location not set"}</Typography>
                  <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
                    <Chip size="small" color={overview.nextMeeting.programmeReady ? "success" : "warning"} label={overview.nextMeeting.programmeReady ? "Programme ready" : "Programme needed"} />
                    <Chip size="small" variant="outlined" label={overview.nextMeeting.attendanceStarted ? "Attendance started" : "Attendance not started"} />
                  </Stack>
                  <Box sx={{ display: "flex", justifyContent: "center", mt: 0.5 }}>
                    <Button component={Link} to="/leader/weekly" variant="contained" color="success">Open Weekly Meetings</Button>
                  </Box>
                </Stack>
              ) : (
                <Typography color="text.secondary">No upcoming open meeting in your current scope.</Typography>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0 }} data-testid="needs-attention-card">
              <Typography variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 1.5 }}>Needs Attention</Typography>
              {overview.attentionItems.length === 0 ? (
                <Alert severity="success">Nothing currently needs attention in your scope.</Alert>
              ) : (
                <Stack spacing={1.25}>
                  {overview.attentionItems.map((item) => (
                    <Paper key={item.id} component={Link} to={item.path} state={{ fromPath: "/leader" }} variant="outlined" aria-label={`Open ${item.label}`} data-testid={`attention-tile-${item.id}`} sx={{ display: "block", p: 1.5, minWidth: 0, maxWidth: "100%", boxSizing: "border-box", overflowWrap: "anywhere", color: "inherit", textDecoration: "none", transition: "border-color 120ms ease, box-shadow 120ms ease", "&:hover": { borderColor: "primary.main", boxShadow: 1 }, "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 } }}>
                      <Box>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                          <Chip size="small" color={item.severity === "warning" ? "warning" : "info"} label={item.severity === "warning" ? "Action" : "Today"} />
                          <Typography sx={{ fontWeight: 700 }}>{item.label}</Typography>
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{item.detail}</Typography>
                      </Box>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Paper>
          </Box>
        </>
      )}

      <Box id="group-polls" ref={pollsRef} sx={{ scrollMarginTop: 24 }}>
        <LeaderPollsPanel />
      </Box>

      {!error && !loading && (
        <>
          <Box data-testid="admin-overview-summary" sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" }, gap: 2, mb: 2 }}>
            {cards.map(([label, value, path]) => (
              <Paper key={String(label)} component={Link} to={String(path)} variant="outlined" aria-label={`${label}: ${value}`} sx={{ p: 2.5, minWidth: 0, overflowWrap: "anywhere", display: "flex", flexDirection: "column", gap: 1, color: "inherit", textDecoration: "none", cursor: "pointer", transition: "transform 120ms ease, box-shadow 120ms ease, border-color 120ms ease", "&:hover": { transform: "translateY(-2px)", boxShadow: 3, borderColor: "secondary.main" }, "&:focus-visible": { outline: "3px solid", outlineColor: "secondary.main", outlineOffset: 2 } }}>
                <Typography variant="h3" color="secondary" sx={{ fontWeight: 800, textAlign: "center" }}>{value}</Typography>
                <Typography sx={{ fontWeight: 700, textAlign: "center" }}>{label}</Typography>
                <Box sx={{ display: "flex", justifyContent: "center", mt: "auto", pt: 1 }}>
                  <Button component="span" variant="contained" color="success">Open</Button>
                </Box>
              </Paper>
            ))}
          </Box>

          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1fr 1.5fr" }, gap: 2 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 1.5 }}>Members by Section</Typography>
              {overview.membersBySection.length === 0 ? <Typography color="text.secondary">No active members found in your current scope.</Typography> : (
                <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>{overview.membersBySection.map((item) => <Chip key={item.section} label={`${item.section}: ${item.count}`} variant="outlined" />)}</Stack>
              )}
              <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                <Button component={Link} to="/leader/members" variant="contained" color="success">Manage Members</Button>
              </Box>
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, mb: 1.5 }}>
                <Typography variant="h6" color="secondary" sx={{ fontWeight: 800 }}>Upcoming Events</Typography>
                <Button component={Link} to="/leader/events" size="small" variant="contained" color="success">View All</Button>
              </Box>
              {overview.upcomingEvents.length === 0 ? <Typography color="text.secondary">No upcoming open or draft events in your current scope.</Typography> : (
                <Stack spacing={1.25}>{overview.upcomingEvents.slice(0, 5).map((event) => (
                  <Box key={event.id} sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, justifyContent: "space-between", gap: 1, py: 1, borderBottom: "1px solid", borderColor: "divider" }}>
                    <Box><Typography sx={{ fontWeight: 700 }}>{event.title}</Typography><Typography variant="body2" color="text.secondary">{event.startDate ? formatSiteDate(event.startDate) : "Date not set"} · {event.section} · {event.status}</Typography></Box>
                    {event.consentRequired && <Chip size="small" color={event.outstandingConsent > 0 ? "warning" : "success"} label={event.outstandingConsent > 0 ? `${event.outstandingConsent} consent outstanding` : "Consent complete"} />}
                  </Box>
                ))}</Stack>
              )}
            </Paper>
          </Box>
        </>
      )}
    </Box>
  );
}
