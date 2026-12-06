import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

/** The alert shown in the admin area while deliveries are failing. */
export function WebhookAlert({ failing, suspended }: { failing: number; suspended: number }) {
  const { t } = useTranslation('integrations')
  if (failing === 0 && suspended === 0) return null
  return (
    <Alert variant="destructive" className="mb-4">
      <AlertTitle>{t('alert.title')}</AlertTitle>
      <AlertDescription>
        <span>
          {t('alert.text', {
            failing: t('alert.failing', { count: failing }),
            suspended: t('alert.suspended', { count: suspended }),
          })}{' '}
          {/* A link for each kind of problem: failing deliveries are in the filtered log,
              suspended subscriptions on the client list. */}
          {failing > 0 ? (
            <Link to="/admin/integrations/deliveries?status=failing" className="underline">
              {t('alert.link')}
            </Link>
          ) : null}
          {failing > 0 && suspended > 0 ? ' · ' : null}
          {suspended > 0 ? (
            <Link to="/admin/integrations" className="underline">
              {t('alert.linkIntegrations')}
            </Link>
          ) : null}
        </span>
      </AlertDescription>
    </Alert>
  )
}
