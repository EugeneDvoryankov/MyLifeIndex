import { useEffect, useState, useSyncExternalStore } from "react"
import { observeSession } from "./lib/neon"
import Header from "./components/Header"
import { WellbeingProfile } from "./components/WellbeingProfile"
import { DailyLogsPage } from "./components/DailyLogsPage"
import { LoginForm } from "./components/LoginForm"
import "./App.css"

function subscribeToRoute(notify: () => void) {
  window.addEventListener("hashchange", notify)
  return () => window.removeEventListener("hashchange", notify)
}

function isDailyLogsPage() {
  return window.location.hash === "#/daily-logs"
}

export default function App() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [unavailable, setUnavailable] = useState(false)
  const showLogs = useSyncExternalStore(subscribeToRoute, isDailyLogsPage)

  useEffect(() => observeSession((id, failed) => {
    setUserId(id)
    setUnavailable(failed)
  }), [])

  useEffect(() => {
    document.title = (showLogs ? "Daily logs" : "Well-being profile") + " · My Life Index"
    window.scrollTo(0, 0)
  }, [showLogs])

  if (userId === undefined) return <p role="status">Loading session...</p>
  if (unavailable) return <p role="alert">Could not check your session.{" "}
    <button onClick={() => window.location.reload()}>Try again</button></p>

  // Unmount the previous account's form and history on every account change.
  return (
    <div key={userId ?? "guest"} className="life-index">
      <Header signedIn={!!userId} showLogs={showLogs} />
      <main>
        {!showLogs ? (
          <WellbeingProfile userId={userId} />
        ) : userId ? (
          <DailyLogsPage userId={userId} />
        ) : (
          <section className="daily-access" aria-labelledby="access-title">
            <h1 id="access-title">Daily logs</h1>
            <p>Sign in to add an activity and see your private log history.</p>
            <LoginForm />
            <a href="#/">Back to well-being profile</a>
          </section>
        )}
      </main>
    </div>
  )
}
