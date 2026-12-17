import type { ReactNode } from "react";

export function ResponsiveNav({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <nav aria-label={label} className={`${className} responsive-nav`} id={id}>
      {children}
    </nav>
  );
}
