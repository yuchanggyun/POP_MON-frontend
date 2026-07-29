// /bom-hub-delvin — BOMHub 구매입고현황_EVDM (원본 화면 2003774 / FrmPDBomHubDelvInQuery_evdm) 웹 재현.
// 조회 전용(READ-ONLY). 원본 SP evdm_SPDBomHubDelvInQuery 는 출력 23컬럼이 고정이지만,
// 정적 하드코딩 대신 meta.columns(런타임 실측)를 기준으로 렌더한다 — SP 개정 시 조용히 깨지는 것을 막기 위함.
//
// 원본 화면의 조회조건(=_TCAPgmControls 실측): 사업부문 / 기종 / 제작호기 From~To / 사양구조 /
//   출하완료제외(체크) / 미입고(체크).
// 웹은 여기에 더해 "기종 또는 제작호기 지정"을 강제한다 — 사업부문 단독은 20만~47만행/19~59초,
// 사양구조를 더해도 22.3만행/57.7초라 브라우저에서 사실상 사용 불가이기 때문
// (근거: docs/bomhub-basic-web/probes/screen_2003774.md §4).
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubDelvIn.module.css';

/** 그리드 표기용 컬럼 캡션 — 원본 _TCAPgmSheets(2003774) 실측 Title 그대로. 없는 키는 키명을 그대로 쓴다. */
const COL_CAPTION = {
  OrderInfoSeq: 'OrderInfoSeq', BizUnit: 'BizUnit', SpecSeq: 'SpecSeq',
  ProdPlanSeq: '생산계획코드', ProdPlanNo: '생산계획번호',
  ModelSeq: 'ModelSeq', ModelName: '기종', SerialNo: '제작호기', DvSerialNo: '출하호기',
  SpecSerl: 'SpecSerl', SpecDetailName: '관리그룹', SpecDetailNameK: '사양설명',
  BomOrderSeq: 'BomOrderSeq', BomOrderSerl: 'BomOrderSerl',
  TopItemNo: '사양품번', AssyItemNo: '상위품번', ItemNo: '자재번호',
  OrderQty: '총소요수량', DelvInQty: '입고진행수량', NonDelvInQty: '미입고수량',
  RequestDate: '구매계획일자', ProcTypeName: 'POP공정흐름명', PartYN: '미입고',
};
/**
 * 원본 그리드의 **실제 표시 순서** — `_TCAPgmSheets`(PgmSeq=2003774) 의 `Col` 컬럼 오름차순 실측.
 *
 * ⚠ 정의 순번인 `ColSeq` 가 아니라 표시 위치인 `Col` 이 기준이다.
 *   처음에 `ColSeq` 로 대조해 "23열 중 22열 불일치"라는 잘못된 결론을 냈다.
 *   `Col` 로 다시 맞춰보니 SP 반환 순서와 **22열이 이미 일치**했고, 실제 차이는
 *   `PartYN` 한 열뿐이었다(원본은 맨 끝 Col=25, SP는 NonDelvInQty 바로 뒤).
 *   → 이 배열로 고정해 원본과 100% 같은 순서로 렌더한다.
 *
 * 여기에 없는 컬럼(SP 개정으로 신설 등)은 목록 뒤에 SP 반환 순서대로 붙는다 — 조용히 사라지지 않게.
 */
const ORIGINAL_COL_ORDER = [
  'OrderInfoSeq', 'BizUnit', 'SpecSeq', 'ProdPlanSeq', 'ProdPlanNo', 'ModelSeq', 'ModelName',
  'SerialNo', 'DvSerialNo', 'SpecSerl', 'SpecDetailName', 'SpecDetailNameK',
  'BomOrderSeq', 'BomOrderSerl', 'TopItemNo', 'AssyItemNo', 'ItemNo',
  'OrderQty', 'DelvInQty', 'NonDelvInQty', 'RequestDate', 'ProcTypeName', 'PartYN',
];

