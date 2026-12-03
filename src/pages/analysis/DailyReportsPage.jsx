import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, LinearProgress, MenuItem, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import * as api from '../../api/unifiedAnalysisApi';
import MarketCloseSummary from '../../features/research/MarketCloseSummary';
import DailyReportPanel from '../../features/unified-analysis/DailyReportPanel';
import ReportPerformancePanel from '../../features/unified-analysis/ReportPerformancePanel';
import ScenarioMonitoringPanel from '../../features/unified-analysis/ScenarioMonitoringPanel';
import ScenarioMonitoringOverviewPanel from '../../features/unified-analysis/ScenarioMonitoringOverviewPanel';
import { PortfolioWorkspace, OperationsWorkspace } from '../../features/unified-analysis/PortfolioPanel';
import SavedUnifiedDetail from '../../features/unified-analysis/SavedUnifiedDetail';
import AiSelectionPanel from '../../features/unified-analysis/AiSelectionPanel';
import SectionCard from '../../components/common/SectionCard';

import { DateField } from '../../features/research/ResearchParts';
import ResearchWorkspacePage from './ResearchWorkspacePage';

const names = { NOT_CREATED: '보고서 미생성', PENDING: '보고서 대기', WORKING: '보고서 작성 중', WAITING_SCAN: '전체 분석 완료 대기', RETRY_WAIT: '자료 확인 재시도', READY: '보고서 완료', FAILED: '보고서 실패' };
const label = item => `${item.tradeDate} · ${names[item.reportState] || item.reportState} · ${item.runId.slice(0, 8)}`;
const tabOptions = [['report', '시장 요약'], ['research', '종합 연구'], ['ai-selection', 'AI 후보 선정 이력'], ['performance', '성과 검증'], ['operations', '운영 상태']];

