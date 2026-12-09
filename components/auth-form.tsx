"use client";

import { useState } from "react";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form.entries())),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(result.error || "The request could not be completed.");
      return;
    }
    window.location.assign(result.redirect || "/dashboard");
  }

  return (
    <form className="form" onSubmit={submit}>
      {mode === "register" && <div className="field"><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="nickname" minLength={3} maxLength={24} required /></div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" maxLength={254} required /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} maxLength={128} required /><small className="muted">Use at least 6 characters. A longer unique password is safer.</small></div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Submit request"}</button>
    </form>
  );
}
