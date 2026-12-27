import test from "node:test"
import assert from "node:assert/strict"
import { POST } from "../api/mli.ts"

const origin = "http://localhost:5173"
const cookie = "__Secure-neon-auth.session_token=fake-opaque-test-session"
const identity = { user: { id: "alice", emailVerified: true, name: "Alice" } }
const session = { ...identity, session: { token: "never-return" } }
const account = "alice"
const form = { account, activityMinutes: 30, studyHours: 1.5, screenTimeMinutes: 120, activityName: " Walk " }

function send(action, input = {}, headers = {}) {
  return POST(new Request(origin + "/api/mli", {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-mli": "1", cookie: cookie + "; unrelated=xyz", ...headers },
    body: JSON.stringify({ action, ...input }),
  }))
}

function mock(t, routes) {
  const calls = []
  t.mock.method(globalThis, "fetch", async (href, options) => {
    const url = new URL(href)
    calls.push({ url, options })
    const key = url.pathname.replace(/^\/neondb\/(auth|rest\/v1)/, "")
    const data = routes[key]
    if (data === undefined) throw Error("Unexpected route " + key)
    return data instanceof Response ? data : Response.json(data)
  })
  return calls
}

test("anonymous visits need no Neon connection, guest logs and cross-site calls are blocked", async t => {
  const calls = mock(t, {})
  assert.deepEqual(await (await send("session", {}, { cookie: "" })).json(), { id: null })
  assert.equal((await send("list", {}, { cookie: "" })).status, 401)
  assert.equal((await send("save", form, { origin: "https://example.invalid" })).status, 403)
  assert.equal((await send("save", form, { "x-mli": "" })).status, 403)
  assert.equal(calls.length, 0)
})

test("register, verify, login, reload and sign out never expose provider tokens", async t => {
  const signedIn = () => Response.json(session, { headers: {
    "set-cookie": cookie + "; Domain=neon.tech; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=None",
  } })
  const calls = mock(t, { "/sign-up/email": { user: { emailVerified: false } },
    "/email-otp/verify-email": signedIn(), "/sign-in/email": signedIn(), "/get-session": session,
    "/token": { token: "test-jwt" }, "/profiles": [], "/sign-out": { success: true } })
  const credentials = { email: "alice@example.invalid", password: "example-testing-value" }
  const register = await send("register", { ...credentials, name: " Alice " })
  assert.deepEqual(await register.json(), { verify: true })
  assert.equal(JSON.parse(calls[0].options.body).name, "Alice")
  for (const [action, input] of [["verify", { email: credentials.email, otp: "012345" }], ["login", credentials]]) {
    const result = await send(action, input)
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { verify: false })
    const header = result.headers.get("set-cookie")
    assert.match(header, /HttpOnly; Secure; SameSite=Lax/)
    assert.doesNotMatch(header, /Domain=/)
    assert.ok(header.startsWith(cookie))
  }
  assert.deepEqual(await (await send("session", { syncProfile: true })).json(), { id: "alice" })
  const profile = calls.at(-1)
  assert.equal(profile.options.headers.Authorization, "Bearer test-jwt")
  assert.equal(profile.options.headers.Cookie, undefined)
  assert.deepEqual(JSON.parse(profile.options.body), { display_name: "Alice" })
  assert.deepEqual(await (await send("session")).json(), { id: "alice" })
  assert.equal(calls.at(-1).options.headers.Cookie, cookie)
  const logout = await send("logout")
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/)
  assert.match(logout.headers.get("cache-control"), /no-store/)
})

test("activity ownership and scoring stay server-controlled", async t => {
  const calls = mock(t, { "/get-session": session, "/token": { token: "test-jwt" }, "/daily_logs": [{ xp: 50 }] })
  assert.equal((await send("save", { ...form, account: "bob" })).status, 401)
  assert.equal((await send("save", { ...form, studyHours: 1.7 })).status, 400)
  const saved = await send("save", { ...form, xp: 999, user_id: "bob", log_date: "2020-01-01" })
  assert.deepEqual(await saved.json(), { xp: 50 })
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), {
    activityMinutes: 30, studyHours: 1.5, screenTimeMinutes: 120, activityName: "Walk",
  })
  assert.equal(calls.filter(c => c.url.pathname.endsWith("/daily_logs")).length, 1)
})

test("pagination is scoped to the current session, deterministic and bounded", async t => {
  const calls = mock(t, { "/get-session": session, "/token": { token: "test" },
    "/daily_logs": Array.from({ length: 21 }, (_, id) => ({ id })) })
  const result = await (await send("list", { account, page: 2 })).json()
  assert.equal(result.logs.length, 20)
  assert.equal(result.hasNext, true)
  const params = calls.at(-1).url.searchParams
  assert.equal(params.get("user_id"), "eq.alice")
  assert.equal(params.get("order"), "created_at.desc,id.desc")
  assert.equal(params.get("limit"), "21")
  assert.equal(params.get("offset"), "40")
})

test("unverified accounts, stale cookies and unavailable upstreams fail closed", async t => {
  const routes = { "/get-session": { user: { id: account, emailVerified: false } } }
  const calls = mock(t, routes)
  assert.equal((await send("save", form)).status, 401)
  routes["/get-session"] = null
  assert.equal((await send("list", { account, page: 0 })).status, 401)
  routes["/get-session"] = new Response("sensitive diagnostics", { status: 500 })
  const result = await send("session")
  assert.equal(result.status, 502)
  assert.deepEqual(await result.json(), { error: "service_unavailable" })
  assert.ok(calls.every(c => c.url.pathname.endsWith("/get-session")))
})
