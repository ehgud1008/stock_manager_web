import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import SectionCard from '../../components/common/SectionCard';
import { downloadEdition, researchPath, segment } from '../../api/researchApi';
import { useResearch } from './useResearch';
import { label } from './researchLabels';
import { RequestState, Rows, Value } from './ResearchParts';

function Block({ block }) {
  if (block.type === 'paragraph') return <Typography sx={{ whiteSpace: 'pre-line' }}>{block.text}</Typography>;
  let rows, columns;
  if (block.type === 'table') { rows = block.rows; columns = block.columns.map(c => [c.key,c.label]); }
  else if (block.type === 'card') { rows = block.fields; columns = [['label','항목'],['value','내용']]; }
  else if (block.type === 'chart') { rows = block.points; columns = [['label','항목'],['value',block.unit || '값']]; }
  else return null;
  return <Box>{block.title && <Typography variant="subtitle1">{block.title}</Typography>}<Rows rows={rows} columns={columns} title={block.title || '보고서 자료'} /></Box>;
}

function Discussion({ source, cutoff }) {
  const query = useResearch(researchPath('orchestration/runs/' + segment(source.runId) + '/record', {version:source.revision,availableAt:cutoff}));
  return <Stack gap={1}><RequestState query={query} />{query.data && <>
    <Typography variant="subtitle1">역할별 의견</Typography>
    <Rows title="에이전트 의견" rows={query.data.opinions} columns={[[ 'round','라운드'],['role','역할'],['opinion','의견과 근거',row => <Value value={row} />]]}/>
    <Typography>감사·리스크 판정</Typography><Value value={query.data.gates} />
    <Typography>최종 판단</Typography><Value value={query.data.run?.progress?.result} /></>}</Stack>;
}

function PublishedSection({ section, report, first }) {
  const [open,setOpen] = useState(first);
  const [source,setSource] = useState(null);
  const body = section.body || {};
  const cutoff = report.asOf || report.cutoffAt;
  const sources = body.sources || [];
  return <Accordion expanded={open} onChange={(_,v) => setOpen(v)} disableGutters><AccordionSummary expandIcon="⌄"><Box><Typography variant="subtitle1">{section.title}</Typography><Typography variant="caption">{label(section.status)}</Typography></Box></AccordionSummary>
    {open && <AccordionDetails><Stack gap={1.5}>
      {section.reasons?.length > 0 && <Alert severity="info">{section.reasons.map(label).join(' · ')}</Alert>}
      {(body.blocks || body.facts?.blocks || []).map((b,i) => <Block key={i} block={b} />)}
      {sources.filter(s => s.kind === 'ORCHESTRATION' && s.runId && s.revision != null).map(s => <Button key={s.runId + '/' + s.revision + '/' + s.target} onClick={() => setSource(s)}>{s.target} · 토론 및 판정 보기</Button>)}
      {body.cards?.filter(card=>/^\d{6}$/.test(card.target)).map(card => {
        const pins = Object.values(report.contract?.inputs || {}).flatMap(input=>input.sources || []);
        const query = new URLSearchParams({day:report.tradeDate,at:cutoff,code:card.target});
        for (const [domain,kind] of [['factors','FACTOR'],['screening','SCREENING']]) {
          const pin = pins.find(ref=>ref.kind===kind && ref.runId);
          if (pin) query.set(domain,pin.runId);
        }
        return <Stack key={card.target} direction="row" flexWrap="wrap"><Button component={Link} to={'/unified-analysis/research?view=evidence&'+query}>{card.target} 종목 근거</Button><Button component={Link} to={'/unified-analysis/research?view=tracking&'+query}>{card.target} 가설 이력</Button></Stack>;
      })}
      {source && <Discussion source={source} cutoff={cutoff} />}
      {sources.length > 0 && <details><summary>발행 근거 {sources.length}건</summary><Value value={sources} /></details>}
    </Stack></AccordionDetails>}</Accordion>;
}

export default function ResearchReports({ day, initialId, initialKind, onEditionChange }) {
  const [selection,setSelection] = useState({kind:'COMPREHENSIVE', id:initialId || ''});
  const kind = onEditionChange ? (initialKind === 'MARKET' ? 'MARKET' : 'COMPREHENSIVE') : selection.kind;
  const id = onEditionChange ? initialId : selection.id;
  function select(nextKind, nextId) {
    if (onEditionChange) onEditionChange(nextKind,nextId);
    else setSelection({kind:nextKind, id:nextId});
    setError('');
  }
  const [historyPage,setHistoryPage] = useState(0);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const history = useResearch(researchPath('reports/history',{tradeDate:day,kind,offset:historyPage*20,limit:20}), refresh);
  const editionId = id || history.data?.[0]?.reportId;
  const edition = useResearch(editionId && researchPath('reports/' + segment(editionId)), refresh);
  const matchesEdition = edition.data?.reportId === editionId && edition.data?.tradeDate === day && edition.data?.kind === kind;
  const report = matchesEdition ? edition.data : null;
  async function download() {
    setError(''); setBusy(true);
    try { await downloadEdition(report.reportId); } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  return <SectionCard title="발행된 연구 보고서" action={<Button onClick={() => setRefresh(v => v+1)}>다시 조회</Button>}><Stack gap={2}>
    <Stack direction={{xs:'column',sm:'row'}} gap={1}><TextField select size="small" label="발행 종류" value={kind} onChange={e => {select(e.target.value,'');setHistoryPage(0);}}>
      <MenuItem value="COMPREHENSIVE">CIO 종합 연구</MenuItem><MenuItem value="MARKET">시장 연구</MenuItem></TextField>
    {history.data?.length > 0 && <TextField select size="small" label="발행 개정" value={editionId} onChange={e => {select(kind,e.target.value);}}>{id && !history.data.some(h=>h.reportId===id) && <MenuItem value={id}>지정한 개정</MenuItem>}{history.data.map(h => <MenuItem key={h.reportId} value={h.reportId}>개정 {h.revision} · {h.publishedAt}</MenuItem>)}</TextField>}</Stack>
    <RequestState query={history} />{history.data?.length === 0 && <Alert severity="info">{historyPage ? '이전 개정이 더 없습니다.' : day + ' · 선택한 종류의 보고서 미발행'}</Alert>}
    {(historyPage > 0 || history.data?.length === 20) && <Stack direction="row"><Button disabled={!historyPage} onClick={() => {select(kind,'');setHistoryPage(v => v-1);}}>최근 개정</Button><Button disabled={history.data?.length !== 20} onClick={() => {select(kind,'');setHistoryPage(v => v+1);}}>이전 개정</Button></Stack>}
    <RequestState query={edition} />
    {edition.data && !matchesEdition && <Alert severity="warning">선택한 거래일·발행 종류와 보고서 개정이 일치하지 않습니다.</Alert>}
    {report && <><Typography>{report.tradeDate} · 개정 {report.revision} · {label(report.status)}</Typography><Typography variant="body2">판단 기준 {report.asOf || report.cutoffAt} · 발행 {report.publishedAt}</Typography>
      <Stack direction="row" flexWrap="wrap" gap={1}><Button variant="outlined" disabled={busy} onClick={download}>Markdown 다운로드</Button>
      <Button component={Link} to={'/unified-analysis/research?view=tracking&day='+report.tradeDate+'&at='+encodeURIComponent(report.asOf || report.cutoffAt)}>당시 예측 추적</Button></Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {report.sections.map((s,i) => <PublishedSection key={report.reportId + s.id} section={s} report={report} first={i===0} />)}</>}
  </Stack></SectionCard>;
}
