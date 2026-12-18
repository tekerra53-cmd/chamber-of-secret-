import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/app/actions";
import { OmoPlayBrand } from "@/components/omoplay-brand";
import { MemberBottomNav } from "@/components/member-bottom-nav";
import { ProfileAvatar } from "@/components/profile-avatar";
import { ResponsiveNav } from "@/components/responsive-nav";

type ActiveNav = "home" | "games" | "leaderboard" | "messages" | "profile";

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
        <Link aria-label="OmoPlay home" className="brand" href="/dashboard">
          <OmoPlayBrand />
        </Link>
        <Link
          aria-label="View OmoPlay announcements"
          className="member-notifications"
          href="/dashboard#omoplay-feed"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
            <path d="M10 21h4" />
          </svg>
        </Link>
        <Link aria-label={`Open ${username}'s profile`} className="mobile-profile-link" href="/profile">
          <ProfileAvatar avatarId={avatarId} className="mobile-profile-avatar" decorative />
        </Link>
        <ResponsiveNav className="member-nav" id="member-navigation" label="OmoPlay">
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
            <Link
              aria-current={active === "messages" ? "page" : undefined}
              className={active === "messages" ? "active" : ""}
              href="/messages"
            >
              Messages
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
      <div className={`game-hero${active === "home" ? " home-hero" : ""}`}>
        <div className="home-hero-copy">
          <div className="eyebrow">{eyebrow}</div>
          {active === "home" ? (
            <>
              <h1>Welcome back,<br /><span>{username}</span></h1>
              <p className="home-hero-subtitle">{subtitle}</p>
              <div className="home-hero-status">
                <span aria-hidden="true" className="home-hero-status-dot" />
                <span>3 games available</span>
              </div>
            </>
          ) : (
            <>
              <h1>{title}</h1>
              <p className="muted">{subtitle}</p>
            </>
          )}
        </div>
        {active === "home" && (
          <div aria-hidden="true" className="home-hero-art">
            <Image
              alt=""
              aria-hidden="true"
              className="home-controller home-controller-image"
              height={1024}
              priority
              sizes="(max-width: 620px) 100vw, (max-width: 900px) 46vw, 440px"
              src="/images/omoplay-controller.png"
              width={1536}
            />
            <span className="home-hero-spark home-hero-spark-one">✦</span>
            <span className="home-hero-spark home-hero-spark-two">✧</span>
          </div>
        )}
      </div>
      <MemberBottomNav
        active={active === "leaderboard" ? "rankings" : active === "profile" ? undefined : active === "messages" ? "chat" : active}
      />
    </>
  );
}
