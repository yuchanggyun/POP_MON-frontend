// frontend/lib/slInvoiceCodes.mjs
// 거래명세서입력_evdm(PgmSeq=2002821) 코드 상수 + 순수함수.
// BOMHub(2003497) 점프 수신측 + 단건 조회(InvoiceSeq) 화면.
// 클라이언트/서버 공용 — DB 접근·네트워크 절대 금지.
//
// ★ 권위: docs/erp-buyreq-web/probes/invoice_206_contract.md (T1) — **운영 `.206` 실측**.
//   보조: docs/erp-buyreq-web/probes/screen_2002821_invoice.md (`.226` 기반) — §4 그리드 label/editable만.
//   두 문서가 충돌하면 **`.206`(T1)이 정답**(T1 권위 규칙).
// 구조·관례는 자매 모듈 frontend/lib/puPoReqCodes.mjs(불변 const·순수함수)를 그대로 미러한다.
//
// ★★ 케이싱 규칙 (이 프로젝트에서 값비싸게 배운 함정):
//   케이싱은 **필드별로 비대칭**일 수 있다 — T1 §1.4 실측: 같은 "총 부가세" 개념이
//   svc 2327(봉투)=`TotVat` / svc 2328(데이터레이어)=`TotVAT`. 구매요청(svc 2222)은
//   `STDUnitSeq`(대문자)+`StdUnitQty`(소문자) 혼재였다([E3]).
//   → **규칙 추론·일괄치환 절대 금지.** 웹은 호출 대상 스텝(=2328)의 스키마 케이싱만
//     필드별로 그대로 복사한다. 이 파일의 모든 키는 T1 §1.1/§1.2/§7 원문 인용이다.
//   본 화면(2328)은 T1 §1.2 실측상 `STDUnitSeq`/`STDQty`/`STDUnitName`/`STDItemSeq`/`VATRate`가
//   **전부 대문자**로 확정 — 구매요청식 D1 역전(`STDUnitQty`↔`StdUnitQty`)은 **없다**.
//
// 컬럼 개수는 assert하지 않는다(probe 표기 vs 실측 발산 선례 — T1 부록 A #1/#2가 실증).
// 단 코드도움 목록 길이(34)는 `.206` 실측 카운트와 열거 수가 일치 확인된 값이라 회귀락을 건다.

