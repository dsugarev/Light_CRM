import { contrast, over, token } from '@/test/themeContrast'

// C-02 dark mode (owner decision 2026-12-06): the same contrast rules as the light theme
// (NFR-10, WCAG 1.4.3 for text, 1.4.11 for focus rings and chart marks).

const dark = (name: string) => token(name, 'dark')

describe('NFR-10 dark theme contrast (C-02)', () => {
  it.each([
    ['foreground', 'background'],
    ['foreground', 'card'],
    ['popover-foreground', 'popover'],
    ['muted-foreground', 'background'],
    ['muted-foreground', 'card'],
    ['muted-foreground', 'muted'],
    ['muted-foreground', 'sidebar'],
    ['secondary-foreground', 'secondary'],
    ['accent-foreground', 'accent'],
    ['sidebar-foreground', 'sidebar'],
    ['sidebar-accent-foreground', 'sidebar-accent'],
    ['primary-foreground', 'primary'],
    ['primary-foreground', 'primary-hover'],
    ['primary', 'background'],
    ['primary', 'card'],
    ['destructive-foreground', 'destructive'],
  ])('NFR-10 text in --%s on --%s keeps 4.5:1', (text, surface) => {
    expect(contrast(dark(text), dark(surface))).toBeGreaterThanOrEqual(4.5)
  })

  it('NFR-10 muted text on a table header (muted at 70% over the card) keeps 4.5:1', () => {
    const header = over(dark('muted'), 0.7, dark('card'))
    expect(contrast(dark('muted-foreground'), header)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['success', 'warning', 'info', 'destructive'])(
    'NFR-10 %s text keeps 4.5:1 on the card and on its badge tint (20 percent)',
    (name) => {
      const color = dark(name)
      expect(contrast(color, dark('card'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color, over(color, 0.2, dark('card')))).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(['background', 'card', 'sidebar'])(
    'NFR-10 the focus ring keeps 3:1 against --%s (WCAG 1.4.11)',
    (surface) => {
      expect(contrast(dark('ring'), dark(surface))).toBeGreaterThanOrEqual(3)
    },
  )

  it.each(['chart-2', 'chart-5'])(
    'NFR-10 dashboard series --%s keeps 3:1 against the card (WCAG 1.4.11)',
    (series) => {
      expect(contrast(dark(series), dark('card'))).toBeGreaterThanOrEqual(3)
    },
  )

  it('NFR-10 the two dashboard series stay apart from each other', () => {
    expect(contrast(dark('chart-2'), dark('chart-5'))).toBeGreaterThanOrEqual(1.3)
  })
})
