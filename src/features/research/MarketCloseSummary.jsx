import { useEffect, useState } from 'react';
import { Accordion,AccordionDetails,AccordionSummary,Alert,Stack,Typography } from '@mui/material';
import { getDailyReport } from '../../api/unifiedAnalysisApi';
import SectionCard from '../../components/common/SectionCard';

const num = value => value == null ? '미제공' : Number(value).toLocaleString('ko-KR',{maximumFractionDigits:2});
export default function MarketCloseSummary({ data,runId,onLoaded }) {
  const report=data.report;
  const [error,setError]=useState('');
  useEffect(()=>{
    if (!['PENDING','SENDING','RETRY_WAIT'].includes(data.notificationState)) return;
    const controller=new AbortController();
    let timer;
    const poll=async()=>{
      try { const next=await getDailyReport(runId,controller.signal); if (!controller.signal.aborted) {setError('');onLoaded(runId,next);} }
      catch(e) { if (!controller.signal.aborted) setError(e.message); }
          if (!controller.signal.aborted) timer=setTimeout(poll,5000);
    };
    timer=setTimeout(poll,5000);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[data.notificationState,onLoaded,runId]);
  return <SectionCard title="시장 마감 요약" caption={report.tradeDate}><Stack gap={1.5}>
    {error && <Alert severity="warning">{error}</Alert>}
    {report.markets.map(m=><Accordion key={m.market} disableGutters><AccordionSummary expandIcon="⌄"><Stack><Typography variant="h6">{m.market} · {m.bias}</Typography><Typography>당일 {num(m.dayReturn)}% · 20거래일 {num(m.return20)}%</Typography></Stack></AccordionSummary>
      <AccordionDetails>기준 종가 {num(m.referenceClose)} · 최근 20거래일 저점 {num(m.support)} · 고점 {num(m.resistance)}
        {m.cautions?.map((c,i)=><Typography key={i} variant="body2">{c}</Typography>)}</AccordionDetails></Accordion>)}
    <Typography variant="caption">텔레그램 · {data.notificationState || '미확인'}</Typography></Stack></SectionCard>;
}
