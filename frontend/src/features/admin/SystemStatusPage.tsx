import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { api, call, type Schemas } from '@/api/client'
import { Loading } from '@/components/Loading'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format'
import { useLocale } from '@/lib/useLocale'

type SystemStatus = Schemas['SystemStatus']
type Tone = 'success' | 'warning' | 'destructive'

/** The page checks again on its own while open, so an Admin can watch the worker catch up. */
const REFRESH_MS = 30_000

const WORKER_TONE: Record<SystemStatus['worker']['status'], Tone> = {
  ok: 'success',
  delayed: 'warning',
  stalled: 'destructive',
}

/**
 * C-05: what an Admin checks before calling IT: the version, the database, the background
 * worker (judged from the outbox backlog) and webhook problems. Server data only; no
 * hostnames or configuration (API spec section 2).
 */
export function SystemStatusPage() {
  const { t } = useTranslation('admin')
  const status = useQuery({
    queryKey: ['system', 'status'],
    queryFn: () => call(api.GET('/api/v1/system/status')),
    refetchInterval: REFRESH_MS,
  })
  return (
    <section className="mx-auto flex max-w-4xl flex-col">
      <PageHeader
        title={t('system.title')}
        description={t('system.description')}
        actions={
          <Button
            variant="outline"
            disabled={status.isFetching}
            onClick={() => {
              void status.refetch()
            }}
          >
            {status.isFetching ? t('system.checking') : t('system.checkNow')}
          </Button>
        }
      />
      {status.data ? <StatusCards status={status.data} /> : <Loading variant="page" />}
    </section>
  )
}

function StatusCards({ status }: { status: SystemStatus }) {
  const { t } = useTranslation('admin')
  const locale = useLocale()
  const checked = new Date(status.checked_at).getTime()
  const { worker, webhooks, database } = status
  const webhookProblems = webhooks.failing_deliveries + webhooks.suspended_subscriptions
  const healthy = database.status === 'ok' && worker.status === 'ok' && webhookProblems === 0
  const ago = (iso: string) => formatRelative(iso, checked, locale)

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-sm text-muted-foreground">
        {healthy ? t('system.allOk') : t('system.attention')}{' '}
        {t('system.checkedAt', { time: formatDateTime(status.checked_at, locale) })}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('system.database.title')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <StatusBadge
              tone={database.status === 'ok' ? 'success' : 'destructive'}
              label={t(`system.database.${database.status}`)}
            />
            <p className="text-muted-foreground">{t(`system.database.${database.status}Help`)}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('system.worker.title')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <StatusBadge
              tone={WORKER_TONE[worker.status]}
              label={t(`system.worker.${worker.status}`)}
            />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">{t('system.worker.pending')}</dt>
              <dd>{formatNumber(worker.pending_events, locale)}</dd>
              {worker.oldest_pending_at ? (
                <>
                  <dt className="text-muted-foreground">{t('system.worker.oldest')}</dt>
                  <dd title={formatDateTime(worker.oldest_pending_at, locale)}>
                    {ago(worker.oldest_pending_at)}
                  </dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">{t('system.worker.lastDispatched')}</dt>
              <dd
                title={
                  worker.last_dispatched_at
                    ? formatDateTime(worker.last_dispatched_at, locale)
                    : undefined
                }
              >
                {worker.last_dispatched_at ? ago(worker.last_dispatched_at) : t('system.never')}
              </dd>
            </dl>
            {worker.status !== 'ok' ? (
              <p className="text-muted-foreground">{t('system.worker.help')}</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('system.webhooks.title')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <StatusBadge
              tone={webhookProblems === 0 ? 'success' : 'warning'}
              label={
                webhookProblems === 0
                  ? t('system.webhooks.ok')
                  : t('system.webhooks.problems', { count: webhookProblems })
              }
            />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">{t('system.webhooks.failing')}</dt>
              <dd>{formatNumber(webhooks.failing_deliveries, locale)}</dd>
              <dt className="text-muted-foreground">{t('system.webhooks.suspended')}</dt>
              <dd>{formatNumber(webhooks.suspended_subscriptions, locale)}</dd>
            </dl>
            <Link
              to={
                webhooks.failing_deliveries > 0
                  ? '/admin/integrations/deliveries?status=failing'
                  : '/admin/integrations/deliveries'
              }
              className="w-fit text-primary underline-offset-4 hover:underline"
            >
              {t('system.webhooks.open')}
            </Link>
            {webhooks.suspended_subscriptions > 0 ? (
              // Suspended subscriptions are on the client list, not in the delivery log.
              <Link
                to="/admin/integrations"
                className="w-fit text-primary underline-offset-4 hover:underline"
              >
                {t('system.webhooks.openIntegrations')}
              </Link>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('system.version.title')}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">{t('system.version.version')}</dt>
              <dd>{status.version}</dd>
              <dt className="text-muted-foreground">{t('system.version.build')}</dt>
              <dd className="font-mono">{status.build}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  return <Badge variant={tone}>{label}</Badge>
}
