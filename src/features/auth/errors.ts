import { strings } from '@/lib/strings';

const e = strings.auth.errors;

/** The parts of a Supabase AuthError we rely on. */
export type AuthErrorLike = { code?: string; name?: string; status?: number; message?: string };

const messagesByCode: Record<string, string> = {
  invalid_credentials: e.invalidCredentials,
  user_already_exists: e.userExists,
  email_exists: e.userExists,
  weak_password: e.weakPassword,
  email_not_confirmed: e.emailNotConfirmed,
  over_request_rate_limit: e.rateLimited,
  over_email_send_rate_limit: e.rateLimited,
};

/** Turns a Supabase auth error into a friendly, translatable message. Never shows raw server text. */
export function authErrorMessage(error: AuthErrorLike): string {
  const byCode = error.code ? messagesByCode[error.code] : undefined;
  if (byCode) return byCode;
  if (error.status === 429) return e.rateLimited;
  if (error.name === 'AuthRetryableFetchError' || error.message === 'Network request failed') {
    return strings.common.networkError;
  }
  return strings.common.somethingWentWrong;
}
