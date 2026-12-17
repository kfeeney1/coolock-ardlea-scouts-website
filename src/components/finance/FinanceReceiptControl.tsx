import { reportApplicationError } from "../../services/applicationErrors.ts";
import { useEffect, useRef, useState } from "react";
import { financeReceiptErrorMessage } from "../../services/financeReceiptErrors";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import {
  addFinanceReceipt,
  loadFinanceReceipts,
  openFinanceReceipt,
  removeFinanceReceipt,
  revokeFinanceReceiptUrls,
  type FinanceReceipt,
} from "../../services/financeReceipts";

interface Props {
  transactionId: string;
  section: string;
  refreshKey?: number;
  failedInitialUpload?: File;
  onReceiptUploaded?: (transactionId: string) => void;
}

const RECEIPT_CHECK_TIMEOUT_MS = 8000;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => reject(Object.assign(new Error(message), { code: "storage/receipt-check-timeout" })), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export default function FinanceReceiptControl({ transactionId, section, refreshKey = 0, failedInitialUpload, onReceiptUploaded }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [receipts, setReceipts] = useState<FinanceReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [failedFile, setFailedFile] = useState<File | null>(null);
  const [receiptToRemove, setReceiptToRemove] = useState<FinanceReceipt | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [viewingReceipt, setViewingReceipt] = useState<FinanceReceipt | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState("");

  const openReceipt = async (receipt: FinanceReceipt) => {
    setViewingReceipt(receipt);
    setOpening(true);
    setOpenError("");
    try {
      const viewUrl = receipt.viewUrl || await withTimeout(openFinanceReceipt(receipt), 30000, "Receipt opening timed out.");
      setReceipts((current) => current.map((item) => item.id === receipt.id ? { ...item, viewUrl } : item));
      setViewingReceipt({ ...receipt, viewUrl });
    } catch (openError) {
      reportApplicationError(openError, { area: "FinanceReceiptControl", operation: "Unable to open finance receipt" });
      setOpenError(financeReceiptErrorMessage(openError, "open", { transactionId, section }));
    } finally {
      setOpening(false);
    }
  };

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const all = await withTimeout(loadFinanceReceipts(section), RECEIPT_CHECK_TIMEOUT_MS, "Receipt check timed out.");
      const matching = all.filter((item) => item.transactionId === transactionId);
      revokeFinanceReceiptUrls(all.filter((item) => item.transactionId !== transactionId));
      setReceipts((current) => {
        revokeFinanceReceiptUrls(current);
        return matching;
      });
    } catch (loadError) {
      reportApplicationError(loadError, { area: "FinanceReceiptControl", operation: "Unable to load finance receipts" });
      setError(financeReceiptErrorMessage(loadError, "check", { transactionId, section }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    return () => setReceipts((current) => {
      revokeFinanceReceiptUrls(current);
      return [];
    });
  }, [section, transactionId, refreshKey]);

  const upload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    setFailedFile(null);
    setError("");
    try {
      await addFinanceReceipt(transactionId, section, file, ({ bytesTransferred, totalBytes }) => {
        setUploadProgress(totalBytes > 0 ? Math.round((bytesTransferred / totalBytes) * 100) : null);
      });
      onReceiptUploaded?.(transactionId);
      setUploadProgress(100);
      await refresh();
    } catch (uploadError) {
      reportApplicationError(uploadError, { area: "FinanceReceiptControl", operation: "Unable to upload finance receipt" });
      setFailedFile(file);
      setError(financeReceiptErrorMessage(uploadError, "upload", { transactionId, section }));
    } finally {
      setUploading(false);
    }
  };

  const remove = async () => {
    if (!receiptToRemove) return;
    setRemoving(true);
    setError("");
    try {
      await removeFinanceReceipt(receiptToRemove);
      setReceiptToRemove(null);
      await refresh();
    } catch (removeError) {
      reportApplicationError(removeError, { area: "FinanceReceiptControl", operation: "Unable to remove finance receipt" });
      setError(financeReceiptErrorMessage(removeError, "remove", { transactionId, section }));
    } finally {
      setRemoving(false);
    }
  };

  const retryFile = failedFile ?? failedInitialUpload;
  const uploadStatus = uploading
    ? uploadProgress === null
      ? "Uploading receipt…"
      : `Uploading receipt… ${uploadProgress}%`
    : uploadProgress === 100
      ? "Receipt upload complete"
      : "";

  return <Stack spacing={1} sx={{ mt: 1.25, minWidth: 0, alignItems: "flex-start", overflowWrap: "anywhere", "& .MuiButton-root": { minHeight: 44 } }} data-testid={`finance-receipts-${transactionId}`}>
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
      {loading ? <Chip size="small" label="Checking receipt…" variant="outlined" /> : receipts.length > 0 ? <Chip size="small" label={receipts.length === 1 ? "Receipt attached" : `${receipts.length} receipts attached`} color="success" /> : error ? <Chip size="small" label="Receipt status unavailable" color="error" variant="outlined" /> : <Chip size="small" label="No receipt attached" color="warning" variant="outlined" />}
      <Button size="small" variant="outlined" disabled={uploading || loading || removing} onClick={() => fileInput.current?.click()}>
        {uploading ? "Uploading…" : receipts.length ? "Add another receipt" : "Attach receipt"}
      </Button>
      <input ref={fileInput} hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" onChange={(event) => { const file = event.currentTarget.files?.[0] ?? null; event.currentTarget.value = ""; void upload(file); }} />
      {retryFile && !uploading && <Button type="button" size="small" variant="outlined" onClick={() => void upload(retryFile)} disabled={loading || removing}>Retry upload</Button>}
      {!loading && error && !failedFile && <Button type="button" size="small" variant="outlined" onClick={() => void refresh()} disabled={uploading || removing}>Retry receipt check</Button>}
    </Stack>

    {failedInitialUpload && !uploading && !failedFile && <Typography variant="caption" role="status">Transaction saved. Receipt upload failed.</Typography>}

    {uploadStatus && <Box sx={{ width: "100%", maxWidth: 360 }} role="status" aria-live="polite">
      <Typography variant="caption">{uploadStatus}</Typography>
      {uploading && <LinearProgress variant={uploadProgress === null ? "indeterminate" : "determinate"} value={uploadProgress ?? undefined} aria-label="Receipt upload progress" />}
    </Box>}

    {receipts.length > 0 && <Stack spacing={1} sx={{ width: "100%" }}>
      {receipts.map((receipt, index) => <Stack key={receipt.id} direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
        <Button onClick={() => void openReceipt(receipt)} size="small" variant="contained" color="secondary">
          {receipts.length === 1 ? "View receipt" : `View receipt ${index + 1}`}
        </Button>
        <Typography variant="caption" color="text.secondary">{receipt.fileName}</Typography>
        <Button type="button" size="small" color="error" variant="outlined" onClick={() => setReceiptToRemove(receipt)} disabled={uploading || removing} aria-label={`Remove receipt ${receipt.fileName}`}>
          Remove receipt
        </Button>
        {receipt.viewUrl && receipt.contentType.startsWith("image/") && <Box component="a" href={receipt.viewUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open receipt ${receipt.fileName}`} sx={{ display: "inline-flex", borderRadius: 1, overflow: "hidden", border: "1px solid", borderColor: "divider" }}>
          <Box component="img" src={receipt.viewUrl} alt={`Receipt ${receipt.fileName}`} sx={{ width: 88, height: 88, objectFit: "cover", display: "block" }} />
        </Box>}
      </Stack>)}
    </Stack>}

    {error && <Alert severity="error" sx={{ py: 0 }} role="alert">{error}</Alert>}

    <Dialog open={viewingReceipt !== null} onClose={() => { if (!opening) setViewingReceipt(null); }} fullWidth maxWidth="md" aria-labelledby="view-receipt-title">
      <DialogTitle id="view-receipt-title" sx={{ overflowWrap: "anywhere" }}>{viewingReceipt?.fileName || "Receipt"}</DialogTitle>
      <DialogContent>
        {opening && <LinearProgress aria-label="Loading receipt file" />}
        {openError && <Alert severity="error">{openError}</Alert>}
        {viewingReceipt?.viewUrl && (viewingReceipt.contentType.startsWith("image/")
          ? <Box component="img" src={viewingReceipt.viewUrl} alt={`Receipt ${viewingReceipt.fileName}`} sx={{ width: "100%", objectFit: "contain" }} />
          : <Box component="iframe" src={viewingReceipt.viewUrl} title={`Receipt ${viewingReceipt.fileName}`} sx={{ width: "100%", height: "60vh", border: 0 }} />)}
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", "& .MuiButton-root": { minHeight: 44 } }}>
        {openError && viewingReceipt && <Button onClick={() => void openReceipt(viewingReceipt)} disabled={opening}>Retry opening receipt</Button>}
        {viewingReceipt?.viewUrl && <Button component="a" href={viewingReceipt.viewUrl} target="_blank" rel="noopener noreferrer">Open receipt in new tab</Button>}
        <Button onClick={() => setViewingReceipt(null)} disabled={opening}>Close</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={receiptToRemove !== null} onClose={() => { if (!removing) setReceiptToRemove(null); }} aria-labelledby="remove-receipt-title">
      <DialogTitle id="remove-receipt-title">Remove receipt?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          This removes the uploaded receipt attachment{receiptToRemove?.fileName ? ` “${receiptToRemove.fileName}”` : ""}. The payment record will remain.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", "& .MuiButton-root": { minHeight: 44 } }}>
        <Button onClick={() => setReceiptToRemove(null)} disabled={removing}>Cancel</Button>
        <Button onClick={() => void remove()} color="error" variant="contained" disabled={removing}>{removing ? "Removing…" : "Remove receipt"}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
