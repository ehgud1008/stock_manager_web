import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, LinearProgress, Link, Stack, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import SectionCard from '../../components/common/SectionCard';
import { listAiSelections, getAiSelection } from '../../api/unifiedAnalysisApi';
import AiSelectionPerformance from './AiSelectionPerformance';

const markets = { ALL: '코스피·코스닥', KOSPI: '코스피', KOSDAQ: '코스닥' };
const externalStates = { NOT_COLLECTED: '미수집', SAVED_SOURCE_UNAVAILABLE: '저장 자료 조회 실패', PROVIDER_ERROR: '제공처 오류', COLLECTED: '수집 완료', PARTIAL: '일부 수집', NO_MATCH: '검색 결과 없음' };
const coverageStates = { COLLECTED: '자료 확보', NO_MATCH: '검색 결과 없음', NOT_CONFIGURED: '미설정', FAILED: '제공처 오류' };
const fields = {
  return5BarsPct: '5봉 수익률 (%)', return20BarsPct: '20봉 수익률 (%)', tradingAmountMillionWon: '거래대금 (백만원)',
  volumeRatio20: '20봉 평균 대비 거래량 (배)', dailyVolatility20Pct: '20봉 일변동성 (%)',
  marketExcess20Pct: '시장 대비 수익률 (%p)', industryExcess20Pct: '업종 대비 수익률 (%p)', close: '종가',
};
const time = value => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });

function useSelectionData(load, input) {
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (input == null) return;
    const controller = new AbortController();
    load(input, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ input, revision, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ input, revision, error });
    });
    return () => controller.abort();
  }, [load, input, revision]);
  const current = state?.input === input && state?.revision === revision ? state : null;
  return { ...current, loading: input != null && !current, retry: () => setRevision(n => n + 1) };
}

function sourceHref(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function Candidate({ item, horizon }) {
  const snapshot = item.snapshotRequest;
  const target = snapshot && `/unified-analysis/stock?${new URLSearchParams({
    sourceRun: snapshot.runId, stock: item.code, evidenceEpoch: snapshot.evidenceEpoch,
  })}`;
  return <Box component="article" sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: { xs: 1.5, sm: 2 } }}>
    <Stack gap={1.25}>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={1}>
        <Box>
          <Typography variant="h6">{item.rank}위 · {item.name || item.code} ({item.code})</Typography>
          <Typography variant="body2" color="text.secondary">{markets[item.market] || item.market}{item.collectedEpoch ? ` · 근거 수집 ${time(item.collectedEpoch)}` : ''}</Typography>
        </Box>
        {target && <Button variant="outlined" component={RouterLink} to={target}>선정 당시 종합분석 열기</Button>}
      </Stack>
      {!target && item.scanStatus !== 'COMPLETED' && <Alert severity="info">엔진 분석을 완료하지 못한 종목입니다. 선정 근거는 아래에서 확인할 수 있습니다.</Alert>}
      {[['관찰 기간', item.expectedPeriod || (horizon ? `${horizon}거래일` : null)], ['기간 근거', item.periodReason],
        ['선정 이유', item.reason], ['반대 근거', item.counterEvidence], ['판단 철회 조건', item.invalidation], ['재검토 조건', item.reviewTrigger]]
        .filter(([, value]) => value).map(([label, value]) => <Box key={label}>
          <Typography variant="subtitle2">{label}</Typography><Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{value}</Typography>
        </Box>)}
      <Accordion disableGutters>
        <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>선정 근거·출처 ({item.evidence.length})</AccordionSummary>
        <AccordionDetails><Stack gap={1}>
          {item.external.status && <Typography variant="body2">뉴스·공시 자료 · {externalStates[item.external.status] || '확인 필요'}</Typography>}
          {item.external.coverage?.length > 0 && <Typography variant="caption">{item.external.coverage.map(row => `${row.provider} ${coverageStates[row.status] || row.status}`).join(' · ')}</Typography>}
          {item.evidence.map(({ id, field, value, source }, index) => {
            const href = sourceHref(source?.url);
            const label = fields[field.slice(1)] || fields[field.split('/').at(-1)] || field;
            return <Box key={`${id}-${index}`} sx={{ overflowWrap: 'anywhere' }}>
              <Typography variant="body2">{source ? (href ? <Link href={href} target="_blank" rel="noopener noreferrer">{source.title || label}</Link> : source.title || label) : label}
                {!source && value != null && ` · ${String(value)}`}</Typography>
              <Typography variant="caption" color="text.secondary">{source && [source.provider, source.publishedAt ? time(source.publishedAt) : source.publishedDate].filter(Boolean).join(' · ')}{!source && id}</Typography>
            </Box>;
          })}
        </Stack></AccordionDetails>
      </Accordion>
    </Stack>
  </Box>;
}

