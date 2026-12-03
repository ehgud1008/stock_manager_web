import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import CollectionWorkspace from './CollectionWorkspace';
import ResearchReports from './ResearchReports';
import { Evidence, Tracking } from './ResearchEvidence';
import EvolutionWorkspace from './EvolutionWorkspace';
import { downloadEdition, readResearch, retryTask } from '../../api/researchApi';
import { asOf, day, researchFixture } from './__fixtures__/researchViews';

vi.mock('../../api/researchApi', async original => ({
  ...await original(), readResearch:vi.fn(), retryTask:vi.fn(), downloadEdition:vi.fn()
}));
beforeEach(() => {
  vi.clearAllMocks();
  readResearch.mockImplementation(async url => researchFixture(url));
});
const show = el => render(el,{wrapper:MemoryRouter});
it('개정별 편입을 비교하고 확인한 실패 작업 하나만 재시도한다',async () => {
  show(<CollectionWorkspace day={day}/>);
  fireEvent.click(await screen.findByRole('button',{name:'전 거래일과 비교'}));
  expect(await screen.findByText('신규 편입')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button',{name:'재시도',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'취소'}));
  expect(retryTask).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button',{name:'재시도',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'선택 작업 재시도'}));
  await waitFor(()=>expect(retryTask).toHaveBeenCalledExactlyOnceWith('task-failed'));
  expect(await screen.findByText(/재시도 요청을 접수/)).toBeInTheDocument();
});
it('보고서 원본의 판정·다운로드와 종목 근거에 같은 개정을 유지한다',async () => {
  show(<ResearchReports day={day} initialId="edition-1"/>);
  expect(await screen.findByText('최초 판단')).toBeInTheDocument();
  expect(screen.queryByText('정정 판단')).toBeNull();
  expect(screen.getByRole('link',{name:'005930 종목 근거'}).getAttribute('href')).toContain('factors=factor-pin');
  fireEvent.click(screen.getByText('Markdown 다운로드'));
  expect(downloadEdition).toHaveBeenCalledWith('edition-1');
  fireEvent.click(screen.getByText(/토론 및 판정 보기/));
  expect(await screen.findByRole('table',{name:'에이전트 의견'})).toHaveTextContent('data_auditor');
  expect(readResearch.mock.calls.some(([url])=>url.includes('/discussion/record?version=1&availableAt='))).toBe(true);
});
it('기준일과 다른 발행본을 열거나 다운로드할 수 없다',async () => {
  show(<ResearchReports day="2026-11-26" initialId="edition-1"/>);
  expect(await screen.findByText(/개정이 일치하지/)).toBeInTheDocument();
  expect(screen.queryByText('Markdown 다운로드')).toBeNull();
});
it('고정 팩터와 Feature의 실제 0을 표시한다',async () => {
  show(<Evidence day={day} at={asOf} code="005930" pins={{factors:'factor-pin'}}/>);
  expect(await screen.findByRole('table',{name:'개별 팩터 근거'})).toHaveTextContent('MOMENTUM');
  fireEvent.click(screen.getByText('원천 Feature 열기'));
  expect(await screen.findByRole('table',{name:'원천 Feature'})).toHaveTextContent('RETURN_20D0');
});
it('미체결 이력을 읽고 같은 가설의 최신 관측으로 연결한다',async () => {
  show(<Tracking day={day} at={asOf} code="005930"/>);
  fireEvent.click(await screen.findByText('이력 보기'));
  expect(await screen.findByText('미체결')).toBeInTheDocument();
  expect(screen.getByText('이 가설의 최신 관측 보기').getAttribute('href')).toContain('hypothesis=hypothesis-1');
});
it('표본 부족 게이트를 보류하고 운영 변경을 실행하지 않는다',async () => {
  show(<EvolutionWorkspace at={asOf}/>);
  fireEvent.click(await screen.findByText('실험 상세'));
  expect(await screen.findByText('검정력 부족')).toBeInTheDocument();
  expect(screen.getByText(/기존 전략 유지/)).toBeInTheDocument();
});
