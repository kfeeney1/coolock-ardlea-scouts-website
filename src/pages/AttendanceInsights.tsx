import AttendanceMemberHistory from "../components/admin/AttendanceMemberHistory";
import AttendanceMemberResults from "../components/admin/AttendanceMemberResults";
import AttendanceTrends from "./AttendanceTrends";
import { attendanceReportScope } from "../security/attendanceReportAccess";
import AttendanceMatrix from "../components/admin/AttendanceMatrix";
import { useExperienceVersion } from "../hooks/useAttendanceExperience";
import { ExpandMore } from "@mui/icons-material";
import { Link, useSearchParams } from "react-router-dom";
import { buildAttendanceMatrix } from "../services/attendanceMatrixLogic";
import { formatSiteDate } from "../services/siteDateFormat";
import { applicationErrorMessage } from "../services/applicationErrors.ts";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Container,
    FormControl,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Stack,
    TextField,
    Typography
} from "@mui/material";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import LeaderDashboardHeader from "../components/admin/LeaderDashboardHeader";
import DateRangeFields from "../components/DateRangeFields";
import LeaderPageHeader from "../components/admin/LeaderPageHeader";
import { useAdminAuth } from "../components/admin/AdminAuthProvider";
import { buildMemberAttendanceHistory, buildMemberAttendanceInsights } from "../services/attendanceInsightsLogic";
import type { AttendanceInsightMember } from "../services/attendanceInsightsLogic";
import { loadAttendanceInsightMembers, loadEventReportRecords } from "../services/reporting";
import type { EventReportRecord } from "../services/reportingLogic";
import { buildScoutPeriods, findScoutPeriod } from "../services/scoutPeriods";
import { sortScoutSections } from "../services/sectionOrder.ts";
import { loadWeeklyMeetings } from "../services/weeklyTracker";
import type { WeeklyMeetingRecord } from "../services/weeklyTracker";

function formatDate(value: string): string {
    if (!value) return "No recorded attendance";
    return formatSiteDate(value);
}

export default function AttendanceInsights() {
    const { adminProfile, user } = useAdminAuth();
    const [params] = useSearchParams();
    const trends = params.get("view") === "trends";
    const scope = useMemo(() => attendanceReportScope(adminProfile, trends ? "aggregate" : "named"), [adminProfile, trends]);
    if (!scope.allowed) return <Container><LeaderDashboardHeader /><LeaderPageHeader title="Attendance History & Insights" visibleTitle /><Alert severity="error">You do not have access to this report.</Alert></Container>;
    const key = JSON.stringify([user?.uid, scope]);
    const matrixOnly = params.get("view") === "matrix";
    return trends ? <AttendanceTrends key={key} scope={scope} /> : <AttendanceReport key={JSON.stringify([key, matrixOnly])} scope={scope} matrixOnly={matrixOnly} />;
}

