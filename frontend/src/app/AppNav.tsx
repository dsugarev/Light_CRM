import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { useNavGroups } from './navItems'

// Loop 3: the active page is a peach tint with a terracotta bar on its leading edge;
// hovering warms the row. The bar is a box shadow, so the text does not move.
const linkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-md px-3 py-1.5 text-sm transition-colors duration-150 pointer-coarse:py-2.5 ${
    isActive
      ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]'
      : 'text-sidebar-foreground hover:bg-sidebar-accent/60'
  }`

/** UX-02: navigation grouped by area; only routes the user may open are listed. */
export function AppNav({
  webhookProblems,
  onNavigate,
}: {
  webhookProblems: number
  onNavigate?: (() => void) | undefined
}) {
  const { t } = useTranslation()
  const idPrefix = useId()
  const groups = useNavGroups(webhookProblems)

  return (
    <nav aria-label={t('nav.label')} className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.key}>
          <p
            id={`${idPrefix}-${group.key}`}
            className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            {group.title}
          </p>
          <ul aria-labelledby={`${idPrefix}-${group.key}`} className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end ?? false}
                  className={linkClass}
                  onClick={onNavigate}
                >
                  {item.label}
                  {item.badge ? (
                    <span
                      className="ml-1 rounded-full bg-destructive px-1.5 text-xs text-destructive-foreground"
                      aria-label={item.badgeLabel}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}
