import { useParentConsentDraftGuard } from "./parent/ParentConsentDraftGuard";
import { useCalendarAccess } from "../hooks/useCalendarAccess";
import { usePublicHallHire } from "../hooks/usePublicHallHire";
import { applicationErrorMessage, reportApplicationError } from "../services/applicationErrors.ts";
import {
    Alert, AppBar, Box, Button, IconButton, Menu, MenuItem, Toolbar, Typography
} from "@mui/material";
import { useMaintenanceAccess } from "../hooks/useMaintenanceAccess";
import { maintenanceNavItem, calendarNavItem } from "../navigation/leaderNavigation";
import MenuIcon from "@mui/icons-material/Menu";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import logo from "../assets/logo.png";
import { useBackDismiss } from "../hooks/useBackDismiss";
import { brandColours } from "../theme/theme";
import { usePublicSiteContent } from "./PublicSiteContentProvider";
import { useAdminAuth } from "./admin/AdminAuthProvider";
import { loadPublicParentLoginEnabled } from "../services/siteSettings";
import { shouldShowHeaderParentPortal, shouldShowPublicParentLogin } from "../security/parentLoginVisibility";

function roleSummary(profile: ReturnType<typeof useAdminAuth>["adminProfile"]): string {
    if (!profile) return "";
    const appointments = [...new Set(profile.appointments.map((item) => item.appointment).filter(Boolean))];
    if (appointments.length) return appointments.join(" · ");
    if (profile.scoutingRole) return profile.scoutingRole;
    return profile.role === "super-admin" ? "Super Admin" : profile.role === "admin" ? "Admin" : "Leader";
}

