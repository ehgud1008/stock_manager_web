import { useEffect, useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { getMarketCollection, getManualEodTarget } from '../../api/unifiedAnalysisApi';

const collectionStates = { SETTLED: '수집 결과 확정', COLLECTING: '수집 중', NO_TARGETS: '등록된 수집 대상 없음' };
const countLabels = { COLLECTED: '완료', COLLECTED_QUALITY_UNKNOWN: '완료 · 품질 미확인', PARTIAL: '부분 수집', FAILED: '실패', EXCLUDED: '제외', PENDING: '대기' };

export function ManualEodTarget() {
  const [state, setState] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const date = await getManualEodTarget(controller.signal);
        if (!controller.signal.aborted) setState({ date });
      } catch (error) {
        if (!controller.signal.aborted) setState({ error: error.message });
      }
    }
    load();
    return () => controller.abort();
  }, []);
  return <Typography variant="body2" mt={1} color={state.error ? 'warning.main' : 'text.secondary'}>
    {state.date ? `현재 실행 대상 거래일 ${state.date} · 주말·휴장일에는 가장 최근 장 마감 거래일을 사용합니다.`
      : state.error || '대상 거래일 확인 중입니다.'}
  </Typography>;
}

export default function MarketCollectionStatus({ runId, active }) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function load() {
      try {
        const data = await getMarketCollection(runId, controller.signal);
        if (controller.signal.aborted) return;
        if (data) setState({ data });
        if (active && data && data.state !== 'SETTLED') timer = setTimeout(load, 6000);
      } catch (error) {
        if (!controller.signal.aborted) setState({ error: error.message });
      }
    }
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [runId, active, attempt]);
  if (state?.error) return <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => setAttempt(n => n + 1)}>다시 조회</Button>}>자료 수집 상태를 확인하지 못했습니다.</Alert>;
  const data = state?.data;
  if (!data) return null;
  return <Stack gap={0.25}>
    <Typography variant="body2" fontWeight={650}>자료 수집 · {collectionStates[data.state]} ({data.run.date})</Typography>
    <Typography variant="caption">대상 {data.total.toLocaleString('ko-KR')}종목 · {Object.entries(countLabels).filter(([key]) => key !== 'COLLECTED_QUALITY_UNKNOWN' || data.counts[key] > 0)
      .map(([key, label]) => `${label} ${data.counts[key].toLocaleString('ko-KR')}`).join(' · ')}</Typography>
  </Stack>;
}
