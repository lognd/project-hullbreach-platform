import { useEffect, useState, type FormEvent } from "react";
import { ApiError, errorMessage } from "@/api/auth";
import { deleteMe, fetchMe, updateMe, type UpdateMeRequest } from "@/api/me";
import {
  PASSWORD_RULE,
  USERNAME_RULE,
  emailProblem,
  passwordProblem,
  sentence,
  usernameProblem,
} from "@/auth/rules";
import { clearSession, saveSession, useSession, type StoredSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { FocusNotice, Notice } from "@/components/Notice";
import { Page } from "@/components/Page";
import { navigate } from "@/components/navigate";
import { Panel } from "@/components/Readout";
import { SignInPrompt } from "@/components/SignInPrompt";
import { TextField } from "@/components/TextField";
import { useSubmitting } from "@/components/useSubmitting";

/** Id of the form-level error banner, referenced by the form's aria-describedby. */
const FORM_ERROR_ID = "settings-form-error";

/** Field-keyed validation errors, e.g. `{ username: "username already taken" }`. */
type FieldErrors = Record<string, string>;

/** Id of the deletion error banner, referenced by the confirm form's aria-describedby. */
const DELETE_ERROR_ID = "settings-delete-error";

// frob:ticket 01M2H5T1168H89BH4V49VR22FC
// frob:doc docs/index.md#account-settings-page
/** Danger zone: a Delete account button opens a password confirm step; on 204 it signs out locally and goes to the landing page, on failure it shows the server's error and keeps the account. */
function DangerZone({ session }: { session: StoredSession }) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleDelete(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (password === "") {
      setError("Enter your password to confirm deletion.");
      return;
    }
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await deleteMe(session.token, password);
      clearSession();
      navigate("/");
    } catch (caught) {
      setBusy(false);
      setError(
        errorMessage(caught),
      );
    }
  }

  function cancel(): void {
    setConfirming(false);
    setPassword("");
    setError(null);
  }

  return (
    <Panel label="Danger zone" className="p-space-24">
      <div className="flex flex-col gap-space-16">
        <p className="m-space-0">
          Deleting your account permanently removes your profile, sessions and match
          records. This cannot be undone.
        </p>
        {!confirming ? (
          <Button
            variant="danger"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Delete account
          </Button>
        ) : (
          <form
            onSubmit={(event) => {
              void handleDelete(event);
            }}
            aria-describedby={error !== null ? DELETE_ERROR_ID : undefined}
            className="flex flex-col gap-space-16"
          >
            {error !== null ? (
              <Notice tone="error" role="alert" id={DELETE_ERROR_ID}>
                {error}
              </Notice>
            ) : null}
            <TextField
              id="settings-delete-password"
              name="delete_password"
              label="Password to confirm deletion"
              type="password"
              autoComplete="current-password"
              value={password}
              error={undefined}
              onChange={setPassword}
            />
            <div className="flex flex-wrap gap-space-16">
              <Button type="submit" variant="danger" disabled={busy} aria-busy={busy}>
                {busy ? "Deleting..." : "Permanently delete my account"}
              </Button>
              <Button onClick={cancel} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}

/** The form for a known session: sends only changed fields, and shows server errors next to the offending field or as a banner. */
function SettingsForm({ session }: { session: StoredSession }) {
  const [username, setUsername] = useState(session.username);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState<{ tone: "info"; text: string } | null>(null);
  const [announce, setAnnounce] = useState(0);
  const [currentEmail, setCurrentEmail] = useState<string | null>(null);
  const { pending, run } = useSubmitting();

  useEffect(() => {
    let cancelled = false;
    fetchMe(session.token)
      .then((me) => {
        if (!cancelled) {
          setCurrentEmail(me.email);
        }
      })
      .catch(() => {
        // The hint below falls back to "Blank keeps the current address."
      });
    return () => {
      cancelled = true;
    };
  }, [session.token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSaved(false);
    setNotice(null);

    const payload: UpdateMeRequest = {};
    if (username.trim() !== session.username) {
      payload.username = username.trim();
    }
    if (email !== "") {
      payload.email = email.trim();
    }
    if (password !== "") {
      payload.password = password;
    }
    if (Object.keys(payload).length === 0) {
      setNotice({ tone: "info", text: "Nothing to change." });
      setAnnounce((count) => count + 1);
      return;
    }
    const problems: FieldErrors = {};
    if (payload.username !== undefined) {
      const issue = usernameProblem(payload.username);
      if (issue !== undefined) {
        problems.username = issue;
      }
    }
    if (payload.email !== undefined) {
      const issue = emailProblem(payload.email);
      if (issue !== undefined) {
        problems.email = issue;
      }
    }
    if (payload.password !== undefined) {
      const issue = passwordProblem(payload.password);
      if (issue !== undefined) {
        problems.password = issue;
      }
    }
    if (Object.keys(problems).length > 0) {
      setFieldErrors(problems);
      setFormError("Some fields need attention.");
      setAnnounce((count) => count + 1);
      return;
    }
    if (payload.email !== undefined || payload.password !== undefined) {
      if (currentPassword === "") {
        setFieldErrors({
          current_password:
            "Enter your current password to change your email or password.",
        });
        setFormError("Some fields need attention.");
        setAnnounce((count) => count + 1);
        return;
      }
      payload.current_password = currentPassword;
    }

    await run(async () => {
    try {
      const profile = await updateMe(session.token, payload);
      saveSession({ ...session, username: profile.username });
      setUsername(profile.username);
      if (payload.email !== undefined) {
        setCurrentEmail(payload.email);
      }
      setEmail("");
      setPassword("");
      setCurrentPassword("");
      setSaved(true);
      setAnnounce((count) => count + 1);
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors !== undefined) {
        setFieldErrors(
          Object.fromEntries(
            Object.entries(error.fieldErrors).map(([key, text]) => [key, sentence(text)]),
          ),
        );
        setFormError("Some fields need attention.");
      } else if (error instanceof ApiError && error.field !== undefined) {
        setFieldErrors({ [error.field]: sentence(error.detail) });
        setFormError("Some fields need attention.");
      } else if (error instanceof ApiError) {
        setFormError(sentence(error.detail));
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setAnnounce((count) => count + 1);
    }
    });
  }

  return (
    <Page
      crumbs={[{ label: "Settings" }]}
      title="Settings"
      purpose="Change your username, email or password."
      width="form"
    >
      <Panel label="Account" className="p-space-24">
        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          aria-describedby={formError !== null ? FORM_ERROR_ID : undefined}
          className="flex flex-col gap-space-16"
        >
          <fieldset className="m-space-0 flex min-w-space-0 flex-col gap-space-16 border-0 p-space-0">
            <legend className="float-left w-full pb-space-4 font-mono text-font-size-12 font-semibold uppercase tracking-widest text-accent">
              Identity
            </legend>
            <TextField
              id="settings-username"
              name="username"
              label="Username"
              autoComplete="username"
              hint={USERNAME_RULE}
              value={username}
              error={fieldErrors.username}
              onChange={setUsername}
            />
          </fieldset>
          <fieldset className="m-space-0 flex min-w-space-0 flex-col gap-space-16 border-0 p-space-0 border-t border-line pt-space-16">
            <legend className="float-left w-full pb-space-4 font-mono text-font-size-12 font-semibold uppercase tracking-widest text-accent">
              Credentials
            </legend>
            <TextField
              id="settings-email"
              name="email"
              label="New email"
              type="email"
              autoComplete="email"
              hint={
                currentEmail !== null
                  ? `Current email: ${currentEmail}. Leave blank to keep it.`
                  : "Blank keeps the current address."
              }
              value={email}
              error={fieldErrors.email}
              onChange={setEmail}
            />
            <TextField
              id="settings-password"
              name="password"
              label="New password"
              type="password"
              autoComplete="new-password"
              hint={`Blank keeps the current password. ${PASSWORD_RULE}`}
              value={password}
              error={fieldErrors.password}
              onChange={setPassword}
            />
            <TextField
              id="settings-current_password"
              name="current_password"
              label="Current password"
              type="password"
              autoComplete="current-password"
              hint="Required to change email or password."
              value={currentPassword}
              error={fieldErrors.current_password}
              onChange={setCurrentPassword}
            />
          </fieldset>
          {saved ? (
            <FocusNotice token={announce} tone="ok" role="status">
              Settings saved.
            </FocusNotice>
          ) : null}
          {notice !== null ? (
            <FocusNotice token={announce} tone={notice.tone} role="status">
              {notice.text}
            </FocusNotice>
          ) : null}
          {formError !== null ? (
            <FocusNotice token={announce} tone="error" role="alert" id={FORM_ERROR_ID}>
              {formError}
            </FocusNotice>
          ) : null}
          <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
            {pending ? "Saving..." : "Save changes"}
          </Button>
        </form>
      </Panel>
      <DangerZone session={session} />
    </Page>
  );
}

// frob:doc docs/index.md#account-settings-page
/** Account settings page: edit username, email and password via PATCH /api/v1/me; signed out it asks the visitor to log in instead. */
export function Settings() {
  const session = useSession();
  if (session === null) {
    return <SignInPrompt title="Settings" reason="to change your account." />;
  }
  return <SettingsForm session={session} />;
}
