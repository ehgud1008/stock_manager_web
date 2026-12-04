import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import {
  Alert, Box, Button, Chip, Divider, LinearProgress, MenuItem, Paper, Stack, Tab, Tabs,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { getExecutionMonitoring, getExecutionMonitoringAgents, getExecutionMonitoringIssues, listUnifiedRuns } from '../../api/unifiedAnalysisApi';
import SectionCard from '../../components/common/SectionCard';

const STAGES = ['종목군·기본 수집', '연구용 추가 수집', '연구 결과', 'AI 분석·CIO', '리포트·후보'];
const STATUS = {
  READY: '대기', WAITING_DATA: '자료 대기', PENDING: '대기', COLLECTING: '수집 중', RETRY: '재시도 대기',
  RETRY_WAIT: '재시도 대기', PENDING_VALIDATION: '검증 보류', RUNNING: '진행 중', INTERRUPTED: '복구 대기',
  INITIALIZED: '대상 확정', PUBLISHED: '발행 완료', COMPLETED: '완료', SUCCEEDED: '완료', SAVED: '저장 완료',
  INCLUDED: '통과', EXCLUDED: '제외', SKIPPED: '제외', PARTIAL: '부분 수집', DATA_UNAVAILABLE: '자료 부족',
  COMPLETED_WITH_ERRORS: '일부 실패', FAILED: '실패', HOLD: '보류', HELD: '보류',
  REGISTERED: '등록', NOT_REGISTERED: '등록·발행 기록 없음',
};
const SCOPE = { RUN: '이 실행', UNIVERSE_REVISION: '이 종목군 개정', TRADE_DATE: '거래일 기준' };
const OUTPUT = {
  FORECAST: '시장 전망', FACTOR: '팩터', SCREENING: '전략·이상징후 스크리닝',
  DAILY_REPORT: '장 마감 요약', MARKET_REPORT: '시장 리포트', COMPREHENSIVE_REPORT: '종합연구 리포트', AI_SELECTION: 'AI 후보 선정',
};
const REASONS = {
  HISTORICAL_SNAPSHOT_UNAVAILABLE: '이 전문에서 과거 거래일 자료를 조회할 수 없습니다.',
  IO_ERROR: '키움 통신 중 오류가 발생했습니다.',
  PRICE_DATE_NOT_READY: '기준 거래일의 가격이 확인되지 않았습니다.',
  VERIFYING_DAILY_STABILITY: '일봉 자료의 안정성을 확인 중입니다.',
  DATA_READY_TIMEOUT: '제한 시간 내에 일봉 자료를 확인하지 못했습니다.',
  REQUESTED_DATE_MISSING: '응답에 요청한 거래일 자료가 없습니다.',
  PUBLICATION_DELAY: '키움 자료 제공을 기다리고 있습니다.',
  UNIVERSE_PENDING_VALIDATION: '종목군 검증을 진행 중입니다.',
  UNIVERSE_ATTEMPTS_EXHAUSTED: '종목군 검증 재시도를 모두 사용했습니다.',
  UNIVERSE_UNAVAILABLE: '종목군 자료를 가져오지 못했습니다.',
  COLLECTION_OR_ANALYSIS_FAILED: '종목 자료 수집 또는 분석에 실패했습니다.',
  RUN_DEADLINE_EXCEEDED: '실행 제한 시간을 초과했습니다.',
  SETTLEMENT_DELAY: '마감 자료가 반영되기를 기다리고 있습니다.',
};
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statusLabel = value => STATUS[value] || value || '확인 불가';
const marketLabel = value => value === 'ALL' ? '코스피·코스닥' : value;
const count = value => Number(value).toLocaleString('ko-KR');
const time = value => value == null ? '—' : new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
const reason = code => REASONS[code] ? `${REASONS[code]} (${code})` : code;

function Status({ value }) {
  const severity = ['FAILED', 'DATA_UNAVAILABLE'].includes(value) ? 'error'
    : ['RETRY', 'RETRY_WAIT', 'HELD', 'HOLD', 'COMPLETED_WITH_ERRORS'].includes(value) ? 'warning'
      : ['PUBLISHED', 'SUCCEEDED', 'COMPLETED', 'SAVED'].includes(value) ? 'success' : 'default';
  return <Chip size="small" variant="outlined" color={severity} label={statusLabel(value)} />;
}

function Numbers({ items }) {
  return <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(102px, 1fr))', gap: 1, m: 0 }}>
    {items.map(([label, value]) => <Box key={label} sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, px: 1.5, py: 1 }}>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="h6" sx={{ m: 0, fontVariantNumeric: 'tabular-nums' }}>{count(value)}</Typography>
    </Box>)}
  </Box>;
}

