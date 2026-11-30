import { useId, useRef, useState } from "react";
import {
    Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
    Divider, FormControl, InputLabel, MenuItem, Paper, Select, Typography
} from "@mui/material";
import { updateRecordStatus, type AdminRecord } from "../../services/adminRecords";
import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import MedicationManagementPanel from "./MedicationManagementPanel";

const HIDDEN_KEYS = new Set([
    "authorisedScouters"
]);

function prettyKey(key: string): string {
    return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function displayValue(value: unknown): string {
    if (value === null || value === undefined) return "";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "string") return value;
    if (typeof value === "number") return String(value);
    if (Array.isArray(value)) return value.join(", ");
    if (typeof value === "object") {
        if ("seconds" in value || "nanoseconds" in value) return "";
        return JSON.stringify(value, null, 2);
    }
    return String(value);
}

const statuses = ["active", "reviewed", "expired", "archived"];

type Props = {
    record: AdminRecord;
    onClose: () => void;
    onSaved: (record: AdminRecord, close: boolean) => void;
};

export default function DashboardRecordDialog({ record, onClose, onSaved }: Props) {
    const titleId = useId();
    const labelId = useId();
    const statusControl = useRef<{ focus: () => void }>(null);
    const inFlight = useRef(false);
    const [staged, setStaged] = useState(record.status);
    const [saving, setSaving] = useState(false);
    const [confirmClose, setConfirmClose] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const dirty = record.kind === "consent" && staged !== record.status;

    const stay = () => {
        setConfirmClose(false);
        statusControl.current?.focus();
    };

    const requestClose = () => {
        if (inFlight.current) return;
        if (confirmClose) stay();
        else if (dirty) setConfirmClose(true);
        else onClose();
    };

    const save = async (close: boolean) => {
        if (!dirty || inFlight.current) return;
        inFlight.current = true;
        setSaving(true);
        setError("");
        setMessage("");
        try {
            await updateRecordStatus(record, staged);
            if (!close) setMessage("Consent status saved.");
            onSaved({ ...record, status: staged, data: { ...record.data, status: staged } }, close);
        } catch (saveError) {
            setError(applicationErrorMessage(saveError, "Unable to update the record status.", "DashboardRecordDialog"));
        } finally {
            inFlight.current = false;
            setSaving(false);
        }
    };

    return (
        <Dialog open onClose={requestClose} aria-labelledby={titleId} maxWidth="md" fullWidth>
            <DialogTitle id={titleId} sx={{ overflowWrap: "anywhere" }}>{record.title}</DialogTitle>
            <DialogContent dividers>
                {record.kind === "join"
                    ? <Chip label={`Join status: ${record.status}`} variant="outlined" />
                    : <FormControl size="small" sx={{ minWidth: 180, maxWidth: "100%" }}>
                        <InputLabel id={labelId}>Consent status</InputLabel>
                        <Select labelId={labelId} label="Consent status" value={staged} disabled={saving}
                            inputRef={statusControl} onChange={(event) => {
                                setStaged(event.target.value);
                                setConfirmClose(false);
                                setMessage("");
                                setError("");
                            }}>
                            {staged && !statuses.includes(staged) && <MenuItem value={staged} disabled>{staged}</MenuItem>}
                            {statuses.map((status) => <MenuItem key={status} value={status}>{prettyKey(status)}</MenuItem>)}
                        </Select>
                    </FormControl>}
                <Divider sx={{ my: 2 }} />
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
                    {Object.entries(record.data).filter(([key]) => !HIDDEN_KEYS.has(key) && key !== "submittedAt").map(([key, value]) => {
                        if (key === "medicationManagement") {
                            return <MedicationManagementPanel key={key} value={value} />;
                        }
                        const text = displayValue(value);
                        if (!text) return null;
                        const isObject = typeof value === "object" && value !== null;
                        return <Paper key={key} variant="outlined" sx={{ p: 2, gridColumn: isObject ? { sm: "1 / -1" } : undefined }}>
                            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>{prettyKey(key)}</Typography>
                            <Typography sx={{ mt: 0.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</Typography>
                        </Paper>;
                    })}
                </Box>
            </DialogContent>
            <Box sx={{ px: 2, overflowWrap: "anywhere", "& .MuiAlert-root": { mt: 1 }, "& [role=status]:not(:empty)": { mt: 1 } }}>
                {confirmClose && <Alert severity="warning">Save or discard the pending consent status change before closing.</Alert>}
                {error && <Alert severity="error">{error}</Alert>}
                <Typography role="status" variant="body2">{saving ? "Saving consent status…" : message}</Typography>
            </Box>
            <DialogActions>
                {confirmClose ? <>
                    <Button key="stay" autoFocus variant="outlined" color="secondary" disabled={saving} onClick={stay}>Stay</Button>
                    <Button key="discard" variant="outlined" color="secondary" disabled={saving} onClick={onClose}>Discard</Button>
                    <Button key="save-and-close" variant="contained" disabled={saving} onClick={() => void save(true)}>Save and close</Button>
                </> : <>
                    {record.kind === "consent" && <Button variant="contained" disabled={!dirty || saving} onClick={() => void save(false)}>Save status</Button>}
                    <Button variant="outlined" color="secondary" disabled={saving} onClick={requestClose}>Close</Button>
                </>}
            </DialogActions>
        </Dialog>
    );
}
