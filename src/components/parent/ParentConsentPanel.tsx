import { Box, Button, Paper, Typography } from "@mui/material";
import { useId, type ReactNode } from "react";

type Props = { title: string; redesigned: boolean; expanded: boolean; onToggle: () => void; children: ReactNode };
export default function ParentConsentPanel({ title, redesigned, expanded, onToggle, children }: Props) {
    const id = useId();
    if (!redesigned) return <Box sx={{ mt: 3 }}><Typography variant="h6" sx={{ mb: 1.5 }}>{title}</Typography>{children}</Box>;
    return <Paper variant="outlined" sx={{ minWidth: 0, borderRadius: 2, overflow: "hidden" }}>
        <Button id={id + "-heading"} aria-controls={id} aria-expanded={expanded} onClick={onToggle}
            color="secondary" fullWidth sx={{ minHeight: 44, px: 2, py: 1, borderRadius: 0, justifyContent: "space-between", textAlign: "left", bgcolor: expanded ? "action.selected" : "background.paper", "&.Mui-focusVisible": { outline: "2px solid", outlineOffset: -3 } }}>
            <Typography component="span" sx={{ fontWeight: 800, overflowWrap: "anywhere" }}>{title}</Typography>
            <Box component="span" aria-hidden="true">{expanded ? "−" : "+"}</Box>
        </Button>
        <Box id={id} role="region" aria-labelledby={id + "-heading"} hidden={!expanded}
            sx={{ p: { xs: 1, sm: 2 }, minWidth: 0, "& .MuiFormControl-root": { minWidth: 0 }, "& .MuiButton-root": { minHeight: 44 }, "& .MuiInputBase-root": { minWidth: 0 } }}>
            {children}
        </Box>
    </Paper>;
}
