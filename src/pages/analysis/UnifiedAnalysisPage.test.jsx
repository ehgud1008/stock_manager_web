import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UnifiedAnalysisPage from './UnifiedAnalysisPage';
import * as api from '../../api/unifiedAnalysisApi';
import { unifiedAnalysisFixture } from '../../test/unifiedAnalysisFixtures';
import { completedAnalysisMock } from '../../mocks/analysisMockData';
import StockChartPanel from '../../features/stock-chart/components/StockChartPanel';
import * as decisions from '../../api/tradeDecisionApi';

vi.mock('../../api/unifiedAnalysisApi');
vi.mock('../../api/tradeDecisionApi', async original => ({ ...await original(), previewDecisionPlan: vi.fn().mockResolvedValue(null), previewSourcePlan: vi.fn().mockResolvedValue(null), getDecisionCapabilities: vi.fn(), findImportedSnapshot: vi.fn(), startSnapshot: vi.fn(), startDecision: vi.fn() }));
vi.mock('../../features/stock-chart/components/StockChartPanel', () => ({ default: vi.fn(() => <div>가격 차트 영역</div>) }));
const run = { runId: 'unified-1', market: 'ALL', baseDate: '2026-09-18', status: 'COMPLETED', total: 2, completed: 2, failed: 0, skipped: 0 };
const item = { stockCode: '005930', stockName: '삼성전자', market: 'KOSPI', status: 'COMPLETED', priceDate: '2026-09-18', stage: 6,
  previousStage: 5, barsSinceTransition: 2, totalScore: 72.5, buySignal: 'BREAKOUT', sellSignal: null, entryStatus: 'IN_RANGE', quality: 'PARTIAL', currentPrice: 71000, rewardRisk: 1.5 };
const page = { run, totalElements: 1, page: 0, size: 20, content: [item] };
const setup = () => render(<MemoryRouter><UnifiedAnalysisPage /></MemoryRouter>);

