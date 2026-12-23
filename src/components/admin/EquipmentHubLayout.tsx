import { Box } from "@mui/material";
import type { ReactNode } from "react";

type Props = {
  overview?: ReactNode;
  loans?: ReactNode;
  issues?: ReactNode;
  activity?: ReactNode;
  children: ReactNode;
};

const panelControls = { "& .MuiButton-root": { minHeight: 44, whiteSpace: "normal" }, "& .MuiTypography-root": { overflowWrap: "anywhere" } };

export default function EquipmentHubLayout({ overview, loans, issues, activity, children }: Props) {
  const hub = Boolean(loans || issues);
  return <Box data-testid="equipment-hub-layout" sx={hub ? {
    display: "grid", gap: 2, alignItems: "start", minWidth: 0,
    gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,1.35fr) minmax(0,1fr)" },
    gridTemplateRows: { md: overview ? "auto auto auto 1fr" : "auto 1fr" },
    gridTemplateAreas: {
      xs: overview ? '"overview" "loans" "issues" "inventory" "activity"' : '"loans" "issues" "inventory"',
      md: overview ? '"overview loans" "inventory loans" "inventory issues" "inventory activity"' : '"inventory loans" "inventory issues"'
    },
  } : undefined}>
    {overview && <Box sx={{ gridArea: "overview", minWidth: 0 }}>{overview}</Box>}
    {loans && <Box data-testid="equipment-hub-loans" sx={{ gridArea: "loans", minWidth: 0, ...panelControls }}>{loans}</Box>}
    {issues && <Box sx={{ gridArea: "issues", minWidth: 0, ...panelControls }}>{issues}</Box>}
    <Box data-testid="equipment-inventory-region" sx={{ gridArea: "inventory", minWidth: 0 }}>{children}</Box>
    {activity && <Box sx={{ gridArea: "activity", minWidth: 0 }}>{activity}</Box>}
  </Box>;
}
