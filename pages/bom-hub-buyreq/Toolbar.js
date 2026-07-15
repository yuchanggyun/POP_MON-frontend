// 상단 툴바 — 조회·자재생산PBOM조회(읽기전용) + 쓰기 3버튼(env 게이트 뒤) + 점프 3버튼(구매요청·거래명세서는 활성, 나머지 후속 비활성).
// 쓰기 게이트 OFF면 쓰기 버튼 전부 비활성 + "조회 전용" 배지. 담당자 UserSeq는 최소 숫자 입력(MRP UserPicker 대체).
// 구매요청/거래명세서 점프는 쓰기가 아니라 읽기전용 화면 이동이므로 writeEnabled 게이트와 무관 — Sel 선택 건수만으로 활성화.
import styles from './BomHubBuyReq.module.css';

const LATER = '후속 단계에서 활성화'; // 비활성 버튼 공통 툴팁

// 점프(후속) — 구매요청/거래명세서를 제외한 나머지는 렌더만 하고 비활성
const JUMP_BTNS = [
  { key: 'poUser', label: '구매담당자', note: '점프 · 후속' },
];

export default function Toolbar({
  onQuery, canQuery, onAggregate, canAggregate, loading,
  writeEnabled, userSeq, onUserSeq, actions, dirty = {}, mrpCount = 0, busy,
  selCount = 0, onJumpPoReq, onJumpInvoice,
}) {
  const userOk = Number.isInteger(userSeq) && userSeq > 0;
  const wOff = !writeEnabled || busy || !userOk; // 게이트 OFF·미로그·처리중이면 쓰기 전부 잠금

  return (
    <div className={styles.toolbar}>
      <button type="button" className={styles.toolbarBtn}
              onClick={onQuery} disabled={!canQuery || loading} title="선택한 사양구조의 제품/수주정보 다시 조회">
        조회
      </button>
      <button type="button" className={`${styles.toolbarBtn} ${styles.toolbarBtnPrimary}`}
              onClick={onAggregate} disabled={!canAggregate || loading} title="체크한 제품(호기)들의 자재생산BOM을 한 번에 집계 조회">
        자재생산PBOM조회
      </button>

      <span className={styles.userField} title="쓰기 작업의 담당자(UserSeq) — 양의 정수">
        담당자
        <input type="number" min="1" step="1" value={userSeq || ''} placeholder="UserSeq"
               onChange={(e) => onUserSeq(e.target.value === '' ? 0 : Math.floor(Number(e.target.value)) || 0)} />
      </span>

      {/* 쓰기 3액션 — 게이트 OFF면 disabled */}
      <button type="button" className={styles.toolbarBtn}
              onClick={actions?.onProcSave} disabled={wOff || dirty.bom === 0}
              title="편집한 BOM 행의 구매/생산 여부를 저장 (evdm_SPDPBOMProcSave)">
        구매-생산여부저장{dirty.bom ? ` (${dirty.bom})` : ''}
      </button>
      <button type="button" className={styles.toolbarBtn}
              onClick={actions?.onMrpItemSave} disabled={wOff || mrpCount === 0}
              title="체크한 제품(호기)의 MRP 자재집계 실행 (EVDM_SPDBomHubMRPItemSave)">
        MRP자재집계실행{mrpCount ? ` (${mrpCount})` : ''}
      </button>
      <button type="button" className={styles.toolbarBtn}
              onClick={actions?.onOrderInfoSave} disabled={wOff || dirty.order === 0}
              title="편집한 수주정보 행을 저장 (EVDM_SPDSpecOrderInfoCheck→Save)">
        수주정보저장{dirty.order ? ` (${dirty.order})` : ''}
      </button>

      <span className={styles.toolbarSpacer} />

      <button type="button" className={styles.toolbarBtn}
              onClick={onJumpPoReq} disabled={selCount === 0 || busy}
              title="Sel 체크 행을 구매요청으로 점프">
        구매요청{selCount ? ` (${selCount})` : ''}
      </button>
      <button type="button" className={styles.toolbarBtn}
              onClick={onJumpInvoice} disabled={selCount === 0 || busy}
              title="Sel 체크 행을 거래명세서로 점프">
        거래명세서{selCount ? ` (${selCount})` : ''}
      </button>
      {JUMP_BTNS.map((b) => (
        <button key={b.key} type="button" className={styles.toolbarBtn}
                disabled title={`${b.label} — ${LATER} (${b.note})`}>
          {b.label}
        </button>
      ))}
      <span className={writeEnabled ? styles.gateOn : styles.gateOff}>
        {writeEnabled ? '쓰기 활성 (BUYREQ_WRITE_ENABLED)' : '조회 전용 — 쓰기 게이트 OFF'}
      </span>
    </div>
  );
}
