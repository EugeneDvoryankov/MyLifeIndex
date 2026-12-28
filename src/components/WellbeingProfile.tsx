import { useEffect, useRef, useState } from "react"
import { ArrowRight, CalendarCheck, Plus } from "lucide-react"
import { call } from "../lib/neon"
import { domains, monthLabel, scoreAssessment, type Assessment } from "../lib/wellbeingScores"
import { FlourishingCheckIn } from "./FlourishingCheckIn"
import "./WellbeingProfile.css"

const maxScore = 10
const chartRadius = 100
const ringScores = [2, 4, 6, 8, maxScore]

function radarPoint(axis: number, score: number) {
  const angle = axis * Math.PI / 3
  const radius = chartRadius * score / maxScore

  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) }
}

function polygonPoints(points: { x: number; y: number }[]) {
  return points.map(({ x, y }) => String(x) + "," + String(y)).join(" ")
}

function Radar({ result }: { result: ReturnType<typeof scoreAssessment> }) {
  const axisEnds = domains.map((_, axis) => radarPoint(axis, maxScore))
  const profilePoints = result?.scores.map((score, axis) => radarPoint(axis, score)) ?? []
  return (
    <figure className="wellbeing-profile__chart" aria-label="Six domain scores out of 10">
      <svg className="wellbeing-profile__radar" viewBox="-110 -121 220 242" aria-hidden="true">
        <polygon className="wellbeing-profile__grid-background" points={polygonPoints(axisEnds)} />
        {axisEnds.map(({ x, y }, axis) => (
          <line key={domains[axis].label} className="wellbeing-profile__grid-line" x1="0" y1="0" x2={x} y2={y} />
        ))}
        {ringScores.map((score) => (
          <polygon
            key={score}
            className={score === maxScore ? "wellbeing-profile__grid-edge" : "wellbeing-profile__grid-line"}
            points={polygonPoints(domains.map((_, axis) => radarPoint(axis, score)))}
          />
        ))}
        {result && <polygon className="wellbeing-profile__shape" points={polygonPoints(profilePoints)} />}
        {profilePoints.map(({ x, y }, axis) => (
          <circle key={domains[axis].label} className="wellbeing-profile__point" cx={x} cy={y} r="3" />
        ))}
        {domains.map(({ label }, axis) => {
          const { x, y } = radarPoint(axis, maxScore + 1.3);

          return (
            <text
              key={label}
              className="wellbeing-profile__mobile-key"
              x={x}
              y={y}
              dominantBaseline="central"
              textAnchor="middle"
            >
              {axis + 1}
            </text>
          );
        })}
      </svg>

      <ol className="wellbeing-profile__domains" role="list">
        {domains.map(({ label }, axis) => (
          <li key={label} className="wellbeing-profile__domain">
            <span className="wellbeing-profile__domain-key" aria-hidden="true">{axis + 1}</span>
            <span>{label}</span>
            <strong>{result?.scores[axis].toFixed(1) ?? "—"}</strong>
          </li>
        ))}
      </ol>
    </figure>
  )
}

async function historyPage(account: string, before?: string, signal?: AbortSignal) {
  const page = await call("assessmentHistory", { account, before }, signal)
  if (page.records.some(row => !Array.isArray(row.answers) || !scoreAssessment(row.answers))) {
    throw new Error("invalid_history")
  }
  return page
}

type History = Awaited<ReturnType<typeof historyPage>>

function MonthlyHistory({ history, selected, select, loadMore, loading, failed }: {
  history: History
  selected: string
  select: (month: string) => void
  loadMore: () => void
  loading: boolean
  failed: boolean
}) {
  const [metric, setMetric] = useState(-1)
  return (
    <section className="monthly" aria-label="Monthly history">
      <div className="monthly__top">
        <h2>Monthly history</h2>
        <select aria-label="Compare scores by domain" value={metric} onChange={event => setMetric(Number(event.target.value))}>
          <option value="-1">Overall score</option>
          {domains.map(({ label }, i) => <option value={i} key={label}>{label}</option>)}
        </select>
      </div>
      <p>Choose a month to see its profile. Only completed check-ins appear here.</p>
      <div className="monthly__list">
        {history.records.map(({ month, answers }) => {
          const result = scoreAssessment(answers)!
          const value = metric === -1 ? result.average : result.scores[metric]
          return (
            <button key={month} onClick={() => select(month)} aria-pressed={selected === month}>
              <time dateTime={month.slice(0, 7)}>{monthLabel(month)}</time>
              <span className="wellbeing-profile__meter" aria-hidden="true">
                <span style={{ width: value * 10 + "%" }} />
              </span>
              <strong>{value.toFixed(1)}</strong>
            </button>
          )
        })}
      </div>
      {failed && <p role="alert">Couldn’t load older results. Try again.</p>}
      {history.hasNext && <button className="profile-link" onClick={loadMore} disabled={loading}>
        {loading ? "Loading…" : "Show older results"}
      </button>}
    </section>
  )
}

