import { Box, Paper, Stack, Typography } from "@mui/material";
import { useMemo } from "react";
import type { EquipmentItem } from "../../services/equipment";
import type { EquipmentIncident } from "../../services/equipmentIncidents";
import type { EquipmentLoan } from "../../services/equipmentLoans";
import { availableEquipmentQuantity, outstandingLoanQuantity } from "../../services/equipmentLoanLogic";
import { isEquipmentReservationLoan } from "../../services/equipmentProgrammeLogic";

export type EquipmentDashboardFilter = "all" | "available" | "checked-out" | "unavailable";

type Props = {
  items: EquipmentItem[];
  loans: EquipmentLoan[];
  incidents: EquipmentIncident[];
  activeFilter?: EquipmentDashboardFilter;
  onFilterInventory?: (filter: EquipmentDashboardFilter) => void;
};

export default function EquipmentOperationsDashboard({ items, loans, incidents, onFilterInventory, activeFilter }: Props) {
  const activeItems = useMemo(() => items.filter((item) => !item.archived), [items]);
  const totalUnits = useMemo(() => activeItems.reduce((sum, item) => sum + item.totalQuantity, 0), [activeItems]);
  const availableUnits = useMemo(() => activeItems.reduce((sum, item) => sum + availableEquipmentQuantity(item), 0), [activeItems]);
  const checkedOutUnits = useMemo(() => activeItems.reduce((sum, item) => sum + item.checkedOutQuantity, 0), [activeItems]);
  const unavailableUnits = useMemo(() => activeItems.reduce((sum, item) => sum + item.unavailableQuantity, 0), [activeItems]);
  const openDamage = useMemo(() => incidents.filter((incident) => incident.type === "damaged" && incident.status !== "resolved"), [incidents]);
  const openLoans = useMemo(() => loans.filter((loan) => loan.status === "open" && !isEquipmentReservationLoan(loan)), [loans]);

  const tiles: Array<[string, number, string, EquipmentDashboardFilter]> = [
    ["Stock units", totalUnits, `${activeItems.length} active items`, "all"],
    ["Available", availableUnits, `${checkedOutUnits} checked out`, "available"],
    ["Unavailable", unavailableUnits, openDamage.length ? `${openDamage.length} open damage report${openDamage.length === 1 ? "" : "s"}` : "No open damage", "unavailable"],
    ["Open checkouts", openLoans.length, `${openLoans.reduce((sum, loan) => sum + loan.lines.reduce((lineSum, line) => lineSum + outstandingLoanQuantity(line), 0), 0)} units outstanding`, "checked-out"]
  ];

  return <Paper sx={{ p: { xs: 2, md: 3 } }} data-testid="equipment-operations-dashboard">
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>Equipment overview</Typography>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", xl: "repeat(4,minmax(0,1fr))" }, gap: 1.5 }}>
        {tiles.map(([label, value, helper, filter]) => <Paper
          key={label}
          component="button"
          type="button"
          variant="outlined"
          aria-label={`Show ${label.toLowerCase()} in detailed inventory`}
          aria-pressed={activeFilter === undefined ? undefined : activeFilter === filter}
          onClick={() => onFilterInventory?.(filter)}
          sx={{
            p: { xs: 1.25, sm: 1.75 },
            overflowWrap: "anywhere",
            minHeight: 44,
            textAlign: "left",
            font: "inherit",
            color: "inherit",
            backgroundColor: activeFilter === filter ? "action.selected" : "background.paper",
            borderColor: activeFilter === filter ? "primary.main" : undefined,
            cursor: onFilterInventory ? "pointer" : "default",
            "@media (prefers-reduced-motion: no-preference)": { transition: "border-color 120ms ease, box-shadow 120ms ease" },
            "&:hover": onFilterInventory ? { borderColor: "primary.main", boxShadow: 1 } : undefined,
            "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 }
          }}
          data-testid={`equipment-dashboard-${filter}`}
        >
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="h4" sx={{ fontWeight: 800, mt: 0.25 }}>{value}</Typography>
          <Typography variant="caption" color="text.secondary">{helper}</Typography>
        </Paper>)}
      </Box>

    </Stack>
  </Paper>;
}
