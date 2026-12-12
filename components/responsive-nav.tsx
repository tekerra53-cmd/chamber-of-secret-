"use client";

import { useState, type ReactNode } from "react";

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
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        aria-controls={id}
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
        className={`responsive-nav-trigger${isOpen ? " is-open" : ""}`}
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <span aria-hidden="true" className="responsive-nav-icon">
          <span />
          <span />
          <span />
        </span>
      </button>
      <nav
        aria-label={label}
        className={`${className} responsive-nav${isOpen ? " is-open" : ""}`}
        id={id}
        onClick={() => setIsOpen(false)}
      >
        {children}
      </nav>
    </>
  );
}
