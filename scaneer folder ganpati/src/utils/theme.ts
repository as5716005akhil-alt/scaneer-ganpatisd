/**
 * Ganpati India Scanner — Brand Colour Theme
 * Derived from the GJ monogram logo: warm mocha background + creamy off-white mark
 */

export const THEME = {
  // ── Primary palette ────────────────────────────────────────────────────────
  /** Deep espresso — used for headers, strong CTAs, dark backgrounds */
  primary:      '#5C4A38',
  /** Warm mocha — logo background colour, mid-tone surfaces */
  accent:       '#7D6450',
  /** Muted tan — secondary accents, borders, nav bar */
  mid:          '#9C8170',
  /** Soft taupe — lighter borders, dividers */
  border:       '#C9B9A8',
  /** Pale sand — subtle surface tints, icon backgrounds */
  softBg:       '#DDD0C2',

  // ── Surface / Background ───────────────────────────────────────────────────
  /** Warm cream — page / screen backgrounds */
  background:   '#EDE5DA',
  /** Off-white — card surfaces, inputs */
  surface:      '#F8F3EE',
  /** Pure white — high-contrast surfaces when needed */
  white:        '#FFFFFF',

  // ── Text ───────────────────────────────────────────────────────────────────
  /** Primary text on light surfaces */
  textPrimary:  '#3D2E20',
  /** Secondary / muted text */
  textSecondary:'rgba(61, 46, 32, 0.65)',
  /** Text on dark (primary / accent) surfaces */
  textOnDark:   '#F8F3EE',
  /** Subtle placeholder / hint text */
  textHint:     'rgba(61, 46, 32, 0.40)',

  // ── Semantic ───────────────────────────────────────────────────────────────
  success:      '#4A7C59',
  successBg:    '#E6F2EB',
  error:        '#9B3A3A',
  errorBg:      '#FAECEC',
  warning:      '#8A6D2F',
  warningBg:    '#FAF0DC',
  info:         '#3A6B8A',
  infoBg:       '#E6EFF5',
};

export default THEME;
