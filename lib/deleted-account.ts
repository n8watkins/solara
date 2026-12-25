// Whether an account whose session ended in this browser was deleted, on another device.
// Firebase Auth ends the session the same way when it was revoked or the account disabled,
// and says nothing more, so this asks the Auth server with the ended session's refresh
// token. Part of the signed-in account code (lib/session.ts).
import { loadedFirebase } from './firebase'

/**
 * True only when the Auth server says that the refresh token's account no longer exists
 * (USER_NOT_FOUND, https://firebase.google.com/docs/reference/rest/auth#section-refresh-token).
 * Any other answer, or none, is not a deletion.
 */
export async function accountDeleted(refreshToken: string): Promise<boolean> {
  const services = loadedFirebase()
  const apiKey = services?.app?.options.apiKey
  if (!apiKey) return false
  const emulator = services.auth?.emulatorConfig
  const server = emulator
    ? `${emulator.protocol}://${emulator.host}${emulator.port ? `:${emulator.port}` : ''}/securetoken.googleapis.com`
    : 'https://securetoken.googleapis.com'
  try {
    const response = await fetch(`${server}/v1/token?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    })
    if (response.ok) return false
    const answer = (await response.json()) as { error?: { message?: unknown } } | null
    return answer?.error?.message === 'USER_NOT_FOUND'
  } catch {
    return false
  }
}
