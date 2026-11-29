import DatePickerField from "../DatePickerField";
import { Alert, Box, Checkbox, FormControl, FormControlLabel, FormHelperText, TextField, Typography } from "@mui/material";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import MedicationManagementForm from "./MedicationManagementForm";
import YesNoField from "./YesNoField";
import type { ScouterConsentErrors } from "./ScouterPersonalDetailsSteps";
import type { MedicationManagementData, ScouterConsentData, YesNo } from "../../services/consentApplications";

type Props = {
    activeStep: number;
    formData: ScouterConsentData;
    errors: ScouterConsentErrors;
    medicationErrors: Partial<Record<keyof MedicationManagementData, string>>;
    handleTextChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
    updateYesNo: (field: keyof ScouterConsentData, value: YesNo) => void;
    editedFieldsRef: { current: Set<string> };
    setFormData: Dispatch<SetStateAction<ScouterConsentData>>;
    clearError: (field: keyof ScouterConsentData) => void;
    setMedicationErrors: Dispatch<SetStateAction<Partial<Record<keyof MedicationManagementData, string>>>>;
};

export default function ScouterMedicalDeclarationSteps({ activeStep, formData, errors, medicationErrors, handleTextChange, updateYesNo, editedFieldsRef, setFormData, clearError, setMedicationErrors }: Props) {
    return (
        <>
                {activeStep === 2 && (
                    <Box>
                        <Typography
                            variant="h4"
                            color="secondary"
                            sx={{ mb: 1 }}
                        >
                            Medical History
                        </Typography>

                        <Typography
                            color="text.secondary"
                            sx={{ mb: 3 }}
                        >
                            Do you suffer from any of the
                            following conditions?
                        </Typography>

                        <Box
                            sx={{
                                display: "grid",
                                gap: 2
                            }}
                        >
                            {[
                                [
                                    "epilepsy",
                                    "Epilepsy"
                                ],
                                [
                                    "diabetes",
                                    "Diabetes"
                                ],
                                [
                                    "asthma",
                                    "Asthma"
                                ],
                                [
                                    "heartDisease",
                                    "Heart Disease"
                                ],
                                [
                                    "highBloodPressure",
                                    "High Blood Pressure"
                                ],
                                [
                                    "skinAllergies",
                                    "Skin Allergies"
                                ],
                                [
                                    "hearingDifficulties",
                                    "Hearing Difficulties"
                                ]
                            ].map(([field, label]) => (
                                <YesNoField
                                    key={field}
                                    label={label}
                                    value={
                                        formData[
                                            field as keyof ScouterConsentData
                                        ] as YesNo | ""
                                    }
                                    error={
                                        errors[
                                            field as keyof ScouterConsentData
                                        ]
                                    }
                                    onChange={(value) =>
                                        updateYesNo(
                                            field as keyof ScouterConsentData,
                                            value
                                        )
                                    }
                                />
                            ))}
                        </Box>

                        <TextField
                            fullWidth
                            multiline
                            minRows={3}
                            label="Any other medical history or illness"
                            name="otherMedical"
                            value={formData.otherMedical}
                            onChange={handleTextChange}
                            sx={{ mt: 3 }}
                        />

                        <TextField
                            fullWidth
                            multiline
                            minRows={3}
                            label="Previous injuries"
                            name="previousInjuries"
                            value={
                                formData.previousInjuries
                            }
                            onChange={handleTextChange}
                            sx={{ mt: 3 }}
                        />
                    </Box>
                )}

                {activeStep === 3 && (
                    <Box>
                        <Typography
                            variant="h4"
                            color="secondary"
                            sx={{ mb: 3 }}
                        >
                            Medication & Allergies
                        </Typography>

                        <YesNoField
                            label="Are you currently taking any medication?"
                            value={
                                formData.onMedication
                            }
                            error={
                                errors.onMedication
                            }
                            onChange={(value) =>
                                updateYesNo(
                                    "onMedication",
                                    value
                                )
                            }
                        />

                        <TextField
                            fullWidth
                            multiline
                            minRows={3}
                            label="If yes, state which medication and how often taken"
                            name="medicationDetails"
                            value={
                                formData.medicationDetails
                            }
                            onChange={handleTextChange}
                            sx={{ mt: 3 }}
                        />

                        <TextField
                            fullWidth
                            label="Known allergies or sensitivities"
                            name="allergies"
                            value={formData.allergies}
                            onChange={handleTextChange}
                            helperText="For example: penicillin, latex, peanuts — or None."
                            sx={{ mt: 3 }}
                        />
                    </Box>
                )}

                {activeStep === 4 && (
                    <Box>
                        <Typography
                            variant="h4"
                            color="secondary"
                            sx={{ mb: 3 }}
                        >
                            Declaration & Submission
                        </Typography>

                        <Alert
                            severity="info"
                            sx={{ mb: 3 }}
                        >
                            I certify the information above is
                            correct and understand that the
                            information is completely
                            confidential and can only be
                            issued to Medical Personnel in the
                            case of an emergency.
                        </Alert>

                        <Box
                            sx={{
                                display: "grid",
                                gridTemplateColumns: {
                                    xs: "1fr",
                                    sm: "1fr 1fr"
                                },
                                gap: 3
                            }}
                        >
                            <TextField
                                required
                                label="Signature (full name)"
                                name="signature"
                                value={formData.signature}
                                onChange={handleTextChange}
                                error={Boolean(
                                    errors.signature
                                )}
                                helperText={
                                    errors.signature ??
                                    "Type full name as the electronic signature."
                                }
                            />

                            <DatePickerField
                                required

                                label="Date"
                                name="signatureDate"
                                value={
                                    formData.signatureDate
                                }
                                onChange={handleTextChange}
                                error={Boolean(
                                    errors.signatureDate
                                )}
                                helperText={
                                    errors.signatureDate
                                }
                                slotProps={{
                                    inputLabel: {
                                        shrink: true
                                    }
                                }}
                            />
                        </Box>

                        <FormControl
                            error={Boolean(
                                errors.declarationConfirmed
                            )}
                            sx={{ mt: 3 }}
                        >
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        color="success"
                                        checked={
                                            formData.declarationConfirmed
                                        }
                                        onChange={(event) => {
                                            editedFieldsRef.current.add("declarationConfirmed");
                                            setFormData(
                                                (current) => ({
                                                    ...current,
                                                    declarationConfirmed:
                                                        event
                                                            .target
                                                            .checked
                                                })
                                            );
                                            clearError(
                                                "declarationConfirmed"
                                            );
                                        }}
                                    />
                                }
                                label="I confirm that the information provided is accurate and confirm the declaration above."
                            />

                            {errors.declarationConfirmed && (
                                <FormHelperText>
                                    {
                                        errors.declarationConfirmed
                                    }
                                </FormHelperText>
                            )}
                        </FormControl>

                        <MedicationManagementForm
                            mode="scouter"
                            value={
                                formData.medicationManagement
                            }
                            errors={medicationErrors}
                            onChange={(medication) => {
                                editedFieldsRef.current.add("medicationManagement");
                                setFormData(
                                    (current) => ({
                                        ...current,
                                        medicationManagement:
                                            medication.enabled &&
                                            !current
                                                .medicationManagement
                                                .enabled
                                                ? {
                                                      ...medication,
                                                      memberName:
                                                          current.name,
                                                      dateOfBirth:
                                                          current.dob,
                                                      address:
                                                          current.address
                                                  }
                                                : medication
                                    })
                                );

                                setMedicationErrors({});
                            }}
                        />
                    </Box>
                )}

        </>
    );
}
