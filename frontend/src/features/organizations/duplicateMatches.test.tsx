import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import type { Schemas } from '@/api/client'
import i18n from '@/i18n'

import { DuplicateMatches } from './DuplicateMatches'

const MATCH: Schemas['Match'] = {
  id: '01930000-0000-7000-8000-0000000000c1',
  name: 'Мария Иванова',
  registration_number: null,
  email: 'maria@example.test',
  city: null,
  archived: true,
  reason: 'email',
}

function show(kind: 'organization' | 'contact') {
  const router = createMemoryRouter([
    { path: '/', element: <DuplicateMatches matches={[MATCH]} kind={kind} /> },
  ])
  return render(<RouterProvider router={router} />)
}

describe('FR-PARTY-01 duplicate matches', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('FR-I18N-01 marks an archived match in the gender of the record in Bulgarian', async () => {
    await i18n.changeLanguage('bg')
    const contact = show('contact')
    expect(await screen.findByTestId('duplicate-matches')).toHaveTextContent(/, архивиран\)/)
    contact.unmount()
    show('organization')
    expect(await screen.findByTestId('duplicate-matches')).toHaveTextContent(/, архивирана\)/)
  })
})
