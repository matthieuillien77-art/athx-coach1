"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBarbell, IconCalendar, IconHome, IconTests, IconJournal } from "./Icons";

const LINKS = [
  { href: "/", label: "Accueil", Icon: IconHome },
  { href: "/programme", label: "Programme", Icon: IconCalendar },
  { href: "/seance", label: "Séance", Icon: IconBarbell, cta: true },
  { href: "/progres", label: "Progrès", Icon: IconTests },
  { href: "/journal", label: "Journal", Icon: IconJournal },
];

export default function Nav() {
  const path = usePathname();
  if (path === "/login" || path === "/offline" || path === "/strava-ok") return null;
  return (
    <nav className="nav" aria-label="Navigation principale">
      <div className="nav-inner">
        {LINKS.map(({ href, label, Icon, cta }) => {
          const on = href === "/"
            ? path === "/"
            : path.startsWith(href) || (href === "/progres" && path.startsWith("/tests")) || (href === "/seance" && path.startsWith("/coach"));
          return (
            <Link key={href} href={href} className={`${on ? "on" : ""} ${cta ? "cta" : ""}`} aria-current={on ? "page" : undefined}>
              {cta ? <span className="cta-disc"><Icon size={24} /></span> : <Icon />}
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
