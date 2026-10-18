import { strings } from '@/lib/strings';

const e = strings.auth.errors;

export const MIN_PASSWORD_LENGTH = 8;

export type SignInValues = { email: string; password: string };
export type SignUpValues = SignInValues & { name: string };
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

// Deliberately loose: the server is the real check, this only catches typos.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function validateSignIn({ email, password }: SignInValues): FieldErrors<SignInValues> {
  const errors: FieldErrors<SignInValues> = {};
  if (!isValidEmail(email)) errors.email = e.emailInvalid;
  if (!password) errors.password = e.passwordRequired;
  return errors;
}

export function validateSignUp(values: SignUpValues): FieldErrors<SignUpValues> {
  const errors: FieldErrors<SignUpValues> = {};
  if (!values.name.trim()) errors.name = e.nameRequired;
  if (!isValidEmail(values.email)) errors.email = e.emailInvalid;
  if (values.password.length < MIN_PASSWORD_LENGTH) errors.password = e.passwordTooShort;
  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;