function Issues({ runId, stage, revision }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    setError('');
    getExecutionMonitoringIssues(runId, stage, page, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [runId, stage, page, open, reload, revision]);
  const current = data?.page === page ? data : null;
  return <Stack gap={1}>
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button size="small" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? '사유 닫기' : '실패·보류 사유 보기'}</Button>
      {open && <Button size="small" color="inherit" onClick={() => setReload(value => value + 1)}>사유 새로고침</Button>}
    </Stack>
    {open && <>
      {error && <Alert severity="error">{error}</Alert>}
      {!current && !error && <LinearProgress aria-label="사유 조회 중" />}
      {current && <>
        <Typography variant="caption" color="text.secondary">{SCOPE[current.scope]}</Typography>
        {!current.items.length ? <Typography variant="body2" color="text.secondary">조회된 실패·보류·제외 항목이 없습니다.</Typography>
          : <Stack component="ul" divider={<Divider component="li" />} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {current.items.map((item, index) => <Box component="li" key={`${item.target}-${item.apiId}-${index}`} py={1}>
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                <Typography variant="body2" fontWeight={700}>{[item.name, item.target, item.market, item.apiId].filter(Boolean).join(' · ')}</Typography>
                <Status value={item.status} />
                {item.attempts > 0 && <Typography variant="caption" color="text.secondary">시도 {count(item.attempts)}회</Typography>}
              </Stack>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }} color="text.secondary">
                {item.reasons.length ? item.reasons.map(reason).join(' · ') : '저장된 사유 없음'}
              </Typography>
            </Box>)}
          </Stack>}
        {(page > 0 || current.hasMore) && <Stack direction="row" gap={1} alignItems="center">
          <Button size="small" disabled={page === 0} onClick={() => setPage(value => value - 1)}>이전</Button>
          <Typography variant="body2">{page + 1}페이지</Typography>
          <Button size="small" disabled={!current.hasMore} onClick={() => setPage(value => value + 1)}>다음</Button>
        </Stack>}
      </>}
    </>}
  </Stack>;
}

function RunRequests({ data, stage }) {
  const rows = data.runRequests.filter(item => item.stage === stage);
  const total = rows.reduce((sum, item) => sum + item.requests, 0);
  return <Stack gap={1}>
    <Typography variant="subtitle2">키움 실제 호출 {data.runTrCoverage !== 'FULL' && !total ? '· 확인 불가' : `· ${count(total)}회`}</Typography>
    {data.runTrCoverage !== 'FULL' && <Typography variant="caption" color="text.secondary">
      {data.runTrCoverage === 'PARTIAL' ? '계측이 가능한 구간에 기록된 호출입니다.' : '이 실행의 호출 이력은 계측 적용 전에 생성되었습니다.'}
    </Typography>}
    {rows.map(item => <Stack key={item.apiId} direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
      <Typography variant="body2"><strong>{item.apiId}</strong> · {count(item.requests)}회</Typography>
      <Typography variant="caption" color="text.secondary">마지막 전송 {time(item.lastDispatchEpoch)}</Typography>
    </Stack>)}
  </Stack>;
}

