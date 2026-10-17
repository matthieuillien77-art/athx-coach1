import Link from "next/link";
import { IconSettings } from "./Icons";

export default function TopBar() {
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <span className="brand-mark">X</span>
        ATHX COACH
      </Link>
      <Link href="/reglages" className="icon-btn" aria-label="Réglages">
        <IconSettings size={18} />
      </Link>
    </header>
  );
}
