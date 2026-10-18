// Phrases de grands personnages, pour la motivation du jour.
// `attribue: true` quand l'attribution est traditionnelle mais non documentée (on l'affiche honnêtement).

import { diffDays } from "./dates";
import { VERSES } from "./verses";

export interface Quote {
  text: string;
  author: string;
  source?: string;
  attribue?: boolean;
}

export const QUOTES: Quote[] = [
  { author: "Napoléon Ier", text: "Impossible n'est pas français.", source: "d'après une lettre au général Lemarois, 1813" },
  { author: "Napoléon Ier", text: "La victoire appartient au plus persévérant.", attribue: true },
  { author: "Napoléon Ier", text: "Le courage est comme l'amour : il veut de l'espérance pour nourriture.", attribue: true },
  { author: "Jules César", text: "Je suis venu, j'ai vu, j'ai vaincu.", source: "Veni, vidi, vici — d'après Suétone" },
  { author: "Léonidas", text: "Viens les prendre.", source: "Molôn labé — réponse à Xerxès, d'après Plutarque" },
  { author: "Hannibal", text: "Je trouverai un chemin, ou j'en ferai un.", attribue: true },
  { author: "Marc Aurèle", text: "Ce qui fait obstacle à l'action fait avancer l'action. Ce qui barre la route devient la route.", source: "Pensées, V, 20" },
  { author: "Marc Aurèle", text: "À l'aube, quand tu as du mal à te lever, aie cette pensée : c'est pour faire œuvre d'homme que je m'éveille.", source: "Pensées, V, 1" },
  { author: "Sénèque", text: "Ce n'est pas parce que les choses sont difficiles que nous n'osons pas, c'est parce que nous n'osons pas qu'elles sont difficiles.", source: "Lettres à Lucilius, 104" },
  { author: "Sénèque", text: "Il n'y a pas de vent favorable pour celui qui ne sait pas où il va.", source: "d'après les Lettres à Lucilius, 71" },
  { author: "Épictète", text: "Rien de grand ne se fait tout d'un coup.", source: "Entretiens, I, 15" },
  { author: "Will Durant, d'après Aristote", text: "Nous sommes ce que nous faisons de manière répétée. L'excellence n'est donc pas un acte, mais une habitude." },
  { author: "Pierre de Coubertin", text: "L'important dans la vie, ce n'est point le triomphe, mais le combat.", source: "Londres, 1908" },
  { author: "Theodore Roosevelt", text: "Le mérite appartient à celui qui descend réellement dans l'arène, dont le visage est couvert de poussière, de sueur et de sang.", source: "discours à la Sorbonne, Paris, 1910" },
  { author: "Winston Churchill", text: "Ne cédez jamais, jamais, jamais — en rien, grand ou petit.", source: "Harrow School, 1941" },
  { author: "Maréchal Foch", text: "Mon centre cède, ma droite recule, situation excellente, j'attaque.", attribue: true },
  { author: "Jeanne d'Arc", text: "Les hommes d'armes batailleront, et Dieu donnera la victoire.", source: "procès de 1431" },
  { author: "Antoine de Saint-Exupéry", text: "Ce qui sauve, c'est de faire un pas. Encore un pas.", source: "Terre des hommes" },
  { author: "Georges Clemenceau", text: "Il faut savoir ce que l'on veut. Quand on le sait, il faut avoir le courage de le dire ; quand on le dit, il faut avoir le courage de le faire.", attribue: true },
  { author: "Muhammad Ali", text: "J'ai détesté chaque minute d'entraînement, mais je me disais : n'abandonne pas, souffre maintenant et vis le reste de ta vie en champion.", attribue: true },
  { author: "Nelson Mandela", text: "Cela semble toujours impossible, jusqu'à ce qu'on le fasse.", attribue: true },
];

export interface Motivation {
  kind: "verset" | "citation";
  text: string;
  by: string;
  note?: string;
}

/** Fil de motivation : versets et citations en alternance. */
export function motivations(): Motivation[] {
  const out: Motivation[] = [];
  const n = Math.max(VERSES.length, QUOTES.length);
  for (let i = 0; i < n; i++) {
    const v = VERSES[i % VERSES.length];
    const q = QUOTES[i % QUOTES.length];
    out.push({ kind: "verset", text: v.text, by: v.ref, note: "Louis Segond 1910" });
    out.push({
      kind: "citation",
      text: q.text,
      by: q.attribue ? `attribué à ${q.author}` : q.author,
      note: q.source,
    });
  }
  return out;
}

/** Index du mot du jour : le même toute la journée. */
export function motivationIndex(date: string): number {
  const all = motivations().length;
  const n = diffDays("2026-01-01", date);
  return ((n % all) + all) % all;
}