export default function Header() {
    const hallHire = usePublicHallHire();
    const maintenance = useMaintenanceAccess();
    const calendar = useCalendarAccess();
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const [signOutError, setSignOutError] = useState("");
    const [signingOut, setSigningOut] = useState(false);
    const [parentLoginEnabled, setParentLoginEnabled] = useState<boolean | null>(null);
    const signOutInFlight = useRef(false);
    const { user, adminProfile, authorised, loading, logout } = useAdminAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
 const consentGuard = useParentConsentDraftGuard();
    const content = usePublicSiteContent();
    const menuItems = content.navigation.filter((item) => item.path !== "/hall-hire" && item.path !== "/activities/consent" && !/consent/i.test(item.label)).concat(hallHire.enabled ? [{label: "Hall Hire", path: "/hall-hire"}] : []).concat(calendar.allowed && !authorised ? [calendarNavItem] : []).concat(maintenance.allowed && !authorised ? [maintenanceNavItem] : []);
    const isPublicRoute = !pathname.startsWith("/leader");
    const showDashboardReturn = isPublicRoute && authorised && Boolean(adminProfile);
    const showPublicParentLogin = shouldShowPublicParentLogin(parentLoginEnabled, Boolean(user), loading);
    const showHeaderParentPortal = shouldShowHeaderParentPortal(Boolean(user), loading, pathname);
    const identity = adminProfile ? `${adminProfile.displayName} · ${roleSummary(adminProfile)}` : "";
    const menuHistoryReady = useBackDismiss(Boolean(anchorEl), () => setAnchorEl(null), "public-mobile-navigation");

    useEffect(() => {
        setSigningOut(false);
        setSignOutError("");
    }, [user?.uid, pathname]);

    useEffect(() => {
        let cancelled = false;
        void loadPublicParentLoginEnabled().then((enabled) => {
            if (!cancelled) setParentLoginEnabled(enabled);
        }).catch((error) => {
            reportApplicationError(error, { area: "Header", operation: "Unable to load public Parent Login visibility" });
            if (!cancelled) setParentLoginEnabled(false);
        });
        return () => { cancelled = true; };
    }, []);

    const handleSignOut = async () => {
        if (signOutInFlight.current) return;
        signOutInFlight.current = true;
        const destination = pathname.startsWith("/leader") ? "/leader/login" : "/";
        setSigningOut(true);
        setSignOutError("");
        try {
            await logout();
            navigate(destination, { replace: true });
        } catch (error) {
            setSignOutError(applicationErrorMessage(error, "Sign out did not complete.", "Header"));
            setAnchorEl(null);
        } finally {
            signOutInFlight.current = false;
            setSigningOut(false);
        }
    };

    return <><AppBar data-site-sticky-header data-theme-surface="header" position="sticky" elevation={3} sx={{ backgroundColor: "primary.main", borderBottom: `4px solid ${brandColours.navy}` }}>
        <Toolbar sx={{ minHeight: { xs: 72, md: 82 }, gap: 1 }}>
            <Box component={Link} to="/" sx={{ display: "flex", alignItems: "center", textDecoration: "none", color: "inherit", flexGrow: 1, minWidth: 0 }}>
                <Box component="img" src={logo} alt={content.group.name} sx={{ width: { xs: 52, md: 64 }, height: { xs: 52, md: 64 }, objectFit: "contain", mr: { xs: 1.25, md: 2 }, flexShrink: 0 }} />
                <Box sx={{ minWidth: 0, display: "flex", alignItems: { xs: "flex-start", sm: "center" }, flexDirection: { xs: "column", sm: "row" }, gap: { sm: 1.25 } }}>
                    <Box sx={{ minWidth: 0 }}><Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.1, fontSize: { xs: "1rem", sm: "1.15rem" } }}>{content.group.headerPrimary}</Typography><Typography variant="body2" sx={{ lineHeight: 1.2, display: { xs: "none", sm: "block" } }}>{content.group.headerSecondary}</Typography></Box>
                    {identity && <Typography data-testid="authenticated-header-identity" variant="caption" sx={{ maxWidth: { xs: "45vw", md: 280 }, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 700 }} title={identity}>{identity}</Typography>}
                </Box>
            </Box>
            <Box sx={{ display: { xs: "none", md: "flex" }, alignItems: "center", gap: 0.5 }}>
                {menuItems.map((item) => <Button key={item.path} data-control-role="menu" component={Link} to={item.path} variant="text" color="inherit" sx={{ color: "white", px: 1.25, "&:hover": { backgroundColor: "secondary.main" } }}>{item.label}</Button>)}
                <Button component={Link} to="/join" variant="contained" color="success" sx={{ ml: 1, boxShadow: "none" }}>Join Us</Button>
                {showDashboardReturn && <Button component={Link} to="/leader" variant="outlined" color="inherit" sx={{ ml: 1, color: "white", borderColor: "rgba(255,255,255,0.75)", fontWeight: 800 }}>Dashboard</Button>}
                {showHeaderParentPortal && <Button component={Link} to="/parent" variant="outlined" color="inherit" sx={{ ml: 1, color: "white", borderColor: "rgba(255,255,255,0.75)", fontWeight: 700 }}>Parent Portal</Button>}
                {user && isPublicRoute ? <Button onClick={() => { if (consentGuard) consentGuard.request(() => void handleSignOut()); else void handleSignOut(); }} disabled={signingOut} variant="contained" color="secondary" sx={{ ml: 1, boxShadow: "none" }}>{signingOut ? "Signing Out…" : "Sign Out"}</Button> : !user && !loading ? <Button component={Link} to="/leader/login" variant="contained" color="secondary" sx={{ ml: 1, boxShadow: "none" }}>Leader Login</Button> : null}
                {showPublicParentLogin && <Button component={Link} to="/parent" variant="outlined" color="inherit" sx={{ ml: 1, color: "white", borderColor: "rgba(255,255,255,0.75)", fontWeight: 800 }}>Parent Login</Button>}
            </Box>
            <Box sx={{ display: { xs: "flex", md: "none" } }}><IconButton color="inherit" onClick={(event) => setAnchorEl(event.currentTarget)} aria-label="Open navigation menu"><MenuIcon /></IconButton><Menu anchorEl={anchorEl} open={Boolean(anchorEl) && menuHistoryReady} onClose={() => setAnchorEl(null)}>{menuItems.map((item) => <MenuItem key={item.path} component={Link} to={item.path} replace>{item.label}</MenuItem>)}<MenuItem component={Link} to="/join" replace sx={{ color: "success.dark", fontWeight: 800 }}>Join Us</MenuItem>{showDashboardReturn && <MenuItem component={Link} to="/leader" replace sx={{ color: "primary.dark", fontWeight: 800 }}>Dashboard</MenuItem>}{showHeaderParentPortal && <MenuItem component={Link} to="/parent" replace sx={{ color: "primary.dark", fontWeight: 800 }}>Parent Portal</MenuItem>}{user ? <MenuItem component="button" disabled={signingOut} onClick={() => { if (consentGuard) consentGuard.request(() => void handleSignOut()); else void handleSignOut(); }} sx={{ color: "secondary.main", fontWeight: 800, width: "100%" }}>{signingOut ? "Signing Out…" : "Sign Out"}</MenuItem> : !loading ? <><MenuItem component={Link} to="/leader/login" replace sx={{ color: "secondary.main", fontWeight: 800 }}>Leader Login</MenuItem>{showPublicParentLogin && <MenuItem component={Link} to="/parent" replace sx={{ color: "primary.dark", fontWeight: 800 }}>Parent Login</MenuItem>}</> : null}</Menu></Box>
        </Toolbar>
    </AppBar>{signOutError && <Alert severity="error" role="alert">{signOutError}</Alert>}</>;
}
