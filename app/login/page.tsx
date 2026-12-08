"use client";

import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (res.ok) window.location.href = "/";
    else setError("Mot de passe ou code incorrect.");
  }

  return (
    <div style={{ minHeight: "80vh", display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div className="brand" style={{ marginBottom: 24 }}>
        <span className="brand-mark" aria-hidden>σ</span> σθένος
      </div>
      <h1 className="display">On y va.</h1>
      <p className="muted">Entre ton mot de passe, ou le code que Matthieu t&apos;a donné.</p>
      <form onSubmit={submit} className="stack" style={{ marginTop: 20 }}>
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          placeholder="Mot de passe ou code"
          aria-label="Mot de passe ou code"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
        {error && <div className="notice err">{error}</div>}
        <button className="btn primary block" disabled={!password || busy}>Entrer</button>
      </form>
    </div>
  );
}
