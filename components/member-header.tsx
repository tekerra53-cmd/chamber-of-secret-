import Link from "next/link";
import { signOut } from "@/app/actions";
import { ProfileAvatar } from "@/components/profile-avatar";
import { ResponsiveNav } from "@/components/responsive-nav";

type ActiveNav = "chamber" | "games" | "game" | "lounge" | "speed" | "leaderboard" | "profile";

export function MemberHeader({
  username,
  avatarId,
  eyebrow,
  title,
  subtitle,
  active,
  isAdmin,
}: {
  username: string;
  avatarId: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  active: ActiveNav;
  isAdmin?: boolean;
}) {
  return (
    <>
      <header className="chamber-header">
        <Link className="brand" href="/dashboard">
          ♛ <span>CHAMBER<br />OF SECRETS</span>
        </Link>
        <ResponsiveNav className="member-nav" id="member-navigation" label="The Chamber">
          <div className="member-nav-links">
            <Link className={active === "chamber" ? "active" : ""} href="/dashboard">The Chamber</Link>
            <Link className={active === "games" ? "active" : ""} href="/games">Games</Link>
            <Link className={active === "game" ? "active" : ""} href="/games/smash-or-pass">Smash or Pass</Link>
            <Link className={active === "lounge" ? "active" : ""} href="/games/smash-or-pass/lounge">Live lounge</Link>
            <Link className={active === "speed" ? "active" : ""} href="/games/death-by-speed">Death by Speed</Link>
            <Link className={active === "leaderboard" ? "active" : ""} href="/leaderboard">Leaderboard</Link>
          </div>
          <div className="member-nav-account">
            <Link
              className={`member-nav-profile${active === "profile" ? " active" : ""}`}
              href="/profile"
            >
              <ProfileAvatar avatarId={avatarId} />
              <span>Profile</span>
            </Link>
            {isAdmin && <Link className="member-nav-council" href="/admin">Council</Link>}
            <form action={signOut}><button className="button-secondary">Sign out</button></form>
          </div>
        </ResponsiveNav>
      </header>
      <div className="game-hero">
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        <p className="muted">Signed in as {username}.</p>
      </div>
    </>
  );
}
