// Questionnaire de départ d'un nouveau profil : de quoi écrire un programme juste, débutant compris.
// Sept étapes courtes. Les réponses partent telles quelles au coach (libellé : réponse).

export type QType = "text" | "long" | "number" | "date" | "choice" | "multi" | "days";

export interface Question {
  id: string;
  label: string;
  type: QType;
  options?: string[];
  placeholder?: string;
  help?: string;
  optional?: boolean;
  unit?: string;
  /** n'apparaît que si la réponse à cette question contient cette valeur */
  showIf?: { id: string; value: string };
}

export interface Step { title: string; intro: string; questions: Question[] }

export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export const STEPS: Step[] = [
  {
    title: "Toi",
    intro: "Pour que le coach parte de la bonne personne.",
    questions: [
      { id: "prenom", label: "Ton prénom", type: "text" },
      { id: "age", label: "Ton âge", type: "number", unit: "ans" },
      { id: "sexe", label: "Tu es", type: "choice", options: ["Une femme", "Un homme", "Je préfère ne pas le dire"], optional: true },
      { id: "taille", label: "Ta taille", type: "number", unit: "cm", optional: true },
      { id: "poids", label: "Ton poids", type: "number", unit: "kg", optional: true },
    ],
  },
  {
    title: "Ton objectif",
    intro: "Le plus important. Dis-le avec tes mots, même si c'est flou.",
    questions: [
      {
        id: "objectif", label: "Ce que tu veux avant tout", type: "choice",
        options: [
          "Me remettre en forme", "Perdre du poids", "Prendre du muscle", "Devenir plus fort",
          "Courir plus loin ou plus vite", "Préparer une compétition", "Bouger sans douleur, être en meilleure santé", "Être meilleur dans mon sport",
        ],
      },
      { id: "competition", label: "Quelle compétition ?", type: "text", placeholder: "Hyrox Paris, 10 km de Lyon, trail de 30 km…", showIf: { id: "objectif", value: "Préparer une compétition" } },
      { id: "sport", label: "Quel sport ?", type: "text", placeholder: "Foot, tennis, ski…", showIf: { id: "objectif", value: "Être meilleur dans mon sport" } },
      {
        id: "objectif_precis", label: "Dans trois mois, qu'est-ce qui te ferait dire « ça a marché » ?", type: "long",
        placeholder: "Courir 10 km sans m'arrêter, faire 5 tractions, perdre 6 kg, ne plus avoir mal au dos…",
      },
      { id: "echeance", label: "Une date qui compte ?", type: "date", help: "Une compétition, des vacances, un événement. Laisse vide s'il n'y en a pas.", optional: true },
      { id: "pourquoi", label: "Pourquoi maintenant ?", type: "long", optional: true, placeholder: "Ce qui te pousse à t'y mettre." },
    ],
  },
  {
    title: "Ton niveau",
    intro: "Aucune mauvaise réponse : un programme trop dur, c'est un programme qu'on abandonne.",
    questions: [
      {
        id: "experience", label: "Le sport et toi", type: "choice",
        options: [
          "Je n'ai jamais fait de sport régulièrement", "J'en ai fait, mais j'ai arrêté depuis longtemps",
          "Je m'entraîne depuis moins d'un an", "Je m'entraîne régulièrement depuis 1 à 3 ans", "Plus de 3 ans, je connais bien",
        ],
      },
      { id: "frequence", label: "En ce moment, tu t'entraînes", type: "choice", options: ["Pas du tout", "1 à 2 fois par semaine", "3 à 4 fois par semaine", "5 fois ou plus"] },
      { id: "course", label: "La course", type: "choice", options: ["Je ne cours pas", "10 min sans m'arrêter", "30 min sans m'arrêter", "Je cours régulièrement"] },
      { id: "pompes", label: "Pompes d'affilée, sur les pieds", type: "choice", options: ["Aucune", "1 à 5", "6 à 15", "16 à 30", "Plus de 30"] },
      { id: "sports", label: "Tes sports, passés ou actuels", type: "text", optional: true, placeholder: "Foot pendant 10 ans, un peu de vélo…" },
      { id: "charges", label: "Des charges que tu connais ?", type: "long", optional: true, placeholder: "Squat 60 kg × 5, développé couché 50 kg × 8, 5 km en 28 min…" },
    ],
  },
  {
    title: "Ton temps",
    intro: "Le programme se cale sur ta vraie semaine.",
    questions: [
      { id: "jours", label: "Les jours où tu peux t'entraîner", type: "days", help: "Coche tous ceux qui sont possibles : le coach choisira, sans en remplir plus que nécessaire." },
      { id: "duree", label: "Temps par séance", type: "choice", options: ["30 min", "45 min", "1 h", "1 h 15", "1 h 30"] },
      { id: "moment", label: "Plutôt", type: "choice", options: ["Le matin", "Le midi", "Le soir", "Ça dépend"], optional: true },
    ],
  },
  {
    title: "Ton matériel",
    intro: "Pas d'exercice impossible à faire chez toi.",
    questions: [
      { id: "lieu", label: "Où tu t'entraînes", type: "choice", options: ["Salle de sport complète", "Petite salle ou box", "Chez moi avec un peu de matériel", "Chez moi sans matériel", "Dehors surtout"] },
      {
        id: "materiel", label: "Ce que tu as sous la main", type: "multi", optional: true,
        options: ["Haltères", "Kettlebell", "Barre et disques", "Banc", "Barre de traction", "Élastiques", "Corde à sauter", "Rameur", "Vélo", "Tapis de course"],
      },
    ],
  },
  {
    title: "Ta santé",
    intro: "Pour adapter, pas pour juger.",
    questions: [
      { id: "blessures", label: "Douleurs ou blessures, actuelles ou passées", type: "long", optional: true, placeholder: "Genou droit opéré en 2021, mal au bas du dos après une longue journée…" },
      { id: "medical", label: "Un problème de santé à signaler ?", type: "choice", options: ["Non", "Oui"], help: "Cœur, tension, diabète, asthme, grossesse, traitement en cours…" },
      { id: "medical_detail", label: "Lequel ?", type: "text", optional: true, showIf: { id: "medical", value: "Oui" } },
      { id: "sommeil", label: "Tu dors en moyenne", type: "choice", options: ["Moins de 6 h", "6 à 7 h", "7 à 8 h", "Plus de 8 h"] },
      { id: "stress", label: "Ton niveau de stress en ce moment", type: "choice", options: ["Calme", "Normal", "Élevé", "Très élevé"] },
      { id: "travail", label: "Ta journée de travail", type: "choice", options: ["Assis la plupart du temps", "Debout, en mouvement", "Physique (port de charges)"], optional: true },
    ],
  },
  {
    title: "Tes envies",
    intro: "On tient un programme qui nous plaît.",
    questions: [
      {
        id: "aime", label: "Ce que tu aimes, ou aimerais essayer", type: "multi", optional: true,
        options: ["Musculation", "Course", "Vélo", "Natation", "Cardio intense", "Circuits, CrossFit", "Mobilité, yoga", "Sports collectifs", "Marche, rando"],
      },
      { id: "naime_pas", label: "Ce que tu n'as pas envie de faire", type: "text", optional: true, placeholder: "Courir sur tapis, les burpees…" },
      { id: "en_tete", label: "Autre chose que le coach doit savoir ?", type: "long", optional: true, placeholder: "Ce que tu as en tête, ce qui t'a fait arrêter avant, ce qui te motive…" },
    ],
  },
];

export type Answers = Record<string, string | string[]>;

export const visible = (q: Question, a: Answers) => {
  if (!q.showIf) return true;
  const v = a[q.showIf.id];
  return Array.isArray(v) ? v.includes(q.showIf.value) : v === q.showIf.value;
};

const filled = (v: string | string[] | undefined) => (Array.isArray(v) ? v.length > 0 : !!v?.toString().trim());

/** Questions obligatoires encore vides dans cette étape. */
export function missing(step: Step, a: Answers): Question[] {
  return step.questions.filter((q) => visible(q, a) && !q.optional && !filled(a[q.id]));
}

/** Réponses lisibles pour le coach : « libellé : réponse ». */
export function forCoach(a: Answers): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of STEPS) for (const q of s.questions) {
    if (!visible(q, a) || !filled(a[q.id])) continue;
    const v = a[q.id];
    out[q.label] = Array.isArray(v) ? v.join(", ") : `${v}${q.unit ? ` ${q.unit}` : ""}`;
  }
  return out;
}

/** Jours disponibles, 1 = lundi … 7 = dimanche. */
export const daysOf = (a: Answers) => (Array.isArray(a.jours) ? a.jours : []).map((d) => DAYS.indexOf(d) + 1).filter((n) => n > 0);
