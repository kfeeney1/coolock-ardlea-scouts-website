import { groupFinanceReportAccess } from "../security/groupFinanceReportAccess";
import { sectionFinanceReportSections } from "../security/memberSubsExportAccess";
import DatePickerField from "../components/DatePickerField";
import { formatSiteDateTime } from "../services/siteDateFormat";
import { applicationErrorMessage, reportApplicationError } from "../services/applicationErrors.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Alert, Box, Button, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControl, InputLabel, MenuItem, Paper, Stack, TextField, Typography,
} from "@mui/material";
import StableSelect from "../components/StableSelect";
import LeaderDashboardHeader from "../components/admin/LeaderDashboardHeader";
import { useAdminAuth } from "../components/admin/AdminAuthProvider";
import { hasGroupFinanceAppointment } from "../security/scoutingAppointments";
import SectionCashbookHistory from "../components/finance/SectionCashbookHistory";
import FinanceReportsPanel from "../components/admin/FinanceReportsPanel";
import NewSectionFloatDialog from "../components/finance/NewSectionFloatDialog";
import { addFinanceReceipt } from "../services/financeReceipts";
import { createFinanceTransaction, loadFinanceTransactions, reverseFinanceTransaction } from "../services/financeLedger";
import { createFinanceReconciliation, loadFinanceReconciliations } from "../services/financeReconciliations";
import {
  DEFAULT_FINANCE_CATEGORIES,
  FLOAT_CLOSE_CATEGORY,
  FLOAT_OPEN_CATEGORY,
  FLOAT_TOP_UP_CATEGORY,
  calculateLedgerBalanceCents,
  reconcileFinanceFloat,
  signedAmountCents,
  type FinanceReconciliationRecord,
  type FinanceTransaction,
  type FinanceTransactionType,
} from "../services/financeLedgerLogic";

const GROUP_SECTIONS = ["Beavers", "Cubs", "Scouts", "Ventures", "Group"];
type FloatAction = "opening-float" | "float-top-up" | "money-out" | "close-float";

const formatEuro = (cents: number) => new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(cents / 100);
const today = () => new Date().toISOString().slice(0, 10);
function eurosToCents(value: string): number | null {
  const normalised = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return null;
  const numeric = Number(normalised);
  return Number.isFinite(numeric) ? Math.round(numeric * 100) : null;
}

function currencyInputValue(value: string): string | null {
  const normalised = value.replace(",", ".");
  if (normalised === "" || /^\d+(\.\d{0,2})?$/.test(normalised)) return normalised;
  return null;
}

