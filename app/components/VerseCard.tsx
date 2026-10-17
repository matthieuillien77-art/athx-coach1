import { verseOfDay } from "@/lib/verses";

/** Verset du jour : une ligne discrète, dépliable. */
export default function VerseCard({ date }: { date: string }) {
  const v = verseOfDay(date);
  return (
    <details className="verse">
      <summary aria-label="Verset du jour, toucher pour lire">
        <span className="vtext">{v.text}</span>
        <cite>{v.ref}</cite>
      </summary>
      <blockquote>{v.text}</blockquote>
      <div className="vmeta"><cite>{v.ref}</cite> · {v.theme} · Louis Segond 1910</div>
    </details>
  );
}
