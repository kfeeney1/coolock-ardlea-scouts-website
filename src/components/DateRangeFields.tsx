import { useState } from "react";
import { Box } from "@mui/material";
import DatePickerField from "./DatePickerField";
import { dateRangeError, formatDateRangeInput, isIsoCalendarDate } from "../services/dateRangeLogic";

type DateRangeFieldsProps = {
  startDate: string;
  endDate: string;
  startLabel: string;
  endLabel: string;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  startRequired?: boolean;
  endRequired?: boolean;
  startError?: string;
  endErrorMessage?: string;
  startName?: string;
  endName?: string;
  startTestId?: string;
  endTestId?: string;
  allowOpenRange?: boolean;
  onStartInputError?: (invalid: boolean) => void;
  onEndInputError?: (invalid: boolean) => void;
};

/** Shared date-only ranges. Both fields use the site's confirmable calendar. */
export default function DateRangeFields({
  startDate, endDate, startLabel, endLabel, onStartDateChange, onEndDateChange,
  startRequired = false, endRequired = false, startName, endName, startTestId, endTestId,
  startError = "", endErrorMessage = "", allowOpenRange = false, onStartInputError, onEndInputError,
}: DateRangeFieldsProps) {
  const [rangeMessage, setRangeMessage] = useState("");
  const validation = allowOpenRange && !startDate ? "" : dateRangeError(startDate, endDate);
  const startIsValid = isIsoCalendarDate(startDate);
  const startValidationMessage = startError || (startRequired && !startIsValid ? "Enter a valid start date." : "");
  const endError = (startIsValid ? rangeMessage : "") || endErrorMessage || validation;
  const initialEndDate = isIsoCalendarDate(endDate) && endDate >= startDate ? endDate : startDate;

  const updateStart = (value: string) => {
    const shouldClearEnd = !allowOpenRange && isIsoCalendarDate(endDate) && isIsoCalendarDate(value) && endDate < value;
    if (shouldClearEnd) {
      setRangeMessage("The end date was cleared because it is before the new start date. Choose a new end date.");
      onEndDateChange("");
    } else setRangeMessage("");
    onStartDateChange(value);
  };

  const endRestricted = !allowOpenRange && startIsValid;
  const endDisabled = !allowOpenRange && !startIsValid;

  return <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2, minWidth: 0 }}>
    <DatePickerField required={startRequired} label={startLabel} name={startName} value={startDate} onInputErrorChange={onStartInputError} onChange={(event) => updateStart(event.target.value)} calendarDescription="Enter or select a date. The selected date is not applied until you confirm." calendarDescriptionVisuallyHidden error={Boolean(startValidationMessage)} helperText={startValidationMessage} slotProps={{ inputLabel: { shrink: true }, htmlInput: { "data-testid": startTestId, "aria-invalid": Boolean(startValidationMessage) } }} />
    <DatePickerField required={endRequired} label={endLabel} name={endName} value={endDate} onInputErrorChange={onEndInputError} onChange={(event) => { onEndDateChange(event.target.value); setRangeMessage(""); }} disabled={endDisabled} minDate={endRestricted ? startDate : undefined} minDateErrorMessage="End date cannot be before the start date." initialDate={initialEndDate} calendarDescription={endRestricted ? "Choose a date on or after " + formatDateRangeInput(startDate) + ". The selected date is not applied until you confirm." : endDisabled ? "Enter a valid start date first." : "The selected date is not applied until you confirm."} calendarDescriptionVisuallyHidden error={Boolean(endError)} helperText={endError || (endDisabled ? "Enter a valid start date first." : "Use DD-MM-YYYY, or choose a date from the calendar.")} slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: "numeric", autoComplete: "off", "data-testid": endTestId, "data-min-date": endRestricted ? startDate : undefined } }} />
  </Box>;
}
