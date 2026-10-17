"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCalendar, IconCoach, IconJournal, IconTests, IconToday } from "./Icons";

const LINKS = [
  { href: "/", label: "Aujourd'hui", Icon: IconToday },
  { href: "/programme", label: "Programme", Icon: IconCalendar },
  { href: "/coach", label: "Coach", Icon: IconCoach },
  { href: "/journal", label: "Journal", Icon: IconJournal },
  { href: "/progres", label: "Progrès", Icon: IconTests },
];

export default function Nav() {
  const path = usePathname();
  if (path === "/login" || path === "/offline" || path === "/strava-ok") return null;
  return (
    <nav className="nav" aria-label="Navigation principale">
      <div className="nav-inner">
        {LINKS.map(({ href, label, Icon }) => {
          const on = href === "/" ? path === "/" : path.startsWith(href) || (href === "/progres" && path.startsWith("/tests"));
          return (
            <Link key={href} href={href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
              <Icon />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
