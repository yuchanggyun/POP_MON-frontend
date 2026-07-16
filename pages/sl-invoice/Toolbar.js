// 상단 툴바 — 화면명 + 모드 배지 + 저장(생성) + buyreq 복귀 + 게이트 배지.
// Task 6은 읽기 전용 — 저장 버튼은 자리를 잡되 **항상 disabled**(쓰기 배선은 Task 9).
// 게이트 배지는 status API 결과(T8까지 리터럴 false → "조회 전용 — 쓰기 게이트 OFF").
import styles from './SlInvoice.module.css';

export default function Toolbar({ mode, jumpCount = 0, writeEnabled, loading, rowCount = 0 }) {
  const modeLabel = mode === 'jump' ? `점프 수신 ${jumpCount.toLocaleString()}건` : '단독 조회';

  return (
    <div className={styles.toolbar}>
      <span className={styles.title}>거래명세서</span>
      <span className={styles.modeBadge}>
        {modeLabel}{loading ? ' · 조회 중…' : ''}
      </span>

      <span className={styles.toolbarSpacer} />

      {/* 저장(생성) — Task 6은 읽기 배선이라 무조건 disabled. 활성화는 Task 9(쓰기 실행기 배선). */}
      <button type="button" className={`${styles.toolbarBtn} ${styles.toolbarBtnPrimary}`}
              disabled title="Task 9에서 활성">
        저장{rowCount ? ` (${rowCount})` : ''}
      </button>

      <a className={styles.backLink} href="/bom-hub-buyreq">← buyreq로 돌아가기</a>

      <span className={writeEnabled ? styles.gateOn : styles.gateOff}>
        {writeEnabled ? '쓰기 활성 (INVOICE_WRITE_ENABLED)' : '조회 전용 — 쓰기 게이트 OFF'}
      </span>
    </div>
  );
}
