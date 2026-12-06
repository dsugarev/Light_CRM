import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Toaster } from 'sonner'

import { api, call } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { AssistantLauncher } from '@/features/assistant/AssistantLauncher'
import { IdleWarning } from '@/features/auth/IdleWarning'
import { broadcastSignOut } from '@/features/auth/sessionActivity'
import { clearAllRecent } from '@/features/recent/recentRecords'
import { ME_QUERY_KEY, useMe } from '@/features/auth/useMe'
import { useWebhookHealth } from '@/features/integrations/useWebhookHealth'
import { WebhookAlert } from '@/features/integrations/WebhookAlert'
import { HeaderSearch } from '@/features/search/HeaderSearch'
import { ApiStatus } from '@/features/system/ApiStatus'
import { LanguageSwitcher } from '@/features/system/LanguageSwitcher'
import { useCan } from '@/lib/permissions'

import { AppNav } from './AppNav'
import { CommandPalette } from './CommandPalette'
import { useTheme } from './theme'
import { UserMenu } from './UserMenu'
import { useSidebarCollapsed } from './useSidebarCollapsed'

export function AppLayout() {
  const { t, i18n } = useTranslation()
  const { data: me } = useMe()
  const can = useCan()
  const show = { users: can('users.manage') }
  const [collapsed, setCollapsed] = useSidebarCollapsed()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const theme = useTheme()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const webhookHealth = useWebhookHealth(show.users)
  const webhookProblems = webhookHealth.failing + webhookHealth.suspended
  const { pathname } = useLocation()
  const inAdminArea = pathname.startsWith('/admin')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: () => call(api.POST('/api/v1/auth/logout')),
    onSettled: async () => {
      // FN-05: the other open tabs sign out too.
      broadcastSignOut()
      clearAllRecent()
      queryClient.setQueryData(ME_QUERY_KEY, null)
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_QUERY_KEY[0] })
      await navigate('/sign-in', { replace: true })
    },
  })

  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage ?? 'en'
    // The tab title is set by each page (usePageTitle), in the page's language.
  }, [i18n.resolvedLanguage])

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* WCAG 2.4.1: keyboard users skip the navigation. Visible when focused. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        {t('nav.skipToContent')}
      </a>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-2 shadow-xs lg:px-6">
        <div className="flex items-center gap-2">
          {me ? (
            <>
              {/* UX-02: below 1024 px the navigation opens as a drawer. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="lg:hidden"
                aria-haspopup="dialog"
                onClick={() => {
                  setDrawerOpen(true)
                }}
              >
                {t('nav.menu')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="hidden lg:inline-flex"
                aria-expanded={!collapsed}
                aria-controls="app-sidebar"
                onClick={() => {
                  setCollapsed(!collapsed)
                }}
              >
                {collapsed ? t('nav.show') : t('nav.hide')}
              </Button>
            </>
          ) : null}
          {/* Loop 3: a brand mark (the first letter on terracotta) until the owner supplies
              a logo (C-01). Decorative; the link is named by the text after it. */}
          <NavLink to="/" className="flex items-center gap-2 rounded-md px-2 font-semibold">
            <span
              aria-hidden="true"
              data-testid="brand-mark"
              className="grid size-7 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground shadow-xs"
            >
              {t('app.name').charAt(0)}
            </span>
            {t('app.name')}
          </NavLink>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {me ? <HeaderSearch /> : null}
          {me ? <AssistantLauncher /> : null}
          {me ? (
            <UserMenu
              fullName={me.full_name}
              theme={theme.choice}
              onThemeChange={theme.setChoice}
              onOpenPalette={() => {
                setPaletteOpen(true)
              }}
              onSignOut={() => {
                signOut.mutate()
              }}
            />
          ) : (
            <LanguageSwitcher />
          )}
        </div>
      </header>
      <div className="flex flex-1">
        {me ? (
          <div
            id="app-sidebar"
            className={`w-56 shrink-0 border-r border-sidebar-border bg-sidebar px-2 py-4 ${collapsed ? 'hidden' : 'hidden lg:block'}`}
          >
            <AppNav webhookProblems={webhookProblems} />
          </div>
        ) : null}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none lg:px-6">
          {show.users && inAdminArea ? <WebhookAlert {...webhookHealth} /> : null}
          {/* Loop 2: each page rises 4 px over 200 ms when the address changes, so the
              switch reads as navigation; search and filter changes keep the same page.
              Movement only, no fade: text stays at full contrast throughout (an opacity
              fade let axe catch muted text at 4.35:1 mid-animation). */}
          <div
            key={pathname}
            data-testid="page-transition"
            className="animate-in duration-200 slide-in-from-bottom-1"
          >
            <Outlet />
          </div>
        </main>
      </div>
      {me ? (
        <Sheet
          side="left"
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title={t('app.name')}
          closeLabel={t('nav.close')}
        >
          <AppNav
            webhookProblems={webhookProblems}
            onNavigate={() => {
              setDrawerOpen(false)
            }}
          />
        </Sheet>
      ) : null}
      {me?.session ? (
        <IdleWarning
          session={me.session}
          onSignOut={() => {
            signOut.mutate()
          }}
        />
      ) : null}
      {me ? (
        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          theme={theme.choice}
          onThemeChange={theme.setChoice}
        />
      ) : null}
      <Toaster position="bottom-right" richColors closeButton theme={theme.resolved} />
      <footer className="border-t bg-card px-4 py-2 lg:px-6">
        <ApiStatus />
      </footer>
    </div>
  )
}
