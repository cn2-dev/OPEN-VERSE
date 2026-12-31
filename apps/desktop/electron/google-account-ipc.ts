/**
 * google-account-ipc.ts
 *
 * The `hermes:google-account:*` channels: the desktop's mandatory first-launch
 * Google sign-in and the identity it stores.
 *
 * The renderer never touches the network, the loopback socket or the account
 * file itself — it asks main to run the browser flow and watches for the
 * result. Main broadcasts the account whenever it changes, so a window that
 * was closed and reopened mid-sign-in still sees the truth instead of waiting
 * for an event it missed.
 */

import type { BrowserWindow, IpcMain } from 'electron'

import type { GoogleSignIn, GoogleSignInStatus } from './google-sign-in'

export const GOOGLE_ACCOUNT_CHANGED_CHANNEL = 'hermes:google-account:changed'

export interface GoogleAccountIpcDeps {
  signIn: GoogleSignIn
  /** The windows that receive the account broadcast. */
  windows: () => BrowserWindow[]
  /** The exact configuration line an operator has to set (one key, one line). */
  clientIdInstruction: () => string
}

export function registerGoogleAccountIpc(ipcMain: Pick<IpcMain, 'handle'>, deps: GoogleAccountIpcDeps) {
  const broadcast = () => {
    const status = deps.signIn.status()

    for (const win of deps.windows()) {
      const { webContents } = win

      if (webContents && !webContents.isDestroyed()) {
        webContents.send(GOOGLE_ACCOUNT_CHANGED_CHANNEL, status)
      }
    }
  }

  ipcMain.handle('hermes:google-account:status', async (): Promise<GoogleSignInStatus> => deps.signIn.status())

  // Starts the browser round trip. It resolves as soon as the browser has been
  // opened; the identity arrives through the broadcast.
  ipcMain.handle('hermes:google-account:sign-in', async () => {
    const result = await deps.signIn.signIn()

    broadcast()

    return result
  })

  // "Browser didn't open?" — the same authorize URL, opened again. No new
  // flow, no new state, no new listener.
  ipcMain.handle('hermes:google-account:reopen', async () => {
    try {
      return { opened: await deps.signIn.reopen() }
    } catch (error) {
      return { opened: false, error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle('hermes:google-account:cancel', async () => {
    const cancelled = deps.signIn.cancel()

    broadcast()

    return { cancelled }
  })

  ipcMain.handle('hermes:google-account:sign-out', async () => {
    const status = deps.signIn.signOut()

    broadcast()

    return status
  })

  // "Continue without signing in": the local-mode escape hatch. An offline or
  // unconfigured install enters the workspace without an identity, and the
  // choice is main's to persist — the renderer only asks.
  ipcMain.handle('hermes:google-account:local-mode', async (): Promise<GoogleSignInStatus> => {
    const status = deps.signIn.continueLocally()

    broadcast()

    return status
  })

  // The remediation line for an unconfigured install. It is a CONSTANT (one
  // key, one line), so the renderer never has to guess what to ask for.
  ipcMain.handle('hermes:google-account:client-id-instruction', async () => deps.clientIdInstruction())

  return { broadcast }
}
