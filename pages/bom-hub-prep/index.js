// BOMHub 투입준비 현황판 (Phase 1 — 조회전용)
// 설계: docs/superpowers/specs/2026-07-15-bomhub-prep-tracker-design.md
import { useState, useEffect, useCallback, useRef } from 'react';
import UnitList from './UnitList';
import UnitDetail from './UnitDetail';
import PendingView from './PendingView';
import s from './BomHubPrep.module.css';

const DEFAULT_BIZ_UNIT = 1;    // CPT
const DEFAULT_SPEC_SEQ = 2002055; // BOOM PUMP

export default function BomHubPrepPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(DEFAULT_BIZ_UNIT);
  const [specSeq, setSpecSeq] = useState(DEFAULT_SPEC_SEQ);
  const [tab, setTab] = useState('units'); // 'units' | 'pending'
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [error, setError] = useState('');
  const specsReqSeq = useRef(0);

  useEffect(() => {
    const seq = ++specsReqSeq.current; // 이 요청의 토큰 — 응답 도착 시 최신 요청만 상태 반영
    fetch('/api/bom-hub/spec-structures')
      .then((r) => r.json())
      .then((j) => {
        if (seq !== specsReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) setSpecs(j.data.rows || []); else setError(j.error);
      })
      .catch(() => {
        if (seq !== specsReqSeq.current) return;
        setError('사양구조 목록 조회 실패');
      });
  }, []);

  const onPickSpec = useCallback((e) => {
    const [bu, ss] = e.target.value.split('|').map(Number);
    setBizUnit(bu); setSpecSeq(ss); setSelectedUnit(null);
  }, []);

  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>BOMHub 투입준비 현황</h1>
        <select className={s.select} value={`${bizUnit}|${specSeq}`} onChange={onPickSpec}>
          {specs.map((sp) => (
            <option key={`${sp.BizUnit}|${sp.SpecSeq}`} value={`${sp.BizUnit}|${sp.SpecSeq}`}>
              {sp.BizUnitName} / {sp.SpecName}
            </option>
          ))}
        </select>
        <nav className={s.tabs}>
          <button className={tab === 'units' ? s.tabOn : s.tab}
                  onClick={() => { setTab('units'); setSelectedUnit(null); }}>호기별</button>
          <button className={tab === 'pending' ? s.tabOn : s.tab}
                  onClick={() => setTab('pending')}>구매 미조치</button>
        </nav>
      </header>

      {error && <p className={s.error}>{error}</p>}

      {tab === 'units' && !selectedUnit && (
        <UnitList bizUnit={bizUnit} specSeq={specSeq} onSelect={setSelectedUnit} />
      )}
      {tab === 'units' && selectedUnit && (
        <UnitDetail bizUnit={bizUnit} specSeq={specSeq} unit={selectedUnit}
                    onBack={() => setSelectedUnit(null)} />
      )}
      {tab === 'pending' && <PendingView bizUnit={bizUnit} specSeq={specSeq} />}
    </div>
  );
}
