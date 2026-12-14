export const minPasswordLength = 12

// Pwned Passwords uses a five-character SHA-1 prefix for range lookups.
// This digest is for this comparison only. Supabase Auth stores credentials.
export async function checkNewPassword(password: string): Promise<string | null> {
  const bytes = new TextEncoder().encode(password)
  if (Array.from(password).length < minPasswordLength) return "Use at least 12 characters."
  if (bytes.length > 72) return "Choose a shorter password (at most 72 UTF-8 bytes)."

  const unavailable = "We couldn't check for leaked passwords. Please try again shortly."
  try {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", bytes))
    const hash = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("").toUpperCase()
    const result = await fetch("https://api.pwnedpasswords.com/range/" + hash.slice(0, 5), {
      headers: { "Add-Padding": "true" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    })
    if (!result.ok) return unavailable
    const entries = (await result.text()).trim().split(/\r?\n/)
    if (!entries.every(line => /^[A-F0-9]{35}:\d+$/i.test(line))) return unavailable
    const leaked = entries.some(line => {
      const [suffix, count] = line.split(":")
      return suffix.toUpperCase() === hash.slice(5) && Number(count) > 0
    })
    return leaked ? "This password appeared in a data breach. Please choose another one." : null
  } catch {
    return unavailable
  }
}
