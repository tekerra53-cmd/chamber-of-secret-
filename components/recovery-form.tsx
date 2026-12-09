"use client";

import { useState } from "react";

export function RecoveryForm({ reset = false }: { reset?: boolean }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const endpoint = reset ? "/api/auth/update-password" : "/api/auth/forgot-password";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form.entries())),
    });
    const result = await response.json();
    if (!response.ok) {
      setError(result.error || "The request could not be completed.");
      return;
    }
    setMessage(result.message);
  }

  return <form className="form" onSubmit={submit}>
    {!reset && <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required /></div>}
    {reset && <div className="field"><label htmlFor="password">New password</label><input id="password" name="password" type="password" minLength={6} maxLength={128} autoComplete="new-password" required /><small className="muted">Use at least 6 characters. A longer unique password is safer.</small></div>}
    {error && <div className="form-error" role="alert">{error}</div>}
    {message && <div className="form-success" role="status">{message}</div>}
    <button className="button">{reset ? "Update password" : "Send recovery link"}</button>
  </form>;
}
