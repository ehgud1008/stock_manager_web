export const day = '2026-11-27';
export const asOf = day + 'T10:00:00Z';
export function researchFixture(input) {
  const url = new URL(input, 'http://localhost');
  const path = url.pathname.split('/research/')[1];
  const revision = { id: 'master-2', day, status: 'PUBLISHED', policy: 'hard-filter-v1' };
  const stock = {code:'005930', name:'삼성전자', market:'KOSPI', factors:{MOMENTUM:{rank:1, score:0,valid:18}}, strategies:{VALUE:{status:'HELD', reasons:['표본 부족']}}, anomalies:{}, drafts:[]};
  if (path === 'universes/'+day) return revision;
  if (path === 'universes/revisions/master-2') return {run:revision,total:1,decisions:{INCLUDED:1},movements:{ENTER:1},masterCalls:2,quoteCalls:1,priorDayId:'master-1'};
  if (path === 'universes/revisions/master-2/items') return {revisionId:'master-2',total:1,items:[{stockCode:stock.code, stockName:stock.name, market:stock.market,status:'INCLUDED', capEok:500, closeWon:1000,reasons:[],missing:[]}]};
  if (path === 'universes/revisions/master-1/members') return {revision:{id:'master-1'},page:0,total:0,items:[]};
  if (path?.endsWith('/market-close/summary')) return {tradeDate:day,availableAt:asOf,markets:[{market:'KOSPI',referenceClose:2500,dayReturn:0,return20:1}]};
  if (path?.endsWith('/requests') || path?.endsWith('/usage')) return [];
  if (path?.endsWith('/state')) {
    const area = path.split('/')[2];
    return {area,tradeDate:day,quality:area==='SYMBOL'?'PARTIAL':'COMPLETE',expectedTasks:area==='SYMBOL'?2:0,tasks:area==='SYMBOL'?[{id:'task-failed',apiId:'ka10081',target:stock.code,status:'FAILED',error:'시세 응답 누락'},{id:'task-done',apiId:'ka10001',target:stock.code,status:'SUCCEEDED'}]:[]};
  }
  const edition = {reportId:'edition-1', kind:'COMPREHENSIVE',revision:1,tradeDate:day,asOf,publishedAt:day+'T11:00:00Z',status:'PARTIAL'};
  if (path === 'reports/history') return url.searchParams.get('tradeDate')===day && url.searchParams.get('kind')==='COMPREHENSIVE' ? [{...edition,reportId:'edition-2',revision:2},edition] : [];
  if (path === 'reports/edition-1' || path === 'reports/edition-2') {
    const second = path.endsWith('2');
    return {...edition, reportId:second?'edition-2':'edition-1', revision:second?2:1,contract:{inputs:{STOCK:{sources:[{kind:'FACTOR',runId:'factor-pin'}]}}},sections:[{id:'EXECUTIVE_SUMMARY',title:'CIO 요약',status:'PARTIAL',reasons:['감사 자료 미확정'],body:{blocks:[{type:'paragraph',text:second?'정정 판단':'최초 판단'}],cards:[{target:stock.code}],sources:[{kind:'ORCHESTRATION',runId:'discussion',revision:1,target:stock.code}]}}]};
  }
  if (path?.includes('orchestration/')) return {opinions:[{round:1,role:'data_auditor',evidence:'자료 검증 대기'}],gates:{audit:'FAIL'},run:{progress:{result:'HELD'}}};
  if (path?.startsWith('factors/') || path?.startsWith('screening/')) {
    const runId=path.startsWith('factors/')?'factor-pin':'screen-pin';
    return path.endsWith('/items')?{runId,items:[stock],total:1}:{runId,tradeDate:day,revision:1,memberCount:1,contract:{sources:{SYMBOL:{datasetId:'feature-pin'}}}};
  }
  if (path?.startsWith('features/')) return [{id:'RETURN_20D',number:0,quality:'COMPLETE'}];
  if (path?.startsWith('market-forecasts/')) return {result:{predictions:[]}};
  if (path === 'tracking/research-input') return {samples:[{subject:stock.code,hypothesisId:'hypothesis-1',state:'HELD',discoveryDate:day}]};
  if (path === 'tracking/hypotheses/hypothesis-1') return {subject:stock.code,discoveryDate:day,original:{decision:'HELD'}};
  if (path?.endsWith('hypothesis-1/history')) return [{tradeDate:day,revision:1,type:'OBSERVATION',state:'미체결',data:{returnPct:null}}];
  if (path === 'evolution/experiments') return [{id:'trial-1',registeredAt:asOf,registration:{strategyId:'VALUE',hypothesis:{market:'KOSPI',objective:'비용 반영 후 성과 검증',strategyVersion:'1'}}}];
  if (path?.endsWith('/gates')) return {decision:'RETAIN_CHAMPION',familyTrials:1,gates:[{gate:3,status:'HELD',reason:'검정력 부족'}]};
  if (path?.endsWith('/events') || path?.endsWith('/assets')) return [];
  throw Object.assign(new Error('조회할 자료 없음'),{status:404});
}
