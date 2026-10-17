import { verseOfDay } from "@/lib/verses";

export default function VerseCard({ date }: { date: string }) {
  const v = verseOfDay(date);
  return (
    <figure className={`verse ${v.text.length > 120 ? "long" : ""}`} aria-label="Verset du jour">
      <blockquote>{v.text}</blockquote>
      <figcaption>
        <cite>{v.ref}</cite>
        <span>{v.theme} · Louis Segond 1910</span>
      </figcaption>
    </figure>
  );
}
