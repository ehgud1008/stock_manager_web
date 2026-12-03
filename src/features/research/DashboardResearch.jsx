import { Button, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import SectionCard from '../../components/common/SectionCard';
import { researchPath } from '../../api/researchApi';
import { koreaToday,useResearch } from './useResearch';
import { label } from './researchLabels';
import { RequestState } from './ResearchParts';

export default function DashboardResearch() {
  const day=koreaToday();
  const u=useResearch(researchPath('universes/'+day));
  const r=useResearch(researchPath('reports/history',{tradeDate:day,kind:'COMPREHENSIVE',offset:0,limit:1}));
  const s=useResearch(researchPath('datasets/'+day+'/usage'));
  return <SectionCard title="오늘의 투자 연구" caption={day+' · 한국시간'}><Stack gap={1}>
    <RequestState query={u}/>{u.data && <Typography>연구 종목군 · {label(u.data.status)} · {u.data.day}</Typography>}
    <RequestState query={s}/>{s.data?.length === 0 && <Typography>상세 수집 · 집계된 작업이 없습니다.</Typography>}{s.data?.length > 0 && <Typography>상세 수집 · 성공 {s.data.filter(v=>v.status==='SUCCEEDED').reduce((n,v)=>n+v.tasks,0)}건 · 실패 {s.data.filter(v=>v.status==='FAILED').reduce((n,v)=>n+v.tasks,0)}건</Typography>}
    <RequestState query={r}/>{r.data && <Typography>CIO 종합 보고서 · {r.data.length ? '개정 '+r.data[0].revision+' 발행' : '오늘 미발행'}</Typography>}
    <Stack direction="row" flexWrap="wrap"><Button component={Link} to={'/unified-analysis/research?' + new URLSearchParams({day,...(u.data?.status==='PUBLISHED' ? {revision:u.data.id} : {})})}>수집 현황 보기</Button>
    <Button component={Link} to={'/daily-reports?tab=research&day='+day+(r.data?.[0] ? '&reportId='+encodeURIComponent(r.data[0].reportId) : '')}>CIO 종합 보고서</Button></Stack></Stack></SectionCard>;
}