function BasicStage({ data }) {
  const { universe, run, basicCollection: collected } = data;
  const counts = universe.counts;
  const eodCounts = Object.keys(collected).length > 0;
  const items = eodCounts
    ? [['대상', run.total], ['정상 수집', collected.COLLECTED], ['부분 수집', collected.PARTIAL],
      ['품질 미저장', collected.COLLECTED_QUALITY_UNKNOWN], ['실패', collected.FAILED],
      ['제외', collected.EXCLUDED], ['미완료', collected.PENDING]]
    : [['대상', run.total], ['완료', run.completed], ['실패', run.failed], ['제외', run.skipped]];
  return <Stack gap={2}>
    <SectionCard title="종목군 검증" caption={SCOPE[universe.scope]} action={<Status value={universe.status} />}>
      <Stack gap={1.5}>
        {universe.reason && <Alert severity="warning">{reason(universe.reason)}</Alert>}
        {universe.revisionId && <>
          <Numbers items={[[ '통과', counts.INCLUDED ?? 0 ], [ '검증 보류', counts.PENDING_VALIDATION ?? 0 ], [ '제외', counts.EXCLUDED ?? 0 ]]} />
          <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            개정 {universe.revisionId} · 갱신 {time(universe.updatedEpoch)}
          </Typography>
        </>}
        <RunRequests data={data} stage="UNIVERSE" />
        {universe.revisionId && <Issues key={universe.revisionId} runId={run.runId} stage="UNIVERSE" revision={universe.revisionId} />}
      </Stack>
    </SectionCard>
    <SectionCard title="종목별 기본 수집" caption="이 실행" action={<Status value={run.initialized ? run.status : 'PENDING'} />}>
      <Stack gap={1.5}>
        <Numbers items={items} />
        <RunRequests data={data} stage="BASIC_COLLECTION" />
        <Issues runId={run.runId} stage="BASIC_COLLECTION" />
      </Stack>
    </SectionCard>
  </Stack>;
}

