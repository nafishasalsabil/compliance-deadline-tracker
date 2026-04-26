import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "./supabaseClient";
import type { Me } from "@/services/me";
import { meService } from "@/services/me";

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  me: Me | null;
  isMeLoading: boolean;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [me, setMe] = useState<Me | null>(null);
  const [isMeLoading, setIsMeLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setIsLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!session) {
      setMe(null);
      setIsMeLoading(false);
      return;
    }
    setIsMeLoading(true);
    meService
      .get()
      .then((next) => {
        if (cancelled) return;
        setMe(next);
      })
      .catch(() => {
        if (cancelled) return;
        setMe(null);
      })
      .finally(() => {
        if (cancelled) return;
        setIsMeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.access_token]);

  const value = useMemo(
    () => ({ session, isLoading, me, isMeLoading }),
    [session, isLoading, me, isMeLoading]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