// ─── 점프 그리드 (T1 §6 실방출 + probe §4.1 label/editable) ─────────────────
//
// key = T1 §6.1 `evdm_SPDPBOMInvoiceItemJumpQuery` **실방출 27열**(28항목 중 `Spec` 2회 중복 →
//       실효 27). 원문 케이싱 그대로.
// label = probe §4.1 SS1 그리드(ControlSeq=5) 표의 실 캡션. 캡션이 없는 열(IDX_NO/BizUnit/
//       BizUnitName/AssetSeq — probe §4.2가 "점프만 방출, SS1 열 없음"으로 분류)은 **캡션을 지어내지
//       않고** key를 label로 둔다(puPoReqCodes.mjs 동일 원칙).
//       BomOrderSeq/BomOrderSerl 캡션은 동일 개념을 이미 출하한 puPoReqCodes.mjs 것을 재사용.
// align = probe §4.1 CellType 범례(0=텍스트,1=숫자,2=코드도움,4=체크박스) 기준 CellType=1만 'right'.
//
// ★ editable 불변식: **editable:true는 WRITE_ITEM_KEYS에 있는 키만.**
//   구매요청 실사고 — NAME/표시 필드를 editable로 두면 편집이 저장 시 조용히 소실된다.
//   probe §4.1은 ItemName/ItemNo/Spec/UnitName/STDUnitName/WHName 등에 editable=O를 주지만
//   이들은 **데스크톱 코드도움 위젯**이라 편집 시 페어 Seq가 함께 갱신되는 구조다. 웹은 코드도움
//   미구현(plain input)이므로 표시 전용으로 고정한다 — 페어 Seq가 persistence를 담당.
//   키/파생열(ItemSeq/UnitSeq/STDUnitSeq/WHSeq/IDX_NO/AssetSeq)과 금액 산출열(CurAmt/CurVAT/
//   DomAmt/DomVAT/*Total/VATRate)도 같은 이유로 비편집(웹이 재계산·스탬프).
//
// ★ UMEtcOutKind는 §6.1 점프 방출 27열이 **아니다**. 그럼에도 이 그리드에 싣는 이유:
//   T1 §6.2 실측 — 점프SP가 미방출 + `_TSLInvoiceItem.UMEtcOutKind`는 NOT NULL(§2.2) + SP가
//   ISNULL로 감싸지 않는다(§3.2) → **UI 입력이 유일 공급원**. 그리드에 없으면 사용자가 값을 볼
//   수도 넣을 수도 없다. 구매요청 `SMInOutType` 전례와 동일 처리(puPoReqCodes.mjs Task 22).
//
// ⚠ `STDQty`(기준단위수량)는 의도적으로 제외했다: §6.2 점프 미방출 + §7.3 "웹 산출"이며,
//   probe §4.1 col25의 편집 게이트가 `IsQtyChange=='1'`인 **조건부**라 단일 boolean으로 표현
//   불가하다. WRITE_ITEM_KEYS에는 있으므로 T7이 산출값을 편집맵으로 공급해야 한다.
export const JUMP_GRID_COLS = [
  { key: 'IDX_NO', label: 'IDX_NO', align: 'right', editable: false }, // 행매칭용(probe §4.2) — 캡션 없음
  { key: 'BizUnit', label: 'BizUnit', align: 'right', editable: false }, // 헤더성(probe §4.2) — SS1 열 없음
  { key: 'BizUnitName', label: 'BizUnitName', editable: false },
  // 진행연결 From 키 — T1 §7.4: FromSeq := jump.BomOrderSeq / FromSerl := jump.BomOrderSerl.
  // 표시 목적 아닌 내부 원천키지만 pickJumpColumns를 통과해야 T8 ord17 봉투까지 전달된다.
  { key: 'BomOrderSeq', label: 'BOM오더코드', align: 'right', editable: false },
  { key: 'BomOrderSerl', label: 'BOM오더순번', align: 'right', editable: false },
  { key: 'ItemSeq', label: '품목내부코드', align: 'right', editable: false }, // 실 키 — 코드도움 미구현
  { key: 'ItemNo', label: '품번', editable: false }, // 코드도움(ItemSeq) 페어 — 표시 전용
  { key: 'ItemName', label: '품명', editable: false }, // 코드도움(ItemSeq) 페어 — 표시 전용
  { key: 'AssetSeq', label: 'AssetSeq', align: 'right', editable: false }, // 점프만 방출(probe §4.2) — 캡션 없음
  { key: 'AssetName', label: '자산명', editable: false }, // probe §4.1 col2 "X(파생)"
  { key: 'Qty', label: '수량', align: 'right', editable: true }, // 점프 = Req.OrderQty
  { key: 'Spec', label: '규격', editable: false }, // 코드도움(ItemSeq) 페어 — 표시 전용
  { key: 'UnitSeq', label: '판매단위코드', align: 'right', editable: false },
  { key: 'UnitName', label: '판매단위', editable: false }, // 코드도움(UnitSeq) 페어 — 표시 전용
  { key: 'STDUnitSeq', label: '기준단위코드', align: 'right', editable: false }, // ★ 대문자 STD(§1.2)
  { key: 'STDUnitName', label: '기준단위', editable: false }, // 코드도움(STDUnitSeq) 페어 — 표시 전용
  { key: 'Price', label: '판매단가', align: 'right', editable: true }, // 0이면 §4.2 UMEtcOutKind 가드
  { key: 'VATRate', label: '부가세율', align: 'right', editable: false }, // ⚠ 점프 LEFT JOIN → NULL 가능(§6.1)
  { key: 'CurAmt', label: '판매금액', align: 'right', editable: false }, // m3 ex1 가드 대상(§4.2)
  { key: 'CurVAT', label: '부가세액', align: 'right', editable: false }, // ⚠ 점프가 *0.1 하드코딩(§6.1)
  { key: 'CurAmtTotal', label: '판매금액계', align: 'right', editable: false },
  { key: 'DomAmt', label: '원화판매금액', align: 'right', editable: false },
  { key: 'DomVAT', label: '원화부가세액', align: 'right', editable: false },
  { key: 'DomAmtTotal', label: '원화판매금액계', align: 'right', editable: false },
  { key: 'WHSeq', label: '창고내부코드', align: 'right', editable: false }, // 0이면 m38 ex2가 보정(probe §4.1)
  { key: 'WHName', label: '창고', editable: false }, // 코드도움(WHSeq) 페어 — 표시 전용
  { key: 'Remark', label: '비고', editable: true }, // ⚠ 점프 NULL 전파(§6.1 #27)
  // ★ 점프 미방출 / UI가 유일 공급원 (§6.2) — 위 블록주석 참조.
  { key: 'UMEtcOutKind', label: '기타출고구분코드', align: 'right', editable: true },
];

