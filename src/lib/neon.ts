import type { SavedDailyLog } from "../types"
import type { Assessment } from "./wellbeingScores"

type Operations = {
  session: { id: string | null }
  register: { verify: boolean }
  login: { verify: boolean }
  resend: { verify: boolean }
  verify: { verify: boolean }
  logout: { ok: true }
  list: { logs: SavedDailyLog[]; hasNext: boolean }
  save: { xp: number }
  assessmentHistory: { month: string; records: Assessment[]; hasNext: boolean }
  saveAssessment: { record: Assessment }
}

const changes = typeof BroadcastChannel === "function" ? new BroadcastChannel("mli-account") : null
function refresh() {
  window.dispatchEvent(new Event("mli-session"))
}
if (changes) changes.onmessage = refresh

export async function call<K extends keyof Operations>(
  action: K, input: Record<string, unknown> = {}, signal?: AbortSignal,
): Promise<Operations[K]> {
  const result = await fetch("/api/mli", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-MLI": "1" },
    body: JSON.stringify({ ...input, action }),
    cache: "no-store", credentials: "same-origin", redirect: "error", signal,
  })
  if (result.status === 401 && action !== "session") refresh()
  const data = await result.json()
  if (!result.ok) throw new Error(data.error ?? "request_failed")
  return data
}

export async function accountChanged(syncProfile = false) {
  // Sync the display name only after authentication, never on every render.
  const session = await call("session", { syncProfile })
  changes?.postMessage("refresh")
  refresh()
  return session.id
}

export function observeSession(notify: (id: string | null, failed: boolean) => void) {
  let request: AbortController | undefined
  async function check() {
    request?.abort()
    const controller = new AbortController()
    request = controller
    try {
      const session = await call("session", {}, controller.signal)
      if (!controller.signal.aborted) notify(session.id, false)
    } catch {
      if (!controller.signal.aborted) notify(null, true)
    }
  }
  window.addEventListener("mli-session", check)
  window.addEventListener("focus", check)
  window.addEventListener("pageshow", check)
  void check()
  return () => {
    request?.abort()
    window.removeEventListener("mli-session", check)
    window.removeEventListener("focus", check)
    window.removeEventListener("pageshow", check)
  }
}
