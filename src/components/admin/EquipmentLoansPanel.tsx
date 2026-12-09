import { equipmentDialogSx, equipmentCardSx } from "./equipmentPresentation";
import DatePickerField from "../DatePickerField";
import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormHelperText,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography
} from "@mui/material";
import { useMemo, useRef, useState } from "react";
import type { AdminProfile } from "./AdminAuthProvider";
import type { EquipmentItem } from "../../services/equipment";
import type { EquipmentLoan } from "../../services/equipmentLoans";
import { checkoutEquipment, returnEquipment } from "../../services/equipmentLoans";
import { formatSiteDate } from "../../services/siteDateFormat";
import {
  availableEquipmentQuantity,
  canUseEquipmentForSection,
  checkoutSectionOptions,
  outstandingLoanQuantity,
  validateCheckoutQuantity
} from "../../services/equipmentLoanLogic";
import { isEquipmentReservationLoan } from "../../services/equipmentProgrammeLogic";
import { focusFirstInvalidField } from "../../services/formValidationFocus";
import { numericInputDisplayValue, parseOptionalNumberInput } from "../../services/numericInput";

function defaultReturnDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString().slice(0, 10);
}

type Props = {
  profile: AdminProfile | null;
  items: EquipmentItem[];
  loans: EquipmentLoan[];
  onChanged: () => Promise<void>;
  currentUserUid?: string;
  onError: (message: string) => void;
};

type EditableQuantityMap = Record<string, number | null>;

