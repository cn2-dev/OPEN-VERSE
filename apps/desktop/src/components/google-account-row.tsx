import { useStore } from '@nanostores/react'
import { useCallback, useState } from 'react'

import { SETTINGS_ROUTE } from '@/app/routes'
import { $widthClass } from '@/app/redesign/breakpoints'
import { Codicon } from '@/components/ui/codicon'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { $globalNavEffectiveWidth, globalNavProgress } from '@/store/global-nav'
import { $googleAccount, applyGoogleAccountStatus } from '@/store/google-account'

export interface GoogleAccountRowProps {
  /** The layout: a compact sidebar row, or a full settings row. */
  variant?: 'sidebar' | 'settings'
  className?: string
}

/** The initials Google's name starts with, for the no-avatar fallback. */
function initials(name: string, email: string): string {
  const source = (name || email || '').trim()

  if (!source) {
    return '?'
  }

  const parts = source.split(/\s+/).filter(Boolean)

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/**
 * The signed-in person, with a way out.
 *
 * The avatar, the name and the email are the REAL ones Google returned — the
 * renderer never invents an identity. "Sign out" forgets the account on this
 * machine, which puts the first-launch gate back in front of the workspace.
 */
export function GoogleAccountRow({ variant = 'settings', className }: GoogleAccountRowProps) {
  const { t } = useI18n()
  const status = useStore($googleAccount)
  const [busy, setBusy] = useState(false)

  const signOut = useCallback(async () => {
    setBusy(true)

    try {
      const next = await window.hermesDesktop?.googleAccount?.signOut()

      if (next) {
        applyGoogleAccountStatus(next)
      }
    } catch {
      // The IPC failed; main still owns the truth and will broadcast it.
    } finally {
      setBusy(false)
    }
  }, [])

  const account = status.account

  if (!status.signedIn || !account) {
    return null
  }

  if (variant === 'sidebar') {
    return (
      <div className={cn('flex items-center gap-2 px-1 py-1', className)} data-testid="google-account-row">
        <AccountAvatar email={account.email} name={account.name} picture={account.picture} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-(--ui-text-primary)">{account.name}</p>
          <p className="truncate text-[0.6875rem] text-(--ui-text-tertiary)">{account.email}</p>
        </div>
        <Button
          aria-label={t.boot.googleSignOut}
          disabled={busy}
          onClick={() => void signOut()}
          size="micro"
          variant="text"
        >
          {t.boot.googleSignOut}
        </Button>
      </div>
    )
  }

  return (
    <div className={cn('flex items-center gap-3', className)} data-testid="google-account-row">
      <AccountAvatar email={account.email} name={account.name} picture={account.picture} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-(--ui-text-primary)">{account.name}</p>
        <p className="truncate text-xs text-(--ui-text-tertiary)">{account.email}</p>
      </div>
      <Button disabled={busy} onClick={() => void signOut()} size="sm" variant="outline">
        {t.boot.googleSignOut}
      </Button>
    </div>
  )
}

/**
 * The signed-in person, as a button in the narrow navigation rail.
 *
 * Expanded rail (Gemini-style foot): the avatar, the real name and email on
 * the left, a gear at the right that opens Settings. Clicking the identity
 * opens the account popover (the one way out). Collapsed rail: avatar only,
 * same popover. The identity is still the real one Google returned; nothing
 * is invented here either.
 */
export function GoogleAccountNavButton({ className }: { className?: string }) {
  const { t } = useI18n()
  const status = useStore($googleAccount)
  const width = useStore($globalNavEffectiveWidth)
  const compact = useStore($widthClass) === 'compact'
  const collapsed = globalNavProgress(width) === 0 || compact
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const signOut = useCallback(async () => {
    setBusy(true)

    try {
      const next = await window.hermesDesktop?.googleAccount?.signOut()

      if (next) {
        applyGoogleAccountStatus(next)
      }
    } catch {
      // The IPC failed; main still owns the truth and will broadcast it.
    } finally {
      setBusy(false)
    }
  }, [])

  const account = status.account

  if (!status.signedIn || !account) {
    return null
  }

  const identity = (
    <>
      <AccountAvatar email={account.email} name={account.name} picture={account.picture} size="lg" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-xs font-medium text-(--ui-text-primary)">{account.name}</span>
        <span className="block truncate text-[0.6875rem] text-(--ui-text-tertiary)">{account.email}</span>
      </span>
    </>
  )

  return (
    <div className="flex items-center gap-1">
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        {collapsed ? (
          <button
            aria-label={account.name}
            className={cn(
              'grid size-8 place-items-center overflow-hidden rounded-full ring-1 ring-(--ui-stroke-secondary) transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dt-primary)',
              className
            )}
            data-testid="google-account-nav-button"
            type="button"
          >
            <AccountAvatar email={account.email} name={account.name} picture={account.picture} />
          </button>
        ) : (
          <button
            aria-label={account.name}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-(--ui-bg-quaternary) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dt-primary)',
              className
            )}
            data-testid="google-account-nav-button"
            type="button"
          >
            {identity}
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3" side="top">
        <div className="flex items-center gap-3">
          <AccountAvatar email={account.email} name={account.name} picture={account.picture} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-(--ui-text-primary)">{account.name}</p>
            <p className="truncate text-xs text-(--ui-text-tertiary)">{account.email}</p>
          </div>
        </div>
        <Button
          className="mt-3 w-full"
          disabled={busy}
          onClick={() => void signOut()}
          size="sm"
          variant="outline"
        >
          {t.boot.googleSignOut}
        </Button>
      </PopoverContent>
    </Popover>
    {!collapsed && (
      <button
        aria-label={t.commandCenter.settings}
        className="grid size-8 shrink-0 place-items-center rounded-full text-(--ui-text-secondary) transition-colors hover:bg-(--ui-bg-quaternary) hover:text-(--ui-text-primary) focus-visible:outline-2 focus-visible:outline-(--dt-primary)"
        data-testid="google-account-settings-button"
        onClick={() => {
          window.location.hash = `#${SETTINGS_ROUTE}`
        }}
        type="button"
      >
        <Codicon name="settings-gear" />
      </button>
    )}
    </div>
  )
}

interface AccountAvatarProps {
  name: string
  email: string
  picture: string
  size?: 'sm' | 'lg'
}

/**
 * Google's avatar, or the initials of the name.
 *
 * The picture is fetched straight from Google over HTTPS by the renderer's
 * own <img> — nothing about the account leaves this machine beyond that one
 * request, and a broken URL degrades to initials instead of an empty hole.
 */
function AccountAvatar({ name, email, picture, size = 'sm' }: AccountAvatarProps) {
  const [failed, setFailed] = useState(false)

  const className = cn(
    'grid shrink-0 place-items-center overflow-hidden rounded-full bg-(--ui-bg-quaternary) text-[0.625rem] font-semibold text-(--ui-text-secondary)',
    size === 'lg' ? 'size-9 text-xs' : 'size-6'
  )

  if (picture && !failed) {
    return (
      <img
        alt=""
        className={className}
        onError={() => setFailed(true)}
        referrerPolicy="no-referrer"
        src={picture}
      />
    )
  }

  return (
    <span aria-hidden="true" className={className}>
      {initials(name, email)}
    </span>
  )
}
