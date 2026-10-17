// Page publique affichée juste après l'autorisation Strava.
// Sur iPhone, elle s'ouvre souvent dans une fenêtre à part : on invite à revenir dans l'app.
export default function StravaOkPage() {
  return (
    <div style={{ minHeight: "75vh", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div className="brand" style={{ marginBottom: 20 }}>
        <span className="brand-mark" aria-hidden>σ</span> σθένος
      </div>
      <h1 className="display">Strava est connecté</h1>
      <p className="muted" style={{ fontSize: 16 }}>
        Ferme cette fenêtre (croix en haut à gauche) et reviens dans l'app : l'import de ton historique démarre tout seul
        dans Réglages.
      </p>
      <a className="btn primary" href="/reglages?strava=ok" style={{ marginTop: 16, alignSelf: "flex-start" }}>
        Ouvrir les réglages
      </a>
    </div>
  );
}
