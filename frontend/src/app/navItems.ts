import { useTranslation } from 'react-i18next'

import { useCan } from '@/lib/permissions'

export interface NavItem {
  to: string
  label: string
  end?: boolean
  badge?: number
  badgeLabel?: string
}

export interface NavGroup {
  key: string
  title: string
  items: NavItem[]
}

/**
 * UX-02: the pages of the navigation, grouped by area; only routes the user may open are
 * listed. Shared by the sidebar and the command palette (C-04), so both offer the same pages.
 */
export function useNavGroups(webhookProblems = 0): NavGroup[] {
  const { t } = useTranslation()
  const can = useCan()
  const sales: NavItem[] = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/organizations', label: t('nav.organizations') },
    { to: '/contacts', label: t('nav.contacts') },
    { to: '/leads', label: t('nav.leads') },
    { to: '/opportunities', label: t('nav.opportunities'), end: true },
    { to: '/opportunities/board', label: t('nav.board') },
    { to: '/tasks', label: t('nav.tasks') },
    { to: '/reports/win-loss', label: t('nav.reports') },
  ]
  const admin: NavItem[] = [
    ...(can('users.manage') ? [{ to: '/admin/users', label: t('nav.users') }] : []),
    ...(can('data.import') ? [{ to: '/admin/imports', label: t('nav.imports') }] : []),
    ...(can('users.manage')
      ? [
          {
            to: '/admin/integrations',
            label: t('nav.integrations'),
            badge: webhookProblems,
            badgeLabel: t('nav.failingDeliveries', { count: webhookProblems }),
          },
        ]
      : []),
    ...(can('audit.read') ? [{ to: '/admin/audit-log', label: t('nav.auditLog') }] : []),
    ...(can('users.manage') ? [{ to: '/admin/system', label: t('nav.system') }] : []),
    ...(can('settings.manage')
      ? [
          { to: '/admin/settings', label: t('nav.settings') },
          { to: '/admin/reference/industries', label: t('nav.reference') },
          { to: '/admin/stages', label: t('nav.stages') },
        ]
      : []),
  ]
  const groups: NavGroup[] = [
    { key: 'sales', title: t('nav.groupSales'), items: sales },
    { key: 'admin', title: t('nav.groupAdmin'), items: admin },
  ].filter((group) => group.items.length > 0)

  return groups
}
