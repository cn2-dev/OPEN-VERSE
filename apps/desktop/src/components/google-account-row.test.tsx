// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DesktopGoogleAccountStatus } from '@/global'
import { $googleAccount, EMPTY_GOOGLE_ACCOUNT_STATUS } from '@/store/google-account'

import { GoogleAccountNavButton, GoogleAccountRow } from './google-account-row'

const ACCOUNT = {
  sub: '12345',
  email: 'person@example.com',
  name: 'A Person',
  picture: 'https://lh3.googleusercontent.com/a/real-avatar=s96-c'
}

function signedIn(): DesktopGoogleAccountStatus {
  return {
    ...EMPTY_GOOGLE_ACCOUNT_STATUS,
    signedIn: true,
    account: ACCOUNT,
    clientIdConfigured: true
  }
}

let signOut: ReturnType<typeof vi.fn>

beforeEach(() => {
  // Radix's popover asks the DOM whether a pointer was captured.
  Element.prototype.hasPointerCapture ??= () => false

  signOut = vi.fn(async () => ({ ...EMPTY_GOOGLE_ACCOUNT_STATUS }))

  ;(window as any).hermesDesktop = {
    googleAccount: {
      snapshot: null,
      status: vi.fn(async () => signedIn()),
      signIn: vi.fn(async () => ({ started: true })),
      reopen: vi.fn(async () => ({ opened: true })),
      cancel: vi.fn(async () => ({ cancelled: true })),
      signOut,
      clientIdInstruction: vi.fn(async () => 'OPENVERSE_GOOGLE_CLIENT_ID=<id>'),
      onChanged: vi.fn(() => () => {})
    }
  }

  $googleAccount.set(signedIn())
})

afterEach(() => {
  cleanup()
  ;(window as any).hermesDesktop = undefined
  $googleAccount.set(EMPTY_GOOGLE_ACCOUNT_STATUS)
})

describe('GoogleAccountRow', () => {
  it('shows the real name, the real email and the real avatar', () => {
    render(<GoogleAccountRow variant="sidebar" />)

    expect(screen.getByText('A Person')).toBeTruthy()
    expect(screen.getByText('person@example.com')).toBeTruthy()

    const avatar = screen.getByTestId('google-account-row').querySelector('img')

    expect(avatar?.getAttribute('src')).toBe(ACCOUNT.picture)
  })

  it('offers the same identity and the same way out in settings', () => {
    render(<GoogleAccountRow variant="settings" />)

    expect(screen.getByText('A Person')).toBeTruthy()
    expect(screen.getByText('person@example.com')).toBeTruthy()
    expect(screen.getByRole('button', { name: /sign out/i })).toBeTruthy()
  })

  it('renders nothing for a signed-out install', () => {
    $googleAccount.set(EMPTY_GOOGLE_ACCOUNT_STATUS)

    render(<GoogleAccountRow variant="sidebar" />)

    expect(screen.queryByTestId('google-account-row')).toBeNull()
  })

  it('falls back to the initials when the avatar cannot be loaded', () => {
    const { container } = render(<GoogleAccountRow variant="sidebar" />)

    fireEvent.error(container.querySelector('img') as HTMLImageElement)

    expect(container.textContent).toContain('AP')
  })

  it('signs out through main, which puts the gate back in front', async () => {
    render(<GoogleAccountRow variant="sidebar" />)

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))

    // Main's answer is the truth: the row disappears, so the first-launch
    // gate takes the workspace back.
    await waitFor(() => expect(screen.queryByTestId('google-account-row')).toBeNull())
  })
})

describe('GoogleAccountNavButton', () => {
  it('carries the avatar in the rail and the identity on demand', async () => {
    render(<GoogleAccountNavButton />)

    const trigger = screen.getByTestId('google-account-nav-button')

    expect(trigger.getAttribute('aria-label')).toBe('A Person')
    expect(trigger.querySelector('img')?.getAttribute('src')).toBe(ACCOUNT.picture)

    fireEvent.click(trigger)

    // The expanded rail row shows the email inline; the popover repeats it.
    await waitFor(() => expect(screen.getAllByText('person@example.com').length).toBeGreaterThan(0))
    expect(screen.getAllByText('A Person').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /sign out/i })).toBeTruthy()
  })

  it('signs out through main', async () => {
    render(<GoogleAccountNavButton />)

    fireEvent.click(screen.getByTestId('google-account-nav-button'))

    await waitFor(() => expect(screen.getByRole('button', { name: /sign out/i })).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByTestId('google-account-nav-button')).toBeNull())
  })
})
