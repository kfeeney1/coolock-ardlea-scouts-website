import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import MedicationManagementForm, { validateMedication } from "../consent/MedicationManagementForm";
import YesNoField from "../consent/YesNoField";
import type { ParentConsentRecord, ParentLinkedMember } from "../../services/parentConsent";
import { updateParentConsent, validateParentConsentRecord } from "../../services/parentConsent";
import type { MedicationManagementData } from "../../services/consentApplications";
import { focusFirstInvalidFieldAfterRender } from "../../services/formValidationFocus";
import { sanitizePhoneInput } from "../../services/phoneInput";
import DateRangeFields from "../DateRangeFields";
import { useParentConsentDraftGuard } from "./ParentConsentDraftGuard";
import ParentConsentPanel from "./ParentConsentPanel";
import { firstInvalidConsentPanel, parentConsentDisplayErrors, type ConsentPanelKey } from "./parentConsentPanels.ts";
import { createParentConsentSaveGate } from "./parentConsentSaveGate.ts";
import { isValidDateRange } from "../../services/dateRangeLogic";
import { formatSiteDateTime } from "../../services/siteDateFormat";

type Props = { consent: ParentConsentRecord; onSaved: () => Promise<void> | void; redesigned?: boolean; member?: ParentLinkedMember };
type ConsentErrors = ReturnType<typeof validateParentConsentRecord>;
const PHONE_FIELDS = new Set<keyof ParentConsentRecord>(["gpTel", "mobile1", "mobile2", "homePhone", "workPhone", "altContactPhone"]);

