import { useMemo } from 'react';
import { Button, Stack, Tabs, Tab, Typography } from '@mui/material';
import { Link, useSearchParams } from 'react-router-dom';
import CollectionWorkspace from '../../features/research/CollectionWorkspace';
import { Evidence, Tracking } from '../../features/research/ResearchEvidence';
import EvolutionWorkspace from '../../features/research/EvolutionWorkspace';
import ResearchReports from '../../features/research/ResearchReports';
import { DateField } from '../../features/research/ResearchParts';
import { dateCutoff, koreaToday } from '../../features/research/useResearch';

const tabs={collection:'수집 현황',evidence:'연구 결과',tracking:'예측 추적'};
export default function ResearchWorkspacePage({ mode }) {
  const [params,setParams]=useSearchParams();
  const view=mode || (Object.hasOwn(tabs,params.get('view')) ? params.get('view') : 'collection');
  const selectedDay=params.get('day');
  const day=/^\d{4}-\d{2}-\d{2}$/.test(selectedDay || '') && Number.isFinite(Date.parse(selectedDay+'T00:00:00+09:00')) && selectedDay<=koreaToday() ? selectedDay : koreaToday();
  const requestedAt=params.get('at');
  const at=useMemo(() => {
    const now = Date.now();
    const cutoff = Date.parse(requestedAt || '');
    if (Number.isFinite(cutoff) && cutoff <= now) return new Date(cutoff).toISOString();
    return view === 'evidence' ? new Date(now).toISOString() : dateCutoff(day);
  }, [day, requestedAt, view]);
  const code=params.get('code');
  const pins={factors:params.get('factors'),screening:params.get('screening'),forecast:params.get('forecast')};
  function viewLink(v, allStocks = false) {
    const next = new URLSearchParams(params);
    next.set('day', day);
    next.set('view', v);
    if (allStocks) { next.delete('code'); next.delete('hypothesis'); }
    return '?' + next;
  }
  function changeDay(v) {
    const next=new URLSearchParams(params);
    next.set('day',v);
    if (mode === 'reports') next.delete('runId');
    for (const key of ['at','factors','screening','forecast','reportId','revision']) next.delete(key);
    setParams(next);
  }
  return <Stack gap={2} sx={{minWidth:0}}><Stack direction={{xs:'column',sm:'row'}} justifyContent="space-between" alignItems={{sm:'center'}} gap={1}>
    <Typography variant={mode==='reports'?'h3':'h1'}>{mode==='reports'?'종합 연구':mode==='evolution'?'전략 연구':'종합분석 · 투자 연구'}</Typography><DateField day={day} change={changeDay}/></Stack>
    {!mode && <Tabs value={view} variant="scrollable" aria-label="투자 연구 메뉴">{Object.entries(tabs).map(([v,name])=><Tab key={v} value={v} label={name} component={Link} to={viewLink(v)}/>)}</Tabs>}
    {code && !mode && view !== 'collection' && <Typography>종목 {code} <Button component={Link} to={viewLink(view,true)}>전체 종목 보기</Button></Typography>}
    {view==='collection' && <CollectionWorkspace key={day + (params.get('revision') || '')} day={day} revisionId={params.get('revision')}/>}
    {view==='evidence' && <Evidence key={params.toString()} revision={params.get('revision')} {...{at,day,code,pins}}/>}
    {view==='tracking' && <Tracking hypothesis={params.get('hypothesis')} key={params.toString()} {...{at,day,code}}/>}
    {view==='evolution' && <EvolutionWorkspace key={at} at={at}/>}
    {view==='reports' && <ResearchReports key={day} day={day} initialId={params.get('reportId')} initialKind={params.get('kind')} onEditionChange={(kind, id) => {
      const next = new URLSearchParams(params);
      next.set('kind',kind);
      if (id) next.set('reportId',id); else next.delete('reportId');
      setParams(next);
    }}/>}
  </Stack>;
}
