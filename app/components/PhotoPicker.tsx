"use client";

import { useRef } from "react";

export interface Photo { mediaType: "image/jpeg"; data: string; preview: string }

/** Réduit une photo (écran de rameur, SkiErg, montre…) à 1280 px en JPEG pour l'envoyer au coach. */
export async function shrink(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = ko;
      i.src = url;
    });
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const preview = c.toDataURL("image/jpeg", 0.82);
    return { mediaType: "image/jpeg", data: preview.split(",")[1], preview };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function PhotoPicker({ photos, onChange, max = 4 }: { photos: Photo[]; onChange: (p: Photo[]) => void; max?: number }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="photos">
      {photos.map((p, i) => (
        <div key={i} className="photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.preview} alt={`Photo ${i + 1}`} />
          <button type="button" aria-label={`Retirer la photo ${i + 1}`} onClick={() => onChange(photos.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      {photos.length < max && (
        <button type="button" className="btn small photo-add" onClick={() => input.current?.click()}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
          </svg>
          {photos.length ? "Ajouter" : "Photos"}
        </button>
      )}
      <input ref={input} type="file" accept="image/*" multiple hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])].slice(0, max - photos.length);
          e.target.value = "";
          const out = await Promise.all(files.map(shrink));
          onChange([...photos, ...out]);
        }} />
    </div>
  );
}
