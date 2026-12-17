import Link from "next/link";
import { signOut } from "@/app/actions";
import { MemberBottomNav } from "@/components/member-bottom-nav";
import { ProfileAvatar } from "@/components/profile-avatar";
import { ResponsiveNav } from "@/components/responsive-nav";

type ActiveNav = "home" | "games" | "leaderboard" | "profile";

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
          <img src="/logo.png" alt="" width="48" height="48" />
          <span>CHAMBER<br />OF SECRETS</span>
        </Link>
        <Link aria-label={`Open ${username}'s profile`} className="mobile-profile-link" href="/profile">
          <ProfileAvatar avatarId={avatarId} className="mobile-profile-avatar" decorative />
        </Link>
        <ResponsiveNav className="member-nav" id="member-navigation" label="The Chamber">
          <div className="member-nav-links">
            <Link
              aria-current={active === "home" ? "page" : undefined}
              className={active === "home" ? "active" : ""}
              href="/dashboard"
            >
              Home
            </Link>
            <Link
              aria-current={active === "games" ? "page" : undefined}
              className={active === "games" ? "active" : ""}
              href="/games"
            >
              Games
            </Link>
            <Link
              aria-current={active === "leaderboard" ? "page" : undefined}
              className={active === "leaderboard" ? "active" : ""}
              href="/leaderboard"
            >
              Leaderboard
            </Link>
          </div>
          <div className="member-nav-account">
            <Link
              aria-label={`Open ${username}'s profile`}
              aria-current={active === "profile" ? "page" : undefined}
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
      </div>
      <MemberBottomNav
        active={active === "leaderboard" ? "rankings" : active === "profile" ? undefined : active}
      />
    </>
  );
}
