import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { supabase } from "./supabaseClient";
import { useAuth } from "./AuthProvider";
import { useFirm } from "@/features/firm/FirmProvider";
import { Button } from "@/shared/ui/button";

export function LoginPage() {
  const nav = useNavigate();
  const { session } = useAuth();
  const { firmId, isPlatformAdmin, isFirmLoading, firmError } = useFirm();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!session) return;
    if (isFirmLoading) return;
    if (firmError === "NO_FIRM_MEMBERSHIP") {
      setError("Your account is not linked to a firm. Contact your administrator.");
      return;
    }
    if (firmId) {
      nav(`/firm/${encodeURIComponent(firmId)}/dashboard`, { replace: true });
      return;
    }
    if (isPlatformAdmin) {
      nav("/admin/firms", { replace: true });
      return;
    }
    setError("Your account is not linked to a firm. Contact your administrator.");
  }, [session, isFirmLoading, firmError, firmId, isPlatformAdmin, nav]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      // Firm-aware redirect will run as soon as session + firm context load.
      nav("/", { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-lg border p-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Sign in</h1>
          <p className="text-sm text-slate-600">
            Access is invite-only. Sign in with the account your administrator created for you.
          </p>
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium">Email</label>
          <input
            className="w-full rounded-md border px-3 py-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            autoComplete="email"
            required
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium">Password</label>
          <input
            className="w-full rounded-md border px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {error && <div className="text-sm text-red-600">{error}</div>}
        <Button className="w-full" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}
