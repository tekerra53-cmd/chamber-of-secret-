import Link from "next/link";
import { signOut } from "@/app/actions";

type ActiveNav = "chamber" | "games" | "game" | "leaderboard";

export function MemberHeader({
  username,
  eyebrow,
  title,
  subtitle,
  active,
  isAdmin,
}: {
  username: string;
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
        <nav className="member-nav" aria-label="The Chamber">
          <Link className={active === "chamber" ? "active" : ""} href="/dashboard">The Chamber</Link>
          <Link className={active === "games" ? "active" : ""} href="/games">Games</Link>
          <Link className={active === "game" ? "active" : ""} href="/games/smash-or-pass">Smash or Pass</Link>
          <Link className={active === "leaderboard" ? "active" : ""} href="/leaderboard">Leaderboard</Link>
          {isAdmin && <Link href="/admin">Council</Link>}
          <form action={signOut}><button className="button-secondary">Sign out</button></form>
        </nav>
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
