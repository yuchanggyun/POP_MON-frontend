// /ebom-summary-plm3 — Summarized 설계BOM조회PLM3th_evdm (원본 2003548) 웹 재현.
// 조회 전용(READ-ONLY). 원본 SP 를 그대로 호출한다(_WEB 사본 없음).
//
// ★ 1세대 화면(/ebom-summary, 2003393)과 그리드·조회조건이 동일하다. 다른 것은 셋뿐이다:
//     ① 소스가 PLM 3세대 인터페이스(EVDM_TPPLM_EBOM_THIRD_IF)
//     ② **지원 사업부문 10개**(1세대 12개 — 17·33 없음). 미지원은 API 가 400 으로 거절한다
//     ③ 더 가볍다(운영 최악 1.5초/272행 vs 1세대 3.9초/2,470행)
//   ⚠ 3세대는 1세대의 부분집합이다. 여기서 안 보이면 1세대 화면을 확인해야 한다.
//
// 원본 구조(_TCAPgmControls/_TCAPgmSheets 실측):
//   조회조건 2개 — 제품번호(txtItemNo) / 사업부문(txtSBizUnit, CodeHelp 10003). DefaultValue 설정 0건.
//   그리드 37열(숨김 13 → 표시 24). SP 는 30열을 준다.
//
// ★ 원본도 6열이 항상 빈칸이다 — 결함이 아니다.
//   그리드에 정의됐지만 SP 가 주지 않는 열: ItemEngName, ItemEngSName, ItemRemark, Location,
//   SrartDate, EndDate. K-System 그리드는 SP 미제공 컬럼을 공백으로 둔다.
//   (초판 probe 가 "37↔30 불일치 = 결함"으로 단정했다가 철회한 항목이며, 이번에 실측으로 확정했다.)
//   → 웹도 **원본과 똑같이** 이 6열을 자리만 두고 비운다. 임의로 빼면 원본과 다른 화면이 된다.
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import styles from './EbomSummaryPlm3.module.css';

/**
 * 원본 그리드 표시열 24개 — `_TCAPgmSheets`(2003393) 의 `Col` 오름차순 실측에서 HID 13개를 뺀 것.
 * `sp:false` 는 **SP 가 주지 않아 원본에서도 빈칸인 열**이다(지우지 말 것 — 원본 재현이 목적).
 */
const GRID_COLS = [
  { key: 'BOMLevel', label: 'BOM레벨' },
  { key: 'ItemName', label: '자재명' },
  { key: 'ItemNo', label: '자재번호' },
  { key: 'MAXITEMNO', label: '자재번호최신' },
  { key: 'Spec', label: '자재규격' },
  { key: 'ItemSName', label: '자재약명' },
  { key: 'ItemEngName', label: '자재영문명', sp: false },
  { key: 'ItemEngSName', label: '자재영문약명', sp: false },
  { key: 'ItemRemark', label: '자재비고', sp: false },
  { key: 'UnitName', label: '단위' },
  { key: 'AssetName', label: '품목자산분류' },
  { key: 'Qty', label: '총소요량', num: true },
  { key: 'Price', label: '재고단가', num: true },
  { key: 'Amt', label: '재고금액', num: true },
  { key: 'Location', label: '소재지', sp: false },
  { key: 'Remark', label: '비고' },
  { key: 'SrartDate', label: '적용시작일', sp: false },   // ★ 원본 오타(Srart) 그대로 — 고치면 매칭 실패
  { key: 'EndDate', label: '적용종료일', sp: false },
  { key: 'PurPrice', label: '구매단가', num: true },
  { key: 'PurAmt', label: '구매금액', num: true },
  { key: 'PurCustName', label: '거래처' },
  { key: 'CurrName', label: '통화' },
  { key: 'StkQty', label: '현재고', num: true },
  { key: 'LocationNo', label: 'LocationNo' },
];

/** SP 는 주지만 원본 그리드에 없는 열 — 기본 숨김, 토글로 노출한다(원본 재현 우선). */
const SP_EXTRA = ['NeedQty1', 'Chknum', 'ParentRev', 'ChildRev', 'POYn', 'PDYn', 'ParentPartNo', 'PartYN', 'FigNo'];

function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 3 }) : String(v);
}

/**
 * BOM 전개 깊이 — `BOMLevel` 은 **숫자가 아니라 계층 경로 문자열**이다(운영 실측).
 *
 *   '01' → 0단계 / '01-01' → 1단계 / '01-02-01' → 2단계 …
 *
 * ⚠ 초판은 `Number(r.BOMLevel)` 로 깊이를 계산했다. `'01'` 은 우연히 1이 되지만
 *   `'01-02'` 는 **NaN** 이라 들여쓰기가 통째로 깨진다. 스모크의 타입 assert 가 이걸 잡았다.
 *   → 하이픈 개수로 센다.
 */
function bomDepth(v) {
  const s = String(v ?? '').trim();
  if (!s) return 0;
  return s.split('-').length - 1;
}

