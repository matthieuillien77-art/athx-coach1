import Link from "next/link";
import { IconUser } from "./Icons";

/** En-tête : le nom σθένος sur l'Accueil, le nom de l'onglet ailleurs ; le profil à droite. */
export default function TopBar({ extra, title }: { extra?: React.ReactNode; title?: string }) {
  return (
    <header className="topbar">
      {title ? (
        <h1 className="v-title">{title}</h1>
      ) : (
        <Link href="/" className="brand">
          σθένος
        </Link>
      )}
      <div className="row" style={{ gap: 8, flex: "none" }}>
        {extra}
        <Link href="/reglages" className="icon-btn" aria-label="Profil">
          <IconUser size={18} />
        </Link>
      </div>
    </header>
  );
}
