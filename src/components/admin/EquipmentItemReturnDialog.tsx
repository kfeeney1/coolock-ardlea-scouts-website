import { equipmentDialogSx, equipmentCardSx } from "./equipmentPresentation";
import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Paper, Select, Stack, TextField, Typography } from "@mui/material";
import type { AdminProfile } from "./AdminAuthProvider";
import type { EquipmentItem } from "../../services/equipment";
import { returnEquipment } from "../../services/equipmentLoans";
import type { EquipmentLoan } from "../../services/equipmentLoans";
import { canUseEquipmentForSection, outstandingLoanQuantity } from "../../services/equipmentLoanLogic";
import { isEquipmentReservationLoan } from "../../services/equipmentProgrammeLogic";
import { formatSiteDate } from "../../services/siteDateFormat";

type Props = {
  item: EquipmentItem;
  loans: EquipmentLoan[];
  profile: AdminProfile | null;
  open: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onError: (message: string) => void;
};

export default function EquipmentItemReturnDialog({ item, loans, profile, open, onClose, onChanged, onError }: Props) {
  const eligibleLoans = useMemo(() => loans.filter((loan) =>
    loan.status === "open"
    && !isEquipmentReservationLoan(loan)
    && canUseEquipmentForSection(profile, loan.section)
    && loan.lines.some((line) => line.itemId === item.id && outstandingLoanQuantity(line) > 0)
  ), [item.id, loans, profile]);
  const [loanId, setLoanId] = useState("");
  const [quantity, setQuantity] = useState<number | "">("");
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const selectedLoan = eligibleLoans.find((loan) => loan.id === loanId) ?? null;
  const selectedLine = selectedLoan?.lines.find((line) => line.itemId === item.id) ?? null;
  const outstanding = selectedLine ? outstandingLoanQuantity(selectedLine) : 0;
  const quantityValid = typeof quantity === "number" && Number.isInteger(quantity) && quantity >= 1 && quantity <= outstanding;
  const quantityHelp = `Enter a whole number from 1 to ${outstanding} for this checkout.`;

  useEffect(() => {
    if (!open) return;
    const initialLoan = eligibleLoans[0];
    setLoanId(initialLoan?.id ?? "");
    const line = initialLoan?.lines.find((candidate) => candidate.itemId === item.id);
    setQuantity(line ? outstandingLoanQuantity(line) : 0);
  }, [open, eligibleLoans, item.id]);

  const selectLoan = (nextId: string) => {
    setLoanId(nextId);
    const line = eligibleLoans.find((loan) => loan.id === nextId)?.lines.find((candidate) => candidate.itemId === item.id);
    setQuantity(line ? outstandingLoanQuantity(line) : 0);
  };

  const submit = async () => {
    if (inFlight.current) return;
    if (!selectedLoan || !selectedLine || !canUseEquipmentForSection(profile, selectedLoan.section)) {
      onError("You are not authorised to return this equipment checkout.");
      return;
    }
    if (!quantityValid) {
      onError(`Enter a return quantity between 1 and ${outstanding}.`);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    onError("");
    try {
      await returnEquipment({ loanId: selectedLoan.id, quantities: { [item.id]: quantity } });
      onClose();
      await onChanged().catch(() => onError("The check-in was recorded. Refresh the equipment record to see the updated balances."));
    } catch (error) {
      onError(applicationErrorMessage(error, "Unable to check in this equipment.", "EquipmentItemReturnDialog"));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return <Dialog sx={equipmentDialogSx} open={open} onClose={() => !saving && onClose()} fullWidth maxWidth="sm" aria-labelledby="equipment-record-return-title">
    <DialogTitle id="equipment-record-return-title">Check in / Return {item.name}</DialogTitle>
    <DialogContent dividers>
      {eligibleLoans.length === 0 ? <Alert severity="info">There are no open checkouts for this item that you can return.</Alert> : <Stack spacing={2}>
        <Typography id="equipment-return-instructions">Select the section checkout that is returning this equipment.</Typography>
        <FormControl fullWidth disabled={saving}>
          <InputLabel id="equipment-return-checkout-label">Checkout</InputLabel>
          <Select labelId="equipment-return-checkout-label" label="Checkout" aria-describedby="equipment-return-instructions" sx={{ "& .MuiSelect-select": { whiteSpace: "normal", overflowWrap: "anywhere" } }} MenuProps={{ sx: { "& .MuiMenuItem-root": { whiteSpace: "normal", overflowWrap: "anywhere", minHeight: 44 } } }} value={selectedLoan?.id ?? ""} onChange={(event) => selectLoan(event.target.value)}>
            {eligibleLoans.map((loan) => {
              const line = loan.lines.find((candidate) => candidate.itemId === item.id)!;
              return <MenuItem key={loan.id} value={loan.id}>{loan.section} · due {formatSiteDate(loan.expectedReturnDate)} · {outstandingLoanQuantity(line)} checked out</MenuItem>;
            })}
          </Select>
        </FormControl>
        {selectedLoan && selectedLine && <>
          <Paper variant="outlined" sx={{ ...equipmentCardSx, borderInlineStart: "4px solid", borderInlineStartColor: "secondary.main" }} role="status">
            <Typography variant="body2">{selectedLine.itemName} · {selectedLoan.section} checkout · due {formatSiteDate(selectedLoan.expectedReturnDate)}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{outstanding} currently checked out</Typography>
          </Paper>
          <TextField
            label="Quantity to check in"
            type="number"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value === "" ? "" : Number(event.target.value))}
            slotProps={{ htmlInput: { min: 1, max: outstanding, step: 1 } }}
            helperText={quantityHelp}
            error={!quantityValid}
            disabled={saving}
            fullWidth
          />
        </>}
      </Stack>}
    </DialogContent>
    <DialogActions>
      <Button variant="outlined" color="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
      <Button variant="contained" color="success" disabled={saving || !selectedLoan || !selectedLine || !quantityValid} onClick={() => void submit()}>{saving ? "Checking in…" : "Confirm check in"}</Button>
    </DialogActions>
  </Dialog>;
}
