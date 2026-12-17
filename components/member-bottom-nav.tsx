import Link from "next/link";

type BottomNavItem = "home" | "games" | "live" | "rankings" | "chat";

const items: {
  id: Exclude<BottomNavItem, "live">;
  href: string;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "home",
    href: "/dashboard",
    label: "Home",
    icon: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    id: "games",
    href: "/games",
    label: "Games",
    icon: <><path d="M7 8h10a4 4 0 0 1 3.8 2.8l1 3.5a2.3 2.3 0 0 1-3.7 2.4L16 15H8l-2.1 1.7a2.3 2.3 0 0 1-3.7-2.4l1-3.5A4 4 0 0 1 7 8Z" /><path d="M7 10v4m-2-2h4m7-1h.01M18 13h.01" /></>,
  },
  {
    id: "rankings",
    href: "/leaderboard",
    label: "Rankings",
    icon: <><path d="M8 21h8m-4-4v4M7 4h10v7a5 5 0 0 1-10 0z" /><path d="M7 7H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" /></>,
  },
  {
    id: "chat",
    href: "/games/smash-or-pass/lounge#live-chat",
    label: "Chat",
    icon: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></>,
  },
];

export function MemberBottomNav({ active }: { active?: BottomNavItem }) {
  return (
    <nav aria-label="Primary navigation" className="member-bottom-nav">
      {items.slice(0, 2).map((item) => (
        <Link
          aria-current={active === item.id ? "page" : undefined}
          className={`member-bottom-nav-item${active === item.id ? " active" : ""}`}
          href={item.href}
          key={item.id}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">{item.icon}</svg>
          <span>{item.label}</span>
        </Link>
      ))}
      <Link
        aria-current={active === "live" ? "page" : undefined}
        aria-label="Open the OmoPlay live lounge"
        className={`member-bottom-nav-live${active === "live" ? " active" : ""}`}
        href="/games/smash-or-pass/lounge"
      >
        <span className="member-bottom-nav-live-icon">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 3v18M7 7v10m10-10v10M3 10v4m18-4v4" />
          </svg>
        </span>
        <span>Play</span>
      </Link>
      {items.slice(2).map((item) => (
        <Link
          aria-current={active === item.id ? "page" : undefined}
          className={`member-bottom-nav-item${active === item.id ? " active" : ""}`}
          href={item.href}
          key={item.id}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">{item.icon}</svg>
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
