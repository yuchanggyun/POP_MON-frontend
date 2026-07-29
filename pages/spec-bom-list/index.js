// /spec-bom-list — 사양BOM조회_EVDM (원본 화면 2003268 / FrmPDSpecBomStructureList_evdm) 웹 재현.
// 조회 전용(READ-ONLY). 원본 SP 를 그대로 호출한다(_WEB 사본 없음 — 사유는 API 헤더 주석).
//
// 원본 구조(_TCAPgmControls/_TCAPgmSheets 실측):
//   조회조건 2개 — 사업부문(txtSBizUnit) / 기종(txtModel). DefaultValue 설정은 **0건**.
//   그리드 2시트 — 시트161(마스터: 사양구조 목록) / 시트4(디테일: 사양 상세)
//
// ★ 디테일은 [행=사양 상세] × [열=제작호기] 매트릭스다. 최대 276열 × 254행(운영 실측).
//   열이 많아 가로 스크롤이 필수이므로 **사양 정보 열을 좌측 고정**한다.
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import styles from './SpecBomList.module.css';

/** 디테일 좌측 고정열 — 원본 시트4(ControlSeq=4) 의 Col 순서 실측 그대로. */
const ROW_COLS = [
  { key: 'specSerl', label: '사양순번' },
  { key: 'specGroupName', label: '사양그룹명' },
  { key: 'manageCodeName', label: '관리그룹명' },
  { key: 'specDetailName', label: '사양세부명칭' },
  { key: 'specDetailNameK', label: '사양세부한글' },
];

export default function SpecBomListPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(null);
  const [specSeq, setSpecSeq] = useState('');

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 마스터(사양구조) — 기존 검증된 공용 엔드포인트 재사용.
  // 원본 시트161 이 보여주는 것과 같은 목록이며, 이미 운영 배포된 Evdm_SPDSpecMQuery_WEB 을 쓴다.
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

  const bizUnits = useMemo(
    () => [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()],
    [specs],
  );
  const specRows = useMemo(() => specs.filter((s) => s.BizUnit === bizUnit), [specs, bizUnit]);

  // 셀을 좌표로 조회하기 위한 Map — key 는 `${rowIdx}:${colIdx}`.
  // ⚠ 2차원 배열로 펼치지 않는다. 최대 70,104칸 중 값이 있는 것은 23,513개(33.5%)뿐이라
  //   펼치면 대부분 빈 칸인 거대 배열이 생긴다.
  const cellMap = useMemo(() => {
    const m = new Map();
    for (const [r, c, v] of result?.data.cells ?? []) m.set(`${r}:${c}`, v);
    return m;
  }, [result]);

  const onQuery = (nextSpecSeq = specSeq) => {
    if (!bizUnit) { setError('사업부문을 선택하세요'); return; }
    if (!nextSpecSeq) { setError('사양구조를 선택하세요'); setResult(null); return; }
    setLoading(true); setError(null);
    const q = new URLSearchParams({ bizUnit: String(bizUnit), specSeq: String(nextSpecSeq) });
    fetch(`/api/spec-bom-list/detail?${q}`)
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
      <Head><title>사양BOM조회</title></Head>
      <div className={styles.layout}>
        <h1 className={styles.title}>
          사양BOM조회
          <span className={styles.origin}>원본 2003268 · FrmPDSpecBomStructureList_evdm · 조회 전용</span>
        </h1>

        <div className={styles.filterBar}>
          <label>사업부문{' '}
            <select
              value={bizUnit ?? ''}
              onChange={(e) => { setBizUnit(Number(e.target.value)); setSpecSeq(''); setResult(null); setError(null); }}
            >
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>

          {/* 원본은 마스터 그리드에서 행을 선택한다. 웹은 같은 목록을 셀렉트로 제공하고
              선택 즉시 조회한다 — 조회 버튼을 한 번 더 누르게 할 이유가 없다. */}
          <label>사양구조{' '}
            <select
              value={specSeq}
              onChange={(e) => { setSpecSeq(e.target.value); setResult(null); setError(null); if (e.target.value) onQuery(e.target.value); }}
            >
              <option value="">선택하세요</option>
              {specRows.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
            </select>
          </label>

          <button type="button" onClick={() => onQuery()} disabled={loading || !bizUnit || !specSeq}>조회</button>
        </div>

        {!specSeq && (
          <div className={styles.hint}>
            <b>사양구조</b>를 선택하면 상세가 조회됩니다.
            원본 화면과 동일하게, 사양구조를 고르기 전에는 결과가 나오지 않습니다.
          </div>
        )}

        {error && <div className={styles.error}>{error}</div>}
        {loading && <div className={styles.loading}><span className={styles.spinner} /> 조회 중…</div>}

        {!loading && result && (
          <>
            <div className={styles.metaBar}>
              총 <b>{result.meta.rowCount.toLocaleString()}행</b> ×{' '}
              <b>{result.meta.colCount.toLocaleString()}열(제작호기)</b>
              {' '}· 값 {result.meta.cellCount.toLocaleString()}칸(채움률 {result.meta.density}%)
              {' '}· 조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
              {result.meta.colCount > 40 && (
                <span className={styles.warn}> · 열이 많습니다 — 좌우로 스크롤하세요</span>
              )}
            </div>

            {result.meta.rowCount === 0 ? (
              <div className={styles.empty}>해당 사양구조에 등록된 상세가 없습니다</div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead>
                    <tr>
                      {ROW_COLS.map((c, i) => (
                        <th key={c.key} className={styles.fixed} style={{ left: `${i * 120}px` }}>{c.label}</th>
                      ))}
                      {result.data.columns.map((c) => (
                        <th key={c.colIdx} className={styles.serialCol} title={c.titleSeq}>{c.title}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.data.rows.map((r) => (
                      <tr key={r.rowIdx}>
                        {ROW_COLS.map((c, i) => (
                          <td key={c.key} className={styles.fixed} style={{ left: `${i * 120}px` }}>{r[c.key]}</td>
                        ))}
                        {result.data.columns.map((c) => {
                          const v = cellMap.get(`${r.rowIdx}:${c.colIdx}`);
                          return <td key={c.colIdx} className={v ? styles.cell : styles.cellEmpty}>{v ?? ''}</td>;
                        })}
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
