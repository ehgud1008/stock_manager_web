import httpClient from './httpClient';

const runsPath = '/v1/unified-analysis/runs';
const researchPath = '/v1/unified-analysis/research';
const aiSelectionReadTimeout = 120000;
const unwrap = ({ data }) => {
  if (!data?.success) throw new Error(data?.message || '종합분석 요청을 완료하지 못했습니다.');
  return data.data;
};
export const listUnifiedRuns = (signal, archived = false) =>
  httpClient.get(runsPath, archived ? { signal, params: { archived: true } } : { signal }).then(unwrap);
export const startUnifiedRun = (request, key) => httpClient.post(runsPath, request, { headers: { 'Idempotency-Key': key } }).then(unwrap);
export const resumeUnifiedRun = id => httpClient.post(`${runsPath}/${id}/resume`).then(unwrap);
export const getManualEodTarget = signal => httpClient.get(`${runsPath}/manual-target`, { signal }).then(unwrap);
export const getMarketCollection = (id, signal) => httpClient.get(`${researchPath}/runs/${encodeURIComponent(id)}/collection`, { signal }).then(unwrap);
const collectionRunPath = id => `${researchPath}/runs/${encodeURIComponent(id)}`;
export const getCollectionState = (id, signal) => httpClient.get(`${collectionRunPath(id)}/state`, { signal }).then(unwrap);
export const getCollectionItems = (id, version, page, signal) => httpClient.get(`${collectionRunPath(id)}/items`, { params: { version, page }, signal }).then(unwrap);
export const getCollectionItem = (id, version, code, signal) => httpClient.get(`${collectionRunPath(id)}/items/${encodeURIComponent(code)}`, { params: { version }, signal }).then(unwrap);
export const listAiSelections = (page, signal) => httpClient.get(`${researchPath}/selections`, { params: { page }, signal, timeout: aiSelectionReadTimeout }).then(unwrap);
export const getAiSelection = (id, signal) => httpClient.get(`${researchPath}/selections/${encodeURIComponent(id)}`, { signal, timeout: aiSelectionReadTimeout }).then(unwrap);
export const getAiSelectionPerformance = (id, signal) => httpClient.get(`${researchPath}/selections/${encodeURIComponent(id)}/performance`, { signal, timeout: aiSelectionReadTimeout }).then(unwrap);
export const recoverUnifiedRun = id => httpClient.post(`${runsPath}/${id}/recover`).then(unwrap);
const executionMonitoringPath = id => `${runsPath}/${encodeURIComponent(id)}/execution-monitoring`;
export const getExecutionMonitoring = (id, signal) => httpClient.get(executionMonitoringPath(id), { signal }).then(unwrap);
export const getExecutionMonitoringIssues = (id, stage, page, signal) =>
  httpClient.get(`${executionMonitoringPath(id)}/issues`, { signal, params: { stage, page } }).then(unwrap);
export const getExecutionMonitoringAgents = (id, signal) =>
  httpClient.get(`${executionMonitoringPath(id)}/agents`, { signal }).then(unwrap);
export const getUnifiedItems = (id, params, signal) => httpClient.get(`${runsPath}/${id}/items`, { params, signal }).then(unwrap);
export const getUnifiedDetail = (id, code, signal) => httpClient.get(`${runsPath}/${id}/items/${code}`, { signal }).then(unwrap);
export const getUnifiedArchiveDetail = (id, code, signal) =>
  httpClient.get(`${runsPath}/archive/${id}/items/${code}`, { signal }).then(unwrap);
export const getUnifiedScoreHistory = (id, code, signal) => httpClient.get(`${runsPath}/${id}/items/${code}/score-history`, { signal }).then(unwrap);
export const listDailyReports = (params, signal) => httpClient.get('/v1/unified-analysis/reports', { params, signal }).then(unwrap);
export const getDailyReport = (id, signal) => httpClient.get(`${runsPath}/${id}/report`, { signal }).then(unwrap);
export const requestDailyReport = id => httpClient.post(`${runsPath}/${id}/report`).then(unwrap);
export const getCandidateEvidence = (id, code, signal) => httpClient.get(`${runsPath}/${id}/report/stocks/${code}`, { signal }).then(unwrap);
export const getReportPerformance = (id, signal) => httpClient.get(`${runsPath}/${id}/performance`, { signal }).then(unwrap);
export const getScenarioMonitoring = (id, signal) => httpClient.get(`${runsPath}/${id}/monitoring`, { signal }).then(unwrap);
export const requestReportPerformance = id => httpClient.post(`${runsPath}/${id}/performance`).then(unwrap);

// This page always calls the unified engine; single-stock mock settings do not apply.
export async function analyzeUnifiedStock(stockCode, signal) {
  const { data: payload } = await httpClient.post(`/v1/stocks/${stockCode}/unified-analysis`, {}, { signal, timeout: 120000 });
  if (!payload?.success) throw new Error(payload?.message || '종합분석을 완료하지 못했습니다.');
  const data = payload.data;
  const result = data?.result;
  if (result?.stock?.stockCode !== stockCode || result?.screener?.stockCode !== stockCode
    || result?.analysis?.mode !== 'SWING' || result?.screener?.timeframe?.mode !== 'SWING'
    || !result.priceDate || !result.asOf || !result.analysis.strategy || !result.screener.config
    || !result.analysis.signalReport || !Array.isArray(result.analysis.signalReport.signals)
    || !Array.isArray(result.analysis.factors) || !Array.isArray(result.warnings)
    || !Array.isArray(result.screener.history) || !Array.isArray(data.collectionWarnings)) {
    throw new Error('요청한 종목의 종합분석 결과를 확인할 수 없습니다. 다시 실행해 주세요.');
  }
  return data;
}

export const listScenarioMonitoring = (params, signal) => httpClient.get('/v1/unified-analysis/monitoring', { params, signal }).then(unwrap);

export const setMonitoringVisibility = (runId, code, restore = false) => {
  const path = `/v1/unified-analysis/monitoring/${encodeURIComponent(runId)}/stocks/${encodeURIComponent(code)}`;
  return (restore ? httpClient.post(`${path}/restore`) : httpClient.delete(path)).then(unwrap);
};
