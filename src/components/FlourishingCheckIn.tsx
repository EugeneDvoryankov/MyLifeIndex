import { useEffect, useRef, useState } from "react"
import Dialog from "@mui/material/Dialog"
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react"
import { call } from "../lib/neon"
import { domains, monthLabel, scoreAssessment, type Assessment } from "../lib/wellbeingScores"
import "./FlourishingCheckIn.css"

type Props = {
  userId: string | null
  month: string
  current?: Assessment
  onClose: () => void
  onComplete: (record: Assessment) => void
}

const scale = Array.from({ length: 11 }, (_, i) => i)

export function FlourishingCheckIn({ userId, month, current, onClose, onComplete }: Props) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => current?.answers ?? Array(12).fill(null))
  const [step, setStep] = useState(0)
  const [discard, setDiscard] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<"reload" | "retry" | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const domain = domains[step]
  const result = scoreAssessment(answers)
  const answered = answers.filter(n => n !== null).length
  const dirty = answers.some((n, i) => n !== (current?.answers[i] ?? null))

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest(".MuiDialog-paper")?.scrollTo(0, 0)
  }, [step, discard])

  function close() {
    if (saving) return
    if (discard) setDiscard(false)
    else if (dirty) setDiscard(true)
    else onClose()
  }

  async function complete() {
    if (!result || saving) return
    const input = { month, answers: answers as number[], revision: current?.revision ?? 0 }
    if (!userId) return onComplete(input)
    setSaving(true)
    setFailure(null)
    try {
      const { record } = await call("saveAssessment", { account: userId, ...input })
      onComplete(record)
    } catch (error) {
      const conflict = error instanceof Error && ["month_changed", "assessment_changed"].includes(error.message)
      setFailure(conflict ? "reload" : "retry")
      setSaving(false)
    }
  }

  const title = discard ? "Discard your changes?" : domain?.label ?? "Review your answers"
  return (
    <Dialog open onClose={close} aria-labelledby="check-in-heading" maxWidth="md" fullWidth
      PaperProps={{ sx: { width: "min(43rem, 100% - 1rem)", margin: "0.5rem", maxHeight: "95dvh", borderRadius: "1.25rem" } }}>
      <section className="check-in">
        <div className="check-in__top">
          <span>{userId ? monthLabel(month) + " check-in" : "Practice check-in · Nothing saved"}</span>
          <button type="button" className="check-in__close" aria-label="Close check-in" disabled={saving} onClick={close}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {!discard && (
          <div className="check-in__steps" aria-hidden="true">
            {domains.map(({ label }, i) => <span key={label} data-state={i === step ? "active" : i < step ? "done" : ""} />)}
          </div>
        )}
        <h2 id="check-in-heading" ref={heading} tabIndex={-1}>{title}</h2>
        {discard ? (
          <>
            <p>Your unsaved answers will be cleared.</p>
            <div className="check-in__actions">
              <button onClick={onClose}>Discard</button>
              <button className="activity-action" onClick={() => setDiscard(false)}>Keep answering</button>
            </div>
          </>
        ) : domain ? (
          <>
            <p aria-live="polite">Part {step + 1} of 6 · {answered} of 12 answered</p>
            {domain.questions.map(([prompt, low, high], i) => {
              const index = step * 2 + i
              return (
                <fieldset key={prompt}>
                  <legend><span>{index + 1}.</span> {prompt}</legend>
                  <div className="check-in__scale">
                    {scale.map(value => (
                      <label key={value}>
                        <input type="radio" name={"answer-" + index} value={value}
                          aria-label={value === 0 ? "0, " + low : value === 10 ? "10, " + high : String(value)}
                          checked={answers[index] === value}
                          onChange={() => setAnswers(prev => prev.with(index, value))} />
                        <span>{value}</span>
                      </label>
                    ))}
                  </div>
                  <div className="check-in__anchors" aria-hidden="true"><span>0 · {low}</span><span>10 · {high}</span></div>
                </fieldset>
              )
            })}
            <div className="check-in__actions">
              <button onClick={() => step === 0 ? close() : setStep(step - 1)}>
                <ArrowLeft size={17} aria-hidden="true" /> {step ? "Back" : "Cancel"}
              </button>
              <button className="activity-action" onClick={() => setStep(step + 1)}
                disabled={answers[2 * step] === null || answers[2 * step + 1] === null}>
                {step === 5 ? "Review" : "Continue"} <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </>
        ) : result && (
          <>
            <p>All 12 questions answered. Select a pair to make changes.</p>
            <div className="check-in__review">
              {domains.map(({ label }, i) => (
                <button key={label} disabled={saving} onClick={() => setStep(i)}>
                  <span>{label}</span>
                  <strong>{answers[2 * i]} &amp; {answers[2 * i + 1]}</strong>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ))}
            </div>
            <p>{userId
              ? "Save all 12 answers to your account. You can edit them until the end of " + monthLabel(month) + " (Stockholm time)."
              : "Your result stays on this page and clears when you leave or sign in."}</p>
            {failure === "retry" && <p role="alert">Couldn’t confirm the save. Your answers are still here. Try again.</p>}
            {failure === "reload" && <p role="alert">The month or saved check-in changed. Reload to see the latest version. This clears your unsaved answers.</p>}
            <div className="check-in__actions">
              <button disabled={saving} onClick={() => setStep(5)}><ArrowLeft size={17} aria-hidden="true" /> Back</button>
              {failure === "reload" ? (
                <button className="activity-action" onClick={() => window.location.reload()}>Reload profile</button>
              ) : (
                <button className="activity-action" onClick={complete} disabled={saving}>
                  <Check size={17} aria-hidden="true" />
                  {saving ? "Saving…" : !userId ? "See my score" : current ? "Save changes" : "Save check-in"}
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </Dialog>
  )
}
