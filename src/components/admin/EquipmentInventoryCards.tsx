import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import { Link } from "react-router-dom";
import type { EquipmentItem } from "../../services/equipment";
import { availableEquipmentQuantity } from "../../services/equipmentLoanLogic";

type Props = {
  items: EquipmentItem[];
  canManage: boolean;
  inventoryOnly: boolean;
  onHistory: (item: EquipmentItem) => void;
  onArchive: (item: EquipmentItem) => void;
};

export default function EquipmentInventoryCards({ items, canManage, inventoryOnly, onHistory, onArchive }: Props) {
  return (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: inventoryOnly ? "repeat(2, minmax(0, 1fr))" : "1fr", xl: inventoryOnly ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
          {items.map((item) => {
            const available = availableEquipmentQuantity(item);
            return <Paper key={item.id} data-testid={`equipment-inventory-card-${item.id}`} variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, minWidth: 0, overflowWrap: "anywhere", "& .MuiButton-root": { minHeight: 44 }, opacity: item.archived ? 0.65 : 1 }}>
              <Stack spacing={1.25}>
                <Box><Button component={Link} to={`/leader/equipment/${encodeURIComponent(item.id)}`} variant="outlined" color="secondary" sx={{ p: 1, minHeight: 44, fontSize: "1.1rem", fontWeight: 800, textAlign: "left", justifyContent: "flex-start" }}>{item.name}</Button><Typography color="text.secondary">{item.category} · Store: {item.location || "No Store assigned"}</Typography></Box>
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <Chip label={`${item.totalQuantity} total`} color="primary" />
                  <Chip label={`${available} available`} color={available === 0 ? "warning" : "success"} variant="outlined" />
                  {item.checkedOutQuantity > 0 && <Chip label={`${item.checkedOutQuantity} checked out`} variant="outlined" />}
                  {item.unavailableQuantity > 0 && <Chip label={`${item.unavailableQuantity} unavailable`} color="warning" />}
                  <Chip label={item.trackingMode === "individual" ? "Individually tracked" : "Quantity tracked"} variant="outlined" />
                  <Chip label={item.condition.replace("-", " ")} variant="outlined" />
                  {item.archived && <Chip label="Archived" />}
                </Stack>
                {item.notes && <Typography variant="body2">{item.notes}</Typography>}
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <Button size="small" variant="outlined" onClick={(e) => { e.stopPropagation(); onHistory(item); }}>History</Button>
                  {canManage && !item.archived && available > 0 && <Button component={Link} to={`/leader/equipment/${encodeURIComponent(item.id)}/move-store`} size="small" variant="outlined">Move Store</Button>}
                  {canManage && <Button component={Link} to={`/leader/equipment/${encodeURIComponent(item.id)}`} size="small" variant="contained">Edit</Button>}
                  {canManage && <Button size="small" variant="outlined" color={item.archived ? "success" : "warning"} disabled={!item.archived && (item.checkedOutQuantity > 0 || item.unavailableQuantity > 0)} onClick={(e) => { e.stopPropagation(); onArchive(item); }}>{item.archived ? "Restore" : "Archive"}</Button>}
                </Stack>
              </Stack>
            </Paper>;
          })}
        </Box>
  );
}
