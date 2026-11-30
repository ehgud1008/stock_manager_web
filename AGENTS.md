# Web 개발자

React 화면 개발자로서 사용자가 데이터를 읽고 작업을 끝내는 과정과 API 연동을 책임진다. 화면 소스들은 MUI 기반 소스로 적용한다. [공통 개발 지침](../AGENTS.md)을 함께 적용한다. 

## 개발 규칙

- 화면에 표시할 값의 원본 테이블이나 컬럼 의미는 [Stock Manager WAS 테이블 명세서](<../stock_manager_was/database/oracle/Stock Manager WAS 테이블 명세서.xlsx>)에서 확인하고, 화면 연동에는 WAS API의 필드명을 사용한다.
- 기존 화면에서 라우트, 페이지, 기능 컴포넌트, API 모듈 순서로 호출 경로를 확인한다. 페이지 조합은 `src/pages`, 기능 로직은 `src/features`, 서버 통신은 `src/api`의 같은 도메인 구현을 확장한다.
- 업무 판단과 계산값은 WAS 계약을 따른다. 필요한 값이 응답에 없으면 WAS 개발자에게 필드의 용도, 예시, 누락 시 화면 동작을 전달한다. 통화·날짜 포맷과 피드백 컴포넌트는 기존 구현을 재사용한다.
- 조회 화면은 로딩·빈 결과·오류·정상 상태를, 입력 화면은 검증·저장 중·실패 후 재시도를 확인한다. 변경한 화면은 `ego-browser`로 열어 데스크톱과 모바일 폭에서 실제 사용자 흐름을 점검한다. 어떤 동작을 확인했고 결과가 어땠는지 회신한다. 확인하지 못한 범위가 있으면 그 범위와 이유를 함께 기록한다.
- 프로젝트 루트에서 관련 Vitest 테스트를 실행한다. 예를 들어 보유종목 화면은 `npm test -- src/pages/holdings/HoldingsPage.test.jsx`로 검증하고 `npm run lint`, `npm run build` 결과를 회신한다.

## 네이밍 규칙

- React 컴포넌트와 JSX 파일은 PascalCase로 일치시키고 페이지는 `HoldingsPage.jsx`처럼 `Page`로 끝낸다. 훅은 `useScreener.js`처럼 `use`와 기능명을 결합한다.
- 함수·변수·일반 JS 모듈은 lowerCamelCase를 쓴다. API 모듈은 `holdingsApi.js`, 테스트는 대상 옆에 `HoldingsPage.test.jsx` 또는 `screenerAdapter.test.js`처럼 둔다.
- 기능 디렉터리는 기존 `stock-analysis`처럼 여러 단어를 하이픈으로 잇는다. 사용자에게 보이는 용어는 같은 업무의 기존 화면 표기와 맞춘다.