export default function DailyReportsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('runId') || '';
  const invalidId = requested && !/^[A-Za-z0-9-]{1,100}$/.test(requested);
  const tab = tabOptions.some(([value]) => value === params.get('tab')) ? params.get('tab') : 'report';
  const independentTab = tab === 'ai-selection' || tab === 'research';
  const tracking = params.get('tracking') === 'report' ? 'report' : 'all';
  const [page, setPage] = useState(0); const [refresh, setRefresh] = useState(0);
  const [library, setLibrary] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [selection, setSelection] = useState(null); const [loaded, setLoaded] = useState(null);
  const onLoaded = useCallback((runId, data) => setLoaded({ runId, data }), []);
  useEffect(() => {
    if (independentTab) return;
    const controller = new AbortController(); let timer; setLoading(true); setError('');
    const load = async () => {
      try {
        const data = await api.listDailyReports({ page, size: 30 }, controller.signal);
        if (controller.signal.aborted) return;
        setLibrary(data); setLoading(false); setError('');
        if (data.enabled) timer = setTimeout(load, 30000);
      } catch (e) { if (!controller.signal.aborted) { setError(e.message); setLoading(false); } }
    };
    load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [page, refresh, independentTab]);
  const day = params.get('day');
  const options = [...new Map([library?.latestReady, library?.newestRun, ...(library?.reports || [])].filter(Boolean).map(item => [item.runId, item])).values()];
  const defaultRun = day ? options.find(item => item.tradeDate === day) : library?.latestReady || library?.newestRun;
  const id = invalidId ? '' : requested || defaultRun?.runId || '';
  useEffect(() => {
    if (tab !== 'performance' || requested || !id || !library?.enabled) return;
    const next = new URLSearchParams(params);
    next.set('runId', id);
    setParams(next, { replace: true });
  }, [tab, requested, id, library?.enabled, params, setParams]);
  const selected = options.find(item => item.runId === id);
  const current = loaded?.runId === id ? loaded.data : null;
  useEffect(() => {
    if (tab !== 'performance' || !id || !library?.enabled || current) return;
    const controller = new AbortController();
    api.getDailyReport(id, controller.signal)
      .then(data => { if (!controller.signal.aborted) onLoaded(id, data); })
      .catch(error => { if (!controller.signal.aborted) onLoaded(id, { error: error.message }); });
    return () => controller.abort();
  }, [tab, id, library?.enabled, current, onLoaded]);
  const marketOnly = current?.report?.version === 'market-close-v1';
  const showReportTracking = id && library?.enabled && current && !current.error && !marketOnly;
  const date = current?.report?.tradeDate || selected?.tradeDate;
  const ready = current ? current.state === 'READY' : selected?.reportState === 'READY';
  const stale = date && library?.expectedTradeDate && date < library.expectedTradeDate;
  const choose = value => {
    const next = new URLSearchParams(params);
    const nextDate = options.find(item => item.runId === value)?.tradeDate;
    if (value) next.set('runId', value); else next.delete('runId');
    if (nextDate !== day) next.delete('reportId');
    if (nextDate) next.set('day', nextDate); else next.delete('day');
    setParams(next);
    setSelection(null);
  };
  const changeTab = value => {
    const next = new URLSearchParams(params);
    next.set('tab', value);
    if (value === 'research' && date && !independentTab) {
      if (id) next.set('runId', id);
      if (next.get('day') !== date) next.delete('reportId');
      next.set('day', date);
    }
    if (value === 'performance' && id) next.set('runId', id);
    setParams(next);
    setSelection(null);
  };
  const selectAi = value => {
    const next = new URLSearchParams(params);
    if (value) next.set('selectionId', value); else next.delete('selectionId');
    setParams(next);
  };
  return <Stack gap={{ xs: 1.5, sm: 2.5 }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={2}>
      <Box><Typography variant="overline" color="primary.main">DAILY MARKET REPORT</Typography><Typography variant="h1" sx={{ fontSize: { xs: '1.8rem', md: '2.5rem' } }}>장 마감 리포트</Typography><Typography color="text.secondary" mt={1}>거래일별 시장 마감 지표와 CIO 연구 보고서를 확인하세요.</Typography></Box>
      <Button color="inherit" variant="outlined" component={Link} to={id && !invalidId && /^[0-9a-f-]{36}$/i.test(id) ? '/unified-analysis?runId=' + encodeURIComponent(id) : (date || day) ? '/unified-analysis/research?view=evidence&day=' + encodeURIComponent(date || day) : '/unified-analysis'} sx={{ alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>종합분석에서 종목 탐색</Button>
    </Stack>
    {!independentTab && <>
      {loading && <LinearProgress aria-label="보고서 목록 조회 중" />}
      {error && <Alert severity="error">보고서 목록을 조회하지 못했습니다. {error}</Alert>}
      {invalidId && <Alert severity="error">보고서 링크의 실행 ID가 올바르지 않습니다.</Alert>}
      {library && !library.enabled && <Alert severity="info">보고서 기능이 비활성화되어 있습니다. 성과 검증·운영 상태는 각 기능 설정에 따라 확인할 수 있습니다.</Alert>}
      {library?.enabled && <>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} alignItems={{ sm: 'center' }}>
          <TextField sx={{ flex: 1, minWidth: 0 }} select label="보고서 날짜·실행 선택" value={id} onChange={e => choose(e.target.value)}>
            {!id && <MenuItem value="">선택 가능한 실행 없음</MenuItem>}
            {id && !selected && <MenuItem value={id}>직접 연결된 실행 · {id}</MenuItem>}
            {options.map(item => <MenuItem key={item.runId} value={item.runId}>{label(item)}</MenuItem>)}
          </TextField>
          <Stack direction="row" gap={1} sx={{ flexShrink: 0 }}>
            <Button color="inherit" onClick={() => { setLoaded(null); setRefresh(n => n + 1); }} disabled={loading}>보고서 새로고침</Button>
            <Button color="inherit" onClick={() => { choose(library.latestReady.runId); setPage(0); }} disabled={!library?.latestReady}>최신 확정 보고서 보기</Button>
          </Stack>
        </Stack>
        {!library.latestReady && <Alert severity="info">아직 확정된 전체 시장 보고서가 없습니다. 실행을 선택해 작성 상태를 확인할 수 있습니다.</Alert>}
        {stale && <Alert severity="warning">현재 표시 기준일은 {date}입니다. 최근 예정 거래일 {library.expectedTradeDate}의 보고서가 아니므로 오늘 결과로 해석하지 마세요.</Alert>}
        {library.newestRun && library.newestRun.runId !== id && <Alert severity="info" action={<Button color="inherit" onClick={() => choose(library.newestRun.runId)}>해당 실행 보기</Button>}>가장 최근 전체 시장 실행: {label(library.newestRun)}</Alert>}
      </>}
    </>}
    <Tabs value={tab} onChange={(_, value) => changeTab(value)} variant="scrollable" scrollButtons="auto" aria-label="장 마감 리포트 메뉴">
      {tabOptions.map(([value, title]) => <Tab key={value} value={value} label={title} id={`daily-${value}-tab`} aria-controls={`daily-${value}-panel`} />)}
    </Tabs>
    {tabOptions.map(([value]) => <Box key={value} role="tabpanel" id={`daily-${value}-panel`} aria-labelledby={`daily-${value}-tab`} hidden={tab !== value}>
      {tab === value && value === 'ai-selection' && <AiSelectionPanel requestedId={params.get('selectionId')} onSelect={selectAi} />}
      {tab === value && value === 'research' && (requested && !day ? <Stack gap={1}><Alert severity="info">연결된 실행의 거래일을 확인할 수 없습니다. 연구 보고서를 조회할 거래일을 선택하세요.</Alert><DateField day="" change={value => { const next = new URLSearchParams(params); next.set('day', value); next.delete('reportId'); next.delete('runId'); setParams(next); }} /></Stack> : <ResearchWorkspacePage mode="reports" />)}
      {tab === value && value === 'report' && (id && library?.enabled ? marketOnly ? <MarketCloseSummary data={current} runId={id} onLoaded={onLoaded} /> : <DailyReportPanel key={`${id}:${refresh}`} runId={id} onLoaded={onLoaded} onDetail={stock => setSelection({ runId: id, code: stock.code, name: stock.name })} /> : <Alert severity="info">확인할 보고서를 선택하세요. 20시 자동 분석의 보고서가 준비되면 여기에서 확인할 수 있습니다.</Alert>)}
      {tab === value && value === 'performance' && <Stack gap={2.5}>
        {marketOnly && <Alert severity="info">선택한 보고서는 시장 요약 전용입니다. 과거 선정 종목은 전체 선정 이력에서 확인할 수 있습니다.</Alert>}
        {id && library?.enabled && !current && <LinearProgress aria-label="선택한 보고서 확인 중" />}
        {current?.error && <Alert severity="error" action={<Button onClick={() => setLoaded(null)}>다시 조회</Button>}>선택한 보고서를 확인하지 못했습니다. {current.error}</Alert>}
        <SectionCard title="선정 종목 시나리오 추적">
          <Stack gap={2}>
            <ToggleButtonGroup value={marketOnly ? 'all' : tracking} exclusive onChange={(_, value) => { if (value) { const next = new URLSearchParams(params); next.set('tracking', value); setParams(next); setSelection(null); } }} aria-label="시나리오 추적 범위">
              <ToggleButton value="all">전체 선정 이력</ToggleButton><ToggleButton value="report" disabled={marketOnly}>선택 보고서만</ToggleButton>
            </ToggleButtonGroup>
            {tracking === 'all' || marketOnly ? <ScenarioMonitoringOverviewPanel onDetail={row => setSelection({ runId: row.runId, code: row.code, name: row.stock?.name || row.name })} onReport={runId => { const next = new URLSearchParams(params); next.set('runId', runId); next.set('tab', 'report'); setParams(next); setSelection(null); }} />
              : showReportTracking ? <ScenarioMonitoringPanel key={id} runId={id} onDetail={stock => setSelection({ runId: id, code: stock.code, name: stock.name })} /> : !id && <Typography>보고서를 선택하면 선정 당시 목표·손절과 이후 진행 상황을 확인할 수 있습니다.</Typography>}
          </Stack>
        </SectionCard>
        {showReportTracking && <SectionCard title="선택 보고서의 선정 이후 성과"><ReportPerformancePanel key={id} runId={id} /></SectionCard>}
        <SectionCard title="누적 모의계좌 · 전략 검증"><PortfolioWorkspace /></SectionCard>
      </Stack>}
      {tab === value && value === 'operations' && <SectionCard title="자동 분석 · 알림 운영 확인"><OperationsWorkspace reportId={id && ready ? id : null} /></SectionCard>}
    </Box>)}
    {!independentTab && library?.enabled && <Accordion disableGutters elevation={0} sx={{ bgcolor: 'transparent', border: '1px solid', borderColor: 'divider', borderRadius: '12px !important', '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}><Typography variant="body2">보고서 이력·상세 정보</Typography></AccordionSummary>
      <AccordionDetails><Stack gap={1.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ '& button': { whiteSpace: 'nowrap', flexShrink: 0 } }}>
        <Button disabled={page === 0 || loading} onClick={() => setPage(n => n - 1)}>최근 이력</Button><Typography variant="caption">{page + 1}페이지</Typography>
        <Button disabled={!library.hasMore || loading} onClick={() => setPage(n => n + 1)}>이전 이력</Button>
      </Stack>
      {id && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>선택한 실행 {id}{date ? ` · 기준일 ${date}` : ''} · {requested ? '지정한 보고서를 유지합니다.' : '최신 확정 보고서를 자동으로 표시합니다.'}</Typography>}
      </Stack></AccordionDetails>
    </Accordion>}
    {selection && <SavedUnifiedDetail key={`${selection.runId}:${selection.code}`} selection={selection} latest={tab === 'performance'} onClose={() => setSelection(null)} />}
  </Stack>;
}
