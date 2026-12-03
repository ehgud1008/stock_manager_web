import { useEffect, useState } from 'react';
import { Button } from '@mui/material';
import { readResearch, researchPath, segment } from '../../api/researchApi';
import { RequestState } from './ResearchParts';

async function wasIncluded(revisionId, code, signal) {
  const size = 100;
  let low = 0, high = 0, page = 0;
  do {
    const url = researchPath('universes/revisions/' + segment(revisionId) + '/members', { page, size });
    const result = await readResearch(url, signal);
    if (result.revision?.id !== revisionId || result.page !== page) throw new Error('전 거래일 개정을 확인할 수 없습니다.');
    if (!page) high = Math.ceil(result.total / size) - 1;
    const members = result.items;
    if (!members.length) return false;
    if (code < members[0].stockCode) high = page - 1;
    else if (code > members.at(-1).stockCode) low = page + 1;
    else return members.some(member => member.stockCode === code);
    page = Math.floor((low + high) / 2);
  } while (low <= high);
  return false;
}

export function MembershipChange({ row, summary }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({});
  const prior = summary?.priorDayId;
  useEffect(() => {
    if (!open || !prior) return;
    const controller = new AbortController();
    wasIncluded(prior, row.stockCode, controller.signal).then(included => {
      if (!controller.signal.aborted) setState({ included });
    }).catch(error => { if (!controller.signal.aborted) setState({ error }); });
    return () => controller.abort();
  }, [open, prior, row.stockCode]);
  if (summary?.run?.status !== 'PUBLISHED' || !prior) return '비교 기준 미확정';
  if (!open) return <Button size="small" onClick={() => setOpen(true)}>전 거래일과 비교</Button>;
  if (state.included === undefined) return <RequestState query={state.error ? state : { loading: true }} />;
  if (row.status === 'INCLUDED') return state.included ? '편입 유지' : '신규 편입';
  return state.included ? '편출' : '제외 유지';
}
