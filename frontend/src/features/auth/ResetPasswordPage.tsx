import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { supabase } from "./supabaseClient";
import { Button } from "@/shared/ui/button";

const PASSWORD_SETUP_FLAG = "needs_password_setup";

function parseHashParams(hash: string): Record<string, string> {
  const h = hash.startsWith("#") ? hash.slice(1) : hash;
  const sp = new URLSearchParams(h);
  const out: Record<string, string> = {};
  for (const [k, v] of sp.entries()) out[k] = v;
  return out;
}

export function ResetPasswordPage() {
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gateOpen, setGateOpen] = useState(true);

  const tokens = useMemo(() => parseHashParams(window.location.hash), []);
  const accessToken = tokens.access_token ?? null;
  const refreshToken = tokens.refresh_token ?? null;

  useEffect(() => {
    // When coming from Supabase recovery email, we get access+refresh tokens in the URL hash.
    if (!accessToken || !refreshToken) return;
    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error: e }) => {
        if (e) setError(e.message);
        // Remove tokens from the URL for safety.
        window.history.replaceState({}, document.title, window.location.pathname);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not start password reset session"));
  }, [accessToken, refreshToken]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!password || password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setIsSubmitting(true);
    try {
      const { error: e2 } = await supabase.auth.updateUser({ password });
      if (e2) {
        setError(e2.message);
        return;
      }
      try {
        window.localStorage.removeItem(PASSWORD_SETUP_FLAG);
      } catch {
        // ignore
      }
      setMessage("Password updated. Redirecting…");
      window.setTimeout(() => nav("/dashboard", { replace: true }), 700);
    } finally {
      setIsSubmitting(false);
    }
  }

  const missingTokens = !accessToken || !refreshToken;
  const showGate = !missingTokens && gateOpen;

  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-lg border p-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Set your password</h1>
          <p className="text-sm text-slate-600">Choose a password to finish setting up your account.</p>
        </div>

        {missingTokens ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            This link is missing required reset tokens. Please request a new password reset email.
          </div>
        ) : null}

        <div className="space-y-2">
          <label className="block text-sm font-medium">New password</label>
          <input
            className="w-full rounded-md border px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete="new-password"
            required
            disabled={missingTokens}
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-medium">Confirm new password</label>
          <input
            className="w-full rounded-md border px-3 py-2"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            type="password"
            autoComplete="new-password"
            required
            disabled={missingTokens}
          />
        </div>

        {message && <div className="text-sm text-emerald-700">{message}</div>}
        {error && <div className="text-sm text-red-600">{error}</div>}

        <Button className="w-full" disabled={isSubmitting || missingTokens} type="submit">
          {isSubmitting ? "Saving…" : "Set password"}
        </Button>
      </form>

      {showGate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-6">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-lg"
          >
            <h2 className="text-base font-semibold text-neutral-900">Finish setting up your account</h2>
            <p className="mt-1 text-sm text-neutral-600">
              You opened a secure password setup link. Please set your password to continue.
            </p>
            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                onClick={() => {
                  setGateOpen(false);
                  window.setTimeout(() => {
                    const el = document.querySelector<HTMLInputElement>('input[autocomplete="new-password"]');
                    el?.focus();
                  }, 0);
                }}
              >
                Set password
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

