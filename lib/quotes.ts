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
  { author: "Georges Clemenceau", text: "Il faut savoir ce que l'on veut. Quand on le sait, il faut avoir le courage de le dire ; quand on le dit, il faut avoir le courage de le faire.", attribue: true },
  { author: "Nelson Mandela", text: "Cela semble toujours impossible, jusqu'à ce qu'on le fasse.", attribue: true },
  { author: "Napoléon Ier", text: "La mort n'est rien ; mais vivre vaincu et sans gloire, c'est mourir tous les jours.", attribue: true },
  { author: "Napoléon Ier", text: "On s'engage, et puis on voit.", attribue: true },
  { author: "Napoléon Ier", text: "Un chef est un marchand d'espérance.", attribue: true },
  { author: "Bonaparte", text: "Soldats, du haut de ces pyramides, quarante siècles vous contemplent.", source: "bataille des Pyramides, 1798 (selon la tradition)" },
  { author: "Alexandre le Grand", text: "Je ne vole pas la victoire.", source: "avant Gaugamèles, d'après Plutarque" },
  { author: "Une mère spartiate", text: "Reviens avec ton bouclier, ou dessus.", source: "d'après Plutarque, Apophtegmes des Lacédémoniennes" },
  { author: "Diénécès, à Sparte", text: "Tant mieux : nous combattrons à l'ombre.", source: "aux Thermopyles, d'après Hérodote, VII, 226" },
  { author: "Socrate", text: "C'est une honte de vieillir sans avoir vu la beauté et la force dont son corps est capable.", source: "d'après Xénophon, Mémorables, III, 12" },
  { author: "Sun Tzu", text: "Connais l'ennemi et connais-toi toi-même ; en cent batailles tu ne seras jamais en péril.", source: "L'Art de la guerre, III" },
  { author: "Marc Aurèle", text: "Ne perds plus ton temps à discuter de ce que doit être un homme de bien. Sois-en un.", source: "Pensées, X, 16" },
  { author: "Épictète", text: "Ce ne sont pas les choses qui troublent les hommes, mais les jugements qu'ils portent sur les choses.", source: "Manuel, 5" },
  { author: "Sénèque", text: "Rien ne me paraît plus malheureux que l'homme à qui il n'est jamais rien arrivé de difficile.", source: "d'après De la Providence, III" },
  { author: "Henri IV", text: "Ralliez-vous à mon panache blanc !", source: "bataille d'Ivry, 1590 (selon la tradition)" },
  { author: "Danton", text: "De l'audace, encore de l'audace, toujours de l'audace.", source: "Assemblée législative, 1792" },
  { author: "Victor Hugo", text: "Ceux qui vivent, ce sont ceux qui luttent.", source: "Les Châtiments" },
  { author: "Friedrich Nietzsche", text: "Ce qui ne me tue pas me rend plus fort.", source: "Crépuscule des idoles" },
  { author: "Albert Camus", text: "La lutte elle-même vers les sommets suffit à remplir un cœur d'homme. Il faut imaginer Sisyphe heureux.", source: "Le Mythe de Sisyphe" },
  { author: "Winston Churchill", text: "Nous nous battrons sur les plages, nous nous battrons sur les terrains de débarquement… nous ne nous rendrons jamais.", source: "Chambre des communes, 4 juin 1940" },
  { author: "Winston Churchill", text: "Si vous traversez l'enfer, continuez d'avancer.", attribue: true },
  { author: "Charles de Gaulle", text: "La France a perdu une bataille ! Mais la France n'a pas perdu la guerre !", source: "affiche « À tous les Français », 1940" },
  { author: "Nelson Mandela", text: "Je ne perds jamais : soit je gagne, soit j'apprends.", attribue: true },
];

/** Versets du Coran (traduction de Muhammad Hamidullah). « … » signale un extrait. */
export const CORAN: { text: string; ref: string }[] = [
  { text: "À côté de la difficulté est, certes, une facilité ! À côté de la difficulté, il y a certes une facilité !", ref: "Sourate 94, 5-6" },
  { text: "Allah n'impose à aucune âme une charge supérieure à sa capacité.", ref: "Sourate 2, 286 (extrait)" },
  { text: "Ô les croyants ! Cherchez secours dans l'endurance et la Salât. Car Allah est avec ceux qui sont endurants.", ref: "Sourate 2, 153" },
  { text: "En vérité, Allah ne modifie point l'état d'un peuple, tant que les individus qui le composent ne modifient pas ce qui est en eux-mêmes.", ref: "Sourate 13, 11 (extrait)" },
  { text: "Ne vous laissez pas battre, ne vous affligez pas…", ref: "Sourate 3, 139 (extrait)" },
  { text: "Ô les croyants ! Soyez endurants. Incitez-vous à l'endurance…", ref: "Sourate 3, 200 (extrait)" },
  { text: "Et qu'en vérité, l'homme n'obtient que le fruit de ses efforts ; et que son effort, en vérité, lui sera présenté.", ref: "Sourate 53, 39-40" },
  { text: "Les endurants auront leur pleine récompense sans compter.", ref: "Sourate 39, 10 (extrait)" },
  { text: "Et soyez endurants, car Allah est avec les endurants.", ref: "Sourate 8, 46 (extrait)" },
  { text: "Et quiconque place sa confiance en Allah, Il lui suffit.", ref: "Sourate 65, 3 (extrait)" },
  { text: "Et quant à ceux qui luttent pour Notre cause, Nous les guiderons certes sur Nos sentiers.", ref: "Sourate 29, 69 (extrait)" },
  { text: "Allah est avec ceux qui L'ont craint avec piété et ceux qui sont bienfaisants.", ref: "Sourate 16, 128" },
];

export interface Motivation {
  kind: "verset" | "coran" | "citation";
  text: string;
  by: string;
  note?: string;
}

/** Fil de motivation : versets et citations en alternance. */
export function motivations(): Motivation[] {
  const out: Motivation[] = [];
  // Bible, citation, Bible, citation, Coran… chaque jour la suivante, sans répétition
  const v = VERSES.map((x): Motivation => ({ kind: "verset", text: x.text, by: x.ref, note: "Bible, Louis Segond 1910" }));
  const q = QUOTES.map((x): Motivation => ({ kind: "citation", text: x.text, by: x.attribue ? `attribué à ${x.author}` : x.author, note: x.source }));
  const c = CORAN.map((x): Motivation => ({ kind: "coran", text: x.text, by: x.ref, note: "Coran, trad. Hamidullah" }));
  const pattern = [v, q, v, q, c];
  while (v.length || q.length || c.length) {
    for (const list of pattern) { const m = list.shift(); if (m) out.push(m); }
  }
  return out;
}

/** Index du mot du jour : le même toute la journée. */
export function motivationIndex(date: string): number {
  const all = motivations().length;
  const n = diffDays("2026-01-01", date);
  return ((n % all) + all) % all;
}
