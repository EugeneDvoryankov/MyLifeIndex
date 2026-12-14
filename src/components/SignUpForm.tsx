import { useState, type SubmitEvent } from "react"
import { supabase } from "@/lib/supabase"
import { checkNewPassword, minPasswordLength } from "@/lib/signupSecurity"
import { Button } from "@/components/ui/button"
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

type SignupFormProps = React.ComponentProps<typeof Card> & {
  onSignIn?: () => void
}

export function SignupForm({ onSignIn, ...props }: SignupFormProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [status, setStatus] = useState<"confirm" | "signed-in" | null>(null)

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const form = event.currentTarget
    const values = new FormData(form)
    const fullName = String(values.get("fullName") ?? "").trim()
    const email = String(values.get("email") ?? "").trim()
    const password = String(values.get("password") ?? "")

    if (!fullName) return setError("Enter your full name.")
    if (password !== values.get("confirmPassword")) return setError("Passwords do not match.")

    setError("")
    setPending(true)
    try {
      const issue = await checkNewPassword(password)
      if (issue) return setError(issue)

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          // Supabase only accepts configured callback URLs. Use its Site URL in production.
          emailRedirectTo: import.meta.env.DEV ? "http://localhost:5173/" : undefined,
        },
      })

      if (error) {
        if (error.code === "user_already_exists" || error.code === "email_exists") {
          form.reset()
          setStatus("confirm")
        } else if (error.code === "weak_password") {
          setError("Choose a stronger password and try again.")
        } else {
          setError(error.status === 429 ? "Please wait before trying again."
            : "Could not create an account. Check your details and try again.")
        }
        return
      }

      // The database trigger creates the profile even before email confirmation.
      form.reset()
      setStatus(data.session ? "signed-in" : "confirm")
    } catch {
      setError("Could not reach Supabase. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  if (status) {
    return (
      <Card {...props}>
        <CardHeader role="status">
          <CardTitle>{status === "confirm" ? "Check your email" : "Account created"}</CardTitle>
          <CardDescription>
            {status === "confirm"
              ? "If your address is eligible, you'll receive a confirmation link. Follow it to finish signing up."
              : "You are signed in."}
          </CardDescription>
        </CardHeader>
        {status === "confirm" && onSignIn && (
          <CardContent>
            <Button type="button" onClick={onSignIn}>Back to sign in</Button>
          </CardContent>
        )}
      </Card>
    )
  }

  return (
    <Card {...props}>
      <CardHeader>
        <CardTitle>Create an account</CardTitle>
        <CardDescription>
          Enter your information below to create your account
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form method="post" onSubmit={handleSubmit} aria-busy={pending}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="signup-name">Full Name</FieldLabel>
              <Input
                id="signup-name" name="fullName" type="text" autoComplete="name"
                placeholder="John Doe" maxLength={80} required disabled={pending}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="signup-email">Email</FieldLabel>
              <Input
                id="signup-email" name="email" type="email" autoComplete="email"
                placeholder="m@example.com" required disabled={pending}
              />
              <FieldDescription>
                We&apos;ll use this to contact you. We will not share your email
                with anyone else.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="signup-password">Password</FieldLabel>
              <Input
                id="signup-password" name="password" type="password"
                autoComplete="new-password" minLength={minPasswordLength} required disabled={pending}
              />
              <FieldDescription>
                Use at least {minPasswordLength} characters. We check for leaks with Pwned Passwords using only a short hash prefix.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="signup-confirm">Confirm Password</FieldLabel>
              <Input
                id="signup-confirm" name="confirmPassword" type="password"
                autoComplete="new-password" minLength={minPasswordLength} required disabled={pending}
              />
              <FieldDescription>Please confirm your password.</FieldDescription>
            </Field>
            <Field>
              <FieldError>{error}</FieldError>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating account..." : "Create Account"}
              </Button>
              {onSignIn && (
                <FieldDescription className="px-6 text-center">
                  Already have an account?{" "}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={onSignIn}
                    className="cursor-pointer underline underline-offset-4 hover:text-primary"
                  >
                    Sign in
                  </button>
                </FieldDescription>
              )}
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
