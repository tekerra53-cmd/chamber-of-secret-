import { createServerSupabase } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { ChamberBrand } from "@/components/chamber-brand";

export default async function PendingPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("status,username_set")
    .eq("id", user.id)
    .single();
  if (error || !profile) throw new Error("Could not load your account profile");
  if (profile.status === "approved") {
    redirect(profile.username_set ? "/dashboard" : "/choose-username");
  }

  const statusContent =
    profile.status === "pending"
      ? {
          title: "Your account is being reviewed",
          message: "You can return here later to check your access. Contact the Chamber Council if you think this is taking too long.",
        }
      : profile.status === "rejected"
        ? {
            title: "Access was not approved",
            message: "This account cannot enter the Chamber. Contact the Council if you think this is a mistake.",
          }
        : {
            title: "Your account is paused",
            message: "This account cannot currently enter the Chamber. Contact the Council if you think this is a mistake.",
          };

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <ChamberBrand className="auth-brand" />
        <div className="eyebrow account-status-label">{profile.status} account</div>
        <h1>{statusContent.title}</h1>
        <p className="muted centered">{statusContent.message}</p>
        <form action={signOut} className="auth-bottom">
          <button className="button-secondary" type="submit">Sign out</button>
        </form>
      </section>
    </main>
  );
}