/**
 * 원본이 **실제로 숨기는** 컬럼 — `_TCAPgmSheets.ControlKey` 에 `HID` 가 붙은 열의 실측 결과.
 *
 * ⚠ R04 QA(NEW-H2): 이전 7개는 "Seq 류는 내부키니까 숨기자"는 **내 추측**이었다. 실측은 **9개**이고
 *   `ProdPlanSeq`(생산계획코드)·`PartYN`(미입고) 2개가 빠져 있었다.
 *   그 결과 원본은 14열을 보여주는데 웹은 16열을 보여줬다 — 내부키가 화면에 노출됐다.
 *   → 추측을 버리고 원본 `HID` 실측치로 교체한다. 판단 기준은 "내가 보기에 내부키인가"가 아니라
 *     "원본이 숨기는가"다.
 *
 * 출처: 운영 메타 `ERP-DB-MAIN` / `EVDMCommon` 실측 (2026-07-28).
 *   개발 메타(`ERP-DEV`/`EVDMDEVCommon`)와 `_TCAPgm*` 4테이블 전수 대조 결과 **차이 0건**이라
 *   두 곳 값이 같지만, 근거는 운영 기준으로 표기한다.
 */
const HIDDEN_BY_DEFAULT = new Set([
  'OrderInfoSeq', 'BizUnit', 'SpecSeq', 'ProdPlanSeq', 'ModelSeq',
  'SpecSerl', 'BomOrderSeq', 'BomOrderSerl', 'PartYN',
]);
const NUM_COLS = new Set(['OrderQty', 'DelvInQty', 'NonDelvInQty']);

