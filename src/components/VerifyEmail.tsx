import { useState, type SubmitEvent } from "react"
import { accountChanged, call } from "@/lib/neon"
import { Button } from "@/components/ui/button"
import { Card, CardTitle, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"

export function VerifyEmail({ email, back }: { email: string; back: () => void }) {
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const otp = String(new FormData(event.currentTarget).get("otp") ?? "").trim()
    setPending(true)
    setError("")
    setStatus("")
    try {
      await call("verify", { email, otp })
      if (!await accountChanged(true)) setStatus("Email verified. You can now sign in.")
    } catch (issue) {
      if (issue instanceof Error && issue.message === "rate_limit") {
        setError("Please wait before trying another code.")
      } else if (issue instanceof Error && issue.message === "auth_failed") {
        setError("The code is incorrect or expired. Request a new one and try again.")
      } else {
        setError("Could not confirm your session. Try signing in again.")
      }
    } finally {
      setPending(false)
    }
  }

  async function resend() {
    setPending(true)
    setError("")
    setStatus("")
    try {
      await call("resend", { email })
      setStatus("Check your inbox for the latest code.")
    } catch {
      setError("Could not request a code. Please wait a moment and try again.")
    } finally {
      setPending(false)
    }
  }

  return <Card>
    <CardHeader>
      <CardTitle>Verify your email</CardTitle>
      <CardDescription>Enter the code sent to {email} to finish signing up.</CardDescription>
    </CardHeader>
    <CardContent>
      <form method="post" onSubmit={submit} aria-busy={pending}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="signup-code">Verification code</FieldLabel>
            <Input id="signup-code" name="otp" autoComplete="one-time-code" inputMode="numeric"
              pattern="[0-9]{4,10}" maxLength={10} required disabled={pending} />
          </Field>
          <Field>
            <FieldError>{error}</FieldError>
            {status && <p role="status">{status}</p>}
            <Button type="submit" disabled={pending}>Verify email</Button>
            <Button type="button" variant="outline" onClick={resend} disabled={pending}>Send another code</Button>
            <Button type="button" variant="ghost" onClick={back} disabled={pending}>Back to sign in</Button>
          </Field>
        </FieldGroup>
      </form>
    </CardContent>
  </Card>
}
