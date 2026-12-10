import Link from "next/link";
import { IconUser } from "./Icons";

export default function TopBar({ extra }: { extra?: React.ReactNode }) {
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        σθένος
      </Link>
      <div className="row" style={{ gap: 8, flex: "none" }}>
        {extra}
        <Link href="/reglages" className="icon-btn" aria-label="Profil">
          <IconUser size={18} />
        </Link>
      </div>
    </header>
  );
}