export default function EbomSummaryPlm3Page() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(null);
  const [itemNo, setItemNo] = useState('');
  const [showExtra, setShowExtra] = useState(false);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 사업부문 목록 — 기존 검증된 공용 엔드포인트 재사용(코드도움 10003 과 같은 모집단).
  useEffect(() => {
    fetch('/api/bom-hub-query/spec-structures')
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) return setError(j.error);
        setSpecs(j.data.rows);
        if (j.data.rows.length > 0) setBizUnit(j.data.rows[0].BizUnit);
      })
      .catch(() => setError('사업부문 조회 실패'));
  }, []);

  const bizUnits = useMemo(
    () => [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()],
    [specs],
  );

  const cols = useMemo(() => {
    const base = GRID_COLS;
    if (!showExtra) return base;
    const present = SP_EXTRA.filter((k) => (result?.meta.columns ?? []).includes(k));
    return [...base, ...present.map((k) => ({ key: k, label: k, extra: true }))];
  }, [showExtra, result]);

  const onQuery = () => {
    if (!bizUnit) { setError('사업부문을 선택하세요'); return; }
    if (!itemNo.trim()) { setError('제품번호를 입력하세요'); setResult(null); return; }
    setLoading(true); setError(null);
    const q = new URLSearchParams({ itemNo: itemNo.trim(), bizUnit: String(bizUnit) });
    fetch(`/api/ebom-summary-plm3/list?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setResult(j);
        else { setError(j.error); setResult(null); }
      })
      .catch(() => { setError('조회 실패'); setResult(null); })
      .finally(() => setLoading(false));
  };

  return (
    <>
      <Head><title>Summarized 설계BOM조회 (PLM3세대)</title></Head>
      <div className={styles.layout}>
        <h1 className={styles.title}>
          Summarized 설계BOM조회 <span className={styles.gen}>PLM 3세대</span>
          <span className={styles.origin}>원본 2003548 · FrmPDSummarizedEBOM_PLM3th_evdm · 조회 전용</span>
        </h1>

        <div className={styles.filterBar}>
          <label>사업부문{' '}
            <select
              value={bizUnit ?? ''}
              onChange={(e) => { setBizUnit(Number(e.target.value)); setResult(null); setError(null); }}
            >
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>

          <label>제품번호{' '}
            <input
              className={styles.itemNo}
              value={itemNo}
              placeholder="정확한 제품번호"
              onChange={(e) => { setItemNo(e.target.value); setResult(null); setError(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') onQuery(); }}
            />
          </label>

          <button type="button" onClick={onQuery} disabled={loading || !bizUnit || !itemNo.trim()}>조회</button>
        </div>

        {!result && !error && !loading && (
          <div className={styles.hint}>
            <b>제품번호</b>를 입력하고 조회하세요. 설계BOM을 하위 레벨까지 전개해 보여줍니다.
            이 화면은 <b>부분검색을 지원하지 않습니다</b> — 원본 SP가 제품번호를 정확히 일치로만 찾습니다.
            결과가 없다면 <b>사업부문</b>이 다르거나, 해당 품번이 <b>PLM 3세대에 아직 없는</b> 것일 수 있습니다 —
            그 경우 <a href="/ebom-summary">1세대 화면</a>에서 조회하세요.
          </div>
        )}

        {error && <div className={styles.error}>{error}</div>}
        {loading && <div className={styles.loading}><span className={styles.spinner} /> BOM 전개 중…</div>}

        {!loading && result && (
          <>
            <div className={styles.metaBar}>
              총 <b>{result.meta.rowCount.toLocaleString()}행</b>
              {' '}· 조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
              {' '}· PLM 구분 <code>{result.meta.bizGroup}</code>
              <label className={styles.colToggle}>
                <input type="checkbox" checked={showExtra} onChange={(e) => setShowExtra(e.target.checked)} />
                원본에 없는 SP 컬럼 표시
              </label>
            </div>

            {result.meta.rowCount === 0 ? (
              <div className={styles.empty}>
                해당 제품번호의 설계BOM이 없습니다.
                <div className={styles.emptyHint}>
                  제품번호가 정확한지, <b>사업부문</b>이 맞는지 확인하세요.
                  PLM 3세대는 1세대의 부분집합이라 여기 없는 품번이 있습니다 —
                  <a href="/ebom-summary">1세대 화면</a>에서 다시 조회해 보세요.
                </div>
              </div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead>
                    <tr>{cols.map((c) => (
                      <th key={c.key} className={c.extra ? styles.extraCol : undefined}>{c.label}</th>
                    ))}</tr>
                  </thead>
                  <tbody>
                    {result.data.rows.map((r, i) => (
                      <tr key={`${r.ItemSeq ?? r.ItemNo}-${i}`}>
                        {cols.map((c) => (
                          <td
                            key={c.key}
                            className={[c.num ? styles.num : '', c.sp === false ? styles.blankCol : ''].filter(Boolean).join(' ')}
                            // BOM 깊이만큼 들여쓰기 — 전개 구조가 보이게 한다(원본은 레벨 문자열만 표시).
                            // BOMLevel 은 '01-02-01' 형태의 계층 경로다. bomDepth() 주석 참조.
                            style={c.key === 'ItemName' ? { paddingLeft: `${8 + bomDepth(r.BOMLevel) * 12}px` } : undefined}
                          >
                            {c.num ? fmtNum(r[c.key]) : r[c.key] ?? ''}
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
