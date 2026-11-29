import { useEffect, useState } from 'react';
import { Alert, Button, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import SectionCard from '../../components/common/SectionCard';
import { getAiSelectionPerformance } from '../../api/unifiedAnalysisApi';

const groups = { AI: 'AI 후보', v7: '기존 v7 후보', momentum: '20봉 수익률 상위' };
const states = { UNKNOWN_CALENDAR: '거래일 미확인', PENDING: '평가일 미도래', MISSING: '가격 자료 누락', NO_ENTRY: '미진입', UNCLOSED: '미청산', CLOSED: '청산' };
const captureModes = { FORWARD_CAPTURE: '첫 평가 거래일 개장 전에 선정 저장', RETROSPECTIVE: '사후 선정 · 첫 평가 거래일 개장 후 저장', UNKNOWN_CALENDAR: '평가 달력 미확인' };
const horizons = [5, 10, 20];
const pct = (value, unit = '%') => value == null ? '미확인' : `${Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}${unit}`;

export default function AiSelectionPerformance({ selectionId, candidates }) {
  const [request, setRequest] = useState(0);
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    getAiSelectionPerformance(selectionId, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ request, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ request, error });
    });
    return () => controller.abort();
  }, [selectionId, request]);
  const current = state?.request === request ? state : null;
  const loading = request > 0 && !current;
  const data = current?.data;
  const names = new Map(candidates.map(item => [item.code, item.name]));

  return <SectionCard title="AI 후보 성과 비교" caption="같은 장 마감 실행에서 고정한 후보를 동일한 기간과 비용 가정으로 비교합니다.">
    <Stack gap={2}>
      <Button variant="outlined" onClick={() => setRequest(n => n + 1)} disabled={loading} sx={{ alignSelf: 'flex-start' }}>
        {data ? '성과 새로고침' : current?.error ? '성과 다시 조회' : '성과 비교 조회'}
      </Button>
      {loading && <LinearProgress aria-label="후보 성과 비교 조회 중" />}
      {current?.error && <Alert severity="error">성과를 불러오지 못했습니다. {current.error.message}</Alert>}
      {data && <>
        <Alert severity={data.captureMode === 'RETROSPECTIVE' ? 'warning' : 'info'}>{captureModes[data.captureMode] || '선정 시점 확인 필요'}</Alert>
        {data.v7Status === 'NO_MATCHING_V7_REPORT' && <Typography variant="body2">이 실행과 일치하는 확정 v7 보고서가 없습니다.</Typography>}
        {data.overlap && <Typography variant="body2">AI와 v7 공통 {data.overlap.both.length}종목 · AI 단독 {data.overlap.aiOnly.length}종목 · v7 단독 {data.overlap.v7Only.length}종목</Typography>}
        <TableContainer><Table size="small" aria-label="선정 방식별 모의 성과" sx={{ minWidth: 530 }}>
          <TableHead><TableRow><TableCell>선정 방식</TableCell>{horizons.map(days => <TableCell key={days}>{days}거래일</TableCell>)}</TableRow></TableHead>
          <TableBody>{Object.entries(data.metrics).map(([group, metrics]) => <TableRow key={group}>
            <TableCell component="th" scope="row">{groups[group]} · {data.groups[group].length}종목</TableCell>
            {horizons.map(days => {
              const value = metrics[days];
              return <TableCell key={days}>
                <Typography variant="body2">모의 순수익률 {pct(value.equalSlotNetPct)}</Typography>
                <Typography variant="caption" display="block">최대 낙폭 {pct(value.maxDrawdownPct)}</Typography>
                <Typography variant="caption" color="text.secondary">{Object.entries(value.counts).map(([status, count]) => `${states[status]} ${count}`).join(' · ') || '선정 종목 없음'}</Typography>
              </TableCell>;
            })}
          </TableRow>)}</TableBody>
        </Table></TableContainer>
        {Object.keys(data.outcomes).length > 0 && <TableContainer><Table size="small" aria-label="후보별 가격 및 모의매매 성과" sx={{ minWidth: 640 }}>
          <TableHead><TableRow><TableCell>종목 · 선정 방식</TableCell>{horizons.map(days => <TableCell key={days}>{days}거래일</TableCell>)}</TableRow></TableHead>
          <TableBody>{Object.entries(data.outcomes).map(([code, outcomes]) => <TableRow key={code}>
            <TableCell component="th" scope="row">{names.get(code) || code}<Typography variant="caption" display="block">{Object.entries(data.groups).filter(([, codes]) => codes.includes(code)).map(([group]) => groups[group]).join(' · ')}</Typography></TableCell>
            {horizons.map(days => {
              const value = outcomes[days];
              return <TableCell key={days}>
                <Typography variant="body2">가격 수익률 {pct(value.priceReturnPct)}</Typography>
                <Typography variant="caption" display="block">시장 대비 {pct(value.marketExcessPct, '%p')}</Typography>
                <Typography variant="caption" display="block">모의 순수익률 {value.netReturnPct == null ? states[value.state] : pct(value.netReturnPct)}</Typography>
              </TableCell>;
            })}
          </TableRow>)}</TableBody>
        </Table></TableContainer>}
        <Typography variant="caption" color="text.secondary">다음 거래일 시가 진입과 기간 마지막 거래일 종가 청산을 가정합니다. 매수·매도 각각 수수료 10bp와 체결 차이 10bp를 반영합니다.</Typography>
      </>}
    </Stack>
  </SectionCard>;
}
