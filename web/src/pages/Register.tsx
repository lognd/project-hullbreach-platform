import { useState, type FormEvent } from "react";
import { ApiError, login, register } from "@/api/auth";
import {
  PASSWORD_RULE,
  USERNAME_RULE,
  emailProblem,
  passwordProblem,
  sentence,
  usernameProblem,
} from "@/auth/rules";
import { saveSession } from "@/auth/session";
import { navigate } from "@/components/navigate";
import { useSubmitting } from "@/components/useSubmitting";
import { Button, ButtonLink } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { Page } from "@/components/Page";
import { Panel } from "@/components/Readout";
import { TextField } from "@/components/TextField";

/** Field-keyed validation errors, e.g. `{ username: "username already taken" }`. */
type FieldErrors = Record<string, string>;

/** Id of the form-level error banner, referenced by the form's aria-describedby. */
const FORM_ERROR_ID = "register-form-error";

/** Sentence-cases every message in a field-error map. */
function mapValues(errors: FieldErrors): FieldErrors {
  return Object.fromEntries(
    Object.entries(errors).map(([field, message]) => [field, sentence(message)]),
  );
}

/** Moves focus to the first input flagged aria-invalid once React has painted the errors, so keyboard and screen-reader users land on the problem. */
function focusFirstInvalid(form: HTMLFormElement): void {
  window.setTimeout(() => {
    form.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, 0);
}

// frob:doc docs/index.md#auth-api-client-and-the-register-page
/** Registration form: submits to POST /api/v1/auth/register, signs the new user straight in, and shows errors inline next to the offending field, or a form-level banner for a non-field error. */
export function Register() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const { pending, run } = useSubmitting();

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    const problems: FieldErrors = {};
    const usernameIssue = usernameProblem(username);
    if (usernameIssue !== undefined) {
      problems.username = usernameIssue;
    }
    const emailIssue = emailProblem(email);
    if (emailIssue !== undefined) {
      problems.email = emailIssue;
    }
    const passwordIssue = passwordProblem(password);
    if (passwordIssue !== undefined) {
      problems.password = passwordIssue;
    }
    if (Object.keys(problems).length > 0) {
      setFieldErrors(problems);
      focusFirstInvalid(event.currentTarget);
      return;
    }
    await run(async () => {
    try {
      await register({ username, email, password });
      try {
        const response = await login({ username, password });
        saveSession({
          token: response.token,
          userId: response.user.id,
          username: response.user.username,
          role: response.user.role,
        });
        navigate("/");
      } catch {
        setSubmitted(true);
      }
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors !== undefined) {
        setFieldErrors(mapValues(error.fieldErrors));
      } else if (error instanceof ApiError && error.field !== undefined) {
        setFieldErrors({ [error.field]: sentence(error.detail) });
      } else if (error instanceof ApiError) {
        setFormError(sentence(error.detail));
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    }
    });
  }

  if (submitted) {
    return (
      <Page
        crumbs={[{ label: "Register" }]}
        title="Registration complete"
        purpose="Your account is ready, but automatic sign-in did not work. Log in to start climbing from 1200."
        width="form"
      >
        <div>
          <ButtonLink href="/login" variant="primary">
            Log in
          </ButtonLink>
        </div>
      </Page>
    );
  }

  return (
    <Page
      crumbs={[{ label: "Register" }]}
      title="Register"
      purpose="Create an account. Your ELO starts at 1200."
      width="form"
    >
      {formError !== null ? (
        <Notice tone="error" role="alert" id={FORM_ERROR_ID}>
          {formError}
        </Notice>
      ) : null}
      <Panel label="New account" className="p-space-24">
        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          aria-describedby={formError !== null ? FORM_ERROR_ID : undefined}
          className="flex flex-col gap-space-16"
        >
          <TextField
            id="register-username"
            name="username"
            label="Username"
            autoComplete="username"
            hint={USERNAME_RULE}
            value={username}
            error={fieldErrors.username}
            onChange={setUsername}
          />
          <TextField
            id="register-email"
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            error={fieldErrors.email}
            onChange={setEmail}
          />
          <TextField
            id="register-password"
            name="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            hint={PASSWORD_RULE}
            value={password}
            error={fieldErrors.password}
            onChange={setPassword}
          />
          <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
            {pending ? "Registering..." : "Register"}
          </Button>
        </form>
      </Panel>
    </Page>
  );
}