// ─── 웹 전송 화이트리스트 (T1 §7.2/§7.3 원문 케이싱) ────────────────────────
//
// 헤더 — `_SSLInvoiceSave`(ord12, @ServiceSeq=**2328**, `<DataBlock1>`).
// T1 §7.2 "웹 전송(업무)" 24열 + `IsPJT`.
//   · NOT NULL 미바인딩 = 0 (A-branch가 전열 ISNULL 래핑) — 즉 NOT NULL 때문에 필수인 필드는 없다.
//     그러나 **U-branch는 blank-on-empty**(무조건 SET)라 수정 시 전 필드를 실어야 한다(§3.1).
//   · 제외: `CompanySeq`/`LastUserSeq`/`LastDateTime`/`PgmSeq`(SP주입), `InvoiceSeq`/`InvoiceNo`
//     (ord5 채번 에코 — **웹 자체채번 금지**, `+1` 보정 실재 §3.3), `DelvCfmEmpSeq`/`DelvCfmDate`
//     (SP 조건주입).
//   · ⚠ `IsPJT` 편입 판단: §7.2 표는 `IsPJT`를 "SP정규화"로 별도 분류하나, §3.1 A-branch SQL 원문
//     `CASE WHEN ISNULL(IsPJT,'0') <> '1' THEN '0' ELSE '1' END` 은 값을 **`#TSLInvoice`(=웹 블록)에서
//     읽는다** — @UserSeq/GETDATE()/@CompanySeq/@PgmSeq 같은 SP주입과 성격이 다르다(SP는 정규화만
//     할 뿐 값의 출처는 웹). 제외하면 `IsPJT='1'`을 웹이 영원히 설정할 수 없으므로 편입한다.
//     `IsPJT`는 §1.1 2328 DataBlock1 스키마에 실재하므로 실려도 무해하다.
// ⚠ `_SCOMLog` 인자목록은 계약이 아니다(§7.2 경고) — 계약 = SchemaSQL(WITH) ∩ SP 본문 소비열.
export const WRITE_HEADER_KEYS = [
  'BizUnit', 'SMExpKind', 'InvoiceDate', 'UMOutKind', 'DeptSeq', 'EmpSeq', 'CustSeq',
  'BKCustSeq', 'AGCustSeq', 'DVPlaceSeq', 'CurrSeq', 'ExRate',
  'IsOverCredit', 'IsMinAmt', 'IsStockSales', 'Remark', 'Memo',
  'ArrivalDate', 'ArrivalTime', 'IsDelvCfm', 'SMSalesCrtKind', 'SMConsignKind',
  'SMTransKind', 'UMDVConditionSeq',
  'IsPJT', // 위 주석 참조 — 값 출처는 웹, SP는 정규화만.
];

// 라인 — `_SSLInvoiceItemSave`(ord13, @ServiceSeq=**2328**, `<DataBlock2>`), T1 §7.3.
//   · 앞 6개(★)는 **NOT NULL(§2.2) + A-branch에 ISNULL 래핑 없음(§3.2)** → 누락 시 `#temp` NULL이
//     그대로 INSERT되어 **에러 515로 즉사**. toWriteItem이 센티널로 항상 채운다(ITEM_SENTINELS).
//   · 제외: `CompanySeq`/`LastUserSeq`/`LastDateTime`/`PgmSeq`(SP주입), `InvoiceSeq`/`InvoiceSerl`
//     (ord5·ord7 채번 에코), `AccSeq`/`AccName`(ord13 자동 결정), `From*`(§7.3 "ord13 미소비" —
//     2328 DataBlock2에 존재하나 Save SP가 소비 안 함. ord17 전용봉투 @3181에서만 의미 → T8 담당).
//   · `Dummy1..Dummy10`(§7.3 "웹(선택)")은 제외: UI 공급원이 없고 §2.2 NOT NULL 목록에도 없어
//     nullable — 누락해도 안전하다(YAGNI).
//   · `STDQty`는 점프 미방출 → 웹 산출(§7.3). 화이트리스트엔 두되 그리드 편집은 T7이 담당.
// ★ 케이싱: `STDUnitSeq`/`STDQty`/`VATRate` 전부 **대문자**(§1.2 실측). 소문자 변종은 스키마에
//   없으므로 OPENXML 미매칭 → 조용한 NULL이 된다. **일괄치환 금지.**
export const WRITE_ITEM_KEYS = [
  // ★ NOT NULL · ISNULL 미래핑 6필드 (§7.3)
  'ItemPrice', 'CustPrice', 'UMEtcOutKind', 'TrustCustSeq', 'LotNo', 'SerialNo',
  // 업무 필드
  'ItemSeq', 'UnitSeq', 'Qty', 'IsInclusedVAT', 'VATRate',
  'CurAmt', 'CurVAT', 'DomAmt', 'DomVAT',
  'STDUnitSeq', 'STDQty', 'WHSeq', 'Remark', 'Price',
  'PJTSeq', 'WBSSeq', 'CCtrSeq',
  // 진행연결 From 키(§7.4: FromSeq := jump.BomOrderSeq / FromSerl := jump.BomOrderSerl) — ord17
  // (`_SCOMSourceDailySave`) 전용 봉투 원천. 누락 시 진행연결이 조용히 스킵된다(리뷰 지적 Fix 1).
  // §1.2 2328 DataBlock2 스키마에 없는 필드라 OPENXML WITH가 매핑하지 않으므로 실려도 무해(inert)
  // — pu-poreq(WRITE_ITEM_KEYS L338 동일 주석)와 동일 근거. editable:false는 그대로 유지
  // (editable ⊆ WRITE_ITEM_KEYS는 단방향 불변식이라 문제없음).
  'BomOrderSeq', 'BomOrderSerl',
];

/**
 * ★ 웹 필수 6필드 센티널 (T1 §7.3 "출처" 열 + §4 `.206` 1,710,951행 실데이터 분포).
 * 이 6개는 NOT NULL인데 SP가 ISNULL로 감싸지 않으므로 **빈값이라고 생략하면 에러 515**다.
 *   `ItemPrice`   → 0  (§4: 0이 86.2% 최빈. ⚠ 점프SP `Price`(판매단가)와 **다른 컬럼** — 이름이 비슷해 혼동 주의)
 *   `CustPrice`   → 0  (§4: 83.0%)
 *   `TrustCustSeq`→ 0  (§4: distinct=1, 100% — 순수 센티널)
 *   `LotNo`       → '' (§4: 69.4% — Lot 관리품만 업무값)
 *   `SerialNo`    → '' (§4: 77.3%)
 *   `UMEtcOutKind`→ 0  (§4: 83.9% 최빈. **업무값**이며 0은 `CurAmt>0`일 때만 허용 — §4.2)
 */
