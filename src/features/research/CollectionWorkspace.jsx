import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import SectionCard from '../../components/common/SectionCard';
import { researchPath, retryTask, segment } from '../../api/researchApi';
import { MembershipChange } from './MembershipChange';
import { useResearch } from './useResearch';
import { label } from './researchLabels';
import { Pager, RequestState, Rows } from './ResearchParts';

function Decisions({ id }) {
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const summary = useResearch(researchPath('universes/revisions/' + segment(id)));
  const items = useResearch(researchPath('universes/revisions/' + segment(id) + '/items', { page, size: 25, status: filter }));
  return <Stack gap={1.5}><RequestState query={summary} />
    {summary.data && <Stack gap={1}><Typography>전체 {summary.data.total}종목 · 마스터 {summary.data.masterCalls}회 · 시세 {summary.data.quoteCalls}회</Typography>
      {[[summary.data.decisions,'판정'],[summary.data.movements,'편입·편출'],[summary.data.excludeReasons,'제외 사유별 건수'],[summary.data.missingReasons,'검증 보류 사유']].map(([counts,title]) => <Typography variant="body2" key={title}>{title} · {Object.entries(counts || {}).map(([key,count]) => label(key) + ' ' + count).join(' / ') || '집계 없음'}</Typography>)}
    </Stack>}
    <TextField select size="small" label="판정 필터" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>{['','INCLUDED','EXCLUDED','PENDING_VALIDATION'].map(id => <MenuItem key={id} value={id}>{id ? label(id) : '전체'}</MenuItem>)}</TextField>
    <RequestState query={items} />{items.data && <><Rows title="종목별 필터 판정" rows={items.data.items} columns={[[ 'stockCode','코드'],['stockName','종목'],['market','시장'],['status','판정'],['capEok','시가총액(억원)'],['closeWon','종가(원)'],['reasons','제외 사유'],['missing','누락 항목'],['movement','편입·편출',row => <MembershipChange row={row} summary={summary.data} />]]} />
      <Pager page={page} total={items.data.total} size={25} onPage={setPage} /></>}
  </Stack>;
}

function TaskList({ day, area, refresh, reload }) {
  const query = useResearch(researchPath('datasets/' + day + '/' + area + '/state'), refresh);
  const [selected,setSelected] = useState(null);
  const [saving,setSaving] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [onlyFailed,setOnlyFailed] = useState(false);
  const matches = query.data && query.data.area === area && query.data.tradeDate === day;
  const tasks = [...(query.data?.tasks || []).map(task => ({...task, requirement:'필수'})), ...(query.data?.optionalTasks || []).map(task => ({...task, requirement:'선택'}))];
  async function submit() {
    if (!selected || saving) return;
    setSaving(true); setError(''); setNotice('');
    try { await retryTask(selected.id); setNotice(selected.apiId + ' 재시도 요청을 접수했습니다.'); setSelected(null); reload(); }
    catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }
  return <Stack gap={1}><RequestState query={query} />
    {notice && <Alert severity="success">{notice}</Alert>}
    {query.data && !matches && <Alert severity="warning">요청한 거래일·영역과 수집 결과가 일치하지 않습니다.</Alert>}
    {matches && <><Typography>{label(query.data.area)} · {query.data.tradeDate} · 품질 {label(query.data.quality)} · 계획 {query.data.expectedTasks}건</Typography>
      {!query.data.optionalTasks?.length && <Typography variant="caption">계획된 선택 전문이 없습니다.</Typography>}
      <Box><Button onClick={() => setOnlyFailed(!onlyFailed)}>{onlyFailed ? '전체 작업 보기' : '실패 작업만 보기'}</Button></Box>
      <Rows key={String(onlyFailed)} title="전문 수집 작업" rows={onlyFailed ? tasks.filter(t => t.status === 'FAILED') : tasks} empty={onlyFailed ? '실패로 종료된 작업이 없습니다.' : '이 영역에 계획된 전문 작업이 없습니다.'}
        columns={[[ 'apiId','전문'],['requirement','구분'],['market','시장'],['target','대상'],['status','상태'],['quality','품질'],['error','실패 사유'],['retry','재처리',t => t.status === 'FAILED' && <Button size="small" onClick={() => {setSelected(t); setError('');}}>재시도</Button>]]} /></>}
    <Dialog open={Boolean(selected)} onClose={() => {if (!saving) setSelected(null);}}><DialogTitle>수집 작업 재시도</DialogTitle><DialogContent>{day} · {selected?.apiId} · {selected?.target}<br />{selected?.error}{error && <Alert severity="error">{error}</Alert>}</DialogContent>
      <DialogActions><Button disabled={saving} onClick={() => setSelected(null)}>취소</Button><Button disabled={saving} onClick={submit}>선택 작업 재시도</Button></DialogActions></Dialog>
  </Stack>;
}