export default function ParentConsentEditor({ consent, onSaved, redesigned: configuredRedesign = false, member }: Props) {
    const [redesigned] = useState(configuredRedesign);
    const [form, setForm] = useState(consent);
    const [saving, setSaving] = useState(false);
    const [saveGate] = useState(createParentConsentSaveGate);
    const [persisted, setPersisted] = useState(consent);
    const dirty = JSON.stringify(form) !== JSON.stringify(persisted);
    const guard = useParentConsentDraftGuard();
    const registrationId = useId();
    const [created, setCreated] = useState(false);
    const [expanded, setExpanded] = useState<ConsentPanelKey[]>(["period"]);
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [validationErrors, setValidationErrors] = useState<ConsentErrors>({});
    const [medicationErrors, setMedicationErrors] = useState<Partial<Record<keyof MedicationManagementData, string>>>({});
    const editorRef = useRef<HTMLDivElement | null>(null);

    const set = (key: keyof ParentConsentRecord, value: string) => {
        if (saveGate.isSaving()) return;
        const next = PHONE_FIELDS.has(key) ? sanitizePhoneInput(value) : value;
        setForm((current) => ({ ...current, [key]: next }));
        setValidationErrors((current) => ({ ...current, [key]: undefined }));
    };

    const save = async (): Promise<boolean> => {
        if (saveGate.isSaving() || created) return false;
        setMessage(""); setError("");
        const medicationValidation = validateMedication(form.medicationManagement, "youth");
        const validation = parentConsentDisplayErrors(validateParentConsentRecord(form), medicationValidation,
            isValidDateRange(form.consentFrom, form.consentTo, { requireStart: true, requireEnd: true }));
        setValidationErrors(validation); setMedicationErrors(medicationValidation);
        if (Object.values(validation).some(Boolean) || Object.values(medicationValidation).some(Boolean)) {
            setError("Please correct the highlighted fields before saving.");
            const panel = firstInvalidConsentPanel(validation, medicationValidation);
            if (redesigned && panel) setExpanded(current => current.includes(panel) ? current : [...current, panel]);
            focusFirstInvalidFieldAfterRender(editorRef.current?.querySelector(`[data-consent-panel="${panel}"]`) ?? editorRef.current ?? document);
            return false;
        }
        setSaving(true);
        try {
            const result = await saveGate.run(
                () => updateParentConsent(consent.id, form),
                () => {
                    setPersisted(form);
                    if (!consent.id) setCreated(true);
                    setMessage("Consent and medical details updated successfully.");
                },
                onSaved
            );
            if (result.status === "failed") {
                setError(applicationErrorMessage(result.error, "Unable to save the consent and medical details.", "ParentConsentEditor"));
                return false;
            }
            if (result.status === "refresh-failed") setError("Saved successfully, but the portal summary could not refresh. Reload to see the latest record.");
            return result.status === "saved" || result.status === "refresh-failed";
        } finally { setSaving(false); }
    };

    // The guard always invokes the latest draft, including edits made since registration.
    const saveRef = useRef(save);
    saveRef.current = save;
    const discardRef = useRef(() => { setForm(persisted); setValidationErrors({}); setMedicationErrors({}); setError(""); setMessage(""); });
    discardRef.current = () => { setForm(persisted); setValidationErrors({}); setMedicationErrors({}); setError(""); setMessage(""); };
    const register = guard?.register;
    useEffect(() => {
        if (!register || !dirty) return;
        return register(registrationId, { save: () => saveRef.current(), discard: () => discardRef.current(), isSaving: saveGate.isSaving });
    }, [dirty, register, registrationId, saveGate]);

    const field = (key: keyof ParentConsentRecord, label: string, extra: Record<string, unknown> = {}) => (
        <TextField label={label} value={String(form[key] ?? "")} onChange={(e) => set(key, e.target.value)}
            error={Boolean(validationErrors[key as keyof ConsentErrors])} helperText={validationErrors[key as keyof ConsentErrors]} {...extra} />
    );
    const phoneField = (key: keyof ParentConsentRecord, label: string) => field(key, label, {
        type: "tel", inputMode: "tel", slotProps: { htmlInput: { inputMode: "tel", autoComplete: "tel" } }
    });
    const yesNoField = (label: string, key: keyof ParentConsentRecord) => (
        <Box data-testid={`parent-consent-select-${String(key)}`} data-validation-invalid={validationErrors[key as keyof ConsentErrors] ? "true" : undefined}>
            <YesNoField label={label} value={form[key] === "Yes" || form[key] === "No" ? form[key] : ""}
                error={validationErrors[key as keyof ConsentErrors]} onChange={(value) => set(key, value)} />
        </Box>
    );

    const panel = (key: ConsentPanelKey, title: string, children: ReactNode) => <Box data-consent-panel={key}>
        <ParentConsentPanel title={title} redesigned={redesigned} expanded={expanded.includes(key)} onToggle={() => setExpanded(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key])}>{children}</ParentConsentPanel>
    </Box>;

    return <Paper ref={editorRef} variant="outlined" aria-busy={saving} sx={{ p: { xs: 1, md: 3 }, minWidth: 0, overflowWrap: "anywhere" }}>
        <Typography variant="h5" color="secondary" sx={{ fontWeight: 800 }}>{member?.displayName || form.childName}</Typography>
        <Typography color="text.secondary">{member?.section || form.scoutSection} · DOB {member?.dateOfBirth || form.childDOB || "not recorded"}</Typography>
        {redesigned && <Typography variant="body2" color="text.secondary">Read-only child details · {consent.id ? "Consent linked" : "Consent not started"}{consent.recordStatus ? ` · Record status: ${consent.recordStatus}` : ""}{(consent.parentUpdatedAt || consent.updatedAt || consent.submittedAt) ? ` · Last updated ${formatSiteDateTime((consent.parentUpdatedAt || consent.updatedAt || consent.submittedAt)!)}` : ""}</Typography>}
        {message && <Alert severity="success" sx={{ mt: 2 }}>{message}</Alert>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

        <Box component="fieldset" disabled={saving || created} sx={{ m: 0, p: 0, border: 0, minWidth: 0 }}>
        <Stack spacing={2} sx={{ mt: 2 }}>
        {panel("period", "Consent period", <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
            <Box sx={{ gridColumn: "1 / -1" }}><DateRangeFields startDate={form.consentFrom} endDate={form.consentTo} startLabel="Consent from" endLabel="Consent to" startRequired endRequired startError={validationErrors.consentFrom} endErrorMessage={validationErrors.consentTo} onStartDateChange={(value) => set("consentFrom", value)} onEndDateChange={(value) => set("consentTo", value)} /></Box>
            {yesNoField("Photo consent", "photoConsent")}{yesNoField("Water activities", "waterActivities")}{yesNoField("Can swim", "canSwim")}
        </Box>)}

        {panel("medical", "Medical information", <><Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
            {yesNoField("Serious illness / condition", "seriousIllness")}{yesNoField("Regular medication", "regularMeds")}
            {yesNoField("Medication allergies", "medAllergies")}{yesNoField("Other allergies", "allergies")}
            {yesNoField("Dietary requirements", "dietaryReqs")}{yesNoField("Vaccinations up to date", "vaccinated")}
        </Box>
        <TextField fullWidth multiline minRows={3} required={["seriousIllness","regularMeds","medAllergies","allergies","dietaryReqs"].some((key) => form[key as keyof ParentConsentRecord] === "Yes")}
            label="Medical details / further information" value={form.medicalFurtherInfo} onChange={(e) => set("medicalFurtherInfo", e.target.value)}
            error={Boolean(validationErrors.medicalFurtherInfo)} helperText={validationErrors.medicalFurtherInfo} sx={{ mt: 2 }} /></>)}
        {panel("medication", "Medication management", <MedicationManagementForm compact={redesigned} mode="youth" value={form.medicationManagement} errors={medicationErrors}
            sharedIdentity={{ memberName: form.childName, dateOfBirth: form.childDOB, address: form.homeAddress }}
            onChange={(medicationManagement) => {
                if (saveGate.isSaving()) return;
                setMedicationErrors({});
                setForm((current) => ({ ...current, gpName: current.gpName || medicationManagement.doctorName,
                    gpTel: current.gpTel || medicationManagement.doctorTel, medicationManagement }));
            }} />)}

        {panel("gp", "GP details", <Stack spacing={2}>{field("gpName","GP name")}{phoneField("gpTel","GP telephone")}{field("gpAddress","GP address")}
            {field("lastCheckup","Last check-up",{type:"date",slotProps:{inputLabel:{shrink:true}}})}</Stack>)}

        {panel("contacts", "Parent & emergency contacts", <><Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
            {field("parent1Name","Parent / guardian 1")}{phoneField("mobile1","Parent / guardian 1 mobile")}
            {field("parent2Name","Parent / guardian 2")}{phoneField("mobile2","Parent / guardian 2 mobile")}
            {phoneField("homePhone","Home phone")}{phoneField("workPhone","Work phone")}{field("email","Email",{type:"email"})}
            {field("altContactName","Alternative emergency contact")}{phoneField("altContactPhone","Alternative contact phone")}
        </Box>
        <TextField fullWidth multiline minRows={2} label="Home address" value={form.homeAddress} onChange={(e) => set("homeAddress",e.target.value)}
            error={Boolean(validationErrors.homeAddress)} helperText={validationErrors.homeAddress} sx={{ mt: 2 }} />
        <TextField fullWidth multiline minRows={2} label="Additional information" value={form.additionalInfo} onChange={(e) => set("additionalInfo",e.target.value)} sx={{ mt: 2 }} /></>)}
        </Stack>
        </Box>
        <Alert severity="info" sx={{ mt: 3 }}>Your child’s name, date of birth, section, record status and internal leader fields cannot be changed from the Parent Portal.</Alert>
        <Stack sx={{ mt: 2, ...(redesigned ? { position: "sticky", bottom: 0, zIndex: 1, bgcolor: "background.paper", borderTop: "1px solid", borderColor: "divider", py: 1 } : {}) }} spacing={1}>
            {redesigned && <Typography role="status" variant="body2">{dirty ? "Unsaved changes" : "No unsaved changes"}</Typography>}
            <Button variant="contained" color={redesigned ? "primary" : "success"} disabled={saving || created} onClick={() => void save()} sx={{ minHeight: 44 }}>{saving ? "Saving…" : "Save Consent & Medical Details"}</Button>
        </Stack>
    </Paper>;
}