export default function SectionCashbook() {
  const [searchParams] = useSearchParams();
  const navigationView = searchParams.get("view");
  const pageIdentity = navigationView === "treasurer" ? "treasurer-floats" : navigationView === "group-operations" ? "group-section-floats" : "section-floats";
  const { adminProfile } = useAdminAuth();
  const canOpenReports = groupFinanceReportAccess(adminProfile).canOpen || sectionFinanceReportSections(adminProfile).length > 0;
  const isAllSectionsRole = adminProfile?.role === "admin" || adminProfile?.role === "super-admin" || hasGroupFinanceAppointment(adminProfile?.appointments, adminProfile?.scoutingRole);
  const sections = useMemo(() => isAllSectionsRole ? GROUP_SECTIONS : (adminProfile?.sections ?? []).filter((item) => item !== "Group"), [adminProfile, isAllSectionsRole]);
  const [section, setSection] = useState("");
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [reconciliations, setReconciliations] = useState<FinanceReconciliationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [receiptRefreshKey, setReceiptRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [type, setType] = useState<FloatAction>("money-out");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>(DEFAULT_FINANCE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [transactionDate, setTransactionDate] = useState(today());
  const [failedReceiptFiles, setFailedReceiptFiles] = useState<Record<string, File>>({});
  const receiptInput = useRef<HTMLInputElement>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [countedCash, setCountedCash] = useState("");
  const [reconciliationNote, setReconciliationNote] = useState("");
  const [correction, setCorrection] = useState<FinanceTransaction | null>(null);
  const [correctionDate, setCorrectionDate] = useState(today());
  const [correctionReason, setCorrectionReason] = useState("");
  const [reportsOpen, setReportsOpen] = useState(false);
  const [newFloatOpen, setNewFloatOpen] = useState(false);
  const [newFloatSection, setNewFloatSection] = useState("");
  const [newFloatAmount, setNewFloatAmount] = useState("");
  const [newFloatDate, setNewFloatDate] = useState(today());
  const [newFloatNote, setNewFloatNote] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => { if (!section && sections.length) setSection(sections[0]); }, [section, sections]);

  const openNewFloat = () => {
    setNewFloatSection(section || sections[0] || "");
    setNewFloatAmount("");
    setNewFloatDate(today());
    setNewFloatNote("");
    setError("");
    setSuccess("");
    setNewFloatOpen(true);
  };

  const createNewFloat = async () => {
    const amountCents = eurosToCents(newFloatAmount);
    if (!newFloatSection) { setError("Select the section that owns this float."); return; }
    if (amountCents === null || amountCents <= 0) { setError("Enter an opening amount greater than zero with no more than two decimal places."); return; }
    setSaving(true); setError(""); setSuccess("");
    try {
      await createFinanceTransaction({
        section: newFloatSection, type: "opening-float", amountCents, category: FLOAT_OPEN_CATEGORY,
        description: newFloatNote.trim() || "Open float", transactionDate: newFloatDate,
        sourceTransactionId: "", reversalOfTransactionId: ""
      });
      const createdSection = newFloatSection;
      setNewFloatOpen(false); setNewFloatAmount(""); setNewFloatNote("");
      setSuccess("New " + createdSection + " float created with an opening balance of " + formatEuro(amountCents) + ".");
      if (section === createdSection) await refresh(); else setSection(createdSection);
    } catch (creationError) {
      setError(applicationErrorMessage(creationError, "Unable to create this section float.", "SectionCashbook"));
    } finally { setSaving(false); }
  };

  const refresh = async () => {
    if (!section) return;
    setLoading(true); setError("");
    try {
      const [nextTransactions, nextReconciliations] = await Promise.all([loadFinanceTransactions(section), loadFinanceReconciliations(section)]);
      setTransactions(nextTransactions); setReconciliations(nextReconciliations);
    } catch (refreshError) { setError(applicationErrorMessage(refreshError, "Unable to load this section float.", "SectionCashbook"));
    } finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, [section]);

  const balanceCents = useMemo(() => calculateLedgerBalanceCents(transactions), [transactions]);
  const reversedIds = useMemo(() => new Set(transactions.map((item) => item.reversalOfTransactionId).filter(Boolean)), [transactions]);
  const countedCents = useMemo(() => eurosToCents(countedCash), [countedCash]);
  const reconciliationPreview = useMemo(() => countedCents === null ? null : reconcileFinanceFloat(transactions, countedCents), [transactions, countedCents]);
  const isMoneyOut = type === "money-out";
  const isCloseFloat = type === "close-float";
  const enteredAmountCents = useMemo(() => isCloseFloat ? balanceCents : eurosToCents(amount), [amount, balanceCents, isCloseFloat]);

  useEffect(() => {
    setReceiptFile(null);
    if (type !== "money-out") setCategory(DEFAULT_FINANCE_CATEGORIES[0]);
  }, [type]);

  const submit = async () => {
    const amountCents = enteredAmountCents;
    if (amountCents === null || amountCents <= 0) {
      setError(isCloseFloat ? "There is no float balance to close." : "Enter an amount greater than zero with no more than two decimal places.");
      return;
    }
    if (type === "opening-float" && balanceCents > 0) { setError("Close the current float before opening another one."); return; }
    if (type === "money-out" && amountCents > balanceCents) { setError("Money out cannot be greater than the current section float."); return; }
    if (type === "money-out" && !description.trim()) { setError("Enter what the money was spent on."); return; }

    const storedType: FinanceTransactionType = type === "opening-float" ? "opening-float" : type === "float-top-up" ? "income" : "expense";
    const storedCategory = type === "opening-float" ? FLOAT_OPEN_CATEGORY : type === "float-top-up" ? FLOAT_TOP_UP_CATEGORY : type === "close-float" ? FLOAT_CLOSE_CATEGORY : category;
    const storedDescription = description.trim() || (type === "opening-float" ? "Open float" : type === "float-top-up" ? "Float top up" : "Close float");
    const selectedReceipt = type === "money-out" ? receiptFile : null;

    setSaving(true); setError("");
    let transactionId = "";
    try {
      transactionId = await createFinanceTransaction({ section, type: storedType, amountCents, category: storedCategory, description: storedDescription, transactionDate, sourceTransactionId: "", reversalOfTransactionId: "" });
      setAmount("");
      setDescription("");
      await refresh();
    } catch (submitError) {
      setError(applicationErrorMessage(submitError, "Unable to save this transaction.", "SectionCashbook"));
      return;
    } finally {
      setSaving(false);
    }

    if (!selectedReceipt || !transactionId) {
      setReceiptFile(null);
      return;
    }

    setUploadingReceipt(true);
    try {
      await addFinanceReceipt(transactionId, section, selectedReceipt);
      setReceiptFile(null);
      setReceiptRefreshKey((value) => value + 1);
      setSuccess("Money out saved and receipt uploaded successfully.");
    } catch (receiptError) {
      setFailedReceiptFiles((files) => ({ ...files, [transactionId]: selectedReceipt }));
      reportApplicationError(receiptError, { area: "SectionCashbook", operation: "Upload receipt for saved transaction" });
      setReceiptFile(null);
    } finally {
      setUploadingReceipt(false);
    }
  };

  const saveReconciliation = async () => {
    if (countedCents === null) { setError("Enter the physical cash counted with no more than two decimal places."); return; }
    setSaving(true); setError("");
    try { await createFinanceReconciliation(section, transactions, countedCents, reconciliationNote); setCountedCash(""); setReconciliationNote(""); await refresh(); }
    catch (reconciliationError) { setError(applicationErrorMessage(reconciliationError, "Unable to save this reconciliation.", "SectionCashbook")); }
    finally { setSaving(false); }
  };

  const saveCorrection = async () => {
    if (!correction) return;
    setSaving(true); setError("");
    try { await reverseFinanceTransaction(correction, correctionDate, correctionReason.trim() || undefined); setCorrection(null); setCorrectionReason(""); setCorrectionDate(today()); await refresh(); }
    catch (correctionError) { setError(applicationErrorMessage(correctionError, "Unable to create the correction.", "SectionCashbook")); }
    finally { setSaving(false); }
  };

  return <Box data-testid={`page-${pageIdentity}`} sx={{ minHeight: "100vh", backgroundColor: "background.default", py: { xs: 3, md: 5 } }}>
    <Container maxWidth="xl">
      <LeaderDashboardHeader />
      <Stack spacing={3}>
        <Paper elevation={2} sx={{ p: { xs: 2.5, md: 4 } }}>
          <Typography variant="h4" color="secondary" sx={{ fontWeight: 800 }}>Section Floats</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>Track only the physical section float: open it, top it up, record money out, and close it. The float can never go below €0.00.</Typography>
          <Box sx={{ mt: 3, display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr auto" }, gap: 2, alignItems: "center" }}>
            <FormControl fullWidth><InputLabel id="finance-section-label">Section</InputLabel><StableSelect labelId="finance-section-label" id="finance-section" label="Section" value={section} onChange={(event) => setSection(String(event.target.value))}>{sections.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}</StableSelect></FormControl>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" } }}><Button variant="contained" color="success" onClick={openNewFloat} disabled={sections.length === 0} sx={{ minHeight: 44, whiteSpace: "nowrap" }}>New Float</Button><Paper variant="outlined" sx={{ px: 3, py: 2, minWidth: 190 }}><Typography variant="caption" color="text.secondary">Current float</Typography><Typography variant="h5" sx={{ fontWeight: 800 }}>{formatEuro(balanceCents)}</Typography></Paper>{canOpenReports && <Button variant="outlined" color="secondary" onClick={() => setReportsOpen((value) => !value)} aria-expanded={reportsOpen} aria-controls="section-float-reports" sx={{ minHeight: 44 }}>{reportsOpen ? "Hide reports" : "Generate report"}</Button>}</Stack>
          </Box>
        </Paper>
        {success && <Alert severity="success" onClose={() => setSuccess("")}>{success}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        {canOpenReports && reportsOpen && <Box id="section-float-reports"><FinanceReportsPanel initialSection={section} /></Box>}
        <NewSectionFloatDialog open={newFloatOpen} saving={saving} sections={sections} section={newFloatSection} amount={newFloatAmount} date={newFloatDate} note={newFloatNote} onSectionChange={setNewFloatSection} onAmountChange={setNewFloatAmount} onDateChange={setNewFloatDate} onNoteChange={setNewFloatNote} onClose={() => setNewFloatOpen(false)} onCreate={() => void createNewFloat()} />

        <Paper elevation={2} sx={{ p: { xs: 2.5, md: 4 } }}>
          <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>Float transaction</Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
            <FormControl><InputLabel id="finance-type-label">Transaction</InputLabel><StableSelect labelId="finance-type-label" id="finance-type" label="Transaction" value={type} onChange={(event) => setType(event.target.value as FloatAction)}><MenuItem value="opening-float">Open float</MenuItem><MenuItem value="float-top-up">Float top up</MenuItem><MenuItem value="money-out">Money out</MenuItem><MenuItem value="close-float">Close float</MenuItem></StableSelect></FormControl>
            <TextField
              label="Amount (€)"
              value={isCloseFloat ? (balanceCents / 100).toFixed(2) : amount}
              onChange={(event) => {
                const next = currencyInputValue(event.target.value);
                if (next !== null) setAmount(next);
              }}
              disabled={isCloseFloat}
              helperText={isCloseFloat ? "Closing the float removes the full remaining balance." : "Maximum two decimal places."}
              slotProps={{ htmlInput: { inputMode: "decimal", pattern: "[0-9]*[.,]?[0-9]{0,2}" } }}
            />
            {isMoneyOut && <FormControl><InputLabel id="finance-category-label">Outgoing category</InputLabel><StableSelect labelId="finance-category-label" id="finance-category" label="Outgoing category" value={category} onChange={(event) => setCategory(String(event.target.value))}>{DEFAULT_FINANCE_CATEGORIES.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}</StableSelect></FormControl>}
            <DatePickerField label="Date" value={transactionDate} onChange={(event) => setTransactionDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label={isMoneyOut ? "What was the money spent on?" : "Note (optional)"} value={description} onChange={(event) => setDescription(event.target.value)} sx={{ gridColumn: { md: "1 / -1" } }} />
          </Box>
          {isMoneyOut && <Stack spacing={0.75} sx={{ mt: 2, alignItems: "flex-start" }}>
            <Typography sx={{ fontWeight: 700 }}>Receipt</Typography>
            <Button variant="outlined" disabled={saving || uploadingReceipt} onClick={() => receiptInput.current?.click()} sx={{ minHeight: 44 }}>
              {receiptFile ? "Change receipt" : "Attach receipt"}
            </Button>
            <input ref={receiptInput} hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" onChange={(event) => { setReceiptFile(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = ""; }} />
            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{receiptFile ? receiptFile.name : "Optional now; a receipt can also be attached later from Transaction history."}</Typography>
          </Stack>}
          <Button variant="contained" color="success" disabled={saving || uploadingReceipt || !section || (isCloseFloat && balanceCents <= 0)} onClick={() => void submit()} sx={{ mt: 2, minHeight: 44 }}>{uploadingReceipt ? "Uploading receipt…" : saving ? "Saving…" : type === "close-float" ? "Close float" : "Save transaction"}</Button>
        </Paper>

        <Paper elevation={2} sx={{ p: { xs: 2.5, md: 4 } }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>Float reconciliation</Typography><Typography color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>Count the physical float and compare it with the calculated balance. A difference is recorded for investigation; it does not alter the float automatically.</Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}><TextField label="Physical float counted (€)" inputMode="decimal" value={countedCash} onChange={(event) => setCountedCash(event.target.value)} /><TextField label="Reconciliation note" value={reconciliationNote} onChange={(event) => setReconciliationNote(event.target.value)} placeholder="Required if there is a difference" /></Box>
          {reconciliationPreview && <Alert severity={reconciliationPreview.balanced ? "success" : "warning"} sx={{ mt: 2 }}>Expected {formatEuro(reconciliationPreview.expectedBalanceCents)} · Counted {formatEuro(reconciliationPreview.countedBalanceCents)} · Difference {formatEuro(reconciliationPreview.differenceCents)}</Alert>}
          <Button variant="contained" color="secondary" disabled={saving || !section || countedCents === null} onClick={() => void saveReconciliation()} sx={{ mt: 2, minHeight: 44 }}>Save reconciliation</Button>
          {reconciliations.length > 0 && <Stack spacing={1} sx={{ mt: 3 }}><Typography sx={{ fontWeight: 800 }}>Recent reconciliations</Typography>{reconciliations.slice(0, 5).map((item) => <Paper key={item.id} variant="outlined" sx={{ p: 2 }}><Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, justifyContent: "space-between", gap: 1 }}><Box><Typography sx={{ fontWeight: 700 }}>{item.reconciledAt ? formatSiteDateTime(item.reconciledAt) : "Reconciliation pending timestamp"}</Typography>{item.note && <Typography variant="body2" color="text.secondary">{item.note}</Typography>}</Box><Chip label={item.differenceCents === 0 ? "Balanced" : `Difference ${formatEuro(item.differenceCents)}`} color={item.differenceCents === 0 ? "success" : "warning"} /></Box></Paper>)}</Stack>}
        </Paper>

        <SectionCashbookHistory
          transactions={transactions}
          loading={loading}
          reversedIds={reversedIds}
          receiptRefreshKey={receiptRefreshKey}
          failedReceiptFiles={failedReceiptFiles}
          onReceiptUploaded={(id) => setFailedReceiptFiles((files) => {
            const remaining = { ...files };
            delete remaining[id];
            return remaining;
          })}
          formatEuro={formatEuro}
          onCorrect={(transaction) => {
            setCorrection(transaction);
            setCorrectionReason("");
            setCorrectionDate(today());
          }}
        />
      </Stack>
      <Dialog open={Boolean(correction)} onClose={() => !saving && setCorrection(null)} fullWidth maxWidth="sm"><DialogTitle>Correct float entry</DialogTitle><DialogContent dividers>{correction && <Stack spacing={2}><Alert severity="warning">This does not edit or delete the original. It creates an equal and opposite correction linked to the original transaction. A correction that would take the float below €0.00 is blocked.</Alert><Typography><strong>Original:</strong> {correction.description} · {formatEuro(signedAmountCents(correction))}</Typography><DatePickerField label="Correction date" value={correctionDate} onChange={(event) => setCorrectionDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} /><TextField label="Reason / note" value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} placeholder={`Correction of ${correction.description}`} multiline minRows={2} /></Stack>}</DialogContent><DialogActions><Button disabled={saving} onClick={() => setCorrection(null)}>Cancel</Button><Button disabled={saving} variant="contained" color="warning" onClick={() => void saveCorrection()}>{saving ? "Saving…" : "Create correction"}</Button></DialogActions></Dialog>
    </Container>
  </Box>;
}
