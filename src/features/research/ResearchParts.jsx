import { useState } from 'react';
import { Alert, Box, Button, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { koreaToday } from './useResearch';

import { label } from './researchLabels';
export function Value({ value }) {
  if (value == null || value === '') return '미제공';
  if (typeof value === 'boolean') return value ? '예' : '아니오';
  if (typeof value !== 'object') return typeof value === 'number' ? value.toLocaleString('ko-KR', { maximumFractionDigits: 8 }) : label(value);
  if (Array.isArray(value) && value.every(v => v == null || typeof v !== 'object')) return value.length ? value.map(label).join(' · ') : '없음';
  const entries = Object.entries(value);
  if (!entries.length) return '없음';
  return <Box component="details"><summary>{Array.isArray(value) ? '항목' : '상세'} {entries.length}개</summary>
    <Box component="dl" sx={{ ml: 1, my: 0.5 }}>{entries.map(([key, item]) => <Box key={key}><Typography component="dt" variant="caption" color="text.secondary">{Array.isArray(value) ? Number(key) + 1 : label(key)}</Typography><Box component="dd" sx={{ m: 0, mb: 0.5 }}><Value value={item} /></Box></Box>)}</Box></Box>;
}

export function RequestState({ query }) {
  if (query.loading) return <LinearProgress aria-label="연구 자료 조회 중" />;
  if (query.error?.status === 404 && query.error.code === 'RESEARCH_NOT_PUBLISHED') {
    return <Typography variant="body2" role="status">{query.error.message}</Typography>;
  }
  if (query.error) return <Alert severity="warning">{query.error.status === 404 ? '조회할 수 없습니다. 해당 발행본 또는 연구 API의 제공 상태를 확인하세요.' : query.error.message}</Alert>;
  return null;
}

export function Rows({ columns, rows = [], title, empty = '조회된 항목이 없습니다.' }) {
  const [page, setPage] = useState(0);
  if (!rows.length) return <Typography variant="body2">{empty}</Typography>;
  const current = Math.min(page, Math.ceil(rows.length / 25) - 1);
  return <Box sx={{ minWidth: 0 }}><TableContainer tabIndex={0} sx={{ maxWidth: '100%', overflowX: 'auto' }}>
    <Table size="small" aria-label={title}><TableHead><TableRow>{columns.map(([key, name]) => <TableCell key={key}>{name}</TableCell>)}</TableRow></TableHead><TableBody>
      {rows.slice(current * 25, current * 25 + 25).map((row, i) => <TableRow key={row.id || row.code || row.stockCode || i}>{columns.map(([key,, render]) => <TableCell key={key} sx={{ overflowWrap: 'anywhere' }}>{render ? render(row) : <Value value={row[key]} />}</TableCell>)}</TableRow>)}
    </TableBody></Table></TableContainer>{rows.length > 25 && <Pager page={current} total={rows.length} size={25} onPage={setPage} />}</Box>;
}

export function Pager({ page, total, size, onPage }) {
  return <Stack direction="row" alignItems="center" gap={1}><Button disabled={!page} onClick={() => onPage(page - 1)}>이전</Button><Typography variant="caption">{page + 1} / {Math.max(1, Math.ceil(total / size))}쪽</Typography><Button disabled={(page + 1) * size >= total} onClick={() => onPage(page + 1)}>다음</Button></Stack>;
}
export function DateField({ day, change }) {
  return <TextField type="date" label="기준 거래일" size="small" value={day} onChange={e => { const v=e.target.value; if (v && v <= koreaToday()) change(v); }} inputProps={{max:koreaToday()}} InputLabelProps={{shrink:true}} />;
}
