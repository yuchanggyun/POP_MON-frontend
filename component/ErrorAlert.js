import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../styles/design-tokens';

/**
 * ErrorAlert - 에러 알림 컴포넌트
 * @param {Object} props
 * @param {string} props.message - 에러 메시지
 * @param {Function} props.onDismiss - 닫기 콜백 (선택)
 */
export default function ErrorAlert({ message, onDismiss }) {
  if (!message) return null;

  const containerStyle = {
    padding: `${SPACING.sm + 2}px ${SPACING.md + 2}px`,
    background: COLORS.error.bg,
    border: `1.5px solid ${COLORS.error.border}`,
    borderRadius: RADIUS.md,
    color: COLORS.error.main,
    fontSize: FONT_SIZE.sm - 1,
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  };

  const messageStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.xs,
  };

  const dismissButtonStyle = {
    background: 'transparent',
    border: 'none',
    color: COLORS.error.main,
    cursor: 'pointer',
    padding: SPACING.xs,
    fontSize: FONT_SIZE.md,
    lineHeight: 1,
  };

  return (
    <div style={containerStyle} role="alert" aria-live="assertive">
      <span style={messageStyle}>
        <span aria-hidden="true">⚠️</span>
        {message}
      </span>
      {onDismiss && (
        <button
          style={dismissButtonStyle}
          onClick={onDismiss}
          aria-label="알림 닫기"
        >
          ×
        </button>
      )}
    </div>
  );
}
