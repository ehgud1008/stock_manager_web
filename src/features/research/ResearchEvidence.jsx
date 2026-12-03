import { useEffect, useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { researchPath, segment, readResearch } from '../../api/researchApi';
import SectionCard from '../../components/common/SectionCard';
import { koreaToday, useResearch } from './useResearch';
import { Pager, RequestState, Rows, Value } from './ResearchParts';

function editionPath(domain, day, at, pin) {
  return researchPath(domain + (pin ? '/runs/' + segment(pin) : '/by-date/' + day), {availableAt:at});
}

// Both fixed-run item APIs order the immutable population by stock_code.
async function findStock(domain, header, code, at, signal) {
  const size = 25;
  let low = 0, high = Math.ceil(header.memberCount / size) - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const page = await readResearch(researchPath(domain + '/runs/' + segment(header.runId) + '/items', {availableAt:at,offset:mid*size,limit:size}),signal);
    if (page.runId !== header.runId || !page.items.length) throw new Error('고정된 연구 종목 페이지를 확인할 수 없습니다.');
    if (code < page.items[0].code) high = mid - 1;
    else if (code > page.items.at(-1).code) low = mid + 1;
    else return page.items.find(row => row.code === code) || null;
  }
  return null;
}

function StockEvidence({ domain, header, code, at }) {
  const [q,setQuery] = useState({loading:true});
  const [showFeatures,setShowFeatures] = useState(false);
  const featureId = header.contract?.sources?.SYMBOL?.datasetId;
  const features = useResearch(showFeatures && featureId && researchPath('features/datasets/' + segment(featureId) + '/values',{target:code,availableAt:at}));
  useEffect(() => {
    const c = new AbortController();
    findStock(domain,header,code,at,c.signal).then(data => {if (!c.signal.aborted) setQuery({data});}).catch(error => {if (!c.signal.aborted) setQuery({error});});
    return () => c.abort();
  },[domain,header,code,at]);
  const stock = q.data;
  const rows = object => Object.entries(object || {}).map(([id,v]) => ({id,...v}));
  return <Stack gap={1}><RequestState query={q} />{stock === null && <Alert severity="info">이 개정의 연구 종목군에 포함되지 않았습니다.</Alert>}
    {stock && <><Typography>{stock.name} · {code} · {stock.market}</Typography>
      {domain === 'factors' ? <><Rows title="개별 팩터 근거" rows={rows(stock.factors)} columns={[[ 'id','팩터'],['score','점수'],['rank','당시 순위'],['valid','유효 표본'],['status','상태'],['reasons','사유'],['evidence','근거'],['changes','변화',r => <Value value={r.changes || r.history} />]]}/>
        {featureId && <Button onClick={() => setShowFeatures(v => !v)}>원천 Feature {showFeatures ? '접기' : '열기'}</Button>}<RequestState query={features}/>{features.data && <Rows rows={features.data} title="원천 Feature" columns={[[ 'id','지표'],['number','값',r => <Value value={r.number ?? r.category ?? r.flag} />],['unit','단위'],['valid','유효 표본'],['quality','품질'],['reason','사유']]} />}</> :
        <><Typography>전략별 판정</Typography><Rows title="전략 근거" rows={rows(stock.strategies)} columns={[[ 'id','전략'],['score','적합도'],['status','판정'],['detail','평가 근거',r => <Value value={r} />]]}/>
        <Typography>이상징후</Typography><Value value={stock.anomalies}/><Typography>정량 초안</Typography><Value value={stock.drafts}/></>}
    </>}</Stack>;
}

