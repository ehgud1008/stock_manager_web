import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { readResearch } from '../../api/researchApi';
import { researchFixture } from '../../features/research/__fixtures__/researchViews';
import ResearchWorkspacePage from './ResearchWorkspacePage';

vi.mock('../../api/researchApi', async original => ({...await original(), readResearch:vi.fn()}));
beforeEach(() => {
  vi.clearAllMocks();
  readResearch.mockImplementation(async url => researchFixture(url));
});
function Location() {
  return <output aria-label="현재 경로">{useLocation().search}</output>;
}
it.each([
  ['', '2026-12-05T01:00:00.000Z'],
  ['&at=2026-12-04T14%3A59%3A59.999Z', '2026-12-04T14:59:59.999Z'],
])('연구 결과는 조회 시각을 사용하고 명시된 과거 시각은 유지한다 (%s)', async (atQuery, expected) => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-05T01:00:00Z'));
  try {
    render(<MemoryRouter initialEntries={['/unified-analysis/research?view=evidence&day=2026-12-04' + atQuery]}>
      <ResearchWorkspacePage/>
    </MemoryRouter>);
    await waitFor(() => {
      const urls = readResearch.mock.calls.map(([url]) => new URL(url, 'https://example.test'));
      const requests = urls.filter(url => url.pathname.endsWith('/by-date/2026-12-04'));
      expect(requests).toHaveLength(3);
      expect(requests.map(url => url.searchParams.get('availableAt'))).toEqual(Array(3).fill(expected));
    });
  } finally {
    now.mockRestore();
  }
});
it('과거 수집 개정을 유지하고 다른 개정의 팩터와 전략을 숨긴다',async () => {
  render(<MemoryRouter initialEntries={['/unified-analysis/research?view=collection&day=2026-11-27&revision=master-2']}>
    <ResearchWorkspacePage/><Location/></MemoryRouter>);
  fireEvent.click(screen.getByRole('tab',{name:'연구 결과'}));
  expect(screen.getByRole('status',{name:'현재 경로'})).toHaveTextContent('revision=master-2');
  expect(await screen.findAllByText(/거래일·종목군 개정과 일치/)).toHaveLength(2);
  expect(readResearch.mock.calls.some(([url])=>/\/(factors|screening)\/runs\/.+\/items/.test(url))).toBe(false);
  fireEvent.click(screen.getByRole('tab',{name:'예측 추적'}));
  expect(screen.getByDisplayValue('2026-11-27')).toBeInTheDocument();
});
it('선택한 발행 개정은 주소에 고정하고 새 거래일에는 발행 여부를 다시 확인한다',async () => {
  render(<MemoryRouter initialEntries={['/daily-reports?tab=research&day=2026-11-27&reportId=edition-1']}>
    <ResearchWorkspacePage mode="reports"/><Location/></MemoryRouter>);
  expect(await screen.findByText('최초 판단')).toBeVisible();
  fireEvent.mouseDown(screen.getByRole('combobox',{name:'발행 개정'}));
  fireEvent.click(await screen.findByRole('option',{name:/개정 2/}));
  expect(await screen.findByText('정정 판단')).toBeVisible();
  expect(screen.getByRole('status',{name:'현재 경로'})).toHaveTextContent('reportId=edition-2');
  fireEvent.change(screen.getByLabelText('기준 거래일'),{target:{value:'2026-11-26'}});
  expect(await screen.findByText(/2026-11-26.*미발행/)).toBeVisible();
  expect(screen.getByRole('status',{name:'현재 경로'})).not.toHaveTextContent('reportId=');
});
