// 상단 툴바 — 화면명 + 모드 배지 + (점프 모드) 담당자 UserSeq 입력 + 저장(생성) + buyreq 복귀 + 게이트 배지.
// 저장은 writeEnabled+userSeq>0+점프행>0일 때만 활성(게이트 OFF면 disabled). 게이트 배지는 status API 결과.
import styles from './SlInvoice.module.css';

export default function Toolbar({
  mode, jumpCount = 0, writeEnabled, loading,
  userSeq = 0, onUserSeq, busy = false, rowCount = 0, onCreate, headerEmpSeq = 0,
}) {
  const modeLabel = mode === 'jump' ? `점프 수신 ${jumpCount.toLocaleString()}건` : '단독 조회';
  const userOk = Number.isInteger(userSeq) && userSeq > 0;
  const empOk = Number.isInteger(headerEmpSeq) && headerEmpSeq > 0; // ord8 활성게이트 무장 — EmpSeq=0이면 창고담당자 통제 OFF
  const saveDisabled = !writeEnabled || busy || !userOk || rowCount === 0 || !empOk; // 게이트 OFF면 항상 disabled

  return (
    <div className={styles.toolbar}>
      <span className={styles.title}>거래명세서</span>
      <span className={styles.modeBadge}>
        {modeLabel}{loading ? ' · 조회 중…' : ''}{busy ? ' · 처리 중…' : ''}
      </span>

      <span className={styles.toolbarSpacer} />

      {mode === 'jump' && (
        <span className={styles.userField} title="쓰기 실행 담당자(UserSeq) — 양의 정수">
          담당자
          <input type="number" min="1" step="1" value={userSeq || ''} placeholder="UserSeq"
                 disabled={!writeEnabled}
                 onChange={(e) => onUserSeq(e.target.value === '' ? 0 : Math.floor(Number(e.target.value)) || 0)} />
        </span>
      )}

      {/* 저장(생성) — 게이트 OFF/미로그/처리중/행0이면 disabled. onCreate가 ex1 가드+사전통제+확인 후 POST 실행. */}
      <button type="button" className={`${styles.toolbarBtn} ${styles.toolbarBtnPrimary}`}
              onClick={onCreate} disabled={saveDisabled}
              title={writeEnabled ? '점프 라인으로 거래명세서 생성' : '쓰기 게이트 OFF — 조회 전용'}>
        저장{rowCount ? ` (${rowCount})` : ''}
      </button>

      <a className={styles.backLink} href="/bom-hub-buyreq">← buyreq로 돌아가기</a>

      <span className={writeEnabled ? styles.gateOn : styles.gateOff}>
        {writeEnabled ? '쓰기 활성 (INVOICE_WRITE_ENABLED)' : '조회 전용 — 쓰기 게이트 OFF'}
      </span>
    </div>
  );
}