describe('시장 전체 종합분석', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listUnifiedRuns.mockResolvedValue([run]); api.getUnifiedItems.mockResolvedValue(page);
    api.getUnifiedDetail.mockResolvedValue(unifiedAnalysisFixture());
    decisions.getDecisionCapabilities.mockResolvedValue({ enabled: true, aiConfigured: true });
    decisions.findImportedSnapshot.mockResolvedValue(null);
  });
  it('마감 수집 실행의 목록과 상세는 같은 버전의 원자료로 조회한다', async () => {
    const rawRun = { ...run, engineVersion: 'eod-collection-v1/test' };
    const stock = { code: '005930', name: '삼성전자', market: 'KOSPI', date: run.baseDate, scanStatus: 'COMPLETED', dataStatus: 'AVAILABLE', lastBar: { close: 70000 } };
    api.listUnifiedRuns.mockResolvedValue([rawRun]);
    api.getCollectionState.mockResolvedValue({ collectionVersion: 'raw-v1', universeRevisionId: 'revision-7' });
    api.getCollectionItems.mockResolvedValue({ version: 'raw-v1', total: 1, page: 0, pageSize: 50, items: [stock] });
    api.getCollectionItem.mockResolvedValue({ item: { ...stock, dailyCandles: [{ close: 70000 }] } });
    setup();
    const details = await screen.findByRole('button', { name: '삼성전자 수집 원자료' });
    for (const name of ['수집 현황','연구 결과','예측 추적']) {
      const link = new URL(screen.getByRole('link',{name}).href);
      expect(link.searchParams.get('day')).toBe(run.baseDate);
      expect(link.searchParams.get('revision')).toBe('revision-7');
    }
    fireEvent.click(details);
    expect(await screen.findByText('저장된 일봉 1개')).toBeVisible();
    expect(api.getCollectionItem).toHaveBeenCalledWith(run.runId, 'raw-v1', stock.code, expect.any(AbortSignal));
    expect(api.getUnifiedItems).not.toHaveBeenCalled();
    expect(api.getUnifiedDetail).not.toHaveBeenCalled();
    expect(screen.queryByRole('columnheader', { name: '적합도' })).not.toBeInTheDocument();
  });
  it('저장 결과를 먼저 보여주고 실행 도구와 추가 열은 선택할 때만 펼친다', async () => {
    setup(); await screen.findByText('삼성전자');
    expect(screen.queryByRole('button', { name: '전체 종합분석 실행' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: '거래량 (주)' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '전체 항목 보기' }));
    expect(screen.getByRole('columnheader', { name: '거래량 (주)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '핵심 항목만' }));
    expect(screen.queryByRole('columnheader', { name: '거래량 (주)' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '분석 실행·관리' }));
    expect(screen.getByRole('button', { name: '전체 종합분석 실행' })).toBeVisible();
    expect(api.startUnifiedRun).not.toHaveBeenCalled();
  });
  it('시가 조건 제외 사유를 상세 상단에 표시하고 가격 시나리오를 제공하지 않는다', async () => {
    const detail = unifiedAnalysisFixture();
    detail.result.analysis.strategy = { strategyCode: 'OPEN_PRICE_EXCLUDED', strategyName: '시가 기준 매매 제외', action: 'AVOID', reasons: ['시가 기준 제외'] };
    detail.result.analysis.scenario = null;
    api.getUnifiedDetail.mockResolvedValue(detail);
    setup();
    await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    expect(await screen.findByText(/시장 통계와 매도·익절 신호는 유지합니다/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '차트', exact: true }));
    expect(StockChartPanel).toHaveBeenCalledWith(expect.objectContaining({ analysis: undefined }), undefined);
  });
  it('저장 결과를 조회하고 상세에서도 재분석하지 않는다', async () => {
    setup(); expect(await screen.findByText('삼성전자')).toBeInTheDocument();
    expect(screen.getByText('S6 · 상승 전환')).toBeInTheDocument();
    expect(api.startUnifiedRun).not.toHaveBeenCalled(); expect(api.analyzeUnifiedStock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    expect(await screen.findByRole('heading', { name: '추세 구조' })).toBeInTheDocument();
    expect(screen.getByText(/저장된 분석은 다시 실행하지 않습니다/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '스테이징' })).toHaveAttribute('aria-selected', 'true');
    expect(StockChartPanel).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: '종목 평가와 가격 구간' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '종목분석' }));
    expect(screen.getByRole('tabpanel', { name: '종목분석' })).toBeVisible();
    expect(screen.getByRole('heading', { name: '종목 평가와 가격 구간' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '매매 신호와 진입 판단' })).toBeInTheDocument();
    expect(screen.getByText(/매매판단이 저장되어 있지 않습니다/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /팩터별 점수와 근거/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '추세 구조' })).not.toBeInTheDocument();
    expect(StockChartPanel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: '차트', exact: true }));
    expect(screen.getByRole('tabpanel', { name: '차트' })).toBeVisible();
    expect(StockChartPanel).toHaveBeenCalledWith(expect.objectContaining({
      stockCode: '005930', realData: true, refreshKey: '2026-09-19T04:00:00',
      analysis: unifiedAnalysisFixture().result.analysis.scenario,
    }), undefined);
    expect(screen.getByText(/분석 가격일 2026-09-18 기준/)).toBeInTheDocument();
    expect(api.getUnifiedDetail).toHaveBeenCalledWith('unified-1', '005930', expect.any(AbortSignal));
    expect(api.getUnifiedDetail).toHaveBeenCalledTimes(1);
    expect(api.analyzeUnifiedStock).not.toHaveBeenCalled();
    expect(api.startUnifiedRun).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: '종목 평가와 가격 구간' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '스테이징' }));
    expect(screen.getByRole('table', { name: '종합분석 EMA' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '가격 차트' })).not.toBeInTheDocument();
  });
  it('상세 조회 오류 후 선택한 탭에서 재조회할 수 있다', async () => {
    api.getUnifiedDetail.mockRejectedValueOnce(new Error('상세 조회 실패')).mockResolvedValueOnce(unifiedAnalysisFixture());
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    await screen.findByText('상세 조회 실패');
    fireEvent.click(screen.getByRole('tab', { name: '종목분석' }));
    fireEvent.click(screen.getByRole('button', { name: '다시 조회' }));
    expect(await screen.findByRole('heading', { name: '종목 평가와 가격 구간' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '종목분석' })).toHaveAttribute('aria-selected', 'true');
    expect(StockChartPanel).not.toHaveBeenCalled();
  });
  it('AI 탭을 팝업 안에서 열고 탭 이동 후 입력을 유지하며 자동 AI 호출하지 않는다', async () => {
    setup();await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    await screen.findByRole('heading', { name: '추세 구조' });
    expect(decisions.getDecisionCapabilities).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'AI 판단 · 뉴스' }));
    expect(await screen.findByRole('button', { name: '뉴스·업황 분석' })).toBeEnabled();
    expect(screen.getByRole('tabpanel', { name: 'AI 판단 · 뉴스' })).toBeVisible();
    fireEvent.change(screen.getByLabelText('관련 업종 검색어 (선택)'), { target: { value: '반도체' } });
    fireEvent.click(screen.getByRole('tab', { name: '스테이징' }));
    fireEvent.click(screen.getByRole('tab', { name: 'AI 판단 · 뉴스' }));
    expect(screen.getByLabelText('관련 업종 검색어 (선택)')).toHaveValue('반도체');
    expect(decisions.findImportedSnapshot).toHaveBeenCalledTimes(1);
    expect(decisions.startSnapshot).not.toHaveBeenCalled();expect(decisions.startDecision).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: '이 저장 결과로 AI 검토' })).not.toBeInTheDocument();
  });
  it('팝업을 다시 열면 기본 스테이징 탭으로 돌아온다', async () => {
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    await screen.findByRole('heading', { name: '추세 구조' });
    fireEvent.click(screen.getByRole('tab', { name: '차트', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    StockChartPanel.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    await screen.findByRole('heading', { name: '추세 구조' });
    expect(screen.getByRole('tab', { name: '스테이징' })).toHaveAttribute('aria-selected', 'true');
    expect(StockChartPanel).not.toHaveBeenCalled();
  });
  it('스테이지와 점수·전환 조건을 함께 서버에 전달한다', async () => {
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세 검색 조건' }));
    fireEvent.mouseDown(screen.getByLabelText('스테이지'));
    fireEvent.click(await screen.findByRole('option', { name: 'S6 · 상승 전환' }));
    fireEvent.change(screen.getByLabelText('최소 점수'), { target: { value: '70' } });
    fireEvent.change(screen.getByLabelText('전환 후 최대 봉 수'), { target: { value: '3' } });
    fireEvent.mouseDown(screen.getByLabelText('진입 상태'));
    fireEvent.click(await screen.findByRole('option', { name: '진입 구간 내', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: '검색', exact: true }));
    await waitFor(() => expect(api.getUnifiedItems).toHaveBeenLastCalledWith('unified-1', expect.objectContaining({ stage: '6', minScore: '70', maxBarsSinceTransition: '3', entryStatus: 'IN_RANGE', page: 0 }), expect.any(AbortSignal)));
    fireEvent.click(screen.getByRole('button', { name: '초기화', exact: true }));
    await waitFor(() => expect(api.getUnifiedItems).toHaveBeenLastCalledWith('unified-1', expect.not.objectContaining({ entryStatus: 'IN_RANGE' }), expect.any(AbortSignal)));
    fireEvent.mouseDown(screen.getByLabelText('진입 상태'));
    expect(await screen.findByRole('option', { name: '전체', exact: true })).toHaveAttribute('aria-selected', 'true');
  });
  it('시장·최소 거래량·최소 거래대금은 기존 정렬을 유지한 검색조건으로 보내며 초기화한다', async () => {
    api.getUnifiedItems.mockResolvedValue({ ...page, content: [{ ...item, volume: 123456, tradingAmountMillionWon: 10025 }] });
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세 검색 조건' }));
    fireEvent.click(screen.getByRole('button', { name: '전체 항목 보기' }));
    expect(screen.getByText('123,456')).toBeInTheDocument();
    expect(screen.getByText('100.25')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByLabelText('결과 시장'));
    fireEvent.click(await screen.findByRole('option', { name: '코스닥', exact: true }));
    fireEvent.change(screen.getByLabelText('최소 거래량 (주)'), { target: { value: '100000' } });
    fireEvent.change(screen.getByLabelText('최소 거래대금 (억원)'), { target: { value: '100.25' } });
    fireEvent.click(screen.getByRole('button', { name: '검색', exact: true }));
    await waitFor(() => expect(api.getUnifiedItems).toHaveBeenLastCalledWith('unified-1', expect.objectContaining({
      market: 'KOSDAQ', minVolume: '100000', minTradingAmountEok: '100.25', sort: 'totalScore', ascending: false, page: 0,
    }), expect.any(AbortSignal)));
    expect(api.startUnifiedRun).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '초기화', exact: true }));
    await waitFor(() => {
      const params = api.getUnifiedItems.mock.calls.at(-1)[1];
      expect(params).not.toHaveProperty('market');
      expect(params).not.toHaveProperty('minVolume');
      expect(params).not.toHaveProperty('minTradingAmountEok');
    });
    expect(screen.getByLabelText('최소 거래량 (주)')).toHaveValue(null);
    expect(screen.getByLabelText('최소 거래대금 (억원)')).toHaveValue(null);
  });
  it('새 값이 없는 과거 결과를 0으로 표시하지 않는다', async () => {
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '전체 항목 보기' }));
    expect(screen.getAllByText('미저장·미확인')).toHaveLength(2);
    expect(screen.getByText(/최소값 조건에서 제외됩니다/)).toBeInTheDocument();
  });
  it('새 실행을 확인하고 중복 방지 키를 전송한다', async () => {
    api.startUnifiedRun.mockResolvedValue(run); setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '분석 실행·관리' }));
    fireEvent.click(screen.getByRole('button', { name: '전체 종합분석 실행' }));
    expect(api.startUnifiedRun).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '확인', exact: true }));
    await waitFor(() => expect(api.startUnifiedRun).toHaveBeenCalledWith({ market: 'ALL' }, expect.any(String)));
  });
  it('종합분석 실행에서 전일까지 완료 일봉을 선택할 수 있다', async () => {
    api.startUnifiedRun.mockResolvedValue(run);
    setup();
    await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '분석 실행·관리' }));
    fireEvent.mouseDown(screen.getByLabelText('분석 가격 기준'));
    fireEvent.click(await screen.findByRole('option', { name: '전일까지 완료 일봉' }));
    fireEvent.click(screen.getByRole('button', { name: '전체 종합분석 실행' }));
    fireEvent.click(screen.getByRole('button', { name: '확인', exact: true }));
    await waitFor(() => expect(api.startUnifiedRun).toHaveBeenCalledWith(
      { market: 'ALL', priceMode: 'PREVIOUS_CLOSE' }, expect.any(String)));
  });
  it('예비 신호와 시나리오 유형을 검색하고 진입점수로 정렬한다', async () => {
    api.getUnifiedItems.mockResolvedValue({ ...page, content: [{
      ...item, buyState: 'PRELIMINARY', setupType: 'PULLBACK', riseScore: 75, entryScore: 82, riskScore: 60,
      targetOne: 75000, targetTwo: 80000,
    }] });
    setup();
    await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '전체 항목 보기' }));
    expect(screen.getByText('75 / 82 / 60')).toBeInTheDocument();
    expect(screen.getByText('75,000 / 80,000')).toBeInTheDocument();
    expect(screen.getByText('돌파 · 예비')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '상세 검색 조건' }));
    fireEvent.mouseDown(screen.getByLabelText('시나리오 유형'));
    fireEvent.click(await screen.findByRole('option', { name: '눌림목', exact: true }));
    fireEvent.mouseDown(screen.getByLabelText('매매 신호'));
    fireEvent.click(await screen.findByRole('option', { name: '매수 예비' }));
    fireEvent.mouseDown(screen.getByLabelText('정렬 기준'));
    fireEvent.click(await screen.findByRole('option', { name: '진입점수' }));
    fireEvent.click(screen.getByRole('button', { name: '검색', exact: true }));
    await waitFor(() => expect(api.getUnifiedItems).toHaveBeenLastCalledWith('unified-1',
      expect.objectContaining({ setup: 'PULLBACK', signal: 'BUY_PRELIMINARY', sort: 'entryScore' }), expect.any(AbortSignal)));
  });
  it('통합 전 이력의 상세와 차트를 다시 분석하지 않고 조회한다', async () => {
    const oldRun = { ...run, runId: 'old-scan', status: 'COMPLETED_WITH_ERRORS' };
    api.listUnifiedRuns.mockImplementation(async (_, archived) => [archived ? oldRun : run]);
    api.getUnifiedItems.mockImplementation(async (_, params) => ({ ...page, run: params.archived ? oldRun : run }));
    api.getUnifiedArchiveDetail.mockResolvedValue(completedAnalysisMock);
    setup();
    await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '통합 전 이력 보기' }));
    await waitFor(() => expect(api.getUnifiedItems).toHaveBeenLastCalledWith('old-scan',
      expect.objectContaining({ archived: true }), expect.any(AbortSignal)));
    expect(screen.queryByRole('button', { name: '분석 실행·관리' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '상세', exact: true }));
    await waitFor(() => expect(api.getUnifiedArchiveDetail).toHaveBeenCalledWith('old-scan', '005930', expect.any(AbortSignal)));
    expect(screen.getByRole('link', { name: '개별 분석 화면 (새 탭)' })).toHaveAttribute('href', '/analysis/005930');
    expect(StockChartPanel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: '차트' }));
    await waitFor(() => expect(StockChartPanel).toHaveBeenCalledWith(expect.objectContaining({ stockCode: '005930', analysis: completedAnalysisMock }), undefined));
    expect(api.startUnifiedRun).not.toHaveBeenCalled();
    expect(api.getUnifiedDetail).not.toHaveBeenCalled();
  });
  it('응답 유실 재시도에서 같은 요청 키를 사용한다', async () => {
    api.startUnifiedRun.mockRejectedValueOnce(new Error('응답 유실')).mockResolvedValueOnce(run);
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '분석 실행·관리' }));
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByRole('button', { name: '전체 종합분석 실행' }));
      fireEvent.click(screen.getByRole('button', { name: '확인', exact: true }));
      await waitFor(() => expect(api.startUnifiedRun).toHaveBeenCalledTimes(i + 1));
      if (!i) await screen.findByText('응답 유실');
    }
    expect(api.startUnifiedRun.mock.calls[0][1]).toEqual(api.startUnifiedRun.mock.calls[1][1]);
  });
  it('실패·미처리 종목만 재개한다', async () => {
    const partial = { ...run, status: 'COMPLETED_WITH_ERRORS', failed: 1, completed: 1 };
    api.getUnifiedItems.mockResolvedValue({ ...page, run: partial }); api.resumeUnifiedRun.mockResolvedValue(run);
    await act(async () => { setup(); });
    fireEvent.click(screen.getByRole('button', { name: '분석 실행·관리' }));
    fireEvent.click(await screen.findByRole('button', { name: '실패·미처리 재개' }));
    expect(screen.getByText(/완료 결과와 대상 목록·기준일은 유지/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '확인', exact: true }));
    await waitFor(() => expect(api.resumeUnifiedRun).toHaveBeenCalledWith('unified-1'));
  });
  it('실행 전 빈 상태와 조회 오류를 구분한다', async () => {
    api.listUnifiedRuns.mockRejectedValue(new Error('저장소 연결 실패'));
    setup(); expect(await screen.findByText('저장소 연결 실패')).toBeInTheDocument();
    expect(screen.getByText(/결과를 조회하지 못했습니다/)).toBeInTheDocument();
  });
  it.each(['WAITING_DATA', 'RETRY_WAIT', 'INTERRUPTED'])('EOD %s 상태에서도 조회를 갱신하며 거래일을 유지한다', async status => {
    const eod = { priceBasis: 'KIWOOM_KRX_DAILY_ADJUSTED', priceCutoffEpoch: Date.parse('2026-09-18T11:00:00Z'),
      eligibleEpoch: Date.parse('2026-09-18T11:10:00Z'), deadlineEpoch: Date.parse('2026-09-19T03:10:00Z'),
      pending: 1, retrying: 1, dataUnavailable: 0, recoveryCount: 1 };
    const waiting = { ...run, status, completed: 0, eod };
    api.listUnifiedRuns.mockResolvedValue([waiting]);
    api.getUnifiedItems.mockResolvedValueOnce({ ...page, run: waiting })
      .mockResolvedValue({ ...page, run: { ...run, eod } });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let view;
    try {
      await act(async () => { view = setup(); });
      fireEvent.click(screen.getByRole('button', { name: '분석 실행·관리' }));
      expect(screen.getByRole('button', { name: '전체 종합분석 실행' })).toBeDisabled();
      expect(screen.getByText(/미처리 1 · 확인·재시도 대기 1/)).toBeInTheDocument();
      expect(screen.getByText(/완료 종목을 보존하며 이어서/)).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
      expect(api.getUnifiedItems).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/선택한 결과는 2026-09-18 거래일/)).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
      expect(api.getUnifiedItems).toHaveBeenCalledTimes(2);
    } finally { view?.unmount(); vi.useRealTimers(); }
  });
  it('저장된 당일 분석의 실제 수집 시점과 확인 한계를 보여준다', async () => {
    api.getUnifiedDetail.mockResolvedValue({ ...unifiedAnalysisFixture(), eod: { tradeDate: '2026-09-18',
      priceCutoffAt: '2026-09-18T11:00:00Z', collectedAt: '2026-09-18T15:01:00Z' } });
    setup(); await screen.findByText('삼성전자');
    fireEvent.click(screen.getByRole('button', { name: '상세', exact: true }));
    expect(await screen.findByText(/제공사 확정 플래그가 없어 이후 정정될 수 있습니다/)).toHaveTextContent('실제 수집');
    expect(api.analyzeUnifiedStock).not.toHaveBeenCalled();
  });
  it('선택 실행이 바뀌면 이전 요청을 취소하고 늦은 결과를 무시한다', async () => {
    const other = { ...run, runId: 'unified-2', baseDate: '2026-09-17' };
    let finish;
    api.listUnifiedRuns.mockResolvedValue([run, other]);
    api.getUnifiedItems.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ ...page, run: other, content: [{ ...item, stockCode: '000660', stockName: 'SK하이닉스' }] });
    setup(); await waitFor(() => expect(api.getUnifiedItems).toHaveBeenCalledTimes(1));
    const signal = api.getUnifiedItems.mock.calls[0][2];
    fireEvent.mouseDown(screen.getByLabelText('분석 실행 이력'));
    fireEvent.click(await screen.findByRole('option', { name: /2026-09-17/ }));
    expect(await screen.findByText('SK하이닉스')).toBeInTheDocument(); expect(signal.aborted).toBe(true);
    await act(async () => finish(page));
    expect(screen.queryByText('삼성전자')).not.toBeInTheDocument();
  });

  it('기존 실행 링크에서 동일 보고서의 새 메뉴로 연결한다', async () => {
    const id = '12345678-1234-1234-1234-123456789abc';
    const savedRun = { ...run, runId: id, eod: { tradeDate: run.baseDate } };
    api.listUnifiedRuns.mockResolvedValue([savedRun]); api.getUnifiedItems.mockResolvedValue({ ...page, run: savedRun });
    render(<MemoryRouter initialEntries={['/unified-analysis?runId=' + id]}><UnifiedAnalysisPage /></MemoryRouter>);
    await screen.findByText('삼성전자');
    expect(screen.getByRole('link', { name: '장 마감 리포트 열기' })).toHaveAttribute('href', '/daily-reports?runId=' + id + '&day=' + run.baseDate);
    expect(api.getDailyReport).not.toHaveBeenCalled(); expect(api.requestDailyReport).not.toHaveBeenCalled();
  });
});
