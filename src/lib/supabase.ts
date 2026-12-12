import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  /^https?:\/\//i.test(supabaseUrl) &&
  !supabaseUrl.includes('your-project-ref.supabase.co') &&
  !supabaseAnonKey.includes('your-supabase-');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  })
  : null;

function requireBrowserClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.',
    );
  }
  return supabase;
}

function getCleanRedirectUrl(): string {
  const redirectUrl = new URL(window.location.href);
  redirectUrl.hash = '';
  redirectUrl.searchParams.delete('code');
  redirectUrl.searchParams.delete('error');
  redirectUrl.searchParams.delete('error_code');
  redirectUrl.searchParams.delete('error_description');
  return redirectUrl.toString();
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const client = requireBrowserClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    throw error;
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName?: string,
): Promise<{ needsEmailConfirmation: boolean; alreadyRegistered: boolean }> {
  const client = requireBrowserClient();
  const trimmedName = fullName?.trim().slice(0, 80);

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: getCleanRedirectUrl(),
      ...(trimmedName ? { data: { full_name: trimmedName } } : {}),
    },
  });

  if (error) {
    throw error;
  }

  const alreadyRegistered = Boolean(
    data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0,
  );

  return {
    needsEmailConfirmation: !data.session && !alreadyRegistered,
    alreadyRegistered,
  };
}

export async function resendSignUpConfirmation(email: string): Promise<void> {
  const client = requireBrowserClient();
  const { error } = await client.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: {
      emailRedirectTo: getCleanRedirectUrl(),
    },
  });

  if (error) {
    throw error;
  }
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const client = requireBrowserClient();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getCleanRedirectUrl(),
  });

  if (error) {
    throw error;
  }
}

export async function updateAccountPassword(password: string): Promise<void> {
  const client = requireBrowserClient();
  const { error } = await client.auth.updateUser({ password });
  if (error) {
    throw error;
  }
}

export async function logOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw error;
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const client = requireBrowserClient();
  const {
    data: { session },
  } = await client.auth.getSession();

  if (!session?.access_token) {
    throw new Error('Please sign in to perform this action.');
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  return fetch(input, { ...init, headers });
}
