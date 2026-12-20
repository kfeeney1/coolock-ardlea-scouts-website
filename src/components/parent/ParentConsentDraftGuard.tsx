import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { afterTransientOverlayClose } from "../../services/afterTransientOverlayClose";
import { useParentConsentNavigationGuard } from "./useParentConsentNavigationGuard";

type Draft = { save: () => Promise<boolean>; discard: () => void; isSaving: () => boolean };
type Guard = { register: (id: string, draft: Draft) => () => void; request: (action: () => void) => void; hasDrafts: () => boolean };
const Context = createContext<Guard | null>(null);
export const useParentConsentDraftGuard = () => useContext(Context);

export default function ParentConsentDraftGuard({ children }: { children: ReactNode }) {
    const drafts = useRef(new Map<string, Draft>());
    const pending = useRef<(() => void) | null>(null);
    const savingRef = useRef(false);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const register = useCallback((id: string, draft: Draft) => {
        drafts.current.set(id, draft);
        return () => { if (drafts.current.get(id) === draft) drafts.current.delete(id); };
    }, []);
    const hasDrafts = useCallback(() => drafts.current.size > 0, []);
    const request = useCallback((action: () => void) => {
        if (pending.current) return;
        if (!drafts.current.size) { action(); return; }
        pending.current = action;
        setFailed(false);
        setOpen(true);
    }, []);
    useParentConsentNavigationGuard(hasDrafts, request);
    const stay = () => { if (savingRef.current) return; pending.current = null; setOpen(false); };
    const finish = () => {
        const action = pending.current;
        setOpen(false);
        // Consume the modal's same-route history entry before replaying a POP
        // or changing child context. Do not leave a stale modal history entry.
        afterTransientOverlayClose(() => { pending.current = null; action?.(); });
    };
    const discard = () => {
        if (savingRef.current) return;
        if ([...drafts.current.values()].some(draft => draft.isSaving())) { setFailed(true); return; }
        for (const draft of drafts.current.values()) draft.discard();
        drafts.current.clear();
        finish();
    };
    const save = async () => {
        if (savingRef.current) return;
        savingRef.current = true;
        setSaving(true);
        try {
            for (const [id, draft] of [...drafts.current.entries()]) {
                if (!await draft.save()) { setFailed(true); return; }
                if (drafts.current.get(id) === draft) drafts.current.delete(id);
            }
            finish();
        } finally { savingRef.current = false; setSaving(false); }
    };
    return <Context.Provider value={{ register, request, hasDrafts }}>
        {children}
        <Dialog open={open} onClose={stay} aria-labelledby="parent-consent-guard-title">
            <DialogTitle id="parent-consent-guard-title">Unsaved consent changes</DialogTitle>
            <DialogContent><Typography>Save your changes before leaving, discard them, or stay to continue editing.</Typography>
                {failed && <Typography role="alert" color="error">Some changes could not be saved. Stay to review the highlighted fields.</Typography>}
            </DialogContent>
            <DialogActions sx={{ flexWrap: "wrap" }}>
                <Button disabled={saving} onClick={stay} sx={{ minHeight: 44 }}>Stay</Button>
                <Button disabled={saving} onClick={discard} color="error" sx={{ minHeight: 44 }}>Discard</Button>
                <Button disabled={saving} onClick={() => void save()} variant="contained" sx={{ minHeight: 44 }}>{saving ? "Saving…" : "Save"}</Button>
            </DialogActions>
        </Dialog>
    </Context.Provider>;
}
