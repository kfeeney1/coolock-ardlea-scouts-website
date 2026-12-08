import type { Theme } from "@mui/material/styles";
import { controlColours } from "../../theme/controlColours";

export const equipmentCardSx = {
  p: 1.5,
  minWidth: 0,
  bgcolor: "background.default",
  overflowWrap: "anywhere"
} as const;

export const equipmentDialogSx = (theme: Theme) => ({
  "& .MuiDialog-paper": {
    [theme.breakpoints.down("sm")]: { marginInline: "8px", width: "calc(100% - 16px)" },
    overflowWrap: "anywhere"
  },
  "& .MuiDialogTitle-root": { color: "secondary.main", px: { xs: 2, sm: 3 } },
  "& .MuiDialogContent-root": { px: { xs: 2, sm: 3 } },
  "& .MuiInputBase-root, & .MuiButton-root": { minHeight: 44 },
  "& .Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: 2 },
  "@media (prefers-reduced-motion: reduce)": {
    "& .MuiDialog-paper, & .MuiBackdrop-root": { transition: "none !important" }
  }
});

export const equipmentSaveSx = {
  bgcolor: controlColours.default.primary.background,
  color: controlColours.default.primary.foreground,
  "&:hover": { bgcolor: "secondary.main", color: "secondary.contrastText" }
} as const;