const ITEM_SENTINELS = Object.freeze({
  ItemPrice: 0,
  CustPrice: 0,
  UMEtcOutKind: 0,
  TrustCustSeq: 0,
  LotNo: '',
  SerialNo: '',
});

// 라인 플래그 필드 — 서버 coerce가 엄격매치라 nchar 패딩('1 ')/'Y'가 오면 조용히 '0'으로
// 뒤집힌다(buyreq 교훈). 전송 전 정규화 대상.
const WRITE_FLAG_KEYS = ['IsInclusedVAT'];

// ─── 단건조회 표시 컬럼 (T1 §9 / probe §3) ──────────────────────────────────
//
// probe §3 실측 — 2002821엔 **목록 검색 SP가 없다**(구매요청 1125과 동일한 단건 로딩).
// 조회 체인: `_SSLInvoiceQuery`(@2328 `DataBlock1`) / `_SSLInvoiceItemQuery`(@2328 `DataBlock2`) /
//            `_SCOMSourceDailyQuery`(@3181 `DataBlock1`) — 3종 전부 읽기전용 확정(T1 §9.4).
// ★★ 권위 정정 (Task 5b, probe §10 — `.206` 실측 2026-07-16):
//   이 두 표는 애초에 **§1.1/§1.2 블록 스키마에서 합성**됐고 실출력을 관측하지 않았다. 그 결과
//   불일치 6종(케이싱 1 + 미출력 5)이 실측에서 드러났다 — 전부 **조용한 빈칸**으로 렌더될 것이었다.
//   → **읽기 패널 컬럼의 권위 = `queryInvoiceDoc`가 실제 반환하는 키**(SP `_SSLInvoiceQuery` /
//     `_SSLInvoiceItemQuery`(@2328)의 SELECT 출력). 스키마도, 쓰기블록 케이싱도 아니다.
//   불변식 **선언 ⊆ 실출력 + 케이싱 정확일치** — slInvoiceCodes.test.mjs 동결 스냅샷(47/59)이 강제.
//   ⚠ 이 정정은 **읽기 출력** 한정이다. 쓰기 계약(WRITE_*_KEYS)의 권위는 여전히 §1/§7 — 혼동 금지.
//     (그래서 `IsPJT`는 읽기 표에서만 빠지고 WRITE_HEADER_KEYS엔 남는다.)

/**
 * 헤더 표시 컬럼 — **§10 실출력 47열 ∩ 조회 가치**.
 * ⚠ 헤더 필드의 한글 캡션은 두 권위 문서 어디에도 없다(probe §4는 라인 그리드 표만 제공).
 *   **캡션을 지어내지 않는다**(puPoReqCodes.mjs 동일 원칙) → key를 label로 둔다.
 *   라이브 육안검증 후 실 캡션으로 교체하는 것은 후속 태스크.
 * ★ `TotVat` = **실출력 케이싱**(§10). §1.4가 기록한 2328 *스키마*는 `TotVAT`지만 조회 SP의 SELECT는
 *   `TotVat`을 방출한다 — 스키마 케이싱을 읽기 패널에 전용하면 부가세가 빈칸이 된다(실측 결함 #1).
 * ★ 제거: `DelvCfmSeq`/`DelvCfmName`/`DelvCfmDate`/`IsPJT` — 스키마엔 있으나 **SELECT 미출력**(§10).
 *   (납품확인 표시는 실출력 `IsDelvCfm` 하나로 충분.)
 */
const asKeyLabel = (key) => ({ key, label: key });
export const DOC_HEADER_COLS = [
  'InvoiceSeq', 'InvoiceNo', 'InvoiceDate',
  'BizUnit', 'BizUnitName', 'SMExpKind', 'SMExpKindName', 'UMOutKind', 'UMOutKindName',
  'DeptSeq', 'DeptName', 'EmpSeq', 'EmpName',
  'CustSeq', 'CustNo', 'CustName', 'BKCustSeq', 'BKCustName', 'AGCustSeq', 'AGCustName',
  'DVPlaceSeq', 'DVPlaceName', 'CurrSeq', 'CurrName', 'ExRate',
  'IsOverCredit', 'IsMinAmt', 'IsStockSales', 'Remark', 'Memo',
  'ArrivalDate', 'ArrivalTime',
  'IsDelvCfm',
  'SMSalesCrtKind', 'SMSalesCrtKindName',
  'SMConsignKind', 'SMConsignKindName', 'SMTransKind', 'SMTransKindName',
  'UMDVConditionSeq', 'UMDVConditionName',
  // ★ 실출력 EXTRA 3 채택(§10) — 문서 조회 패널의 후속 상태를 보여주는 유일한 열이라 가치가 있다.
  'IsSalesWith', // 매출연동 여부 — 이 명세서가 매출로 넘어갔는지(후속 처리 상태) 판독의 핵심.
  'SalesSeq', // 매출 내부코드 — 연동된 매출건 추적키(0/NULL이면 미연동). IsSalesWith의 근거값.
  'CustRptName', // 거래처보고명 — 거래처의 대외 표기명. CustName과 달라질 수 있어 문서 대조에 필요.
  'TotCurAmt', 'TotVat', 'TotAmt', // ★ §10 실출력 케이싱은 TotVat — TotVAT(스키마)은 빈칸이 된다
].map(asKeyLabel);