export default function AiSelectionPanel({ requestedId, onSelect }) {
  const [page, setPage] = useState(0);
  const list = useSelectionData(listAiSelections, page);
  const invalid = requestedId && !/^[A-Za-z0-9_-]{1,64}$/.test(requestedId);
  const items = list.data?.items || [];
  const id = invalid ? null : requestedId || items[0]?.selectionId;
  const detail = useSelectionData(getAiSelection, id);
  const selectPage = offset => { onSelect(''); setPage(value => value + offset); };
  const data = detail.data;

  return <Stack gap={2}>
    <SectionCard title="AI 후보 선정 이력" caption="Codex에서 저장한 시장 후보와 선정 당시 근거를 확인합니다.">
      <Stack gap={1}>
        {list.loading && <LinearProgress aria-label="선정 이력 조회 중" />}
        {list.error && <Alert severity="error" action={<Button color="inherit" onClick={list.retry}>다시 조회</Button>}>선정 이력을 불러오지 못했습니다. {list.error.message}</Alert>}
        {list.data && !items.length && <Typography variant="body2">저장된 선정 이력이 없습니다.</Typography>}
        {items.map(item => <Button key={item.selectionId} aria-pressed={item.selectionId === id} onClick={() => onSelect(item.selectionId)}
          variant={item.selectionId === id ? 'contained' : 'outlined'} sx={{ justifyContent: 'flex-start', textAlign: 'left', overflowWrap: 'anywhere' }}>
          {time(item.decisionEpoch)} · {markets[item.market] || item.market} · {item.selectionId}
        </Button>)}
        <Stack direction="row" alignItems="center" gap={1}>
          <Button disabled={page === 0 || list.loading} onClick={() => selectPage(-1)}>이전</Button>
          <Typography variant="body2">{page + 1}페이지</Typography>
          <Button disabled={!list.data?.hasMore || list.loading} onClick={() => selectPage(1)}>다음</Button>
        </Stack>
      </Stack>
    </SectionCard>
    {invalid && <Alert severity="error">선정 이력 링크의 ID가 올바르지 않습니다.</Alert>}
    {detail.loading && <LinearProgress aria-label="선정 결과 조회 중" />}
    {detail.error && <Alert severity="error" action={<Button color="inherit" onClick={detail.retry}>다시 조회</Button>}>선정 결과를 불러오지 못했습니다. {detail.error.message}</Alert>}
    {data && <>
      <SectionCard title="저장된 후보와 근거" caption={`${data.tradeDate || '기준일 미확인'} · ${markets[data.market] || data.market} · 선정 ${time(data.decisionEpoch)}`}>
        <Stack gap={2}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>{data.criteria}</Typography>
          <Stack direction="row" gap={0.75} flexWrap="wrap" aria-label="종목 검토 범위">
            {[['대상', 'total'], ['검토', 'reviewed'], ['미검토', 'unreviewed'], ['자료 부족', 'insufficient'], ['제외', 'excluded']]
              .filter(([, key]) => data.coverage[key] != null).map(([label, key]) => <Chip key={key} variant="outlined" size="small" label={`${label} ${data.coverage[key]}종목`} />)}
          </Stack>
          {data.runId && <Button variant="outlined" component={RouterLink} to={`/unified-analysis?runId=${encodeURIComponent(data.runId)}`} sx={{ alignSelf: 'flex-start' }}>당시 시장 전체 분석 보기</Button>}
          {!data.candidates.length && <Alert severity="info">선정 후보 0개 · {data.holdReason || '저장된 보류 사유 없음'}</Alert>}
          {data.candidates.map(item => <Candidate key={item.code} item={item} horizon={data.horizon} />)}
        </Stack>
      </SectionCard>
      <AiSelectionPerformance key={data.selectionId} selectionId={data.selectionId} candidates={data.candidates} />
    </>}
  </Stack>;
}
