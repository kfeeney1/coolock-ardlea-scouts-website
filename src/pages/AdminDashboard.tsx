import { formatSiteDateTime } from "../services/siteDateFormat";
import { applicationErrorMessage } from "../services/applicationErrors.ts";
import DashboardCalendarButton from "../components/admin/DashboardCalendarButton";
import DashboardWaitingListButton from "../components/admin/DashboardWaitingListButton";
import DashboardHallBookingsButton from "../components/admin/DashboardHallBookingsButton";
import LeaderDashboardHeader from "../components/admin/LeaderDashboardHeader";
import DashboardRecordDialog from "../components/admin/DashboardRecordDialog";
import AdminOverviewPanel from "../components/admin/AdminOverviewPanel";
import OperationalHealthPanel from "../components/admin/OperationalHealthPanel";
import {
    Alert,
    Box,
    Button,
    Chip,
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

import {
    useEffect,
    useMemo,
    useState
} from "react";

import {
    useAdminAuth
} from "../components/admin/AdminAuthProvider";

import {
    loadAdminRecords
} from "../services/adminRecords";

import type {
    AdminRecord
} from "../services/adminRecords";

type RecordFilter =
    | "all"
    | "join"
    | "consent";

function formatDate(date: Date | null): string {
    if (!date) return "Unknown date";
    return formatSiteDateTime(date);
}

export default function AdminDashboard() {
    const { adminProfile } = useAdminAuth();
    const [records, setRecords] = useState<AdminRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState<RecordFilter>("all");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<AdminRecord | null>(null);
    const [statusMessage, setStatusMessage] = useState("");

    const refresh = async () => {
        setLoading(true);
        setError("");
        try {
            setRecords(await loadAdminRecords());
        } catch (refreshError) {
            setError(applicationErrorMessage(refreshError, "Unable to load submissions. Check that this leader account is authorised in Firestore.", "AdminDashboard"));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { void refresh(); }, []);

    const visibleRecords = useMemo(() => records.filter((record) => {
        if (filter !== "all" && record.kind !== filter) return false;
        const query = search.trim().toLowerCase();
        if (!query) return true;
        return [record.title, record.subtitle, record.status, JSON.stringify(record.data)].join(" ").toLowerCase().includes(query);
    }), [records, filter, search]);

    const recordSaved = (record: AdminRecord, close: boolean) => {
        setRecords((current) => current.map((item) => item.id === record.id && item.kind === record.kind ? record : item));
        setSelected(close ? null : record);
        if (close) setStatusMessage("Consent status saved.");
    };

    return <Box sx={{ minHeight: "100vh", backgroundColor: "background.default", py: { xs: 2, md: 6 } }}>
        <Container maxWidth="xl">
            <LeaderDashboardHeader />
            <DashboardCalendarButton />
            <DashboardHallBookingsButton />
            <DashboardWaitingListButton />
            <AdminOverviewPanel />
            {adminProfile?.role === "super-admin" && <OperationalHealthPanel />}

            <Box role="status">{statusMessage}</Box>
            {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

            <Paper elevation={2} sx={{ p: { xs: 2.5, md: 3 }, mb: 3 }}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "2fr 1fr" }, gap: 2 }}>
                    <TextField label="Search submissions" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, section, email, status..." />
                    <FormControl>
                        <InputLabel>Submission type</InputLabel>
                        <Select label="Submission type" value={filter} onChange={(event) => setFilter(event.target.value as RecordFilter)}>
                            <MenuItem value="all">All</MenuItem>
                            <MenuItem value="join">Join Applications</MenuItem>
                            <MenuItem value="consent">Consent Forms</MenuItem>
                        </Select>
                    </FormControl>
                </Box>
            </Paper>

            {loading ? <Box sx={{ minHeight: 300, display: "flex", alignItems: "center", justifyContent: "center" }}><CircularProgress color="success" /></Box> :
                <Box sx={{ display: "grid", gap: 2 }}>
                    {visibleRecords.length === 0 && <Alert severity="info">No submissions match the current filters.</Alert>}
                    {visibleRecords.map((record) => <Paper key={`${record.kind}-${record.id}`} variant="outlined" sx={{ p: 2.5 }}>
                        <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "stretch", md: "center" }, justifyContent: "space-between", gap: 2 }}>
                            <Box>
                                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
                                    <Typography variant="h6" color="secondary">{record.title}</Typography>
                                    <Chip size="small" label={record.kind === "join" ? "Join" : "Consent"} color={record.kind === "join" ? "primary" : "secondary"} />
                                    <Chip size="small" variant="outlined" label={record.status} />
                                </Stack>
                                <Typography color="text.secondary" sx={{ mt: 0.75 }}>{record.subtitle}</Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{formatDate(record.submittedAt)}</Typography>
                            </Box>
                            <Button variant="contained" color="success" onClick={() => { setStatusMessage(""); setSelected(record); }}>View</Button>
                        </Box>
                    </Paper>)}
                </Box>}

            {selected && <DashboardRecordDialog record={selected} onClose={() => setSelected(null)} onSaved={recordSaved} />}
        </Container>
    </Box>;
}