function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}
/** yyyymmdd → yyyy-mm-dd (그 외 형식은 원문 유지) */
function fmtYmd(v) {
  const s = String(v ?? '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

export default function BomHubDelvInPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(null);
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfo, setOrderInfo] = useState([]);
  const [modelSeq, setModelSeq] = useState('');
  const [serialFrom, setSerialFrom] = useState('');
  const [serialTo, setSerialTo] = useState('');
  // ★ 원본 화면 기본값 준수: _TCAPgmControls(2003774).txtInOutCheckYN.DefaultValue = '1'
  //   원본은 '출하완료제외'가 체크된 상태로 열린다. 이 값 하나로 행수가 77~90% 달라진다
  //   (BizUnit=2 단독 467,513 → 107,880 / ERL18C 18,727 → 1,818).
  //   초판에서 false로 둔 것은 원본 기본값 미확인에 의한 오류였다.
  const [inOutCheckYN, setInOutCheckYN] = useState(true);
  const [partYN, setPartYN] = useState(false);
  const [showAllCols, setShowAllCols] = useState(false);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 사업부문 + 사양구조 (기존 검증된 공용 엔드포인트 재사용)
  useEffect(() => {
    fetch('/api/bom-hub-query/spec-structures')
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) return setError(j.error);
        setSpecs(j.data.rows);
        if (j.data.rows.length > 0) setBizUnit(j.data.rows[0].BizUnit);
      })
      .catch(() => setError('사양구조 조회 실패'));
  }, []);

  // 사양구조 선택 시 기종/호기 후보 로드
  useEffect(() => {
    if (!bizUnit || !specSeq) { setOrderInfo([]); return; }
    const q = new URLSearchParams({ division: 'general', bizUnit: String(bizUnit), specSeq: String(specSeq) });
    fetch(`/api/bom-hub-query/order-info?${q}`)
      .then((r) => r.json())
      .then((j) => setOrderInfo(j.ok ? j.data.rows : []))
      .catch(() => setOrderInfo([]));
  }, [bizUnit, specSeq]);

  const bizUnits = useMemo(
    () => [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()],
    [specs],
  );
  const specRows = useMemo(() => specs.filter((s) => s.BizUnit === bizUnit), [specs, bizUnit]);
  const models = useMemo(
    () => [...new Map(orderInfo.map((o) => [o.ModelSeq, o.ModelName])).entries()],
    [orderInfo],
  );

  // 유효한 좁힘 조건은 기종·제작호기뿐 — 사양구조(SpecSeq)는 22.3만행/57.7초로 좁힘 효과가 없어 제외한다
  // (근거: docs/bomhub-basic-web/probes/screen_2003774.md §4)
  //
  // ★ 호기는 정규화(#제거) 후 From·To 둘 다 있어야 유효하다. API 가드와 반드시 동일 규칙일 것.
  //   SP 원문: @SerialNoFrom = REPLACE(@SerialNoFrom,'#','') 후
  //            (@SerialNoFrom='' OR REPLACE(A.SerialNo,'#','') >= @SerialNoFrom)
  //   → '#'만 넣으면 조건이 사라지고(467,519행/48.6초), From만 넣으면 하한만 걸려 99.7%가 통과한다.
  //   QA R01 지적1에서 두 우회 모두 재현 확증됨.
  // ⚠ API(list.ts)와 **반드시 같은 규칙**. 전각 `＃`(U+FF03) 우회(R02 QA High) 대응으로
  //   "SP와 같게 지우기"를 포기하고 입력 화이트리스트로 전환했다. 판정용이며 전송값은 원본 그대로.
  const normalizeSerial = (s) =>
    String(s ?? '').normalize('NFKC').replace(/[^0-9A-Za-z가-힣_-]/g, '').trim();
  const serialFromN = normalizeSerial(serialFrom);
  const serialToN = normalizeSerial(serialTo);
  const hasSerialRange = serialFromN !== '' && serialToN !== '';
  const hasNarrow = Boolean(modelSeq) || hasSerialRange;

  const visibleCols = useMemo(() => {
    const cols = result?.meta.columns ?? [];
    // 원본 그리드(_TCAPgmSheets.Col) 순서로 재배열. 원본에 없는 컬럼은 뒤에 SP 순서대로 유지한다.
    const known = ORIGINAL_COL_ORDER.filter((c) => cols.includes(c));
    const extra = cols.filter((c) => !ORIGINAL_COL_ORDER.includes(c));
    const ordered = [...known, ...extra];
    return showAllCols ? ordered : ordered.filter((c) => !HIDDEN_BY_DEFAULT.has(c));
  }, [result, showAllCols]);

  const onQuery = () => {
    if (!bizUnit) { setError('사업부문을 선택하세요'); return; }
    if (!hasNarrow) {
      setError(
        (serialFrom || serialTo) && !hasSerialRange
          ? (serialFromN === '' && serialToN === ''
              ? "제작호기가 '#' 뿐이라 조건으로 성립하지 않습니다 — 호기 번호를 입력하세요"
              : '제작호기는 시작~끝을 모두 입력하세요 (범위 비교라 한쪽만으로는 걸러지지 않습니다)')
          : '기종 또는 제작호기(시작~끝)를 지정하세요 (사업부문·사양구조만으로는 22만행 이상이라 차단됩니다)',
      );
      return;
    }
    setLoading(true); setError(null);
    const q = new URLSearchParams({ bizUnit: String(bizUnit) });
    if (specSeq) q.set('specSeq', String(specSeq));
    if (modelSeq) q.set('modelSeq', String(modelSeq));
    if (serialFrom) q.set('serialNoFrom', serialFrom);
    if (serialTo) q.set('serialNoTo', serialTo);
    // ★ 체크박스는 **항상 명시 전송**한다. 이전처럼 체크일 때만 보내면,
    //   API가 "키 없음 = 원본 기본값('1')"으로 해석하므로 **해제가 무시된다**.
    //   (원본 기본값 반영은 API 쪽 toFlag(…, '1') 의 책임이고, 화면은 현재 상태를 그대로 보낸다.)
    q.set('inOutCheckYN', inOutCheckYN ? '1' : '0');
    q.set('partYN', partYN ? '1' : '0');

    fetch(`/api/bom-hub-delvin/list?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setResult({ rows: j.data.rows, meta: j.meta });
        else { setError(j.error); setResult(null); }
      })
      .catch(() => { setError('조회 실패'); setResult(null); })
      .finally(() => setLoading(false));
  };

  return (
    <>
      <Head><title>BOMHub 구매입고현황</title></Head>
      <div className={styles.layout}>
        <h1 className={styles.title}>
          BOMHub 구매입고현황
          <span className={styles.origin}>원본 2003774 · FrmPDBomHubDelvInQuery_evdm · 조회 전용</span>
        </h1>

        <div className={styles.filterBar}>
          <label>사업부문{' '}
            <select
              value={bizUnit ?? ''}
              onChange={(e) => { setBizUnit(Number(e.target.value)); setSpecSeq(''); setModelSeq(''); setResult(null); }}
            >
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>

          <label>사양구조{' '}
            <select value={specSeq} onChange={(e) => { setSpecSeq(e.target.value); setModelSeq(''); setResult(null); }}>
              <option value="">전체</option>
              {specRows.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
            </select>
          </label>

          <label>기종{' '}
            <select value={modelSeq} onChange={(e) => { setModelSeq(e.target.value); setResult(null); }} disabled={!models.length}>
              <option value="">{models.length ? '전체' : '사양구조 먼저 선택'}</option>
              {models.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>

          <label>제작호기{' '}
            <input className={styles.serial} value={serialFrom} placeholder="From"
              onChange={(e) => { setSerialFrom(e.target.value); setResult(null); }} list="serialList" />
          </label>
          <label>~{' '}
            <input className={styles.serial} value={serialTo} placeholder="To"
              onChange={(e) => { setSerialTo(e.target.value); setResult(null); }} list="serialList" />
          </label>
          <datalist id="serialList">
            {[...new Set(orderInfo.map((o) => o.SerialNo).filter(Boolean))].map((s) => <option key={s} value={s} />)}
          </datalist>

          {/* ★ 라벨은 원본 `_TCAPgmControls.ControlCaption` 실측치를 그대로 쓴다(R02 QA 지적13).
              이전에 '미입고만'으로 임의 각색해, 같은 화면의 그리드 헤더('미입고')와 표기가 갈렸다.
              원본 실측: txtInOutCheckYN='출하완료제외' / txtPartYN='미입고' */}
          <label className={styles.check}>
            <input type="checkbox" checked={inOutCheckYN} onChange={(e) => { setInOutCheckYN(e.target.checked); setResult(null); }} />
            출하완료제외
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={partYN} onChange={(e) => { setPartYN(e.target.checked); setResult(null); }} />
            미입고
          </label>

          <button type="button" onClick={onQuery} disabled={loading || !bizUnit || !hasNarrow}>조회</button>
        </div>

        {!hasNarrow && (
          <div className={styles.hint}>
            <b>기종</b> 또는 <b>제작호기(시작~끝)</b>를 지정해야 조회할 수 있습니다.
            사업부문·사양구조만으로는 22만~47만행(30~59초)이라 서버에서 차단합니다.
            제작호기는 <b>시작·끝을 모두</b> 입력해야 합니다 — 원본 SP가 범위(<code>&gt;=</code>/<code>&lt;=</code>)로 비교하고 <code>#</code>을 제거하기 때문입니다.
          </div>
        )}

        {error && <div className={styles.error}>{error}</div>}
        {loading && <div className={styles.loading}><span className={styles.spinner} /> 조회 중… (조건에 따라 수 초 소요)</div>}

        {!loading && result && (
          <>
            {/* atCap=true 면 SP의 TOP N 상한에 **도달**했다는 뜻이다.
                ⚠ R02 QA 지적6: 이전 표기 "N행 이상"은 **총건수가 정확히 N일 때 거짓**이 된다
                   (SP가 TOP N 으로 자르므로 "딱 N행"인지 "N행 초과"인지 구분할 방법이 없다).
                   그래서 단정하지 않고 "상한 도달 · 실제 건수는 알 수 없음"으로 사실만 적는다. */}
            <div className={styles.metaBar}>
              {result.meta.atCap ? (
                <>
                  <b>{result.meta.rowCount.toLocaleString()}행 (조회 상한 도달)</b>
                  <span className={styles.warn}>
                    {' '}· 전체 건수는 알 수 없습니다 — 상한({result.meta.capN.toLocaleString()}행)에서
                    잘렸으므로 실제로는 이 수이거나 더 많습니다. 조건을 더 좁히세요
                  </span>
                </>
              ) : (
                <>총 {result.meta.rowCount.toLocaleString()}행</>
              )}
              {' '}· {result.meta.columns.length}열 · 조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
              <label className={styles.colToggle}>
                <input type="checkbox" checked={showAllCols} onChange={(e) => setShowAllCols(e.target.checked)} />
                내부키 컬럼 표시
              </label>
            </div>

            {result.rows.length === 0 ? (
              <div className={styles.empty}>해당 조건의 구매입고 데이터가 없습니다</div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead>
                    <tr>{visibleCols.map((c) => <th key={c}>{COL_CAPTION[c] ?? c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r, i) => (
                      <tr key={`${r.BomOrderSeq}-${r.BomOrderSerl}-${i}`}>
                        {visibleCols.map((c) => (
                          <td key={c} className={NUM_COLS.has(c) ? styles.num : undefined}>
                            {NUM_COLS.has(c) ? fmtNum(r[c]) : c === 'RequestDate' ? fmtYmd(r[c]) : r[c]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
