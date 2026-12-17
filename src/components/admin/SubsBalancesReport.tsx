import { downloadCsv } from "../../services/downloadCsv";
import { csvCell } from "../../services/reportingLogic";
import { applicationErrorMessage } from "../../services/applicationErrors.ts";
import { Alert,Button,Chip,CircularProgress,FormControl,InputLabel,Paper,Select,MenuItem,Stack,Typography } from "@mui/material";
import { useEffect,useMemo,useState } from "react";
import { loadSubsAccounts } from "../../services/subsLedger";
import { formatEuro,familyTypeLabel,paymentMethodLabel,rateCategoryLabel,type SubsAccount,type SubsAssignment,type SubsPayment,type SubsRatePolicy } from "../../services/subsLogic";
import { buildSubsReportRows,subsReportCsvRows } from "../../services/subsReport";
import { formatSiteDate } from "../../services/siteDateFormat";

type Props={assignments:SubsAssignment[];payments:SubsPayment[];policies:SubsRatePolicy[];period:string;setPeriod:(value:string)=>void;section:string;canGroupReport:boolean;canExport:boolean;};
export default function SubsBalancesReport({assignments,payments,policies,period,setPeriod,section,canGroupReport,canExport}:Props){
 const [accounts, setAccounts] = useState<SubsAccount[] | null>(null);
 const [accountError, setAccountError] = useState("");
 useEffect(() => {
   let active = true;
   if (canGroupReport) {
     void loadSubsAccounts().then(
       rows => { if (active) setAccounts(rows); },
       failure => { if (active) setAccountError(applicationErrorMessage(failure, "Unable to load family balances.", "SubsBalancesReport")); }
     );
   }
   return () => { active = false; };
 }, [canGroupReport]);
 const rows=useMemo(()=>buildSubsReportRows(assignments,payments,canGroupReport ? accounts ?? [] : [],{period,section,canViewFamilyDetails:canGroupReport}),[accounts,assignments,canGroupReport,payments,period,section]);
 if (canGroupReport && accountError) return <Alert severity="error">{accountError}</Alert>;
 if (canGroupReport && !accounts) return <CircularProgress aria-label="Loading family balances" />;
 const exportBalances = () => {
   if (!canExport || !rows.length) return;
   const body = subsReportCsvRows(rows).map(row => row.map(csvCell).join(",")).join("\r\n");
   downloadCsv(`subs-balances-${section}-${period || "all"}.csv`, body);
 };
 return <Paper sx={{p:{xs:2,md:3}, overflowWrap:"anywhere", "& .MuiButton-root":{minHeight:44}}} data-testid="subs-balances-report"><Typography variant="h5" sx={{fontWeight:800,mb:1}}>Balances and reports</Typography><Typography color="text.secondary" sx={{mb:2}}>Scope: {section==="all"?"All authorised sections":section}</Typography><Stack direction={{xs:"column",sm:"row"}} spacing={2} sx={{mb:2}}><FormControl sx={{minWidth:180}}><InputLabel>Scout year</InputLabel><Select label="Scout year" value={period} onChange={e=>setPeriod(e.target.value)}>{policies.map(p=><MenuItem key={p.id} value={p.period}>{p.period}</MenuItem>)}</Select></FormControl>{canExport && <Button variant="outlined" disabled={!rows.length} onClick={exportBalances}>Download balance CSV</Button>}</Stack><Stack spacing={1}>{rows.map(row=>{const names=row.members.map(member=>member.name).join(", ");const sectionNames=row.sections.join(", ");return <Paper key={row.id} variant="outlined" sx={{p:2}} data-testid={`subs-report-row-${row.kind}-${row.accountId??row.members[0]?.id}`}><Typography sx={{fontWeight:800}}>{row.kind==="family"?`Family account · ${names}`:`${names} · ${sectionNames}`}</Typography>{row.kind==="family"&&<Typography color="text.secondary">Members in scope: {names} · Sections: {sectionNames||"Not available"}</Typography>}{row.restricted?<Typography color="text.secondary">Shared family balance restricted to group finance.</Typography>:row.dueCents===null?<Typography color="warning.main" sx={{fontWeight:700}}>Rate not configured</Typography>:<Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1 }}>
   <Chip label={`Due ${formatEuro(row.dueCents)}`} />
   <Chip label={`Paid ${formatEuro(row.paidCents ?? 0)}`} />
   {Boolean(row.reversedCents) && <Chip label={`Reversed ${formatEuro(row.reversedCents ?? 0)}`} />}
   <Chip label={row.remainingCents !== null && row.remainingCents < 0
     ? `Credit ${formatEuro(-row.remainingCents)}` : `Remaining ${formatEuro(row.remainingCents ?? 0)}`} />
 </Stack>}<Stack direction="row" spacing={1} sx={{mt:1,flexWrap:"wrap"}}>{row.kind==="family"?<><Chip size="small" label="Shared family account"/>{row.familyType&&<Chip size="small" label={familyTypeLabel(row.familyType)}/>} {row.childCount&&<Chip size="small" label={`${row.childCount} members`}/>}</>:row.familyType&&row.familyPosition?<><Chip size="small" label={familyTypeLabel(row.familyType)}/><Chip size="small" label={`Member ${row.familyPosition}`}/></>:row.category?<Chip size="small" label={rateCategoryLabel(row.category)}/>:<Chip size="small" label="Legacy classification"/>}</Stack>{canGroupReport&&row.classificationSource&&<Typography variant="body2" color="text.secondary" sx={{mt:1}}>Classification: finance officer confirmed{row.classificationNote?` · ${row.classificationNote}`:""}</Typography>}{canGroupReport&&row.kind==="family"&&row.ledgerPayments.length>0&&<BoxLedger payments={row.ledgerPayments}/>}</Paper>;})}{rows.length===0&&<Typography color="text.secondary" role="status">No Subs records for {section==="all"?"the selected authorised sections":section} in {period||"this Scout year"}.</Typography>}</Stack></Paper>;
}
function BoxLedger({payments}:{payments:SubsPayment[]}){return <Stack spacing={0.5} sx={{mt:1.5}} data-testid="subs-family-payment-ledger"><Typography variant="body2" sx={{fontWeight:800}}>Family payment ledger</Typography>{payments.map(payment=><Typography key={payment.id} variant="body2" color="text.secondary">{formatSiteDate(payment.paymentDate)} · {payment.memberName} · {paymentMethodLabel(payment.method)} · {formatEuro(payment.amountCents)}{payment.reversalOfPaymentId?" · reversal":""}</Typography>)}</Stack>;}
