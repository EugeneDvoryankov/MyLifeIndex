import { useState, type SubmitEvent } from "react"
import { Plus } from "lucide-react"
import { supabase } from "@/lib/supabase"

export function DailyLogForm({ onSaved }: { onSaved: () => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [earned, setEarned] = useState<number | null>(null)

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const values = new FormData(form)
    const activityName = String(values.get("activityName") ?? "").trim()
    setEarned(null)
    if (!activityName) return setError("Enter an activity name.")
    setSaving(true)
    setError("")
    try {
      // The database supplies ownership, date and XP, and checks every input.
      const { data, error } = await supabase.from("daily_logs").insert({
        activityName,
        activityMinutes: Number(values.get("activityMinutes")),
        studyHours: Number(values.get("studyHours")),
        screenTimeMinutes: Number(values.get("screenTimeMinutes")),
      }).select("xp").single()

      if (error) {
        setError(error.code === "23514" ? "Check the name and times and try again."
          : "Could not save your activity. Check your connection and sign-in status.")
        return
      }
      form.reset()
      setEarned(data.xp)
      onSaved()
    } catch {
      setError("Could not confirm your save. Check your history before trying again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="activity-form" onSubmit={handleSubmit} aria-labelledby="activity-title"
      onChange={() => { setError(""); setEarned(null) }}>
      <h2 id="activity-title">Add daily activity</h2>
      <fieldset disabled={saving}>
        <label>Activity name
          <input name="activityName" type="text" maxLength={120} required
            placeholder="e.g. Morning walk" autoComplete="off" />
        </label>
        <label>Activity time (minutes)
          <input name="activityMinutes" type="number" min={0} max={1440} step={1} placeholder="0" />
        </label>
        <label>Study time (hours)
          <input name="studyHours" type="number" min={0} max={24} step={0.5} placeholder="0" />
        </label>
        <label>Screen time (minutes)
          <input name="screenTimeMinutes" type="number" min={0} max={1440} step={1} placeholder="0" />
        </label>
        <button type="submit" className="activity-action">
          <Plus size={19} aria-hidden="true" />{saving ? "Saving..." : "Save daily log"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {earned !== null && <p role="status">Activity saved · +{earned} XP</p>}
    </form>
  )
}
