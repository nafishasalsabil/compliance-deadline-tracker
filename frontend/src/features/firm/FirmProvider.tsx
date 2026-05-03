import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

import { useAuth } from "@/features/auth/AuthProvider";
import { meService, type MeFirmRow } from "@/services/me";
import { toApiError } from "@/services/http";

export type FirmContextValue = {
  firms: MeFirmRow[];
  active: MeFirmRow | null;
  isLoading: boolean;
  error: string | null;
};

const FirmContext = createContext<FirmContextValue | undefined>(undefined);

function normalize(resp: MeFirmRow | MeFirmRow[] | null | undefined): MeFirmRow[] {
  if (!resp) return [];
  return Array.isArray(resp) ? resp : [resp];
}

export function FirmProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const [firms, setFirms] = useState<MeFirmRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!session) {
      setFirms([]);
      setIsLoading(false);
      setError(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    meService
      .firm()
      .then((res) => {
        if (cancelled) return;
        setFirms(normalize(res));
      })
      .catch((e) => {
        if (cancelled) return;
        const ae = toApiError(e);
        // Preserve 404 so UI can show a friendly message.
        setError(ae.status === 404 ? "NO_FIRM_MEMBERSHIP" : ae.message);
        setFirms([]);
      })
      .finally(() => {
        if (cancelled) return;
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.access_token]);

  const value = useMemo<FirmContextValue>(() => {
    const active = firms.length > 0 ? firms[0] : null;
    return { firms, active, isLoading, error };
  }, [firms, isLoading, error]);

  return <FirmContext.Provider value={value}>{children}</FirmContext.Provider>;
}

export function useFirm() {
  const ctx = useContext(FirmContext);
  if (!ctx) throw new Error("useFirm must be used within FirmProvider");
  const a = ctx.active;
  return {
    firmId: a?.firm_id ?? null,
    firmName: a?.firm_name ?? null,
    role: a?.role ?? null,
    isPlatformAdmin: a?.is_platform_admin ?? false,
    firms: ctx.firms,
    isFirmLoading: ctx.isLoading,
    firmError: ctx.error,
  };
}