export default function CollectionWorkspace({ day, revisionId }) {
  const [area,setArea] = useState('SYMBOL');
  const [refresh,setRefresh] = useState(0);
  const lookup = useResearch(researchPath(revisionId ? 'universes/revisions/' + segment(revisionId) : 'universes/' + day),refresh);
  const run = revisionId ? lookup.data?.run : lookup.data;
  const revision = run && (run.day !== day || (revisionId && run.id !== revisionId))
    ? {error: new Error('연구 종목군의 거래일 또는 개정이 일치하지 않습니다.')} : {...lookup,data:run};
  const marketClose = useResearch(area === 'MARKET' && researchPath('datasets/' + day + '/market-close/summary'),refresh);
  const usage = useResearch(researchPath('datasets/' + day + '/usage'),refresh);
  const calls = useResearch(researchPath('universes/' + day + '/requests'),refresh);
  const reload = () => setRefresh(n => n + 1);
  return <Stack gap={2}><SectionCard title="연구 종목군" action={<Button onClick={reload}>새로고침</Button>}>
    <RequestState query={revision} />{revision.data && <Stack gap={1.5}><Typography>거래일 {revision.data.day} · {label(revision.data.status)} · 정책 {revision.data.policy}</Typography><Typography variant="caption" sx={{overflowWrap:'anywhere'}}>개정 {revision.data.id}</Typography>
      {revision.data.status !== 'PUBLISHED' && <Alert severity="info">종목군 확정 대기 중입니다.</Alert>}<Decisions key={revision.data.id + ':' + refresh} id={revision.data.id} /></Stack>}</SectionCard>
    <SectionCard title="전문 수집 작업" action={<TextField select size="small" label="수집 영역" value={area} onChange={e => setArea(e.target.value)}>{['MARKET','SYMBOL','TRACKING'].map(v => <MenuItem key={v} value={v}>{label(v)}</MenuItem>)}</TextField>}>
      <TaskList key={day + area} day={day} area={area} refresh={refresh} reload={reload} /></SectionCard>
    {area === 'MARKET' && <SectionCard title="KOSPI·KOSDAQ 마감 지수"><RequestState query={marketClose}/>
      {marketClose.data && (marketClose.data.tradeDate === day ? <><Typography variant="caption">확정 자료 시각 {marketClose.data.availableAt}</Typography><Rows title="시장 지수" rows={marketClose.data.markets} columns={[[ 'market','시장'],['referenceClose','기준 종가'],['dayReturn','당일 등락률(%)'],['return20','20거래일 등락률(%)'],['cautions','참고 사항']]}/></> : <Alert severity="warning">시장 지수의 거래일이 일치하지 않습니다.</Alert>)}</SectionCard>}
    <SectionCard title="API 호출 내역"><Typography variant="subtitle2">필터링</Typography><RequestState query={calls} />{calls.data && <Rows title="필터 호출" rows={calls.data} columns={[[ 'purpose','용도'],['apiId','전문'],['requests','실제 호출']]} />}
      <Typography variant="subtitle2" mt={2}>상세 수집</Typography><RequestState query={usage} />{usage.data && <Rows title="상세 수집 호출" rows={usage.data} columns={[[ 'area','영역'],['apiId','전문'],['status','상태'],['tasks','작업'],['requests','실제 호출'],['savedPages','저장 페이지'],['warningRows','경고 행']]} />}</SectionCard>
  </Stack>;
}
