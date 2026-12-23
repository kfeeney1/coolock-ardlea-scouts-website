import { Box, Chip, Paper, Stack, Typography, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { EquipmentIncident } from "../../services/equipmentIncidents";
import type { EquipmentLoan } from "../../services/equipmentLoans";
import { isEquipmentReservationLoan } from "../../services/equipmentProgrammeLogic";
import { formatSiteDate, formatSiteDateText } from "../../services/siteDateFormat";

type Activity = {
  key: string;
  at: Date;
  title: string;
  detail: string;
  tone: "default" | "warning" | "success";
  itemId?: string;
  incidentId?: string;
};

function formatDate(value: Date) {
  return formatSiteDate(value);
}

export default function EquipmentRecentActivity({ loans, incidents }: { loans: EquipmentLoan[]; incidents: EquipmentIncident[] }) {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));
  const openDamage = incidents.filter((incident) => incident.type === "damaged" && incident.status !== "resolved");
  const activity = useMemo<Activity[]>(() => {
    const entries: Activity[] = [];
    for (const incident of incidents) {
      if (!incident.reportedAt) continue;
      entries.push({
        key: `incident-${incident.id}`,
        at: incident.reportedAt,
        title: incident.type === "damaged" ? `Damage reported · ${incident.itemName}` : `${incident.type.replace("-", " ")} · ${incident.itemName}`,
        detail: `${incident.quantity} affected${incident.section ? ` · ${incident.section}` : ""}${incident.description ? ` · ${incident.description}` : ""}`,
        tone: incident.status === "resolved" ? "success" : "warning",
        itemId: incident.itemId,
        incidentId: incident.id
      });
    }
    for (const loan of loans) {
      if (isEquipmentReservationLoan(loan)) continue;
      const itemSummary = loan.lines.map((line) => `${line.itemName} · ${line.quantity} unit${line.quantity === 1 ? "" : "s"}`).join(", ");
      if (loan.createdAt) entries.push({
        key: `checkout-${loan.id}`,
        at: loan.createdAt,
        title: `Checked out · ${loan.section}`,
        detail: itemSummary,
        tone: "default"
      });
      const returnedQuantity = loan.lines.reduce((sum, line) => sum + line.returnedQuantity, 0);
      if (loan.updatedAt && returnedQuantity > 0) entries.push({
        key: `return-${loan.id}-${loan.updatedAt.getTime()}`,
        at: loan.updatedAt,
        title: `Checked in · ${loan.section}`,
        detail: `${returnedQuantity} returned · ${itemSummary}`,
        tone: "success"
      });
    }
    return entries.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 6);
  }, [incidents, loans]);

  return <Paper variant="outlined" component="details" open={wide} data-testid="equipment-activity-disclosure"
    sx={{ p: 2, minWidth: 0, "& summary": { cursor: "pointer", minHeight: 44, overflowWrap: "anywhere", "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 } } }}>
    <Box component="summary" sx={{ "& > span": { verticalAlign: "middle" } }}>
      <Box component="span" sx={{ display: "inline-flex", maxWidth: "90%" }}>
        <Stack component="span" direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Typography component="span" variant="h6" sx={{ fontWeight: 800 }}>Recent activity</Typography>
          {openDamage.length > 0 && <Chip size="small" color="warning" label={`${openDamage.length} damage issue${openDamage.length === 1 ? "" : "s"} open`} />}
        </Stack>
      </Box>
    </Box>
    <Box sx={{ mt: 1, minWidth: 0 }}>
      {activity.length === 0 ? <Typography color="text.secondary">No recent equipment activity has been recorded yet.</Typography> : <Stack spacing={1} data-testid="equipment-recent-activity" sx={{ minWidth: 0 }}>
          {activity.map((entry) => <Paper key={entry.key} data-testid={`equipment-activity-${entry.key}`} variant="outlined" component={entry.itemId ? Link : "div"} to={entry.itemId ? `/leader/equipment/${encodeURIComponent(entry.itemId)}?issue=${encodeURIComponent(entry.incidentId ?? "")}` : undefined} aria-label={entry.itemId ? `Open equipment record for ${entry.title.split(" · ").pop()}` : undefined} sx={{ p: 1.5, width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", overflowWrap: "anywhere", textAlign: "left", font: "inherit", color: "inherit", textDecoration: "none", backgroundColor: "background.paper", cursor: entry.itemId ? "pointer" : "default", "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 } }}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ justifyContent: "space-between", minWidth: 0 }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{entry.title}</Typography>
                <Typography variant="body2" color="text.secondary">{formatSiteDateText(entry.detail)}</Typography>
              </Box>
              <Chip size="small" color={entry.tone === "warning" ? "warning" : entry.tone === "success" ? "success" : "default"} variant="outlined" label={formatDate(entry.at)} sx={{ alignSelf: { xs: "flex-start", sm: "center" }, flexShrink: 0, maxWidth: "100%", height: "auto", py: 0.25, "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere" } }} />
            </Stack>
          </Paper>)}
        </Stack>}
    </Box>
  </Paper>;
}
