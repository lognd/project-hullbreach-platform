/** Username length floor, matching the server's schema (src/hullbreach_server/auth/schemas.py). */
export const USERNAME_MIN = 3;
/** Username length ceiling, matching the server. */
export const USERNAME_MAX = 32;
/** Password length floor, matching the server. */
export const PASSWORD_MIN = 8;
/** Password length ceiling, matching the server. */
export const PASSWORD_MAX = 128;

/** Characters a username may contain; the same pattern the server enforces. */
const USERNAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

/** The username rule in one sentence, shown under every username field before the first submit. */
export const USERNAME_RULE = `${USERNAME_MIN}-${USERNAME_MAX} characters: letters, digits, underscore (_), dot (.) and hyphen (-). No spaces.`;

/** The password rule in one sentence, shown under every new-password field. */
export const PASSWORD_RULE = `${PASSWORD_MIN}-${PASSWORD_MAX} characters.`;

/** Returns a sentence-case message when `value` breaks the username rule, else undefined. */
export function usernameProblem(value: string): string | undefined {
  if (value.length < USERNAME_MIN || value.length > USERNAME_MAX) {
    return `Username must be ${USERNAME_MIN}-${USERNAME_MAX} characters long.`;
  }
  if (!USERNAME_PATTERN.test(value)) {
    return "Username may only contain letters, digits, underscore (_), dot (.) and hyphen (-). Spaces are not allowed.";
  }
  return undefined;
}

/** Returns a sentence-case message when `value` is not a plausible email (one "@" with text and a dotted domain), else undefined; shared by Register and Settings. */
export function emailProblem(value: string): string | undefined {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim())) {
    return "Enter a valid email address, like name@example.com.";
  }
  return undefined;
}

/** Returns a sentence-case message when `value` breaks the password rule, else undefined. */
export function passwordProblem(value: string): string | undefined {
  if (value.length < PASSWORD_MIN || value.length > PASSWORD_MAX) {
    return `Password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters long.`;
  }
  return undefined;
}

/** Upper-cases the first letter of a server message so terse errors read as sentences ("username already taken" -> "Username already taken."). */
export function sentence(message: string): string {
  const trimmed = message.trim();
  if (trimmed === "") {
    return trimmed;
  }
  const capped = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capped) ? capped : `${capped}.`;
}
