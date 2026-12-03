import { useEffect, useState } from 'react';
import { readResearch } from '../../api/researchApi';

export function useResearch(url, refresh = 0) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    readResearch(url, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ url, refresh, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ url, refresh, error });
    });
    return () => controller.abort();
  }, [url, refresh]);
  if (!url) return {};
  return result?.url === url && result.refresh === refresh ? result : { loading: true };
}

export function koreaToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function dateCutoff(day) {
  const end = Date.parse(day + 'T23:59:59.999+09:00');
  return new Date(Math.min(end, Date.now())).toISOString();
}
