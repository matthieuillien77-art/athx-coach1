import Link from "next/link";
import { IconUser } from "./Icons";

export default function TopBar() {
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <span className="brand-mark" aria-hidden>σ</span>
        σθένος
      </Link>
      <Link href="/reglages" className="icon-btn" aria-label="Profil">
        <IconUser size={18} />
      </Link>
    </header>
  );
}