export default function EquipmentLoansPanel({ profile, items, loans, onChanged, onError, currentUserUid = "" }: Props) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedSection, setSelectedSection] = useState("");
  const [expectedReturnDate, setExpectedReturnDate] = useState(defaultReturnDate());
  const [notes, setNotes] = useState("");
  const [checkoutQuantities, setCheckoutQuantities] = useState<EditableQuantityMap>({});
  const [returningLoan, setReturningLoan] = useState<EquipmentLoan | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<EditableQuantityMap>({});
  const [saving, setSaving] = useState(false);
  const [sectionError, setSectionError] = useState("");
  const sectionControl = useRef<HTMLDivElement>(null);

  const sectionOptions = useMemo(() => checkoutSectionOptions(profile), [profile]);
  const activeItems = useMemo(() => items.filter((item) => !item.archived), [items]);
  const openLoans = useMemo(() => loans.filter((loan) => loan.status === "open" && !isEquipmentReservationLoan(loan)), [loans]);
  const sectionsWithHoldings = useMemo(() => Array.from(new Set(openLoans.map((loan) => loan.section))).sort((a, b) => a.localeCompare(b)), [openLoans]);

  const openCheckout = () => {
    setSelectedSection("");
    setSectionError("");
    setExpectedReturnDate(defaultReturnDate());
    setNotes("");
    setCheckoutQuantities({});
    setCheckoutOpen(true);
  };

  const submitCheckout = async () => {
    onError("");
    if (!selectedSection || !sectionOptions.includes(selectedSection) || !canUseEquipmentForSection(profile, selectedSection)) {
      setSectionError(selectedSection ? "You are not authorised to issue equipment to that section." : "Select a section.");
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!sectionControl.current) return;
        // The dialog has its own scroll container; expose the field before
        // applying the shared invalid-field focus behaviour.
        sectionControl.current.scrollIntoView({ block: "center", behavior: "instant" });
        focusFirstInvalidField(sectionControl.current);
      }));
      return;
    }
    const requested = activeItems
      .map((item) => ({ item, quantity: checkoutQuantities[item.id] ?? 0 }))
      .filter(({ quantity }) => quantity > 0);
    if (requested.length === 0) return onError("Select at least one equipment item.");
    for (const { item, quantity } of requested) {
      const validation = validateCheckoutQuantity(item, quantity);
      if (validation) return onError(validation);
    }

    setSaving(true);
    try {
      await checkoutEquipment({
        section: selectedSection,
        expectedReturnDate,
        notes,
        lines: requested.map(({ item, quantity }) => ({ itemId: item.id, quantity }))
      });
      await onChanged();
      setCheckoutOpen(false);
    } catch (error) {
      onError(applicationErrorMessage(error, "Unable to check out equipment.", "EquipmentLoansPanel"));
    } finally {
      setSaving(false);
    }
  };

  const openReturn = (loan: EquipmentLoan) => {
    setReturningLoan(loan);
    setReturnQuantities(Object.fromEntries(loan.lines.map((line) => [line.itemId, outstandingLoanQuantity(line)])));
  };

  const submitReturn = async () => {
    if (!returningLoan) return;
    onError("");
    setSaving(true);
    try {
      await returnEquipment({
        loanId: returningLoan.id,
        quantities: Object.fromEntries(Object.entries(returnQuantities).map(([itemId, quantity]) => [itemId, quantity ?? 0]))
      });
      await onChanged();
      setReturningLoan(null);
    } catch (error) {
      onError(applicationErrorMessage(error, "Unable to return equipment.", "EquipmentLoansPanel"));
    } finally {
      setSaving(false);
    }
  };

  return <>
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, mb: 2 }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" } }}>
        <Box>
          <Typography variant="h5" color="secondary" sx={{ fontWeight: 800 }}>Check-out & section holdings</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>Leaders can issue shared equipment to their section and record partial or full returns. Future reservations are managed from the linked programme item and do not appear here until checked out.</Typography>
        </Box>
        <Button variant="contained" color="success" onClick={openCheckout} disabled={sectionOptions.length === 0}>Check out equipment</Button>
      </Stack>

      {sectionsWithHoldings.length === 0 ? <Alert severity="info" sx={{ mt: 2 }}>No equipment is currently checked out.</Alert> : <Stack spacing={2} sx={{ mt: 2 }}>
        {sectionsWithHoldings.map((section) => {
          const sectionLoans = openLoans.filter((loan) => loan.section === section);
          return <Box key={section}>
            <Typography variant="h6" sx={{ fontWeight: 800, mb: 1 }}>{section}</Typography>
            <Stack spacing={1.25}>{sectionLoans.map((loan) => {
              const outstanding = loan.lines.filter((line) => outstandingLoanQuantity(line) > 0);
              const canReturn = canUseEquipmentForSection(profile, loan.section);
              return <Paper key={loan.id} data-testid={`equipment-loan-${loan.id}`} variant="outlined" sx={equipmentCardSx}>
                <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" } }}>
                  <Box>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mb: 1 }}>
                      <Chip label={`Due ${formatSiteDate(loan.expectedReturnDate)}`} variant="outlined" />
                      {currentUserUid && loan.createdBy === currentUserUid && <Chip label="Checked out by you" color="info" data-testid="equipment-loan-owner" />}
                      {new Date(`${loan.expectedReturnDate}T23:59:59`) < new Date() && <Chip label="Overdue" color="warning" />}
                    </Stack>
                    <Typography>{outstanding.map((line) => `${outstandingLoanQuantity(line)} × ${line.itemName}`).join(" · ")}</Typography>
                    {loan.notes && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{loan.notes}</Typography>}
                  </Box>
                  {canReturn && <Button variant="outlined" onClick={() => openReturn(loan)}>Return equipment</Button>}
                </Stack>
              </Paper>;
            })}</Stack>
          </Box>;
        })}
      </Stack>}
    </Paper>

    <Dialog sx={equipmentDialogSx} open={checkoutOpen} onClose={() => !saving && setCheckoutOpen(false)} fullWidth maxWidth="md" aria-labelledby="equipment-checkout-title">
      <DialogTitle id="equipment-checkout-title">Check out equipment</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <FormControl ref={sectionControl} fullWidth required error={Boolean(sectionError)} data-testid="checkout-section-field">
            <InputLabel id="checkout-section-label">Section</InputLabel>
            <Select labelId="checkout-section-label" label="Section" value={selectedSection} aria-describedby={sectionError ? "checkout-section-error" : undefined} onChange={(event) => {
              const section = event.target.value;
              setSelectedSection(section);
              if (sectionOptions.includes(section) && canUseEquipmentForSection(profile, section)) setSectionError("");
            }}>{sectionOptions.map((section) => <MenuItem key={section} value={section}>{section}</MenuItem>)}</Select>
            {sectionError && <FormHelperText id="checkout-section-error" role="alert">{sectionError}</FormHelperText>}
          </FormControl>
          <DatePickerField label="Expected return date" value={expectedReturnDate} onChange={(event) => setExpectedReturnDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Checkout notes" value={notes} onChange={(event) => setNotes(event.target.value)} multiline minRows={2} placeholder="Optional event, camp or collection note" />
          <Typography sx={{ fontWeight: 800 }}>Equipment</Typography>
          <Stack spacing={1.25}>{activeItems.map((item) => {
            const available = availableEquipmentQuantity(item);
            const quantity = Object.hasOwn(checkoutQuantities, item.id) ? checkoutQuantities[item.id] : 0;
            return <Paper key={item.id} data-testid={`equipment-checkout-item-${item.id}`} variant="outlined" sx={equipmentCardSx}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { xs: "stretch", sm: "center" } }}>
                <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700 }}>{item.name}</Typography><Typography variant="body2" color="text.secondary">{item.category} · {available} available after current checkouts and reservations</Typography></Box>
                <TextField label={`Qty for ${item.name}`} type="number" value={numericInputDisplayValue(quantity)} disabled={available === 0} onChange={(event) => setCheckoutQuantities((current) => ({ ...current, [item.id]: parseOptionalNumberInput(event.target.value) }))} slotProps={{ htmlInput: { min: 0, max: available, step: 1 } }} sx={{ width: { sm: 160 } }} />
              </Stack>
            </Paper>;
          })}</Stack>
        </Stack>
      </DialogContent>
      <DialogActions><Button variant="outlined" color="secondary" onClick={() => setCheckoutOpen(false)} disabled={saving}>Cancel</Button><Button variant="contained" color="success" onClick={() => void submitCheckout()} disabled={saving}>{saving ? "Checking out…" : "Confirm checkout"}</Button></DialogActions>
    </Dialog>

    <Dialog sx={equipmentDialogSx} open={Boolean(returningLoan)} onClose={() => !saving && setReturningLoan(null)} fullWidth maxWidth="sm" aria-labelledby="equipment-holdings-return-title">
      <DialogTitle id="equipment-holdings-return-title">Return equipment{returningLoan ? ` · ${returningLoan.section}` : ""}</DialogTitle>
      <DialogContent dividers>
        {returningLoan && <Stack spacing={1.5}>{returningLoan.lines.filter((line) => outstandingLoanQuantity(line) > 0).map((line) => {
          const outstanding = outstandingLoanQuantity(line);
          return <Paper key={line.itemId} data-testid={`equipment-return-item-${line.itemId}`} variant="outlined" sx={equipmentCardSx}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { xs: "stretch", sm: "center" } }}>
              <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700 }}>{line.itemName}</Typography><Typography variant="body2" color="text.secondary">{outstanding} currently checked out</Typography></Box>
              <TextField label="Return" type="number" value={numericInputDisplayValue(returnQuantities[line.itemId])} onChange={(event) => setReturnQuantities((current) => ({ ...current, [line.itemId]: parseOptionalNumberInput(event.target.value) }))} slotProps={{ htmlInput: { min: 0, max: outstanding, step: 1 } }} sx={{ width: { sm: 130 } }} />
            </Stack>
          </Paper>;
        })}</Stack>}
      </DialogContent>
      <DialogActions><Button variant="outlined" color="secondary" onClick={() => setReturningLoan(null)} disabled={saving}>Cancel</Button><Button variant="contained" color="success" onClick={() => void submitReturn()} disabled={saving}>{saving ? "Returning…" : "Confirm return"}</Button></DialogActions>
    </Dialog>
  </>;
}
