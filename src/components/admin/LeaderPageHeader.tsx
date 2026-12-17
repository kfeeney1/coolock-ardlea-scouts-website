import type { ReactNode } from "react";
import { Box, Typography } from "@mui/material";

type Props = { title: string; description?: string; actions?: ReactNode; visibleTitle?: boolean; };

export default function LeaderPageHeader({ title, actions, visibleTitle = false }: Props) {
    return <>
        {visibleTitle ? (
            <Typography component="h1" variant="h4" color="secondary" sx={{ fontSize: { xs: "1.5rem", md: "2rem" }, fontWeight: 800, mb: 1, overflowWrap: "anywhere" }}>
                {title}
            </Typography>
        ) : (
            <Box component="h1" sx={{ position: "absolute", width: "1px", height: "1px", p: 0, m: "-1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }}>{title}</Box>
        )}
        {actions && <Box
            data-testid="leader-page-actions"
            aria-label="Page actions"
            sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", justifyContent: { xs: "stretch", sm: "flex-end" }, mb: { xs: 2, md: 3 }, minWidth: 0, "& > *": { flex: { xs: "1 1 100%", sm: "0 1 auto" }, minWidth: 0 } }}
        >{actions}</Box>}
    </>;
}
