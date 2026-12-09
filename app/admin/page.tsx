import { redirect } from "next/navigation";
import { reviewMembership } from "./actions";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function AdminPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: role, error: roleError } = await supabase
    .from("admin_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (roleError) throw new Error("Could not verify Council permissions");
  if (role?.role !== "main_admin") redirect("/dashboard");

  const { data: pending, error } = await supabase
    .from("profiles").select("id,username,created_at").eq("status", "pending").order("created_at");
  if (error) throw new Error("Could not load membership requests");

  return <main className="dashboard">
    <header className="dash-header"><div><div className="eyebrow">The Council</div><h1>Membership review</h1><p className="muted">Approve or reject pending player requests.</p></div></header>
    <section className="panel"><h2>Pending requests</h2>
      {pending?.length ? <table className="table"><thead><tr><th>Username</th><th>Requested</th><th>Decision</th></tr></thead><tbody>
        {pending.map((profile) => <tr key={profile.id}><td>{profile.username}</td><td>{new Date(profile.created_at).toLocaleDateString()}</td><td><div className="row-actions">
          <form action={reviewMembership}><input type="hidden" name="userId" value={profile.id}/><input type="hidden" name="status" value="approved"/><button className="button">Approve</button></form>
          <form action={reviewMembership}><input type="hidden" name="userId" value={profile.id}/><input type="hidden" name="status" value="rejected"/><button className="button-secondary">Reject</button></form>
        </div></td></tr>)}
      </tbody></table> : <div className="empty">No pending requests.</div>}
    </section>
  </main>;
}
