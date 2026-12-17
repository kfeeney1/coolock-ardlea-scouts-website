import DatePickerField from "../DatePickerField";
import { Alert, Box, Button, Chip, FormControl, InputLabel, MenuItem, Paper, Select, Stack, TextField, Typography } from "@mui/material";
import type { MemberRecord } from "../../services/memberAdmin";
import { balanceFor, formatEuro, paymentMethodLabel, SUBS_PAYMENT_METHODS, type SubsAssignment, type SubsPayment, type SubsPaymentMethod, type SubsRatePolicy } from "../../services/subsLogic";
import { ALL_AUTHORISED_SECTIONS } from "../../services/subsScope";
import { formatSiteDate } from "../../services/siteDateFormat";

type Props = {
  visibleMembers: MemberRecord[];
  policies: SubsRatePolicy[];
  memberId: string;
  period: string;
  amount: string;
  method: SubsPaymentMethod;
  paymentDate: string;
  note: string;
  selectedAssignment: SubsAssignment | undefined;
  selectedBalance: ReturnType<typeof balanceFor> | null;
  sharedBalanceRestricted: boolean;
  memberPayments: SubsPayment[];
  error: string;
  effectiveSection: string;
  saving: boolean;
  paymentReady: boolean;
  onMemberChange: (value: string) => void;
  onPeriodChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onMethodChange: (value: SubsPaymentMethod) => void;
  onPaymentDateChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onReviewPayment: () => void;
  correctedPaymentIds: ReadonlySet<string>;
  correctablePaymentIds: ReadonlySet<string>;
  onCorrectPayment: (payment: SubsPayment) => void;
  onExportMember?: () => void;
};

/** Payment presentation; authorisation, validation and ledger mutations stay in SubsManagement. */
export default function SubsPaymentPanel({
  visibleMembers, policies, memberId, period, amount, method, paymentDate, note, selectedAssignment, selectedBalance, sharedBalanceRestricted, memberPayments, error, effectiveSection, saving, paymentReady, onMemberChange, onPeriodChange, onAmountChange, onMethodChange, onPaymentDateChange, onNoteChange, onReviewPayment, correctedPaymentIds, correctablePaymentIds, onCorrectPayment, onExportMember
}: Props) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, overflowWrap: "anywhere", "& .MuiButton-root": { minHeight: 44 } }}>
      <Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>
        Record a payment
      </Typography>
      <Box sx={{ p: 2, mb: 2, borderRadius: 2, bgcolor: "action.selected", display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
        <FormControl required>
          <InputLabel id="subs-member-label">Member</InputLabel>
          <Select labelId="subs-member-label" label="Member" value={memberId} onChange={(e) => onMemberChange(e.target.value)} data-testid="subs-member-select">
            {visibleMembers.map((m) => (
              <MenuItem key={m.id} value={m.id} sx={{ whiteSpace: "normal", overflowWrap: "anywhere", minHeight: 44 }}>
                {m.displayName} · {m.section}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl required>
          <InputLabel id="subs-period-label">Scout year</InputLabel>
          <Select labelId="subs-period-label" label="Scout year" value={period} onChange={(e) => onPeriodChange(e.target.value)}>
            {policies.map((p) => (
              <MenuItem key={p.id} value={p.period}>
                {p.period}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography component="h3" variant="subtitle1" sx={{ mb: 1.5, fontWeight: 800 }}>Payment details</Typography>
        <Box sx={{ display: "grid", gap: 2,
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
          <TextField required label="Amount (EUR)" value={amount} onChange={(e) => onAmountChange(e.target.value)} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
          <FormControl required>
            <InputLabel id="subs-method-label">Payment method</InputLabel>
            <Select labelId="subs-method-label" label="Payment method" value={method} onChange={(e) => onMethodChange(e.target.value as SubsPaymentMethod)}>
              {SUBS_PAYMENT_METHODS.map((m) => (
                <MenuItem key={m} value={m}>
                  {paymentMethodLabel(m)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <DatePickerField required label="Payment date" value={paymentDate} onChange={(e) => onPaymentDateChange(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Note (optional)" value={note} onChange={(e) => onNoteChange(e.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }} />
        </Box>
        <Button variant="contained" sx={{ mt: 3, minHeight: 44 }} disabled={saving || !paymentReady} onClick={onReviewPayment}>
          Review payment
        </Button>
      </Paper>
      {!error && visibleMembers.length === 0 && (
        <Alert severity="info" sx={{ mt: 2 }}>
          No members are available for {effectiveSection === ALL_AUTHORISED_SECTIONS ? "the selected authorised sections" : effectiveSection}.
        </Alert>
      )}
      {selectedAssignment && selectedBalance ? (
        <>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2, flexWrap: "wrap" }}>
            <Chip label={`Due ${formatEuro(selectedBalance.dueCents)}`} />
            <Chip label={`Paid ${formatEuro(selectedBalance.paidCents)}`} />
            <Chip label={selectedBalance.remainingCents < 0 ? `Credit ${formatEuro(-selectedBalance.remainingCents)}` : `Remaining ${formatEuro(selectedBalance.remainingCents)}`} />
          </Stack>
          {selectedAssignment.accountId && (
            <Alert severity="info" sx={{ mt: 2 }} data-testid="subs-shared-family-balance">
              This is the shared family balance for the Scout year. Payments recorded through any member in this family reduce the same balance.
            </Alert>
          )}
        </>
      ) : sharedBalanceRestricted ? (
        <Paper variant="outlined" sx={{ mt: 2, p: 2 }} data-testid="subs-shared-family-private">
          <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 800 }}>Family balance</Typography>
          <Chip color="warning" size="small" variant="outlined" label="Restricted to group finance" />
          <Typography variant="body2" sx={{ mt: 1 }}>
            You can record an eligible family payment from this section.
          </Typography>
        </Paper>
      ) : (
        memberId && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            This member needs an authorised rate classification for the selected Scout year before payment can be recorded.
          </Alert>
        )
      )}
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ mt: 4, justifyContent: "space-between" }}>
        <Typography variant="h6">Payment history</Typography>
        {selectedAssignment && selectedBalance && onExportMember && (
          <Button variant="outlined" onClick={onExportMember}>
            Download member CSV
          </Button>
        )}
      </Stack>
      {sharedBalanceRestricted && (
        <Typography color="text.secondary" sx={{ mt: 1 }}>
          Only payments in your authorised scope are shown here; this is not the complete family ledger.
        </Typography>
      )}
      <Stack spacing={1} sx={{ mt: 1 }}>
        {memberPayments.map((payment) => {
          const status = payment.reversalOfPaymentId ? "Correction" : correctedPaymentIds.has(payment.id) ? "Corrected" : "Recorded";
          return <Paper key={payment.id} variant="outlined" sx={{ p: 2 }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
              <Typography sx={{ fontWeight: 700 }}>{formatEuro(payment.amountCents)}</Typography>
              <Chip size="small" variant="outlined" color={status === "Recorded" ? "success" : "warning"} label={status} />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {formatSiteDate(payment.paymentDate)} · {paymentMethodLabel(payment.method)}
            </Typography>
            {payment.note && <Typography color="text.secondary">{payment.note}</Typography>}
            {correctablePaymentIds.has(payment.id) && (
              <Button variant="outlined" size="small" color="warning" disabled={saving}
                aria-label={`Correct payment ${formatEuro(payment.amountCents)} on ${formatSiteDate(payment.paymentDate)}`}
                onClick={() => onCorrectPayment(payment)}>
                Correct payment
              </Button>
            )}
          </Paper>;
        })}
      </Stack>
    </Paper>
  );
}
