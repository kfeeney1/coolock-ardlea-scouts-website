import type { ReactNode, Ref } from "react";
import { Box, Typography } from "@mui/material";

type Props = { title: string; description?: string; actions?: ReactNode; visibleTitle?: boolean; inlineActions?: boolean; headingRef?: Ref<HTMLHeadingElement>; };

export default function LeaderPageHeader({ title, description, actions, visibleTitle = false, inlineActions = false, headingRef }: Props) {
    if (inlineActions) return <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "stretch", md: "flex-end" }, justifyContent: "space-between", gap: 1.5, mb: { xs: 2, md: 3 }, minWidth: 0 }}>
        <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
            <Typography ref={headingRef} component="h1" tabIndex={-1} variant="h4" color="secondary" sx={{ fontSize: { xs: "1.5rem", md: "2rem" }, fontWeight: 800, overflowWrap: "anywhere", "&:focus-visible": { outline: "3px solid", outlineColor: "secondary.main", outlineOffset: 2 } }}>{title}</Typography>
            {description && <Typography color="text.secondary" sx={{ mt: 0.5, overflowWrap: "anywhere" }}>{description}</Typography>}
        </Box>
        {actions && <Box data-testid="leader-page-actions" role="group" aria-label="Page actions" sx={{ display: "flex", flexWrap: "wrap", gap: 1, flex: { md: "0 0 auto" }, maxWidth: "100%", minWidth: 0, "& > *": { flex: { xs: "1 1 124px", md: "0 1 auto" }, minWidth: 0, minHeight: 44, whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "center" } }}>{actions}</Box>}
    </Box>;
    return <>
        {visibleTitle ? (
            <Box component="h1" sx={{ typography: "h4", color: "secondary.main", fontSize: { xs: "1.5rem", md: "2rem" }, fontWeight: 800, mb: 1, overflowWrap: "anywhere" }}>
                {title}
            </Box>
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
