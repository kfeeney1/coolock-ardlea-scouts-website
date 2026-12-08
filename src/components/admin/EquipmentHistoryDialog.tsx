import { equipmentDialogSx, equipmentCardSx } from "./equipmentPresentation";
import { formatSiteDateText, formatSiteDateTime } from "../../services/siteDateFormat";
import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Typography
} from "@mui/material";
import { useEffect, useState } from "react";
import type { EquipmentItem } from "../../services/equipment";
import { loadEquipmentHistory } from "../../services/equipmentHistory";
import type { EquipmentHistoryEntry } from "../../services/equipmentHistory";
import { equipmentHistoryLabel } from "../../services/equipmentHistoryLogic";

type Props = {
  item: EquipmentItem | null;
  onClose: () => void;
  onError: (message: string) => void;
};

function formatDate(value: Date | null): string {
  if (!value) return "Time unavailable";
  return formatSiteDateTime(value);
}

export default function EquipmentHistoryDialog({ item, onClose, onError }: Props) {
  const [history, setHistory] = useState<EquipmentHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!item) return;
    let current = true;
    setLoading(true);
    setLoadError("");
    void loadEquipmentHistory(item.id)
      .then((entries) => { if (current) setHistory(entries); })
      .catch((error) => {
        if (!current) return;
        const message = applicationErrorMessage(error, "Unable to load the history for that equipment item.", "EquipmentHistoryDialog");
        setLoadError(message);
        onError(message);
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [item, onError]);

  return <Dialog sx={equipmentDialogSx} open={Boolean(item)} onClose={onClose} fullWidth maxWidth="md" aria-labelledby="equipment-history-title">
    <DialogTitle id="equipment-history-title">{item ? `${item.name} history` : "Equipment history"}</DialogTitle>
    <DialogContent dividers>
      {item && <Stack spacing={2.5}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 800, mb: 1.5 }}>Timeline</Typography>
          {loading ? <Alert severity="info">Loading equipment history…</Alert> : loadError ? <Alert severity="error">{loadError}</Alert> : history.length === 0 ? <Alert severity="info">No item history has been recorded yet. New stock changes, checkouts, returns, issues and movements will appear here.</Alert> : <Stack spacing={1.25}>
            {history.map((entry) => <Paper key={entry.id} variant="outlined" sx={equipmentCardSx}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
                <Box>
                  <Typography sx={{ fontWeight: 800 }}>{equipmentHistoryLabel(entry.type)}</Typography>
                  <Typography variant="body2" color="text.secondary">{formatDate(entry.createdAt)}</Typography>
                </Box>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                  {entry.quantity > 0 && <Chip size="small" label={`${entry.quantity} item${entry.quantity === 1 ? "" : "s"}`} />}
                  {entry.section && entry.section !== "Group" && <Chip size="small" variant="outlined" label={entry.section} />}
                </Stack>
              </Stack>
              <Typography variant="body2" sx={{ mt: 1 }}>{formatSiteDateText(entry.details)}</Typography>
              {(entry.fromLocation || entry.toLocation) && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.75 }}>{entry.fromLocation && entry.toLocation ? `${entry.fromLocation} → ${entry.toLocation}` : entry.toLocation || entry.fromLocation}</Typography>}
            </Paper>)}
          </Stack>}
        </Box>
      </Stack>}
    </DialogContent>
    <DialogActions><Button variant="outlined" color="secondary" onClick={onClose}>Close</Button></DialogActions>
  </Dialog>;
}
