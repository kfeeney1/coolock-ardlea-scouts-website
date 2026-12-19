export type ParentConsentSaveResult =
    | { status: "busy" }
    | { status: "failed"; error: unknown }
    | { status: "saved" }
    | { status: "refresh-failed"; error: unknown };

/** A synchronous per-editor lock. A secondary refresh failure must not turn a
 * successful persistence into a retryable write, particularly on creation. */
export function createParentConsentSaveGate() {
    let busy = false;
    return {
        isSaving: () => busy,
        async run(persist: () => Promise<void>, onPersisted: () => void, refresh: () => Promise<void> | void): Promise<ParentConsentSaveResult> {
            if (busy) return { status: "busy" };
            busy = true;
            try {
                try { await persist(); } catch (error) { return { status: "failed", error }; }
                onPersisted();
                try { await refresh(); } catch (error) { return { status: "refresh-failed", error }; }
                return { status: "saved" };
            } finally { busy = false; }
        }
    };
}
