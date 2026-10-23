import { strings } from '@/lib/strings';

import type { ProfileInput } from './types';

const e = strings.profile.edit.errors;

// Same limits as the profiles table checks.
export const DISPLAY_NAME_MAX = 80;
export const USERNAME_MAX = 30;
export const BIO_MAX = 500;
const USERNAME = /^[A-Za-z0-9_]{3,30}$/;

export type ProfileErrors = Partial<Record<'displayName' | 'username' | 'bio', string>>;

export function validateProfile(input: ProfileInput): ProfileErrors {
  const errors: ProfileErrors = {};
  if (input.displayName.trim().length > DISPLAY_NAME_MAX) {
    errors.displayName = e.displayNameTooLong;
  }
  const username = cleanUsername(input.username);
  if (username && !USERNAME.test(username)) errors.username = e.usernameFormat;
  if (input.bio.trim().length > BIO_MAX) errors.bio = e.bioTooLong;
  return errors;
}

/** "@Ana_Lisboa " → "Ana_Lisboa". */
export const cleanUsername = (value: string) => value.trim().replace(/^@/, '');

/** Columns to write: trimmed, with empty fields stored as null. */
export function toProfileColumns(input: ProfileInput) {
  return {
    display_name: input.displayName.trim() || null,
    username: cleanUsername(input.username) || null,
    bio: input.bio.trim() || null,
    avatar_url: input.avatarUrl,
  };
}