export function WellbeingProfile({ userId }: { userId: string | null }) {
  const [history, setHistory] = useState<History | null>(null)
  const [failure, setFailure] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [selected, setSelected] = useState("")
  const [checkingIn, setCheckingIn] = useState(false)
  const [practice, setPractice] = useState<Assessment>()
  const [saved, setSaved] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    void historyPage(userId, undefined, controller.signal).then(page => {
      if (!controller.signal.aborted) setHistory(page)
    }).catch(() => {
      if (!controller.signal.aborted) setFailure(true)
    })
    return () => controller.abort()
  }, [userId, attempt])

  async function loadMore() {
    if (!userId || !history || loadingMore) return
    setLoadingMore(true)
    setFailure(false)
    try {
      const page = await historyPage(userId, history.records.at(-1)?.month)
      setHistory(prev => prev && { ...prev, records: [...prev.records, ...page.records], hasNext: page.hasNext })
    } catch {
      setFailure(true)
    } finally {
      setLoadingMore(false)
    }
  }

  function complete(record: Assessment) {
    if (userId) {
      setHistory(prev => prev && ({
        ...prev, records: [record, ...prev.records.filter(r => r.month !== record.month)],
      }))
      setSelected(record.month)
      setSaved(true)
    } else {
      setPractice(record)
    }
    setCheckingIn(false)
  }

  const records = history?.records ?? []
  const current = userId ? records.find(r => r.month === history?.month) : practice
  const shown = userId ? records.find(r => r.month === selected) ?? records[0] : practice
  const result = shown ? scoreAssessment(shown.answers) : null
  const waiting = userId && !history
  const label = !userId ? (practice ? "Practice result · Unsaved" : "Monthly check-in")
    : shown ? monthLabel(shown.month) : history ? monthLabel(history.month) : "Monthly check-in"
  const action = !userId ? (practice ? "Change answers" : "Try the check-in")
    : current ? "Edit this month’s check-in" : "Start monthly check-in"

  return (
    <section className="wellbeing-profile" aria-labelledby="wellbeing-profile-title">
      <div className="wellbeing-profile__summary">
        <p className="wellbeing-profile__example"><CalendarCheck size={15} aria-hidden="true" /> {label}</p>
        <h1 id="wellbeing-profile-title" ref={heading} tabIndex={-1}>Well-being profile</h1>
        {waiting ? failure ? (
          <p role="alert">Couldn’t load your check-ins.{" "}
            <button className="profile-link" onClick={() => { setFailure(false); setAttempt(n => n + 1) }}>Try again</button>
          </p>
        ) : <p role="status">Loading your check-ins…</p> : (
          <>
            {result ? (
              <div className="wellbeing-profile__average" aria-live="polite">
                <p>Secure Flourishing Index</p>
                <p className="wellbeing-profile__average-value">
                  <strong>{result.average.toFixed(1)}</strong> <span>/ 10</span>
                </p>
                <div className="wellbeing-profile__meter" aria-hidden="true">
                  <span style={{ width: result.average * 10 + "%" }} />
                </div>
                <p>{result.total} of 120 points</p>
                {saved && <p role="status">Check-in saved.</p>}
              </div>
            ) : (
              <p>Answer 12 questions to see how you’re doing across six areas of life.</p>
            )}
            {!userId && <p className="profile-note">Practice answers stay on this page. Log in before starting to save your history.</p>}
            {userId && history && !current && shown && <p className="profile-note">Your {monthLabel(history.month)} check-in is ready.</p>}
            {userId && current && shown !== current && <p className="profile-note">Editing applies to {monthLabel(current.month)}.</p>}
            <button className="activity-action" onClick={() => { setSaved(false); setCheckingIn(true) }}>
              {action} <ArrowRight size={17} aria-hidden="true" />
            </button>
            {practice && <button className="profile-link" onClick={() => setPractice(undefined)}>Clear practice result</button>}
          </>
        )}
        <a className="profile-link" href="#/daily-logs">
          <Plus size={18} aria-hidden="true" /> Add daily activity
        </a>
      </div>

      <Radar result={result} />
      {history && shown && <MonthlyHistory history={history} selected={shown.month} loadMore={loadMore}
        loading={loadingMore} failed={failure} select={month => {
          setSaved(false)
          setSelected(month)
          heading.current?.focus({ preventScroll: true })
          heading.current?.scrollIntoView({ block: "center" })
        }} />}
      <footer className="wellbeing-profile__footer">
        <details>
          <summary>How the Secure Flourishing Index works</summary>
          <p>Each area averages two answers. The overall score averages all 12 answers on a 0–10 scale.
            Daily activities and XP are separate. Check in once per calendar month, using Stockholm time.</p>
          <p>My Life Index presents the <a href="https://hfh.fas.harvard.edu/measuring-flourishing">Secure Flourish measure
            from the Human Flourishing Program at Harvard University</a> as a monthly check-in with shortened scale labels.
            Licensed under <a href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC 4.0</a>.</p>
          <p>VanderWeele, T. J. (2017). <a href="https://doi.org/10.1073/pnas.1702996114">On the promotion of human flourishing</a>.
            Proceedings of the National Academy of Sciences, 114(31), 8148–8156.</p>
        </details>
        <span>For personal reflection</span>
      </footer>
      {checkingIn && <FlourishingCheckIn userId={userId} month={history?.month ?? ""} current={current}
        onClose={() => setCheckingIn(false)} onComplete={complete} />}
    </section>
  )
}
