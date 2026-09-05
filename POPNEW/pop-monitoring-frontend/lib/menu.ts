export interface MenuLink { label: string; path: string }
export interface MenuGroup { fn: string; links: MenuLink[] }

// 원천: project-tracker/links.yaml (:3002 POPNEW 41건). 순서 유지. 전부 실존 라우트.
export const MENU_GROUPS: MenuGroup[] = [
  { fn: 'HED 종합 모니터링', links: [
    { label: 'FE 사업부 종합', path: '/monit/hed/fe' },
    { label: 'CP 사업부 종합', path: '/monit/hed/cp' },
    { label: 'AT 로트 대시보드', path: '/monit/hed/at' },
    { label: '재공·정체품 보드(화면32)', path: '/monit/hed/wip' },
    { label: '인원별 생산현황(화면36)', path: '/monit/hed/workers' },
  ]},
  { fn: 'HED 4K 사이니지', links: [
    { label: 'FE 4K', path: '/monit/hed/fe/4k' },
    { label: 'CP 4K', path: '/monit/hed/cp/4k' },
    { label: 'AT 4K', path: '/monit/hed/at/4k' },
  ]},
  { fn: '종합·현장 대시보드', links: [
    { label: '종합 대시보드(관리자)', path: '/monit/overview' },
    { label: '종합 대시보드 TV', path: '/monit/overview/tv' },
    { label: '현장 TV', path: '/monit/tv' },
  ]},
  { fn: 'AT 사업부 모니터링', links: [
    { label: 'AT 개요', path: '/monit/at' },
    { label: '납기 지연 예측(plans)', path: '/monit/at/plans' },
    { label: '실시간', path: '/monit/at/realtime' },
    { label: '공정대기', path: '/monit/at/waiting' },
  ]},
  { fn: 'CP 사업부 모니터링', links: [
    { label: '일일', path: '/monit/cp/daily' },
    { label: '일일 그리드', path: '/monit/cp/daily/grid' },
    { label: '일일 그리드 상태', path: '/monit/cp/daily/grid/status' },
    { label: '일일 그리드 대기', path: '/monit/cp/daily/grid/waiting' },
    { label: '실시간 그리드', path: '/monit/cp/realtime/grid' },
  ]},
  { fn: 'FE 사업부 모니터링', links: [
    { label: 'FE 개요', path: '/monit/fe' },
    { label: '제관 일일실적', path: '/monit/fe/jegwan' },
  ]},
  { fn: '공정별 작업대기', links: [
    { label: '작업대기 현황', path: '/monit/waiting' },
  ]},
  { fn: 'POP 생산분석', links: [
    { label: '생산속도 분석', path: '/pop/speed' },
    { label: '제조 리드타임', path: '/pop/lead-time' },
    { label: '호기별 작업 진도', path: '/pop/unit-progress' },
    { label: '소요자재 입고정보', path: '/pop/in-rate' },
    { label: '자재 입고 지연현황', path: '/pop/in-rate/delays' },
    { label: '공정흐름별 공수집계', path: '/pop/proc-type-work' },
  ]},
  { fn: 'POP 실적·발주', links: [
    { label: '공정실적등록(N)', path: '/pop/work-entry' },
    { label: '공정실적등록 · FE', path: '/pop/work-entry/fe' },
    { label: '공정실적등록 · CP 조립', path: '/pop/work-entry/cp-assy' },
    { label: '공정실적등록 · CP 제관', path: '/pop/work-entry/cp-fab' },
    { label: '공정실적등록 · RD 조립', path: '/pop/work-entry/rd' },
    { label: '공정실적등록 · AT', path: '/pop/work-entry/at' },
    { label: '발주등록', path: '/pop/order-entry' },
    { label: '가상지시 실적등록', path: '/pop/virt-work-entry' },
    { label: '가상지시 계획연결(관리자)', path: '/pop/virt-plan-link' },
  ]},
  { fn: 'POP 공정흐름', links: [
    { label: '공정흐름 진행관리', path: '/pop/proc-flow-manage' },
    { label: '공정흐름별 완료확인', path: '/pop/proc-flow-status' },
    { label: '공정이상 대시보드', path: '/pop/proc-error' },
  ]},
  { fn: 'POP 계획·공수 조회', links: [
    { label: '공정계획결과조회', path: '/pop/plan-result' },
    { label: '공정일정조회', path: '/pop/daily-work-list' },
    { label: '자재출고 작업지시 공수', path: '/pop/work-matout' },
    { label: '공수(양품수량) 조회', path: '/pop/work-okqty' },
    { label: '기종호기별 작업공수', path: '/pop/std-worktime' },
  ]},
  { fn: '자재출고', links: [
    { label: '자재출고요청품목조회', path: '/pop/mm-out-req-item' },
    { label: '자재출고요청품목현황', path: '/pop/mm-out-req-item-status' },
  ]},
  { fn: 'POP 기초정보(메타 CRUD)', links: [
    { label: '공정로케이션(화면1)', path: '/pop/base/location' },
    { label: '생산로케이션작업공정(화면2)', path: '/pop/base/location-proc-type' },
    { label: '공정명등록(화면3)', path: '/pop/base/base-process' },
    { label: '공정유형(화면4)', path: '/pop/base/proc-type' },
  ]},
  { fn: '품목 카테고리', links: [
    { label: '카테고리 마스터관리', path: '/parts/item-category' },
    { label: '카테고리별 창고재고', path: '/parts/wh-stock' },
  ]},
  // 생산모듈(PD) — 제뉴인 **원본** 화면. 위 'POP 기초정보'는 EVDM 변형이라 별개 프로그램이다
  // (예: 공정명등록 원본 3590 `_TPDBaseProcess` vs POP 2003570 `EVDM_TPDPOPBaseProcess`).
  // 전 화면 조회 전용 — 쓰기 게이트는 전부 차단 상태다.
  { fn: 'PD 기초정보(원본)', links: [
    { label: 'PD 화면 색인', path: '/pd' },
    { label: '공정명등록(3590)', path: '/pd/base/process' },
    { label: '공정흐름유형등록(145)', path: '/pd/base/proc-type' },
    { label: '공정흐름유형등록_evdm(2002658)', path: '/pd/base/proc-type-evdm' },
  ]},
  { fn: 'PD BOM 조회', links: [
    { label: 'BOM조회(3281)', path: '/pd/bom/list' },
    { label: 'BOM역전개조회(963)', path: '/pd/bom/revers' },
    { label: 'Summarized BOM조회(964)', path: '/pd/bom/summarized' },
    { label: 'Summarized BOM조회_evdm(2002937)', path: '/pd/bom/summarized-evdm' },
    { label: '발주량산정 BOM조회(2003227)', path: '/pd/bom/plan-order-qty' },
    // 2003393 Summarized 설계BOM조회는 여기에 두지 않는다 — 정본은 ERP 웹(:3000) `/ebom-summary`다.
    // 그쪽이 자매 화면 2003548(3세대)과 코드를 공유하고 BizUnit→PLM 매핑 검증까지 갖췄다.
    // (매핑에 없는 사업부문은 BOM 전개가 아예 안 돼 항상 0행이 된다 — 가드가 없으면 원인을 알 수 없다)
    { label: 'BOM 권한 조회(4959/4960)', path: '/pd/bom/authority' },
  ]},
  { fn: 'PD 라우팅 조회', links: [
    { label: '품목별공정흐름유형(969)', path: '/pd/rou/item-proc-type' },
    { label: '제품별공정별소요자재(5402)', path: '/pd/rou/item-proc-mat' },
    { label: '제품별공정별워크센터(5403)', path: '/pd/rou/item-proc-wc' },
    { label: '생산사업장별생산품목(970)', path: '/pd/rou/fact-unit-item' },
    { label: '워크센터(간편)(6611)', path: '/pd/rou/wc-single' },
  ]},
  { fn: '관리자', links: [
    { label: 'ERP 패치이력 조회', path: '/admin/patch-history' },
  ]},
];