function ResearchArea({ data, stage, title }) {
  const rows = data.researchTasks.filter(item => item.stage === stage);
  const totals = Object.fromEntries(['total', 'ready', 'running', 'retrying', 'succeeded', 'failed', 'warnings', 'requests']
    .map(key => [key, rows.reduce((sum, item) => sum + item[key], 0)]));
  return <SectionCard title={title} caption={SCOPE[stage === 'MARKET' ? 'TRADE_DATE' : 'UNIVERSE_REVISION']}>
    {!rows.length ? <Typography variant="body2" color="text.secondary">
      {stage === 'SYMBOL' && data.universe.scope !== 'UNIVERSE_REVISION' ? '이 실행에 연결된 종목군 개정을 기다리고 있습니다.' : '등록된 수집 작업이 없습니다.'}
    </Typography> : <Stack gap={1.5}>
      <Numbers items={[[ '등록 작업', totals.total ], [ '종료 작업', totals.succeeded + totals.failed ],
        [ '실패', totals.failed ], [ '키움 호출', totals.requests ]]} />
      <LinearProgress variant="determinate" value={(totals.succeeded + totals.failed) * 100 / totals.total} aria-label={`${title} 작업 종료율`} />
      <TableContainer tabIndex={0} aria-label={`${title} 전문별 진행 현황 가로 스크롤`}>
        <Table size="small" sx={{ minWidth: 650, '& td': { fontVariantNumeric: 'tabular-nums' } }}>
          <TableHead><TableRow>{['전문', '대기', '진행', '재시도', '성공', '실패', '품질 경고', '호출', '작업 갱신'].map(label =>
            <TableCell key={label} sx={{ whiteSpace: 'nowrap' }}>{label}</TableCell>)}</TableRow></TableHead>
          <TableBody>{rows.map(item => <TableRow key={item.apiId}>
            <TableCell component="th" scope="row">{item.apiId}</TableCell>
            {[item.ready, item.running, item.retrying, item.succeeded, item.failed, item.warnings, item.requests].map((value, index) =>
              <TableCell key={index}>{count(value)}</TableCell>)}
            <TableCell sx={{ whiteSpace: 'nowrap' }}>{time(item.updatedAt)}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </TableContainer>
      <Issues runId={data.run.runId} stage={stage} />
    </Stack>}
  </SectionCard>;
}

function Outputs({ data, kinds, research }) {
  const params = new URLSearchParams({ day: data.run.baseDate });
  if (research) params.set('view', 'evidence');
  else params.set('runId', data.run.runId);
  return <SectionCard title={research ? '연구 발행 현황' : '리포트와 AI 후보 저장 현황'}
    action={<Button size="small" component={Link} to={`${research ? '/unified-analysis/research' : '/daily-reports'}?${params}`}>관련 화면 열기</Button>}>
    <Stack divider={<Divider />} gap={1}>
      {data.outputs.filter(item => kinds.includes(item.kind)).map(item => <Box key={item.kind} py={0.5}>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <Typography variant="body2" fontWeight={700}>{OUTPUT[item.kind]}</Typography>
          <Status value={item.kind === 'DAILY_REPORT' && item.status === 'READY' ? 'COMPLETED' : item.status} />
          <Typography variant="caption" color="text.secondary">{SCOPE[item.scope]} · {time(item.updatedAt)}</Typography>
        </Stack>
        {item.reason && <Typography mt={0.5} variant="body2" color="text.secondary">{reason(item.reason)}</Typography>}
      </Box>)}
    </Stack>
  </SectionCard>;
}

function Agents({ runId, refresh }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    getExecutionMonitoringAgents(runId, controller.signal).then(data => {
      if (!controller.signal.aborted) setItems(data);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [runId, refresh]);
  return <SectionCard title="AI 분석·CIO" caption="이 종목군 개정 또는 같은 거래일에 생성된 AI 분석을 표시합니다.">
    {error && <Alert severity="error">{error}</Alert>}
    {!items && !error && <LinearProgress aria-label="AI 분석 조회 중" />}
    {items?.length === 0 && <Typography variant="body2" color="text.secondary">확인된 AI 분석 실행이 없습니다.</Typography>}
    <Stack gap={1} divider={<Divider />}>
      {items?.map(item => <Box key={item.id}>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <Typography variant="body2" fontWeight={700}>{item.target} · {item.task}</Typography>
          <Status value={item.status} />
          <Typography variant="caption" color="text.secondary">{SCOPE[item.scope]} · {item.phase} · {time(item.updatedAt)}</Typography>
        </Stack>
        {item.missingRoles?.map((missing, index) => <Typography key={index} variant="body2" color="text.secondary">
          {missing.role} · {missing.phase} · {reason(missing.reason)}
        </Typography>)}
      </Box>)}
    </Stack>
  </SectionCard>;
}

function tabLabels(data) {
  const research = data.researchTasks;
  const published = data.outputs.filter(item => ['FORECAST', 'FACTOR', 'SCREENING'].includes(item.kind) && item.status === 'PUBLISHED').length;
  const reports = data.outputs.filter(item => ['DAILY_REPORT', 'MARKET_REPORT', 'COMPREHENSIVE_REPORT', 'AI_SELECTION'].includes(item.kind)
    && ['READY', 'PUBLISHED', 'SAVED', 'HOLD'].includes(item.status)).length;
  return [
    statusLabel(data.run.status),
    research.length ? `${count(research.reduce((sum, item) => sum + item.succeeded + item.failed, 0))}/${count(research.reduce((sum, item) => sum + item.total, 0))} 종료` : '등록 대기',
    `${published}/3 발행`,
    '',
    `${reports}/4 결과`,
  ];
}

export default function ExecutionMonitoringPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('runId')?.toLowerCase() ?? '';
  const [runs, setRuns] = useState(null);
  const [listError, setListError] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState(0);
  const runId = idPattern.test(requested) ? requested : runs?.[0]?.runId;
  const current = data?.run.runId === runId ? data : null;
  const readError = error && error.runId === runId ? error.message : '';
  const choices = runs ?? [];
  const back = runId ? `/unified-analysis?runId=${runId}` : '/unified-analysis';

  useEffect(() => {
    const controller = new AbortController();
    setListError('');
    listUnifiedRuns(controller.signal).then(items => {
      if (!controller.signal.aborted) setRuns(items);
    }).catch(e => { if (!controller.signal.aborted) setListError(e.message); });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!runId) return undefined;
    const controller = new AbortController();
    let timer;
    const load = async () => {
      try {
        if (!document.hidden) {
          const result = await getExecutionMonitoring(runId, controller.signal);
          if (!controller.signal.aborted) { setData(result); setError(null); }
        }
      } catch (e) {
        if (!controller.signal.aborted) setError({ runId, message: e.message });
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 15000);
      }
    };
    load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [runId, refresh]);

  return <Stack gap={2.5}>
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5}>
      <Box>
        <Typography variant="h1" sx={{ fontSize: { xs: '1.8rem', md: '2.5rem' } }}>실행 모니터링</Typography>
        <Typography color="text.secondary" mt={0.75}>종합분석의 단계별 진행과 키움 전문 호출을 확인하세요.</Typography>
      </Box>
      <Button component={Link} to={back} sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' } }}>종합분석으로</Button>
    </Stack>

    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} gap={1.5}>
        <TextField select size="small" label="종합분석 실행" value={runId ?? ''} sx={{ flex: 1, minWidth: 0 }}
          onChange={event => { setParams({ runId: event.target.value }); setTab(0); }}>
          {!runId && <MenuItem value="">{runs ? '저장된 실행 없음' : '실행 조회 중'}</MenuItem>}
          {runId && !choices.some(item => item.runId === runId) && <MenuItem value={runId}>선택한 실행 · {runId.slice(0, 8)}</MenuItem>}
          {choices.map(item => <MenuItem key={item.runId} value={item.runId}>
            {`${item.baseDate} · ${marketLabel(item.market)} · ${statusLabel(item.status)} · ${item.runId.slice(0, 8)}`}
          </MenuItem>)}
        </TextField>
        <Button startIcon={<RefreshRoundedIcon />} onClick={() => setRefresh(value => value + 1)}>새로고침</Button>
      </Stack>
      {current && <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" mt={1.5}>
        <Status value={current.run.status} />
        <Typography variant="body2" color="text.secondary">
          {current.run.baseDate} 거래일 · 마지막 조회 {time(current.readAt)} (KST)
        </Typography>
        {current.run.eod?.updatedEpoch && <Typography variant="caption" color="text.secondary">
          마지막 워커 갱신 {time(current.run.eod.updatedEpoch)}
        </Typography>}
      </Stack>}
    </Paper>

    {listError && <Alert severity="error">{listError}</Alert>}
    {runs?.length === 0 && !runId && <Alert severity="info">아직 등록된 종합분석 실행이 없습니다.</Alert>}
    {readError && <Alert severity="error">{readError}{current && ' 마지막으로 조회한 값을 표시하고 있습니다.'}</Alert>}
    {!current && !readError && (runId || !runs) && !listError && <LinearProgress aria-label="실행 현황 조회 중" />}
    {current && <>
      {current.run.errorCode && <Alert severity="warning">{reason(current.run.errorCode)}</Alert>}
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
        aria-label="실행 단계" sx={{ borderBottom: 1, borderColor: 'divider' }}>
        {tabLabels(current).map((subtitle, index) => <Tab key={STAGES[index]} id={`monitor-tab-${index}`}
          aria-label={STAGES[index]} aria-controls={`monitor-panel-${index}`} label={<>
            {STAGES[index]}
            {subtitle && <Typography component="span" variant="caption" color="text.secondary">{subtitle}</Typography>}
          </>} />)}
      </Tabs>
      <Box key={runId} role="tabpanel" id={`monitor-panel-${tab}`} aria-labelledby={`monitor-tab-${tab}`}>
        {tab === 0 && <BasicStage data={current} />}
        {tab === 1 && <Stack gap={2}>
          <ResearchArea data={current} stage="MARKET" title="시장 수집" />
          <ResearchArea data={current} stage="SYMBOL" title="종목 수집" />
          <Typography variant="caption" color="text.secondary">키움 호출에는 전송한 재시도와 연속조회가 포함됩니다. 작업 1건이 전문을 여러 번 호출할 수 있습니다.</Typography>
        </Stack>}
        {tab === 2 && <Outputs data={current} research kinds={['FORECAST', 'FACTOR', 'SCREENING']} />}
        {tab === 3 && <Agents runId={runId} refresh={refresh} />}
        {tab === 4 && <Outputs data={current} kinds={['DAILY_REPORT', 'MARKET_REPORT', 'COMPREHENSIVE_REPORT', 'AI_SELECTION']} />}
      </Box>
    </>}
  </Stack>;
}
