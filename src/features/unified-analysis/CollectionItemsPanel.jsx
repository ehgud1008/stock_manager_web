import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import SectionCard from '../../components/common/SectionCard';
import { getCollectionState, getCollectionItems, getCollectionItem } from '../../api/unifiedAnalysisApi';

const scanStates = { COMPLETED: '완료', DATA_UNAVAILABLE: '자료 부족', SKIPPED: '제외', FAILED: '실패', PENDING: '대기', RETRY_WAIT: '재시도 대기', RUNNING: '수집 중' };
const dataStates = { AVAILABLE: '가격 확인', DAILY_DATE_MISMATCH: '거래일 불일치', NO_SNAPSHOT: '저장 자료 없음' };
const quantity = (value, unit) => value == null ? '미확인' : Number(value).toLocaleString('ko-KR') + unit;

function CollectionItemDialog({ runId, version, stock, onClose }) {
  const [detail, setDetail] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    getCollectionItem(runId, version, stock.code, controller.signal)
      .then(data => { if (!controller.signal.aborted) setDetail({ item: data.item }); })
      .catch(error => { if (!controller.signal.aborted) setDetail({ error: error.message }); });
    return () => controller.abort();
  }, [runId, version, stock.code]);
  const item = detail.item;
  return <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="raw-stock-title">
    <DialogTitle id="raw-stock-title">{stock.name} ({stock.code}) · 수집 원자료</DialogTitle>
    <DialogContent>
      {detail.error ? <Alert severity="error">{detail.error}</Alert> : !item ? <LinearProgress aria-label="원자료 상세 조회 중" /> :
        <Stack gap={1}>
          <Typography>기준일 {item.date} · {item.market} · {dataStates[item.dataStatus] || item.dataStatus}</Typography>
          <Typography>시가 {quantity(item.lastBar?.open, '원')} · 고가 {quantity(item.lastBar?.high, '원')} · 저가 {quantity(item.lastBar?.low, '원')}</Typography>
          <Typography>종가 {quantity(item.lastBar?.close, '원')} · 거래량 {quantity(item.lastBar?.volume, '주')}</Typography>
          <Typography>거래대금 {quantity(item.tradingAmountMillionWon, '백만원')}</Typography>
          {item.dailyCandles && <Typography>저장된 일봉 {quantity(item.dailyCandles.length, '개')}</Typography>}
          {item.issue && <Typography variant="body2">처리 사유 {item.issue}</Typography>}
        </Stack>}
    </DialogContent>
    <DialogActions><Button onClick={onClose}>닫기</Button></DialogActions>
  </Dialog>;
}

export default function CollectionItemsPanel({ runId, onContext }) {
  const [page, setPage] = useState(0);
  const pinnedVersion = useRef(null);
  const versionChanges = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({});
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setResult({});
      setSelected(null);
      try {
        if (!pinnedVersion.current) {
          const state = await getCollectionState(runId, controller.signal);
          if (controller.signal.aborted) return;
          pinnedVersion.current = state.collectionVersion || state.version;
          onContext?.({runId, revision: state.universeRevisionId});
        }
        const version = pinnedVersion.current;
        const data = await getCollectionItems(runId, version, page, controller.signal);
        if (controller.signal.aborted) return;
        if (!version || data.version !== version) throw new Error('원자료 개정이 일치하지 않습니다. 다시 조회하세요.');
        if ((data.page + 1) * data.pageSize >= data.total) {
          const latest = await getCollectionState(runId, controller.signal);
          if (controller.signal.aborted) return;
          onContext?.({runId, revision: latest.universeRevisionId});
          const current = latest.collectionVersion || latest.version;
          if (current !== version) {
            if (!current) throw new Error('수집 개정을 확인할 수 없습니다.');
            if (++versionChanges.current > 3) throw new Error('수집 개정이 계속 바뀌고 있습니다. 잠시 후 다시 조회하세요.');
            pinnedVersion.current = current;
            setSelected(null); setResult({}); setPage(0); setAttempt(n => n + 1); return;
          }
        }
        versionChanges.current = 0;
        setResult({ data });
      } catch (error) {
        if (!controller.signal.aborted) {
          if (!pinnedVersion.current) onContext?.({runId, revision: null});
          setResult({ error: error.message });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [runId, page, attempt, onContext]);
  const data = result.data;
  return <SectionCard title="종목별 수집 원자료" caption="종목 코드순으로 수집 상태와 기준일 가격을 확인하세요.">
    {!data && !result.error && <LinearProgress aria-label="수집 원자료 조회 중" />}
    {result.error && <Alert severity="error" action={<Button onClick={() => { pinnedVersion.current = null; versionChanges.current = 0; setPage(0); setAttempt(n => n + 1); }}>다시 조회</Button>}>{result.error}</Alert>}
    {data && <Stack gap={1}>
      {data.items.length > 0 ? <TableContainer tabIndex={0} aria-label="수집 원자료 표 가로 스크롤"><Table size="small" aria-label="수집 원자료 목록">
        <TableHead><TableRow>{['종목', '수집 상태', '기준 종가', '원자료'].map(title => <TableCell key={title}>{title}</TableCell>)}</TableRow></TableHead>
        <TableBody>{data.items.map(stock => <TableRow key={stock.code}>
          <TableCell><Typography variant="body2">{stock.name}</Typography><Typography variant="caption">{stock.code} · {stock.market}</Typography></TableCell>
          <TableCell>{scanStates[stock.scanStatus] || stock.scanStatus}<Typography display="block" variant="caption">{dataStates[stock.dataStatus] || stock.dataStatus}</Typography></TableCell>
          <TableCell>{quantity(stock.lastBar?.close, '원')}</TableCell>
          <TableCell><Button size="small" aria-label={stock.name + ' 수집 원자료'} onClick={() => setSelected(stock)}>보기</Button></TableCell>
        </TableRow>)}</TableBody>
      </Table></TableContainer> : <Typography>이 실행에 등록된 수집 대상이 없습니다.</Typography>}
      <Box display="flex" justifyContent="flex-end" gap={1} alignItems="center">
        <Button disabled={page === 0} onClick={() => setPage(n => n - 1)}>이전</Button>
        <Typography variant="caption">{data.total ? data.page * data.pageSize + 1 : 0}–{data.page * data.pageSize + data.items.length} / {quantity(data.total, '종목')}</Typography>
        <Button disabled={(page + 1) * data.pageSize >= data.total} onClick={() => setPage(n => n + 1)}>다음</Button>
      </Box>
      {selected && <CollectionItemDialog runId={runId} version={data.version} stock={selected} onClose={() => setSelected(null)} />}
    </Stack>}
  </SectionCard>;
}

