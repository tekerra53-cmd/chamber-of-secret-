import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { createServerSupabase } from "@/lib/supabase/server";
import { claimUsername } from "./actions";

const errorMessages: Record<string, string> = {
  invalid: "Choose 3–24 letters, numbers, underscores, or hyphens.",
  taken: "That username is already in use. Try another one.",
  save: "We couldn’t save that username. Please try again.",
};

export default async function ChooseUsernamePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("status,username_set")
    .eq("id", user.id)
    .single();
  if (error || !profile) throw new Error("Could not load your account profile");
  if (profile.status !== "approved") redirect("/pending");
  if (profile.username_set) redirect("/dashboard");

  const errorMessage = params.error ? errorMessages[params.error] : undefined;

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="auth-brand">♛ CHAMBER OF SECRETS</div>
        <h1>Choose your username</h1>
        <p className="muted centered">
          This unique username is your public identity in the Chamber. Your Google
          account ID remains private.
        </p>
        <form action={claimUsername} className="form">
          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              autoComplete="nickname"
              id="username"
              maxLength={24}
              minLength={3}
              name="username"
              pattern="[A-Za-z0-9_-]{3,24}"
              required
            />
            <small className="muted">3–24 letters, numbers, underscores, or hyphens.</small>
          </div>
          {errorMessage && <div className="form-error" role="alert">{errorMessage}</div>}
          <button className="button">Enter the Chamber</button>
        </form>
        <form action={signOut} className="auth-bottom">
          <button className="text-button">Sign out</button>
        </form>
      </section>
    </main>
  );
}
