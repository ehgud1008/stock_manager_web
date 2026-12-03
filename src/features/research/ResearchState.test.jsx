import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { readResearch } from '../../api/researchApi';
import { day, researchFixture } from './__fixtures__/researchViews';
import CollectionWorkspace from './CollectionWorkspace';
import { dateCutoff, useResearch } from './useResearch';
import { RequestState } from './ResearchParts';
import MarketCloseSummary from './MarketCloseSummary';

vi.mock('../../api/researchApi', async original => ({...await original(), readResearch:vi.fn()}));
beforeEach(() => vi.clearAllMocks());

it('늦은 거래일 응답이 선택한 거래일의 빈 결과를 덮어쓰지 않는다', async () => {
  let resolve;
  const previous = new Promise(r => {resolve=r;});
  readResearch.mockImplementation(url => url === 'first' ? previous : Promise.resolve([]));
  const {result,rerender} = renderHook(url => useResearch(url),{initialProps:'first'});
  rerender('second');
  await waitFor(() => expect(result.current.data).toEqual([]));
  await act(async () => { resolve(['old']); await previous; });
  expect(result.current.data).toEqual([]);
  expect(readResearch.mock.calls[0][1].aborted).toBe(true);
  expect(dateCutoff(day)).toBe(day + 'T14:59:59.999Z');
});
it('확정 통과 0건과 다른 영역의 정상 수집을 표시한다', async () => {
  readResearch.mockImplementation(async url => {
    if (url.endsWith('/revisions/master-2')) return {...researchFixture(url),decisions:{INCLUDED:0,EXCLUDED:1}};
    return researchFixture(url);
  });
  render(<CollectionWorkspace day={day}/>);
  expect(await screen.findByText(/통과 0/)).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByLabelText('수집 영역'));
  fireEvent.click(await screen.findByRole('option',{name:'시장'}));
  expect(await screen.findByText(/이 영역에 계획된 전문 작업이 없습니다/)).toBeInTheDocument();
  expect(await screen.findByRole('table',{name:'시장 지수'})).toHaveTextContent('KOSPI');
  expect(screen.queryByText('시세 응답 누락')).toBeNull();
});
it('미확정 마스터 조회 실패 시 통과 수를 채워 넣지 않는다',async () => {
  readResearch.mockRejectedValue(Object.assign(new Error('데이터 미제공'),{status:404}));
  render(<CollectionWorkspace day={day}/>);
  expect((await screen.findAllByText(/연구 API의 제공 상태/)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/통과 0/)).toBeNull();
});
it('시장 전용 보고서는 지수와 실제 0% 수익률을 표시한다',() => {
  render(<MarketCloseSummary runId="market-run" data={{notificationState:'SENT',report:{tradeDate:day,markets:[{market:'KOSPI',bias:'중립',dayReturn:0,return20:1,support:2300,resistance:2700,referenceClose:2500}]}}}/>);
  expect(screen.getByText(/당일 0%/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/KOSPI/}));
  expect(screen.getByText(/기준 종가 2,500/)).toBeInTheDocument();
  expect(screen.queryByText('운영 선정')).toBeNull();
});

it('발행 자료가 없는 경우만 서버 안내를 상태로 표시한다', () => {
  const message = '발행된 시장 전망이 없습니다.';
  const { rerender } = render(<RequestState query={{ error: { status: 404, code: 'RESEARCH_NOT_PUBLISHED', message } }} />);
  expect(screen.getByRole('status')).toHaveTextContent(message);
  rerender(<RequestState query={{ error: { status: 404, code: 'RESOURCE_NOT_FOUND', message: '없음' } }} />);
  expect(screen.getByRole('alert')).toHaveTextContent('연구 API의 제공 상태');
  rerender(<RequestState query={{ error: { status: 500, code: 'RESEARCH_NOT_PUBLISHED', message: '조회 실패' } }} />);
  expect(screen.getByRole('alert')).toHaveTextContent('조회 실패');
});
