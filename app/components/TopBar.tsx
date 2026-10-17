import Link from "next/link";
import { IconUser } from "./Icons";

export default function TopBar() {
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <img className="brand-mark" src="/icons/mark-96.png?v=4" alt="" width={32} height={32} />
        σθένος
      </Link>
      <Link href="/reglages" className="icon-btn" aria-label="Profil">
        <IconUser size={18} />
      </Link>
    </header>
  );
}
