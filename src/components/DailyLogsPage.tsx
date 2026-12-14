import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import type { SavedDailyLog } from "../types"
import { DailyLogForm } from "./DailyLogForm"
import { LogHistory } from "./LogHistory"

const logFields = "id, log_date, studyHours, screenTimeMinutes, activityName, activityMinutes, xp, created_at"
const pageSize = 20

export function DailyLogsPage({ userId }: { userId: string }) {
  const [logs, setLogs] = useState<SavedDailyLog[]>([])
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [hasNext, setHasNext] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const start = page * pageSize
      try {
        const { data, error } = await supabase.from("daily_logs")
          .select(logFields)
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(start, start + pageSize)
          .abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error) throw error
        setLogs(data.slice(0, pageSize))
        setHasNext(data.length > pageSize)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [page, revision, userId])

  function showPage(index: number) {
    setLoading(true)
    setFailed(false)
    setPage(index)
    setRevision(n => n + 1)
  }

  return (
    <section className="daily-page" aria-labelledby="daily-title">
      <a className="return-link" href="#/">← Well-being profile</a>
      <h1 id="daily-title">Daily logs</h1>
      <div className="daily-grid">
        <DailyLogForm onSaved={() => showPage(0)} />
        <section className="history" aria-labelledby="history-title" aria-busy={loading}>
          <h2 id="history-title">Previous logs</h2>
          {loading ? <p role="status">Loading your activities...</p> : failed ? (
            <div role="alert">
              <p>Could not load your logs.</p>
              <button type="button" onClick={() => showPage(page)}>Try again</button>
            </div>
          ) : (
            <>
              <LogHistory logs={logs} />
              {(page > 0 || hasNext) && (
                <nav aria-label="Log history pages">
                  <button disabled={page === 0} onClick={() => showPage(page - 1)}>Newer</button>
                  <button disabled={!hasNext} onClick={() => showPage(page + 1)}>Older</button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </section>
  )
}