function AttendanceReport({ scope, matrixOnly }: { scope: ReturnType<typeof attendanceReportScope>; matrixOnly: boolean }) {
    const { isAdmin, sections } = scope;
    const experience = useExperienceVersion();
    const matrixEnabled = experience === "redesigned";
    const matrixDisabled = matrixOnly && experience === "existing";
    const surface = { borderRadius: 3 };
    const [members, setMembers] = useState<AttendanceInsightMember[]>([]);
    const [events, setEvents] = useState<EventReportRecord[]>([]);
    const [meetings, setMeetings] = useState<WeeklyMeetingRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [sectionFilter, setSectionFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [periodFilter, setPeriodFilter] = useState("custom");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [datesOpen, setDatesOpen] = useState(false);
    const [fromInputError, setFromInputError] = useState(false);
    const [toInputError, setToInputError] = useState(false);
    const [dateFieldsRevision, setDateFieldsRevision] = useState(0);
    const datePanelId = useId();
    const restoreMemberFocus = useRef<string | null>(null);
    const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

    const dateRange = useMemo(() => ({ from: fromDate || undefined, to: toDate || undefined }), [fromDate, toDate]);
    const scoutPeriods = useMemo(() => buildScoutPeriods(), []);

    const reportEnabled = !matrixOnly || matrixEnabled;
    useEffect(() => {
        let cancelled = false;
        if (!reportEnabled) return;
        void (async () => {
            setLoading(true);
            setError("");
            try {
                const [loadedMembers, loadedEvents, loadedMeetings] = await Promise.all([
                    loadAttendanceInsightMembers(scope),
                    matrixOnly ? Promise.resolve([] as EventReportRecord[]) : loadEventReportRecords(scope),
                    loadWeeklyMeetings(sections, isAdmin)
                ]);
                if (!cancelled) {
                    setMembers(loadedMembers);
                    setEvents(loadedEvents);
                    setMeetings(loadedMeetings);
                }
            } catch (loadError) {
                if (!cancelled) setError(applicationErrorMessage(loadError, "Unable to load attendance history for your permitted sections.", "AttendanceInsights"));
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [scope, sections, isAdmin, matrixOnly, reportEnabled]);

    const insights = useMemo(
        () => buildMemberAttendanceInsights(members, events, meetings, dateRange),
        [members, events, meetings, dateRange]
    );
    const availableSections = useMemo(
        () => sortScoutSections(matrixEnabled
            ? members.flatMap(member => [member.section, ...member.sections])
            : insights.map(item => item.section).filter(Boolean)).filter(section => isAdmin || sections.includes(section)),
        [matrixEnabled, members, insights, isAdmin, sections]
    );
    const matrix = useMemo(() => matrixEnabled ? buildAttendanceMatrix(members, meetings, { ...dateRange, section: sectionFilter, search }) : null, [matrixEnabled, members, meetings, dateRange, sectionFilter, search]);
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const matrixMemberIds = new Set(matrix?.rows.map(row => row.memberId));
    const visibleInsights = insights.filter((item) => matrix ? matrixMemberIds.has(item.memberId) :
        (sectionFilter === "all" || item.section === sectionFilter)
        && (!normalizedSearch || item.displayName.toLocaleLowerCase().includes(normalizedSearch))
    );
    const selectedMember = members.find((member) => member.id === selectedMemberId) ?? null;
    const selectedHistory = selectedMember ? buildMemberAttendanceHistory(selectedMember, events, meetings, dateRange) : null;

    const averageRateLabel = (kind: "meeting" | "event" | "combined") => {
        const rates = visibleInsights.map((item) => item[kind].rate).filter((rate): rate is number => rate !== null);
        return rates.length > 0 ? `${Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length)}%` : "—";
    };

    const scopeLabel = isAdmin
        ? "All sections"
        : sections.length > 0
          ? sections.join(", ")
          : "No sections assigned";

    const invalidDateRange = fromInputError || toInputError || Boolean(fromDate && toDate && fromDate > toDate);
    const periodLabel = scoutPeriods.find(period => period.id === periodFilter)?.label;
    const dateLabel = invalidDateRange ? "Invalid date range"
        : periodLabel ?? (fromDate && toDate ? `${formatDate(fromDate)} to ${formatDate(toDate)}`
            : fromDate ? `From ${formatDate(fromDate)}` : toDate ? `To ${formatDate(toDate)}` : "All dates");
    const showDates = datesOpen || invalidDateRange;
    const hasActiveFilters = Boolean(
        search.trim()
        || sectionFilter !== "all"
        || periodFilter !== "custom"
        || fromDate
        || toDate
        || invalidDateRange
    );

    const applyPeriod = (periodId: string) => {
        setPeriodFilter(periodId);
        if (periodId === "custom") return;
        const period = findScoutPeriod(periodId);
        if (!period) return;
        setFromInputError(false);
        setToInputError(false);
        setDateFieldsRevision(revision => revision + 1);
        setFromDate(period.from);
        setToDate(period.to);
    };

    const updateFromDate = (value: string) => {
        setPeriodFilter("custom");
        setFromDate(value);
    };

    const updateToDate = (value: string) => {
        setPeriodFilter("custom");
        setToDate(value);
    };

    const resetFilters = () => {
        setSearch("");
        setSectionFilter("all");
        setPeriodFilter("custom");
        setFromDate("");
        setToDate("");
        setFromInputError(false);
        setToInputError(false);
        setDateFieldsRevision(revision => revision + 1);
    };

    const filterPanel = <Paper variant="outlined" sx={{ ...surface, p: { xs: 1.5, sm: 2 }, mb: matrixOnly ? 0 : 2 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: { xs: 1, sm: 2 } }}>
            <TextField label="Search members" type="search" placeholder="Member name" value={search} onChange={(event) => setSearch(event.target.value)} slotProps={{ htmlInput: { "data-testid": "attendance-member-search" } }} />
            <FormControl>
                <InputLabel id="attendance-section-filter-label">Section</InputLabel>
                <Select
                    id="attendance-section-filter"
                    labelId="attendance-section-filter-label"
                    label="Section"
                    value={sectionFilter}
                    onChange={(event) => setSectionFilter(event.target.value)}
                    data-testid="attendance-section-filter"
                >
                    <MenuItem value="all">All permitted sections</MenuItem>
                    {availableSections.map((section) => <MenuItem key={section} value={section}>{section}</MenuItem>)}
                </Select>
            </FormControl>
        </Box>
        <Button
            variant="contained"
            color="secondary"
            startIcon={<ExpandMore sx={{ transform: showDates ? "rotate(180deg)" : undefined }} />}
            aria-expanded={showDates}
            aria-disabled={invalidDateRange || undefined}
            aria-controls={datePanelId}
            onClick={() => { if (!invalidDateRange) setDatesOpen(!datesOpen); }}
            sx={{ mt: 1, px: 1, minHeight: 44, maxWidth: "100%", textAlign: "left", justifyContent: "flex-start", overflowWrap: "anywhere" }}
        >
            Date filters · {dateLabel}
        </Button>
        <Box id={datePanelId} hidden={!showDates} sx={{ mt: 2 }}>
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 2fr)" }, alignItems: "start" }}>
                <FormControl>
                    <InputLabel id="attendance-period-filter-label">Scout period</InputLabel>
                    <Select
                        id="attendance-period-filter"
                        labelId="attendance-period-filter-label"
                        label="Scout period"
                        value={periodFilter}
                        onChange={(event) => applyPeriod(event.target.value)}
                        data-testid="attendance-period-filter"
                    >
                        <MenuItem value="custom">Custom / all dates</MenuItem>
                        {scoutPeriods.map((period) => <MenuItem key={period.id} value={period.id}>{period.label}</MenuItem>)}
                    </Select>
                </FormControl>
                <DateRangeFields key={dateFieldsRevision} startDate={fromDate} endDate={toDate}
                    startLabel="From" endLabel="To" startTestId="attendance-from-date" endTestId="attendance-to-date"
                    allowOpenRange onStartDateChange={updateFromDate} onEndDateChange={updateToDate}
                    onStartInputError={setFromInputError} onEndInputError={setToInputError}
                    endErrorMessage={fromDate && toDate && fromDate > toDate ? "The From date must be on or before the To date." : ""}
                />
            </Box>
        </Box>
        {hasActiveFilters && (
            <Button sx={{ mt: 2, ml: { sm: 1 }, minHeight: 44 }} size="small" variant="outlined" onClick={resetFilters} data-testid="attendance-reset-filters">
                Reset filters
            </Button>
        )}
    </Paper>;

    return (
        <Box sx={{ minHeight: "100vh", backgroundColor: "background.default", py: { xs: 2, md: 3 } }}>
            <Container maxWidth="xl" sx={{ minWidth: 0, px: { xs: 2, sm: 3 }, "& .MuiButton-root": { minHeight: 44 }, "& .MuiInputAdornment-root .MuiIconButton-root": { minWidth: 44, minHeight: 44 } }}>
                <LeaderDashboardHeader />
                <LeaderPageHeader
                    title={matrixOnly ? "Attendance Matrix" : "Attendance History & Insights"}
                    visibleTitle
                />

                {!matrixOnly && <Typography color="text.secondary" sx={{ mb: 2 }}>
                    Scope: <strong>{scopeLabel}</strong> · Closed Weekly Meetings and completed events
                </Typography>}
                {matrixOnly && matrixEnabled && <Alert severity="info" sx={{ mb: 3 }}>
                    Scope: <strong>{scopeLabel}</strong>. The matrix shows closed Weekly Meetings only.
                </Alert>}
                {!isAdmin && sections.length === 0 && (
                    <Alert severity="warning" sx={{ mb: 3 }}>Your leader account has no sections assigned, so no attendance data can be loaded.</Alert>
                )}
                {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

                {matrixDisabled ? (
                    <Stack spacing={2} data-testid="attendance-matrix-disabled">
                        <Alert severity="info">The Attendance Matrix is not enabled. Weekly Meetings and the existing Attendance Insights remain available.</Alert>
                        <Button component={Link} to="/leader/weekly" variant="outlined" sx={{ alignSelf: "flex-start", minHeight: 44 }}>Back to Weekly Meetings</Button>
                    </Stack>
                ) : loading || !reportEnabled ? (
                    <Box sx={{ minHeight: 280, display: "grid", placeItems: "center" }}><CircularProgress color="success" aria-label="Loading attendance report" /></Box>
                ) : matrixOnly ? (
                    <Stack spacing={2} data-testid="attendance-matrix-only-view">
                        <Button component={Link} to="/leader/weekly" variant="outlined" sx={{ alignSelf: "flex-start", minHeight: 44 }}>Back to Weekly Meetings</Button>
                        {filterPanel}
                        {!invalidDateRange && !error && matrix && <AttendanceMatrix matrix={matrix} />}
                    </Stack>
                ) : error ? null : selectedMember && selectedHistory ? (
                    <AttendanceMemberHistory member={selectedMember} history={selectedHistory} onBack={() => {
                        restoreMemberFocus.current = selectedMember.id;
                        setSelectedMemberId(null);
                    }} />
                ) : (
                    <>
                        {filterPanel}

                        {!invalidDateRange && <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" }, gap: { xs: 1, sm: 2 }, mb: 3, "& > .MuiPaper-root": { p: { xs: 1.5, sm: 2.5 }, overflowWrap: "anywhere" } }}>
                            <Paper variant="outlined" sx={{ ...surface, p: 2.5 }} role="status" aria-live="polite" data-testid="attendance-result-count">
                                <Typography variant="h4" color="secondary">{visibleInsights.length}</Typography>
                                <Typography color="text.secondary">Matching active members</Typography>
                            </Paper>
                            <Paper variant="outlined" sx={{ ...surface, p: 2.5 }} data-testid="meeting-average-rate"><Typography variant="h4" color="secondary">{averageRateLabel("meeting")}</Typography><Typography color="text.secondary">Average meeting attendance</Typography></Paper>
                            <Paper variant="outlined" sx={{ ...surface, p: 2.5 }} data-testid="event-average-rate"><Typography variant="h4" color="secondary">{averageRateLabel("event")}</Typography><Typography color="text.secondary">Average event attendance</Typography></Paper>
                            <Paper variant="outlined" sx={{ ...surface, p: 2.5 }} data-testid="combined-average-rate"><Typography variant="h4" color="secondary">{averageRateLabel("combined")}</Typography><Typography color="text.secondary">Average combined attendance</Typography></Paper>
                        </Box>}

                        {matrix && !invalidDateRange && <AttendanceMatrix matrix={matrix} />}

                        {invalidDateRange ? null : visibleInsights.length === 0 ? (
                            <Alert severity="info">No active members match the current search, section and date filters.</Alert>
                        ) : (
                            <AttendanceMemberResults insights={visibleInsights} restoreMemberFocus={restoreMemberFocus}
                                onOpenMember={setSelectedMemberId}
                            />
                        )}
                    </>
                )}
            </Container>
        </Box>
    );
}