/**
 * 라인 표시 컬럼 — **§10 실출력 59열 ∩ 조회 가치**. 라벨은 §4.1 실 캡션 재사용(지어낸 캡션 없음).
 * 제외 근거:
 *   · `From*`/`ToTableSeq`/`PrevFromTableSeq` — §7.3 "ord13 미소비" + ord17 전용 진행연결 스탬프.
 *     (§10 실측상 애초에 SELECT 미출력이기도 하다. 진행 조회는 `_SCOMSourceDailyQuery` @3181 담당.)
 *   · `AssetName` — §4.1 SS1엔 있으나 §1.2 스키마·§10 실출력 **둘 다에 없다**(점프 경로 전용 표시열).
 *   · `STDItemSeq` — 스키마엔 있으나 **SELECT 미출력**(§10 실측 결함 #3) → 선언하면 빈칸.
 *   · `Dummy1..Dummy10` / `IDX_NO` / `InvoiceSeq` — 실출력이지만 노이즈(예비열·행매칭 내부키·헤더 중복).
 *   · `ValiDate` — 실출력이나 **의미·캡션의 권위가 어디에도 없다**. 캡션을 지어내지 않는다는 원칙상
 *     추측 라벨로 싣느니 제외한다(업무 의미가 확인되면 그때 §10 근거로 추가).
 */
export const DOC_ITEM_COLS = [
  { key: 'InvoiceSerl', label: '거래명세서순번' },
  { key: 'ItemSeq', label: '품목내부코드' },
  { key: 'ItemName', label: '품명' },
  { key: 'ItemNo', label: '품번' },
  { key: 'Spec', label: '규격' },
  { key: 'CustItemName', label: '거래처품명' },
  { key: 'CustItemNo', label: '거래처품번' },
  { key: 'CustItemSpec', label: '거래처품목규격' },
  { key: 'UnitName', label: '판매단위' },
  { key: 'UnitSeq', label: '판매단위코드' },
  { key: 'ItemPrice', label: '정가' },
  { key: 'CustPrice', label: '판매기준가' },
  { key: 'Price', label: '판매단가' },
  { key: 'Qty', label: '수량' },
  { key: 'IsInclusedVAT', label: '부가세포함' },
  { key: 'VATRate', label: '부가세율' },
  { key: 'CurAmt', label: '판매금액' },
  { key: 'CurVAT', label: '부가세액' },
  { key: 'TotAmt', label: '합계금액' }, // ★ §10 실출력 — 라인 금액(공급가+부가세). 미선언이면 숨겨졌다.
  { key: 'CurAmtTotal', label: '판매금액계' },
  { key: 'DomAmt', label: '원화판매금액' },
  { key: 'DomVAT', label: '원화부가세액' },
  { key: 'TotDomAmt', label: '원화합계금액' }, // ★ §10 실출력 — TotAmt의 원화 대응.
  { key: 'DomAmtTotal', label: '원화판매금액계' },
  { key: 'STDUnitName', label: '기준단위' },
  { key: 'STDUnitSeq', label: '기준단위코드' },
  { key: 'STDQty', label: '기준단위수량' },
  { key: 'WHName', label: '창고' },
  { key: 'WHSeq', label: '창고내부코드' },
  { key: 'Remark', label: '비고' },
  { key: 'UMEtcOutKind', label: '기타출고구분코드' },
  { key: 'UMEtcOutKindName', label: '기타출고구분' },
  { key: 'TrustCustSeq', label: '수탁거래처코드' },
  { key: 'TrustCustName', label: '수탁거래처' },
  { key: 'LotNo', label: 'Lot No.' },
  { key: 'SerialNo', label: 'Serial No.' },
  { key: 'CCtrName', label: '활동센터' },
  { key: 'CCtrSeq', label: '활동센터코드' },
  { key: 'IsQtyChange', label: '기준단위수량변경' },
  { key: 'AccName', label: '매출계정' },
  { key: 'AccSeq', label: '매출계정코드' },
  { key: 'PJTName', label: '프로젝트' },
  { key: 'PJTNo', label: '프로젝트번호' },
  { key: 'PJTSeq', label: 'PJTSeq' },
  { key: 'WBSSeq', label: 'WBS내부코드' },
  { key: 'WBSName', label: 'WBS' }, // ★ §10 실출력 — PJT/WBS 계열 표시명 일관성(PJTName 대응).
];

/**
 * 초기값 — 단건조회 초기 상태 + 점프모드 기본값만 최소로 둔다(YAGNI).
 * - invoiceSeq: null — probe §3 실측(목록 SP 없음 → InvoiceSeq 단건 로딩)에 따라 미선택 상태.
 * - jumpWorkingTag: 'A' — T1 §7.4 + probe §4.2 "WorkingTag := 'A' (per-row, m38 ex2 Lua 재현)".
 *   ⚠ `AUTO`는 금지 — §3.2 `@WorkingTag='AUTO'`면 OPENXML/에코가 생략된다(SubSP 모드).
 */
