import { useState, type SubmitEvent } from "react"
import { cn } from "cn"
import { accountChanged, call } from "@/lib/neon"
import { VerifyEmail } from "./VerifyEmail"
import { Button } from "@/components/ui/button"
import { SignupForm } from "@/components/SignUpForm"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const [signUpOpen, setSignUpOpen] = useState(false)
  const [verifyEmail, setVerifyEmail] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const values = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      const email = String(values.get("email") ?? "").trim()
      const result = await call("login", {
        email,
        password: String(values.get("password") ?? ""),
      })
      if (result.verify) return setVerifyEmail(email)
      if (!await accountChanged(true)) setError("Could not restore your session. Enable cookies and try again.")
    } catch (issue) {
      const code = issue instanceof Error ? issue.message : ""
      setError(code === "rate_limit" ? "Please wait before trying again."
        : code === "auth_failed" ? "Could not sign in. Check your email and password."
        : "Could not reach your account. Please try again.")
    } finally {
      setPending(false)
    }
  }

  // Keep a single form in the dialog so registration cannot also submit login.
  if (verifyEmail) return <VerifyEmail email={verifyEmail} back={() => setVerifyEmail("")} />
  if (signUpOpen) {
    return <SignupForm onSignIn={() => setSignUpOpen(false)} />
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle>Login to your account</CardTitle>
          <CardDescription>
            Enter your email below to login to your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="post" onSubmit={handleSubmit} aria-busy={pending}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="m@example.com"
                  required
                  disabled={pending}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password" name="password" type="password"
                  autoComplete="current-password" required disabled={pending}
                />
              </Field>
              <Field>
                <FieldError>{error}</FieldError>
                <Button type="submit" disabled={pending}>
                  {pending ? "Signing in..." : "Login"}
                </Button>
                <FieldDescription className="text-center">
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    className="cursor-pointer underline underline-offset-4 hover:text-primary"
                    disabled={pending}
                    onClick={() => {
                      setError("")
                      setSignUpOpen(true)
                    }}
                  >
                    Sign up
                  </button>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
