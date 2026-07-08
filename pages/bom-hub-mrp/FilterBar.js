// 조회조건 7종 — 원본 컨트롤 실측 그대로 (사업부문/사양구조 필수 표시, agent1 §5 매핑)
import styles from './BomHubMrp.module.css';
import { SERCH_FLAGS } from '../../lib/mrpCodes.mjs';

export default function FilterBar({ filters, onChange, combos = { bizUnits: [], specs: [] }, onSearch, onPickCreator, loading }) {
  const set = (k, v) => onChange({ ...filters, [k]: v });
  return (
    <div className={styles.filterBar}>
      <div className={styles.filterItem}>
        <label>사업부문</label>
        <select value={filters.bizUnit}
          onChange={(e) => onChange({ ...filters, bizUnit: Number(e.target.value), specSeq: 0 })}>
          {(combos.bizUnits ?? []).map((b) => <option key={b.BizUnit} value={b.BizUnit}>{b.BizUnitName}</option>)}
        </select>
      </div>
      <div className={styles.filterItem}>
        <label>사양구조</label>
        <select value={filters.specSeq} onChange={(e) => set('specSeq', Number(e.target.value))}>
          <option value={0}>— 선택 —</option>
          {(combos.specs ?? []).map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
        </select>
      </div>
      <div className={styles.filterItem}>
        <label className={styles.opt}>MRP번호</label>
        <input value={filters.orderSeq || ''} onChange={(e) => set('orderSeq', e.target.value.replace(/\D/g, ''))} />
      </div>
      <div className={styles.filterItem}>
        <label className={styles.opt}>MRP생성월</label>
        <input placeholder="YYYYMM" maxLength={6} value={filters.monthly || ''}
          onChange={(e) => set('monthly', e.target.value.replace(/\D/g, ''))} />
      </div>
      <div className={styles.filterItem}>
        <label className={styles.opt}>생성자</label>
        {/* 선택 상태에서 클릭 = 해제, 미선택 상태에서 클릭 = 검색 모달 */}
        <span className={styles.userChip}
          onClick={() => (filters.createUser
            ? onChange({ ...filters, createUser: 0, createUserName: '' })
            : onPickCreator())}>
          {filters.createUserName ? `${filters.createUserName} ✕` : '전체'}
        </span>
      </div>
      <div className={styles.filterItem}>
        <label className={styles.opt}>생성일</label>
        <input type="date" value={filters.fromDate || ''} onChange={(e) => set('fromDate', e.target.value)} />
        <span>~</span>
        <input type="date" value={filters.toDate || ''} onChange={(e) => set('toDate', e.target.value)} />
      </div>
      <div className={styles.filterItem}>
        <label className={styles.opt}>확정</label>
        <select value={filters.serchFlag} onChange={(e) => set('serchFlag', Number(e.target.value))}>
          {SERCH_FLAGS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      <button className={styles.primaryBtn} disabled={loading || !filters.bizUnit || !filters.specSeq} onClick={onSearch}>
        {loading ? '조회 중…' : '조회'}
      </button>
    </div>
  );
}