export const DEFAULTS = {
  invoiceSeq: null,
  jumpWorkingTag: 'A',
};

// ─── 기타출고구분(UMEtcOutKind) 코드도움 (T1 §4.1) ──────────────────────────
//
// 데스크톱 2002821의 코드도움 체인 — `.206` 실측(§4.1):
//   `_TCAPgmSheets`(EVDMCommon, PgmSeq=2002821, ControlSeq=5)
//     · Col 29 `UMEtcOutKind`     : CellType=1(숫자), CodeHelpConst=0  ← 코드열
//     · Col 34 `UMEtcOutKindName` : CellType=2(코드도움), CodeHelpConst=19999, CodeHelpParams='8025'
//   ⚠ **코드도움은 코드열이 아니라 명칭열에 걸려 있다.** `DataFieldCd='UMEtcOutKind'`가 실제 목적지.
//   → `_TCACodeHelpData`(CodeHelpSeq=19999) = '사용자정의기타코드'
//        CodeHelpSpName=`_SCACodeHelpUMinor`, TableName=`_TDAUMinor`,
//        SeqColumnName=`MinorSeq`, NameColumnName=`MinorName`, Param1=`MajorSeq` ← '8025'
//   → `SELECT MinorSeq, MinorName FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=8025`
//   제목 대조: `_TDAUMajor.MajorSeq=8025` → `MajorName='기타출고구분'` = 시트 Title과 일치 ✅
//   (구매요청 `SMInOutType`의 제목↔Major 불일치 함정은 여기선 없음 — 단 실 체인 검증 결과이지
//    제목을 믿은 것이 아니다.)
//
// ⚠⚠ **CompanySeq 스코프**: 아래 목록은 **`CompanySeq=1` 전용**이다.
//   앱은 현재 전 조회/쓰기에서 CompanySeq=1을 고정한다(`ksXml.mjs` `req.input('CompanySeq', sql.Int, 1)`)
//   므로 지금은 정합하다. 그러나 `.206` 실측상 `MajorSeq=8025`는 CompanySeq 1~6 전사에 존재하고
//   **회사별 활성 집합이 다르다**(1=81행/34활성, 2=50/16, 3=58/27, 4=3/3, 5=15/15, 6=35/14).
//   → **다회사 지원 시 이 상수를 세션 CompanySeq 스코프 조회로 교체해야 한다**(T1 §4.1 경고).
//
// 값·표시명은 `.206` `_TDAUMinor`(MajorSeq=8025, CompanySeq=1, `IsUse='1'`) **활성 34행 전량** 실측
// 그대로(지어낸 캡션 없음). 비활성(`IsUse='0'`, 명칭 `(X)` 접두)은 신규 입력 대상이 아니라 제외.
export const UM_ETC_OUT_KIND_OPTIONS = [
  { value: 8025016, label: 'REWORK' },
  { value: 8025018, label: '생산용 소모품출고' },
  { value: 8025019, label: '공장하자(무상)수리' },
  { value: 8025020, label: '기본부품출고(내수)' },
  { value: 8025023, label: '기본부품출고(수출)' },
  { value: 8025025, label: '내수CLAIM출고' },
  { value: 8025026, label: '수출CLAIM출고' },
  { value: 8025036, label: '고정자산출고(판)' },
  { value: 8025040, label: '공정불량출고(사내)' },
  { value: 8025042, label: '반제품 불량 출고' },
  { value: 8025046, label: '폐기및매각품(제조)' },
  { value: 8025050, label: '홍보물출고(마케팅)' },
  { value: 8025051, label: 'KIT대체입고' },
  { value: 8025052, label: 'KIT대체출고' },
  { value: 8025054, label: '품목변경' },
  { value: 8025057, label: '고정자산(임대)' },
  { value: 8025058, label: '소모품출고(판)' },
  { value: 8025059, label: '연구개발비(판관)' },
  { value: 8025063, label: '고정자산(비품)' },
  { value: 8025064, label: '고정자산(기계장치)' },
  { value: 8025067, label: '고정자산(차량운반구)' },
  { value: 8025068, label: '공정하자' },
  { value: 8025069, label: '고정자산(공구와기구)' },
  { value: 8025070, label: '영업용번호판출고' },
  { value: 8025071, label: '캡(CAP)보스-(내수)' },
  { value: 8025072, label: '캡(CAP)보스-(수출)' },
  { value: 8025074, label: '에버케어' },
  { value: 8025077, label: '재고실사출고' },
  { value: 8025078, label: 'TC 품질개선 캠페인' },
  { value: 8025079, label: '추가불출_내수' },
  { value: 8025080, label: '추가불출_수출' },
  { value: 8025081, label: '재고실사출고_현업' },
  { value: 8025082, label: '매출대기창고출고' },
  { value: 8025083, label: 'EQR15 하부바디 개선 캠페인' },
];

