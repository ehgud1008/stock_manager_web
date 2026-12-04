import httpClient from './httpClient';

const base = '/v1/unified-analysis/research/';
const reportReadTimeout = 120000;
export const segment = value => encodeURIComponent(value);
export function researchPath(path, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value != null && value !== ''));
  return base + path + (query.size ? '?' + query : '');
}

export async function readResearch(url, signal) {
  const options = url.startsWith(base + 'reports/') ? { signal, timeout: reportReadTimeout } : { signal };
  const { data } = await httpClient.get(url, options);
  if (!data?.success) throw new Error(data?.message || '연구 응답을 확인할 수 없습니다.');
  return data.data;
}

export async function retryTask(id) {
  const { data } = await httpClient.post(researchPath('datasets/tasks/' + segment(id) + '/retry'));
  if (!data?.success) throw new Error(data?.message || '재시도 요청에 실패했습니다.');
}

export async function downloadEdition(id) {
  const response = await httpClient.get(researchPath('reports/' + segment(id) + '/markdown'), { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = '투자연구-' + id + '.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
