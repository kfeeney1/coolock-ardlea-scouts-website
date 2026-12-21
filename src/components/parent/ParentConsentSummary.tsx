import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import type { ParentLinkedMember } from "../../services/parentConsent";
import { formatSiteDateTime } from "../../services/siteDateFormat";

type Props = {
  member: ParentLinkedMember;
  recordCount: number;
  latest: Date | null;
  open: boolean;
  onToggle: () => void;
};

export default function ParentConsentSummary({ member, recordCount, latest, open, onToggle }: Props) {
  const linked = recordCount > 0;
  const action = open ? "Close form" : linked ? "Review or update consent" : "Complete consent";
  const chipSx = { maxWidth: "100%", height: "auto", "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere", py: 0.5 } };
  return <Box sx={{
    display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) auto" },
    alignItems: "center", gap: 2, p: { xs: 1.5, sm: 2.25 },
    borderLeft: 4, borderColor: "secondary.main", borderRadius: 1, minWidth: 0
  }}>
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start", minWidth: 0 }}>
      <Box aria-hidden="true" sx={{ flexShrink: 0, display: "grid", placeItems: "center", width: { xs: 36, sm: 44 }, height: { xs: 36, sm: 44 }, borderRadius: 2, color: "secondary.main", bgcolor: "action.selected" }}>
        <DescriptionOutlinedIcon />
      </Box>
      <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
        <Typography component="h3" variant="h6" color="secondary" sx={{ fontWeight: 800, mb: 0.5 }}>{member.displayName}</Typography>
        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
          {member.section && <Chip size="small" variant="outlined" label={member.section} sx={chipSx} />}
          <Chip size="small" color={linked ? "success" : "warning"} label={linked ? "Consent linked" : "Consent not started"} sx={chipSx} />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {linked ? latest ? `Last updated by parent ${formatSiteDateTime(latest)}` : "Linked consent has not yet been updated by a parent." : "No consent is on file yet. Complete the form to create the linked record."}
        </Typography>
        {recordCount > 1 && <Typography variant="body2" color="text.secondary">{recordCount} linked forms</Typography>}
      </Box>
    </Stack>
    <Button
      variant={!open && !linked ? "contained" : "outlined"}
      color={!open && !linked ? "success" : "secondary"}
      onClick={onToggle} aria-expanded={open} aria-controls={open ? `parent-consent-editor-${member.id}` : undefined}
      aria-label={`${action} for ${member.displayName}`}
      endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
      sx={{ minHeight: 44, minWidth: 0, width: { xs: "100%", md: "auto" }, whiteSpace: "normal", "&.Mui-focusVisible": { outline: "3px solid", outlineOffset: 2 } }}
    >{action}</Button>
  </Box>;
}