/**
 * 프리필 기본값 = **`0`(센티널, "기타출고 아님")** — 활성 코드가 아니다.
 *
 * 근거(§4 `.206` `_TSLInvoiceItem` 전수 1,710,951행 실측 분포):
 *   `0` 1,435,296(**83.9%**) · 8025023 138,744(8.1%) · 8025020 115,618(6.8%) ·
 *   8025026 16,936(1.0%) · 8025016 2,567(0.2%)
 * → **실 최빈값은 어떤 업무코드도 아닌 `0`**이다. 최빈 "활성 코드"(8025023, 8.1%)를 기본값으로
 *   쓰면 정상 유상판매 83.9%에 엉뚱한 출고구분이 찍힌다 → 채택하지 않는다.
 * §4.2 실측 규칙과도 정합: `CurAmt > 0`(정상 유상판매)이면 `0` **허용**.
 *
 * ⚠ **T7 필수 가드**: `CurAmt == 0`(점프 단가 0)인 행은 데스크톱 m3 ex1 Lua가
 *   `CurAmt=='0' AND UMEtcOutKindName=='0'` → **저장 중단**시킨다(§4.2). 저장 SP 체인엔 이 통제가
 *   없으므로 웹이 재현해야 한다 — UI가 해당 행에 업무코드를 **필수 선택**시킬 것.
 * ⚠ `0`은 OPTIONS 멤버가 아니므로 드롭다운은 "미지정" 빈 항목으로 렌더해야 한다(T7).
 */
export const UM_ETC_OUT_KIND_DEFAULT = 0;

const UM_ETC_OUT_KIND_VALUES = new Set(UM_ETC_OUT_KIND_OPTIONS.map((o) => o.value));

/**
 * 코드값이 2002821 코드도움 목록(MajorSeq=8025 활성) 안에 있는가. 문자열/숫자 관대 판정.
 * ⚠ `0`은 **저장 가능한 센티널이지만 선택 가능한 코드가 아니다** → `false`.
 */
export function isValidUMEtcOutKind(v) {
  const n = Math.floor(Number(v));
  return Number.isInteger(n) && UM_ETC_OUT_KIND_VALUES.has(n);
}

/**
 * §4.2 기타출고구분 가드 — 데스크톱 m3 ex1 Lua 재현: `판매금액이 0인 건이 기타출고 구분이
 * 없습니다.`(CurAmt==0 && UMEtcOutKind==0 → 저장 중단). (CurAmt, UMEtcOutKind) 위의 순수
 * 교차필드 술어로 인코딩해 T9가 차단 UI에 직접 사용한다(리뷰 지적 Fix 3 — 프로즈 인계만으로는
 * 조용히 누락될 수 있어 검증 가능한 함수로 고정).
 * 숫자 강제(문자 '0' 대응) + null/undefined 안전(값 없음은 위반 아님 → false).
 * @returns {boolean} true = 저장 차단 대상(위반), false = 통과.
 */
export function isEtcOutKindGuardViolated(row) {
  if (row == null) return false;
  return Number(row.CurAmt) === 0 && Number(row.UMEtcOutKind ?? 0) === 0;
}

// ─── 사전통제 강도 코드 + 판정 (T4/T5 → T9 UI가 판정 주체) ───────────────────
//
// ★★ **`procType`은 판정이 아니라 정책값이다** — 이 프로젝트에서 값비싸게 배운 함정.
//   `_SSLCustCreditLimitCheck` L91-93이 **위반 판정보다 앞서 무조건** `ProcType`을 세팅(유일 세팅
//   지점)하고, 실제 위반은 L266-270에서 **`IsOverCredit`만** 바꾼다. Co=1 환경변수 `@ProcInv`(8022)=
//   `1086003`(BLOCK)이라 **여신 정상인 건에도 `procType=1086003`이 방출**된다. `procType===BLOCK`으로
//   차단하면 저장 100% 오차단. → **1차 게이트는 반드시 `isOverCredit`/`isMinPrice` 불리언**, `procType`은
//   그게 true일 때의 강도로만 쓴다. (lib/slInvoice.mjs PROC_TYPE 주석과 동일 — 여기 사본은 클라 번들
//   격리용: index.js는 서버모듈 slInvoice.mjs를 import할 수 없으므로 순수 상수를 이 파일에 둔다.)
export const PROC_TYPE = Object.freeze({
  PASS: 1086001,
  WARN: 1086002,
  BLOCK: 1086003,
});

/**
 * 사전통제 판정 — 저장 흐름 ②(여신)·③(최저단가) 공용 순수 술어.
 * @param {boolean|null|undefined} isViolated 위반 불리언(`isOverCredit`/`isMinPrice`) — **1차 게이트**.
 * @param {number|null|undefined} procType 강도 정책값(위반일 때만 의미) — 2차.
 * @returns {'pass'|'warn'|'block'}
 *   · isViolated !== true  → **'pass'**(★ `false`는 물론, 통제 OFF의 `null`/`undefined`도 통과).
 *   · isViolated === true  → procType === BLOCK → 'block' / WARN → 'warn' / 그 외(PASS·null) → 'pass'.
 * ★ 함정 회귀 방어: `evaluatePrecheck(false, PROC_TYPE.BLOCK) === 'pass'`(정상 건 오차단 금지).
 */
