import { supabase } from '@/lib/supabase';

import type { CurrencyCode } from '../onboarding/countries';
import type { SignInValues, SignUpValues } from './validation';

export async function signInWithEmail({ email, password }: SignInValues) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Returns whether a session started right away (false when email confirmation is required). */
export async function signUpWithEmail({ name, email, password }: SignUpValues): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    // Read by the handle_new_user trigger to fill profiles.display_name.
    options: { data: { display_name: name.trim() } },
  });
  if (error) throw error;
  return data.session !== null;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/** RLS only lets users update their own row. */
export async function updateHomeCurrency(userId: string, currency: CurrencyCode) {
  const { error } = await supabase
    .from('profiles')
    .update({ home_currency: currency })
    .eq('id', userId);
  if (error) throw error;
}
