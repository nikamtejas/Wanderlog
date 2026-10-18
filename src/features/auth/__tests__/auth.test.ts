import { strings } from '@/lib/strings';

import { authErrorMessage } from '../errors';
import { hasErrors, isValidEmail, validateSignIn, validateSignUp } from '../validation';

const e = strings.auth.errors;

describe('isValidEmail', () => {
  it('accepts normal addresses, trimming spaces', () => {
    expect(isValidEmail('pranali@example.com')).toBe(true);
    expect(isValidEmail('  tejas+trips@mail.co.uk ')).toBe(true);
  });

  it('rejects obvious typos', () => {
    expect(isValidEmail('pranali@')).toBe(false);
    expect(isValidEmail('pranali@example')).toBe(false);
    expect(isValidEmail('pran ali@example.com')).toBe(false);
  });
});

describe('validateSignIn', () => {
  it('requires a valid email and a password', () => {
    expect(validateSignIn({ email: 'x', password: '' })).toEqual({
      email: e.emailInvalid,
      password: e.passwordRequired,
    });
    expect(hasErrors(validateSignIn({ email: 'a@b.de', password: 'secret' }))).toBe(false);
  });
});

describe('validateSignUp', () => {
  it('requires a name, valid email and 8+ character password', () => {
    expect(validateSignUp({ name: '  ', email: 'a@b', password: '1234567' })).toEqual({
      name: e.nameRequired,
      email: e.emailInvalid,
      password: e.passwordTooShort,
    });
    expect(
      hasErrors(validateSignUp({ name: 'Pranali', email: 'p@example.com', password: '12345678' })),
    ).toBe(false);
  });
});

describe('authErrorMessage', () => {
  it('maps known Supabase error codes to friendly text', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe(e.invalidCredentials);
    expect(authErrorMessage({ code: 'user_already_exists' })).toBe(e.userExists);
    expect(authErrorMessage({ code: 'email_exists' })).toBe(e.userExists);
    expect(authErrorMessage({ code: 'over_email_send_rate_limit' })).toBe(e.rateLimited);
    expect(authErrorMessage({ status: 429 })).toBe(e.rateLimited);
  });

  it('detects network failures', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError' })).toBe(strings.common.networkError);
  });

  it('never shows raw server messages', () => {
    expect(authErrorMessage({ message: 'relation "x" does not exist' })).toBe(
      strings.common.somethingWentWrong,
    );
  });
});