export function evaluatePrecheck(isViolated, procType) {
  if (isViolated !== true) return 'pass';
  const n = Math.floor(Number(procType));
  if (n === PROC_TYPE.BLOCK) return 'block';
  if (n === PROC_TYPE.WARN) return 'warn';
  return 'pass';
}

/** 조회 SP 중복 SELECT로 mssql이 배열로 준 셀 값을 마지막 스칼라로 접는다(buyreq collapseDup 교훈). */
const collapseDup = (v) => (Array.isArray(v) ? v[v.length - 1] : v);

/** nchar 패딩/대소문자 관대 플래그 판정(puPoReqCodes.normalizeFlag와 동일 규칙). */
const normalizeFlag = (v) => {
  const s = String(v ?? '').trim();
  return s === '1' || s.toUpperCase() === 'Y';
};

/**
 * 점프 수신 행 → 라인 편집맵 시드(키=행 인덱스).
 * 점프SP(`evdm_SPDPBOMInvoiceItemJumpQuery`)는 `UMEtcOutKind`를 **방출하지 않고**(§6.2) 파생도
 * 불가 → 값의 유일한 공급원이 UI다. 프리필해야 사용자가 값을 **보고** 저장 전 확인·변경한다.
 *
 * 행에 이미 유효한 코드가 실려 있으면(미래에 점프SP가 방출하게 되더라도) 덮어쓰지 않는다 —
 * 원본 충실 우선. 순수함수(입력 불변): 새 Map을 반환한다.
 */
export function seedItemDefaults(rows) {
  const seeded = new Map();
  if (!Array.isArray(rows)) return seeded;
  rows.forEach((r, i) => {
    if (isValidUMEtcOutKind(collapseDup(r?.UMEtcOutKind))) return; // 원본값 존중
    seeded.set(i, { UMEtcOutKind: UM_ETC_OUT_KIND_DEFAULT });
  });
  return seeded;
}

const JUMP_GRID_KEYS = new Set(JUMP_GRID_COLS.map((c) => c.key));

/**
 * 원 recordset 행(점프 payload) → JUMP_GRID_COLS 정의 키만 선별(누락 키는 null). 원본 불변.
 * §6.1 실증상 `Spec`이 중복 방출돼 mssql이 배열(`['A','A']`)을 줄 수 있다 — toWriteItem/
 * seedItemDefaults와 동일하게 collapseDup으로 접어 셀에 배열이 그대로 렌더되지 않게 한다
 * (저장 영향은 없다 — `Spec`은 WRITE_ITEM_KEYS 밖의 표시 전용 열. 리뷰 지적 Fix 2).
 */
export function pickJumpColumns(row) {
  const src = row ?? {};
  const out = {};
  for (const key of JUMP_GRID_KEYS) out[key] = collapseDup(src[key]) ?? null;
  return out;
}

/**
 * 점프 그리드 행(+인라인 편집 병합본) → write API 라인 shape(WRITE_ITEM_KEYS 화이트리스트만).
 *
 * ★ 케이싱 (T1 §1.2 `.206` 실측): 이 화면은 **점프 방출 케이싱 == 2328 스키마 케이싱**이라
 *   필드별 리네임이 **하나도 필요 없다**(`STDUnitSeq`/`STDQty`/`STDUnitName`/`VATRate` 전부 대문자
 *   양쪽 일치 — 구매요청 [E3] `STDUnitQty`→`StdUnitQty` 같은 역전 없음).
 *   따라서 **소문자 변종 폴백을 만들지 않는다** — 근거 없는 매핑은 조용한 오류의 원천이다.
 *   미래에 스키마 드리프트가 확인되면 그때 **필드별로** 매핑을 추가할 것(일괄치환 금지).
 *
 * 동작: (1) 화이트리스트 키만 선별해 필드 밀반입 차단(raw spread 금지),
 *       (2) dup-column 배열 접기(§6.1 `Spec` 2회 중복 방출 실재),
 *       (3) ★ 웹 필수 6필드는 빈값이어도 **센티널로 항상 방출**(누락=에러 515, §3.2),
 *       (4) 그 외 빈값(undefined/null/'')은 생략해 서버 optional 코어스에 위임,
 *       (5) 플래그 패딩/'Y' 정규화.
 * 원본 불변.
 */
export function toWriteItem(row) {
  const src = row ?? {};
  const out = {};
  for (const k of WRITE_ITEM_KEYS) {
    const v = collapseDup(src[k]);
    const isEmpty = v === undefined || v === null || v === '';
    if (isEmpty) {
      // NOT NULL + ISNULL 미래핑 필드는 생략하면 #temp NULL → INSERT 515. 반드시 센티널을 싣는다.
      if (k in ITEM_SENTINELS) out[k] = ITEM_SENTINELS[k];
      continue;
    }
    out[k] = v;
  }
  // 플래그 패딩/'Y' 정규화 → '1'|'0' (서버 coerce 엄격매치 뒤집힘 방지).
  for (const k of WRITE_FLAG_KEYS) if (k in out) out[k] = normalizeFlag(out[k]) ? '1' : '0';
  return out;
}