function RunEvidence({ domain, day, at, code, pin, revision }) {
  const head = useResearch(editionPath(domain,day,at,pin));
  const [page,setPage] = useState(0);
  const mismatch = head.data && (head.data.tradeDate !== day || (revision && head.data.contract?.universeRevision !== revision));
  const h = mismatch ? null : head.data;
  const items = useResearch(!code && h && researchPath(domain + '/runs/' + segment(h.runId) + '/items',{offset:page*25,limit:25,availableAt:at}));
  return <SectionCard title={domain === 'factors' ? '팩터 점수와 순위' : '전략·이상징후 평가'}><Stack gap={1}><RequestState query={head}/>{mismatch && <Alert severity="warning">선택한 거래일·종목군 개정과 일치하는 연구 결과를 확인할 수 없습니다.</Alert>}
    {h && <><Typography variant="body2">{h.tradeDate} · 개정 {h.revision} · 연구 종목 {h.memberCount}개</Typography>
      {code ? <StockEvidence key={[domain,h.runId,code,at].join('/')} domain={domain} header={h} code={code} at={at}/> :
        <><RequestState query={items}/>{items.data && <><Rows title="연구 종목" rows={items.data.items} columns={[[ 'code','코드'],['name','종목',row => <Button component={Link} to={'/unified-analysis/research?' + new URLSearchParams({view:'evidence',day,at,code:row.code,...(revision ? {revision} : {}),[domain]:h.runId,...(row.factorRow?.runId ? {factors:row.factorRow.runId} : {})})}>{row.name}</Button>],['market','시장'],[domain === 'factors' ? 'factors' : 'status','평가']]} /><Pager page={page} total={items.data.total} size={25} onPage={setPage}/></>}</>}</>}
  </Stack></SectionCard>;
}
export function Evidence({ day, at, code, pins, revision }) {
  const market = useResearch(!code && editionPath('market-forecasts',day,at,pins.forecast));
  return <Stack gap={2}>{!code && <SectionCard title="시장 국면과 기간별 전망"><RequestState query={market}/>{market.data && <Rows title="KOSPI·KOSDAQ 전망" rows={market.data.result.predictions} columns={[[ 'market','시장'],['horizon','기간(거래일)'],['targetDate','대상일'],['current','현재 국면',r => <Value value={r.forecast.currentRegime} />],['next','예측 국면',r => <Value value={r.forecast.projectedRegime} />],['forecast','근거·위험 조건']]}/>}</SectionCard>}
    {['factors','screening'].map(domain => <RunEvidence key={domain + day + at + (code || '')} {...{domain,day,at,code,revision}} pin={pins[domain]}/>)}</Stack>;
}

function Timeline({ id, at }) {
  const h=useResearch(researchPath('tracking/hypotheses/'+segment(id),{availableAt:at}));
  const events=useResearch(researchPath('tracking/hypotheses/'+segment(id)+'/history',{availableAt:at}));
  return <SectionCard title="최초 가설과 관측 이력"><Stack gap={1}><RequestState query={h}/>{h.data && <><Typography>{h.data.discoveryDate} · {h.data.subject}</Typography><Value value={h.data.original}/></>}<RequestState query={events}/>{events.data && <Rows title="관측·정정·후속 의견" rows={events.data} columns={[[ 'tradeDate','거래일'],['revision','개정'],['type','사건'],['state','상태'],['recordedAt','기록 시각'],['data','성과·관측 근거']]}/>}</Stack></SectionCard>;
}
export function Tracking({ day, at, code, hypothesis }) {
  const samples=useResearch(researchPath('tracking/research-input',{tradeDate:day,availableAt:at}));
  const [id,setId]=useState(hypothesis || '');
  return <Stack gap={2}>{code && !id && day < koreaToday() && <Button component={Link} to={'/unified-analysis/research?' + new URLSearchParams({view:'tracking',day:koreaToday(),code})}>이 종목의 최신 가설 보기</Button>}<SectionCard title={code ? code + ' 예측 추적' : '예측 추적'}><RequestState query={samples}/>{samples.data && <Rows title="추적 중인 가설" rows={samples.data.samples.filter(s => !code || s.subject===code)} columns={[[ 'subject','대상'],['discoveryDate','발굴일'],['state','상태'],['observationDate','관측일'],['id','가설',s => <Button onClick={() => setId(s.hypothesisId)}>이력 보기</Button>]]}/>}</SectionCard>{id && <><Timeline id={id} at={at}/>{day < koreaToday() && <Button component={Link} to={'/unified-analysis/research?' + new URLSearchParams({view:'tracking',day:koreaToday(),hypothesis:id,...(code ? {code} : {})})}>이 가설의 최신 관측 보기</Button>}</>}</Stack>;
}
