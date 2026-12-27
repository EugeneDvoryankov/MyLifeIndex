/// <reference types="node" />
// Vercel compiles this handler separately from the Vite project's Node config.
// Same-origin Vercel function. Only Neon receives the session cookie.
// No Postgres password, admin key, or service role is used here.
const endpoints = {
  production: {
    auth: "https://ep-cold-poetry-bhgh63ne.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth",
    data: "https://ep-cold-poetry-bhgh63ne.apirest.c-10.eu-central-1.aws.neon.tech/neondb/rest/v1",
  },
  preview: {
    auth: "https://ep-plain-darkness-bhkb18ej.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth",
    data: "https://ep-plain-darkness-bhkb18ej.apirest.c-10.eu-central-1.aws.neon.tech/neondb/rest/v1",
  },
}
const pageSize = 20
const fields = "id,log_date,studyHours,screenTimeMinutes,activityName,activityMinutes,xp,created_at"
const sessionKey = "__Secure-neon-auth.session_token"

function response(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}
function error(code: string, status = 400) {
  return response({ error: code }, status)
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin
  if (request.headers.get("origin") !== origin || request.headers.get("x-mli") !== "1") {
    return error("invalid_origin", 403)
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return error("invalid_type", 415)
  }
  const raw = await request.text()
  if (raw.length > 4096) return error("too_large", 413)
  let input: Record<string, unknown>
  try {
    input = JSON.parse(raw)
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error()
  } catch {
    return error("invalid_request")
  }

  const target = process.env.VERCEL_ENV === "preview" || process.env.MLI_NEON_BRANCH === "preview"
    ? endpoints.preview : endpoints.production
  const cookie = (request.headers.get("cookie") ?? "").split(/;\s*/)
    .find(part => part.startsWith(sessionKey + "="))
  const { action, email, password, name, otp } = input
  const auth = (path: string, body?: object, current = true) => fetch(target.auth + path, {
    method: body ? "POST" : "GET",
    headers: {
      Origin: origin,
      ...(current && cookie ? { Cookie: cookie } : {}),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
  })
  // Keep the signed, opaque session cookie HttpOnly. Never forward another site's
  // Domain attribute or unrelated cookies. The browser never receives a JWT.
  function withSession(result: Response, upstream: Response) {
    for (const header of upstream.headers.getSetCookie()) {
      if (!header.startsWith(sessionKey + "=")) continue
      const [pair, ...attrs] = header.split(/;\s*/)
      const lifetime = attrs.filter(a => /^(max-age|expires)=/i.test(a))
      result.headers.append("Set-Cookie",
        [pair, "Path=/api/mli", "HttpOnly", "Secure", "SameSite=Lax", ...lifetime].join("; "))
    }
    return result
  }

  try {
    if (action === "logout") {
      const result = response({ ok: true })
      if (cookie) {
        const ended = await auth("/sign-out", {})
        if (!ended.ok && ended.status !== 401) return error("logout_failed", 502)
      }
      result.headers.set("Set-Cookie", sessionKey + "=; Path=/api/mli; HttpOnly; Secure; SameSite=Lax; Max-Age=0")
      return result
    }
    if (action === "login" || action === "register" || action === "verify" || action === "resend") {
      if (typeof email !== "string" || !email || email.length > 320) return error("invalid_email")
      let result: Response
      if (action === "verify") {
        if (typeof otp !== "string" || !/^\d{4,10}$/.test(otp)) return error("invalid_code")
        result = await auth("/email-otp/verify-email", { email, otp }, false)
      } else if (action === "resend") {
        result = await auth("/email-otp/send-verification-otp", { email, type: "email-verification" }, false)
      } else {
        if (typeof password !== "string" || !password) return error("invalid_password")
        if (action === "register") {
          if (typeof name !== "string" || !name.trim() || name.length > 80) return error("invalid_name")
          if (Array.from(password).length < 12 || Buffer.byteLength(password) > 72) return error("weak_password")
          result = await auth("/sign-up/email", { email, password, name: name.trim() }, false)
        } else {
          result = await auth("/sign-in/email", { email, password }, false)
        }
      }
      if (result.status === 429) return error("rate_limit", 429)
      if (!result.ok) {
        const failure = await result.json().catch(() => null) as { code?: string } | null
        if (failure?.code === "EMAIL_NOT_VERIFIED") return response({ verify: true })
        if (action === "register" && String(failure?.code).startsWith("USER_ALREADY_EXISTS")) {
          return response({ verify: true })
        }
        return error("auth_failed", result.status >= 500 ? 502 : 400)
      }
      return withSession(response({ verify: action === "register" }), result)
    }
    if (action !== "session" && action !== "list" && action !== "save") return error("unknown_action")
    const signedOut = () => action === "session" ? response({ id: null }) : error("signed_out", 401)
    if (!cookie) return signedOut()
    const session = await auth("/get-session")
    if (session.status === 401) return signedOut()
    if (!session.ok) return error("service_unavailable", 502)
    const identity = await session.json() as { user?: { id: string; emailVerified: boolean; name: string } } | null
    const user = identity?.user
    if (typeof user?.id !== "string" || !user.id || user.emailVerified !== true) return signedOut()
    if (action === "session" && !input.syncProfile) return withSession(response({ id: user.id }), session)
    if (action !== "session" && input.account !== user.id) return error("account_changed", 401)

    const jwt = await auth("/token")
    if (jwt.status === 401) return signedOut()
    if (!jwt.ok) return error("service_unavailable", 502)
    const { token } = await jwt.json() as { token?: string }
    if (!token || typeof token !== "string") return error("service_unavailable", 502)
    const query = (path: string, body?: object, prefer = "return=representation") =>
      fetch(target.data + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          ...(body && { "Content-Type": "application/json", Prefer: prefer }),
        },
        body: body && JSON.stringify(body),
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
      })
    if (action === "session") {
      const profile = await query("/profiles?on_conflict=id",
        { display_name: String(user.name || "Member").trim().slice(0, 80) },
        "resolution=ignore-duplicates,return=minimal")
      if (!profile.ok) return error("profile_failed", 502)
      return withSession(response({ id: user.id }), session)
    }
    if (action === "list") {
      const page = input.page
      if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 0 || page > 1000000) {
        return error("invalid_page")
      }
      const params = new URLSearchParams({
        select: fields, user_id: "eq." + user.id, order: "created_at.desc,id.desc",
        offset: String(page * pageSize), limit: String(pageSize + 1),
      })
      const rows = await query("/daily_logs?" + params)
      if (!rows.ok) return error("read_failed", 502)
      const logs = await rows.json()
      if (!Array.isArray(logs)) return error("read_failed", 502)
      return withSession(response({ logs: logs.slice(0, pageSize), hasNext: logs.length > pageSize }), session)
    }

    const { activityName, activityMinutes, studyHours, screenTimeMinutes } = input
    const minutes = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 1440
    if (typeof activityName !== "string" || !activityName.trim() || activityName.length > 120
      || !minutes(activityMinutes) || !minutes(screenTimeMinutes)
      || typeof studyHours !== "number" || studyHours < 0 || studyHours > 24 || !Number.isInteger(2 * studyHours)) {
      return error("invalid_activity")
    }
    const saved = await query("/daily_logs?select=xp", {
      activityName: activityName.trim(), activityMinutes, studyHours, screenTimeMinutes,
    })
    if (!saved.ok) return error("save_failed", 502)
    const rows = await saved.json()
    if (!Array.isArray(rows) || !Number.isInteger(rows[0]?.xp)) return error("save_failed", 502)
    return withSession(response({ xp: rows[0].xp }), session)
  } catch {
    return error("service_unavailable", 502)
  }
}
