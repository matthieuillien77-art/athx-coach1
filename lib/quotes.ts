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
  { author: "Pierre Corneille", text: "À vaincre sans péril, on triomphe sans gloire.", source: "Le Cid" },
  { author: "Jean de La Fontaine", text: "Patience et longueur de temps font plus que force ni que rage.", source: "Le Lion et le Rat" },
  { author: "Jean de La Fontaine", text: "Rien ne sert de courir ; il faut partir à point.", source: "Le Lièvre et la Tortue" },
  { author: "Buffon", text: "Le génie n'est qu'une plus grande aptitude à la patience.", attribue: true },
  { author: "Louis Pasteur", text: "Le hasard ne favorise que les esprits préparés.", source: "Lille, 1854" },
  { author: "Victor Hugo", text: "Ceux qui vivent, ce sont ceux qui luttent.", source: "Les Châtiments" },
  { author: "Friedrich Nietzsche", text: "Ce qui ne me tue pas me rend plus fort.", source: "Crépuscule des idoles" },
  { author: "Albert Camus", text: "La lutte elle-même vers les sommets suffit à remplir un cœur d'homme. Il faut imaginer Sisyphe heureux.", source: "Le Mythe de Sisyphe" },
  { author: "Winston Churchill", text: "Nous nous battrons sur les plages, nous nous battrons sur les terrains de débarquement… nous ne nous rendrons jamais.", source: "Chambre des communes, 4 juin 1940" },
  { author: "Winston Churchill", text: "Si vous traversez l'enfer, continuez d'avancer.", attribue: true },
  { author: "Charles de Gaulle", text: "La France a perdu une bataille ! Mais la France n'a pas perdu la guerre !", source: "affiche « À tous les Français », 1940" },
  { author: "Emil Zátopek", text: "Si tu veux courir, cours un kilomètre. Si tu veux changer ta vie, cours un marathon.", attribue: true },
  { author: "Eliud Kipchoge", text: "Aucun être humain n'est limité.", source: "Vienne, 2019, après le marathon en moins de 2 h" },
  { author: "Michael Jordan", text: "J'ai échoué encore et encore dans ma vie. Et c'est pour ça que je réussis.", source: "publicité Nike, 1997" },
  { author: "Mike Tyson", text: "Tout le monde a un plan, jusqu'à ce qu'il prenne un coup de poing dans la figure.", attribue: true },
  { author: "Bruce Lee", text: "Je ne crains pas l'homme qui a pratiqué 10 000 coups une fois, mais celui qui a pratiqué un coup 10 000 fois.", attribue: true },
  { author: "Arnold Schwarzenegger", text: "La force ne vient pas de la victoire. Ce sont tes luttes qui forgent ta force.", attribue: true },
  { author: "Thomas Edison", text: "Je n'ai pas échoué. J'ai simplement trouvé 10 000 façons qui ne fonctionnent pas.", attribue: true },
  { author: "Nelson Mandela", text: "Je ne perds jamais : soit je gagne, soit j'apprends.", attribue: true },
];

/** Phrases de motivation sans auteur, écrites pour la préparation ATHX. */
export const PHRASES: string[] = [
  "Personne ne viendra faire tes séances à ta place.",
  "La discipline, c'est choisir ce que tu veux le plus plutôt que ce que tu veux maintenant.",
  "Chaque rep compte. Même celle que personne ne voit.",
  "Tu n'as pas besoin d'envie. Tu as besoin de commencer.",
  "Le jour de la compétition se gagne aujourd'hui.",
  "Fatigué ? Parfait : c'est là que l'entraînement commence vraiment.",
  "Petits progrès chaque jour, grands résultats en mai.",
  "Ton corps tient plus longtemps que ce que ta tête te raconte.",
  "Pas de raccourci. Juste du travail bien fait, jour après jour.",
  "La régularité bat le talent quand le talent ne s'entraîne pas.",
  "Aujourd'hui, fais la séance. Demain, tu remercieras celui que tu as été.",
  "Le confort ne t'emmènera pas à Madrid.",
  "Une séance ratée, ça arrive. Deux, c'est une habitude qui commence.",
  "Respire, serre la sangle, et pousse.",
  "Ce qui est dur aujourd'hui sera ton échauffement dans trois mois.",
  "Tu ne te bats contre personne d'autre que l'homme d'hier.",
  "Le mental se muscle comme le reste : en le mettant sous tension.",
  "Fais-le bien, puis fais-le lourd, puis fais-le vite.",
  "Les excuses ne soulèvent rien.",
  "Le chrono ne ment pas. Le miroir non plus.",
  "Quand tu as envie d'arrêter, rappelle-toi pourquoi tu as commencé.",
  "Sois celui qui finit la série.",
  "La douleur de la discipline pèse des grammes ; celle du regret pèse des tonnes.",
  "On ne devient pas fort en soulevant ce qui est facile.",
  "Dors, mange, entraîne-toi, recommence.",
  "Gagne la matinée, et la journée suivra.",
  "Ta seule limite, c'est la dernière que tu as acceptée.",
  "Le rameur ne s'arrête pas tant que tu ne le décides pas.",
  "Chaque kilo ajouté à la barre a été mérité.",
  "La motivation te fait démarrer, l'habitude te fait continuer.",
  "Sur la ligne de départ, tu récolteras exactement ce que tu as semé.",
  "Ne compte pas les jours, fais que les jours comptent.",
  "Encore une. Toujours encore une.",
  "Ils verront le résultat. Toi seul connais le prix.",
  "Le doute recule à chaque séance faite.",
  "Pas parfait. Juste présent, tous les jours.",
  "Calme dans la tête, féroce dans l'effort.",
  "Un athlète n'attend pas d'être prêt. Il se prépare.",
  "La sueur d'aujourd'hui, c'est la fierté de demain.",
  "Tu as déjà survécu à toutes tes séances les plus dures. Celle-ci aussi.",
];

export interface Motivation {
  kind: "verset" | "citation" | "phrase";
  text: string;
  by: string;
  note?: string;
}

/** Fil de motivation : versets et citations en alternance. */
export function motivations(): Motivation[] {
  const out: Motivation[] = [];
  // alternance verset / citation / phrase de motivation, sans répétition
  const n = Math.max(VERSES.length, QUOTES.length, PHRASES.length);
  for (let i = 0; i < n; i++) {
    const v = VERSES[i];
    const q = QUOTES[i];
    const p = PHRASES[i];
    if (v) out.push({ kind: "verset", text: v.text, by: v.ref, note: "Louis Segond 1910" });
    if (q) out.push({ kind: "citation", text: q.text, by: q.attribue ? `attribué à ${q.author}` : q.author, note: q.source });
    if (p) out.push({ kind: "phrase", text: p, by: "" });
  }
  return out;
}

/** Index du mot du jour : le même toute la journée. */
export function motivationIndex(date: string): number {
  const all = motivations().length;
  const n = diffDays("2026-01-01", date);
  return ((n % all) + all) % all;
}
