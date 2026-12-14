import type { SavedDailyLog } from "../types"

export function LogHistory({ logs }: { logs: SavedDailyLog[] }) {
  if (!logs.length) return <p>No saved activities yet.</p>

  return (
    <ol className="activity-list">
      {logs.map(log => (
        <li key={log.id}>
          <time dateTime={log.log_date}>{log.log_date}</time>
          <strong>+{log.xp} XP</strong>
          <h3>{log.activityName}</h3>
          <p>Activity {log.activityMinutes} min · Study {log.studyHours} h · Screen {log.screenTimeMinutes} min</p>
        </li>
      ))}
    </ol>
  )
}
