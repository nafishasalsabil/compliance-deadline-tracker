import type { User } from "@supabase/supabase-js";

import { supabase } from "@/features/auth/supabaseClient";

let inFlight: Promise<User | null> | null = null;

async function fromSession(): Promise<User | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

export async function getCurrentUser(): Promise<User | null> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const { data } = await supabase.auth.getUser();
      return data.user ?? null;
    } catch {
      // If the navigator lock is contended, fall back to session-based user.
      return await fromSession();
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

