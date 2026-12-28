import test from "node:test"
import assert from "node:assert/strict"
import { POST } from "../api/mli.ts"
import { domains, monthLabel, scoreAssessment } from "../src/lib/wellbeingScores.ts"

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

const answers = [7, 9, 7, 5, 8, 9, 8, 6, 9, 7, 6, 7]
const invalidAnswers = [
  [], answers.slice(1), [...answers, 1], ...[null, "1", false, -1, 0.5, 11, [5]].map(n => answers.with(3, n)),
]
const month = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" }).slice(0, 7) + "-01"

test("the 12 responses determine all six axes, the raw sum and the unrounded mean", () => {
  assert.equal(domains.length, 6)
  assert.ok(domains.every(d => d.questions.length === 2))
  assert.deepEqual(scoreAssessment(answers), { scores: [8, 6, 8.5, 7, 8, 6.5], total: 88, average: 88 / 12 })
  for (const n of [0, 10]) {
    assert.deepEqual(scoreAssessment(Array(12).fill(n)), { scores: Array(6).fill(n), total: n * 12, average: n })
  }
  assert.equal(monthLabel("2027-01-01"), "January 2027")
})

test("never worrying is scored 10 directly and missing values do not become zero", () => {
  assert.ok(domains[5].questions.every(([, low, high]) => low === "Always worry" && high === "Never worry"))
  assert.equal(scoreAssessment([...Array(10).fill(0), 10, 10]).scores[5], 10)
  for (const values of [...invalidAnswers, Array(12), answers.with(2, NaN), answers.with(2, Infinity)]) {
    assert.equal(scoreAssessment(values), null)
  }
})

test("check-ins require a verified matching account and complete integer responses", async t => {
  const routes = { "/get-session": session, "/token": { token: "test" } }
  const calls = mock(t, routes)
  for (const action of ["assessmentHistory", "saveAssessment"]) {
    assert.equal((await send(action, {}, { cookie: "" })).status, 401)
    assert.equal((await send(action, { account: "bob" })).status, 401)
  }
  const data = { account, answers, month, revision: 0 }
  for (const values of [...invalidAnswers, "bad", null]) {
    assert.equal((await send("saveAssessment", { ...data, answers: values })).status, 400)
  }
  assert.equal((await send("saveAssessment", { ...data, revision: -1 })).status, 400)
  assert.equal((await send("saveAssessment", { ...data, month: "2001-01-01" })).status, 409)
  routes["/get-session"] = { user: { id: account, emailVerified: false } }
  assert.equal((await send("saveAssessment", data)).status, 401)
  assert.equal((await send("assessmentHistory", { account })).status, 401)
  assert.ok(calls.every(c => !c.url.pathname.includes("flourishing_assessments")))
})

test("create and correct this month only, without overwriting concurrent changes", async t => {
  const record = { month, answers, revision: 1 }
  const routes = { "/get-session": session, "/token": { token: "test" }, "/flourishing_assessments": [record] }
  const calls = mock(t, routes)
  const data = { account, answers, month, revision: 0, xp: 100, user_id: "bob", average: 10 }
  const result = await send("saveAssessment", data)
  assert.deepEqual(await result.json(), { record })
  assert.match(result.headers.get("cache-control"), /no-store/)
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { month, answers })
  assert.equal(calls.at(-1).options.method, "POST")
  routes["/flourishing_assessments"] = new Response(null, { status: 409 })
  assert.equal((await send("saveAssessment", data)).status, 409)
  routes["/flourishing_assessments"] = [{ ...record, revision: 2 }]
  assert.equal((await send("saveAssessment", { ...data, revision: 1 })).status, 200)
  const edit = calls.at(-1)
  assert.equal(edit.options.method, "PATCH")
  assert.deepEqual(JSON.parse(edit.options.body), { answers, revision: 2 })
  assert.equal(edit.url.searchParams.get("user_id"), "eq.alice")
  assert.equal(edit.url.searchParams.get("month"), "eq." + month)
  assert.equal(edit.url.searchParams.get("revision"), "eq.1")
  routes["/flourishing_assessments"] = []
  assert.equal((await send("saveAssessment", { ...data, revision: 1 })).status, 409)
})

test("history is scoped, ordered by month and paginated without guessing missing months", async t => {
  const records = Array.from({ length: 21 }, (_, i) => ({ month: (2025 - i) + "-01-01", answers, revision: 1 }))
  const calls = mock(t, { "/get-session": session, "/token": { token: "test" }, "/flourishing_assessments": records })
  assert.equal((await send("assessmentHistory", { account, before: "2026-13-01" })).status, 400)
  const result = await send("assessmentHistory", { account, before: "2026-01-01" })
  assert.deepEqual(await result.json(), { month, records: records.slice(0, 20), hasNext: true })
  const params = calls.at(-1).url.searchParams
  assert.equal(params.get("user_id"), "eq.alice")
  assert.equal(params.get("order"), "month.desc")
  assert.equal(params.get("month"), "lt.2026-01-01")
  assert.equal(params.get("limit"), "21")
})
