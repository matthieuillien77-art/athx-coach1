export default function OfflinePage() {
  return (
    <div style={{ minHeight: "70vh", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <h1 className="display">Hors ligne</h1>
      <p className="muted">
        Cette page n'est pas encore en cache. Les écrans déjà ouverts restent disponibles et tes saisies sont
        gardées sur le téléphone ; elles se synchroniseront au retour du réseau.
      </p>
      <a className="btn primary" href="/" style={{ marginTop: 16, alignSelf: "flex-start" }}>Réessayer</a>
    </div>
  );
}
