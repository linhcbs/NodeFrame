import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types.js';

declare global {
  var _supabaseAdmin: SupabaseClient<Database> | undefined;
}

/**
 * Returns a singleton server-side Supabase client authenticated with the service role key.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (!global._supabaseAdmin) {
    const supabaseUrl = process.env['SUPABASE_URL']?.trim();
    const supabaseServiceKey = (
      process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
      process.env['SUPABASE_SECRET_KEY']
    )?.trim();

    if (!supabaseUrl) {
      throw new Error('SUPABASE_URL must be set in environment variables.');
    }
    if (!supabaseServiceKey) {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY must be set in environment variables.');
    }

    global._supabaseAdmin = createClient<Database>(supabaseUrl, supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return global._supabaseAdmin;
}
