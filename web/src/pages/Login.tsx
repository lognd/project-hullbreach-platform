import { useState, type FormEvent } from "react";
import { useSubmitting } from "@/components/useSubmitting";
import { ApiError, login } from "@/api/auth";
import { sentence } from "@/auth/rules";
import { saveSession } from "@/auth/session";
import { AppLink } from "@/components/AppLink";
import { Button } from "@/components/Button";
import { navigate } from "@/components/navigate";
import { Notice } from "@/components/Notice";
import { Page } from "@/components/Page";
import { Panel } from "@/components/Readout";
import { TextField } from "@/components/TextField";

/** Id of the form-level error banner, referenced by the form's aria-describedby. */
const FORM_ERROR_ID = "login-form-error";

/** Appended to a failed login when the entered username looks like an email address. */
const EMAIL_HINT_SUFFIX = " Log in with your username, not your email address.";

/** Where to go after login: the `next` path when it is a same-site path (one leading slash), else home. */
export function safeNext(next: string | null): string {
  return next !== null && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

// frob:doc docs/index.md#auth-api-client-and-the-register-page
/** Login form: submits to POST /api/v1/auth/login, keeps the session in memory, and moves home in-app (a page load would drop it); shows a form-level banner on 401/429. */
export function Login() {
  const { pending, run } = useSubmitting();
  const params = new URLSearchParams(window.location.search);
  const expired = params.get("expired") !== null;
  const next = safeNext(params.get("next"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    await run(async () => {
    try {
      const response = await login({ username, password });
      saveSession({
        token: response.token,
        userId: response.user.id,
        username: response.user.username,
        role: response.user.role,
      });
      navigate(next);
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(
          sentence(error.detail) + (username.includes("@") ? EMAIL_HINT_SUFFIX : ""),
        );
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    }
    });
  }

  return (
    <Page
      crumbs={[{ label: "Log in" }]}
      title="Log in"
      purpose="Use your username and password to continue."
      width="form"
    >
      {expired && formError === null ? (
        <Notice tone="info" role="status">
          Your session expired. Log in again to continue; unsaved ship designs are kept.
        </Notice>
      ) : null}
      {formError !== null ? (
        <Notice tone="error" role="alert" id={FORM_ERROR_ID}>
          {formError}
        </Notice>
      ) : null}
      <Panel label="Sign in" className="p-space-24">
        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          aria-describedby={formError !== null ? FORM_ERROR_ID : undefined}
          className="flex flex-col gap-space-16"
        >
          <TextField
            id="login-username"
            name="username"
            label="Username"
            autoComplete="username"
            hint={
              username.includes("@")
                ? "That looks like an email address. Log in with your username instead."
                : undefined
            }
            value={username}
            error={undefined}
            onChange={setUsername}
          />
          <TextField
            id="login-password"
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            error={undefined}
            onChange={setPassword}
          />
          <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
            {pending ? "Logging in..." : "Log in"}
          </Button>
        </form>
      </Panel>
      <p className="text-font-size-14 text-muted">
        Forgot your password? Self-service reset is not available yet. If you are
        locked out, contact the site administrator.
      </p>
      <p className="text-font-size-14 text-muted">
        No account?{" "}
        <AppLink
          href="/register"
          className="font-medium text-accent underline underline-offset-4 hover:text-ink"
        >
          Register
        </AppLink>
      </p>
    </Page>
  );
}
