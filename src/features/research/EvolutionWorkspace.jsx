import { useState } from 'react';
import { Button, Stack, Typography } from '@mui/material';
import SectionCard from '../../components/common/SectionCard';
import { researchPath, segment } from '../../api/researchApi';
import { label } from './researchLabels';
import { RequestState, Rows, Value } from './ResearchParts';
import { useResearch } from './useResearch';

const names=['탐색 범위','가설과 대조군','유효 표본과 검정력','비용·위험 대비 성과','과최적화·다중검정','독립 구간 검증','전진 모의운용'];
function Experiment({ item, at }) {
  const base = 'evolution/experiments/' + segment(item.id);
  const gates = useResearch(researchPath(base + '/gates',{availableAt:at}));
  const history = useResearch(researchPath(base + '/events',{availableAt:at}));
  const [assetsOpen,setAssetsOpen]=useState(false);
  const assets=useResearch(assetsOpen && researchPath(base+'/assets',{availableAt:at}));
  const h = item.registration.hypothesis;
  const champion=useResearch(researchPath('evolution/champions/'+segment(item.registration.strategyId),{market:h.market,availableAt:at}));
  return <Stack gap={2}><SectionCard title="기존 전략과 개선안"><Typography>{h.market} · {item.registration.strategyId} · 기준 버전 {h.strategyVersion}</Typography><Typography>{h.objective}</Typography><Value value={h.settings}/></SectionCard>
    <SectionCard title="검증 게이트"><RequestState query={gates}/>{gates.data && <Stack gap={1}><Typography>{label(gates.data.decision)} · 검정군 누적 {gates.data.familyTrials}건</Typography><Rows title="검증 게이트" rows={gates.data.gates} columns={[[ 'gate','검증 항목',v => names[v.gate-1]],['status','상태'],['reason','판정 사유']]}/>
      <Typography>검정력·유효 표본</Typography><Value value={gates.data.familyAdjustedPower}/><Typography>다중검정·민감도</Typography><Value value={gates.data.multipleTesting}/><Value value={gates.data.sensitivity}/></Stack>}</SectionCard>
    <SectionCard title="단계별 성과와 운영 이력"><RequestState query={history}/>{history.data && <Rows title="실험 사건" rows={history.data} columns={[[ 'sequence','순번'],['recordedAt','기록 시각'],['type','사건'],['stage','단계',e => <Value value={e.data.stage}/>],['result','비교 결과',e => <Value value={e.type==='STAGE_RESULT' ? e.data.trials?.map(t=>({purpose:t.purpose,status:t.status,statistics:t.statistics})) : e.data}/>]]}/>}
    <Typography variant="subtitle2" mt={2}>효력이 발생한 운영 변경</Typography>{champion.error?.status===404 ? <Typography variant="body2">조회 가능한 운영 변경 기록이 없습니다.</Typography> : <RequestState query={champion}/>} {champion.data && <Value value={champion.data.data}/>}</SectionCard>
    <SectionCard title="연구 자산"><Button onClick={() => setAssetsOpen(v=>!v)}>{assetsOpen ? '접기':'원천·검증 자료 열기'}</Button><RequestState query={assets}/>{assets.data && <Value value={assets.data}/>}</SectionCard></Stack>;
}

export default function EvolutionWorkspace({ at }) {
  const q=useResearch(researchPath('evolution/experiments',{availableAt:at}));
  const [id,setId]=useState('');
  const item=q.data?.find(e=>e.id===id);
  return <Stack gap={2}><SectionCard title="전략 개선 실험"><RequestState query={q}/>{q.data && <Rows rows={q.data} title="실험 목록" empty="기준 시각까지 등록된 실험이 없습니다." columns={[[ 'registeredAt','등록 시각'],['strategy','전략',e=>e.registration.strategyId],['market','시장',e=>e.registration.hypothesis.market],['objective','가설',e=>e.registration.hypothesis.objective],['review','검증',e=><Button onClick={()=>setId(e.id)}>실험 상세</Button>]]}/>}</SectionCard>{item && <Experiment key={item.id} item={item} at={at}/>}</Stack>;
}
