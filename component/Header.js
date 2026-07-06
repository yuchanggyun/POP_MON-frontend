import { COLORS, SPACING, FONT_SIZE, RADIUS, SHADOW } from '../styles/design-tokens';

/**
 * Header - Page header with title, badges, status indicator, and time display
 * @param {Object} props
 * @param {string} props.title - Main title text
 * @param {React.ReactNode[]} props.badges - Array of badge components to display
 * @param {React.ReactNode} props.statusIndicator - Status indicator component
 * @param {string} props.timeDisplay - Time display text
 * @param {React.ReactNode} props.children - Additional content
 */
export default function Header({
  title,
  badges = [],
  statusIndicator,
  timeDisplay,
  children
}) {
  const headerStyle = {
    display: 'flex',
    flexDirection: 'column',
    gap: SPACING.md,
    padding: SPACING.lg,
    backgroundColor: COLORS.background.card,
    borderRadius: RADIUS.lg,
    boxShadow: SHADOW.md,
    marginBottom: SPACING.lg,
  };

  const topRowStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.md,
  };

  const titleSectionStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.md,
  };

  const titleStyle = {
    margin: 0,
    fontSize: FONT_SIZE.xl,
    fontWeight: 700,
    color: COLORS.text.primary,
  };

  const rightSectionStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.md,
  };

  const timeDisplayStyle = {
    fontSize: FONT_SIZE.sm,
    color: COLORS.text.secondary,
    fontVariantNumeric: 'tabular-nums',
  };

  return (
    <header style={headerStyle}>
      <div style={topRowStyle}>
        <div style={titleSectionStyle}>
          <h1 style={titleStyle}>{title}</h1>
          {statusIndicator}
        </div>
        <div style={rightSectionStyle}>
          {timeDisplay && (
            <time style={timeDisplayStyle} aria-label="현재 시간">
              {timeDisplay}
            </time>
          )}
        </div>
      </div>
      {badges.length > 0 && (
        <div style={{ display: 'flex', gap: SPACING.sm, flexWrap: 'wrap' }} role="group" aria-label="상태 정보">
          {badges}
        </div>
      )}
      {children}
    </header>
  );
}
