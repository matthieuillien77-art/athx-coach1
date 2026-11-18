// Formats de réponse du coach (partagés client / serveur).

export type Kind = "force" | "endurance" | "mixte" | "mobilite" | "test" | "repos";

export interface SeanceResult {
  titre: string;
  type: Kind;
  duree_min: number;
  rpe: number;
  exercices: { nom: string; realise: string; series?: { charge: number; reps: number; rpe: number }[] }[];
  adequation: {
    score: number; // 0-100
    verdict: "conforme" | "proche" | "ecart";
    resume: string;
    ecarts: string[];
    conseil: string;
  };
}

export interface IdeeResult {
  verdict: "oui" | "oui_avec_ajustements" | "non";
  score: number;
  resume: string;
  points_forts: string[];
  risques: string[];
  seance_ajustee: {
    titre: string;
    type: Kind;
    duree_min: number;
    focus: string;
    exercices: { nom: string; detail: string }[];
  };
  quand: string; // date AAAA-MM-JJ conseillée
}

export interface QuestionResult {
  reponse: string;
  a_retenir: string[];
}

const KINDS = ["force", "endurance", "mixte", "mobilite", "test", "repos"];

const strArr = { type: "array", items: { type: "string" } };

export interface MaxResult {
  series: { date: string; charge: number; reps: number; rpe: number }[];
  max_estime: number;
  basse: number;
  haute: number;
  confiance: "faible" | "moyenne" | "bonne";
  explication: string;
  conseil_charge: string;
}

export interface ErgoResult {
  resume: string; // une ligne : « 2000 m en 7:05 · 1:46/500 m · 162 bpm »
  valeurs: { label: string; valeur: string }[];
  lisible: boolean;
}

export const SCHEMAS = {
  ergo: {
    type: "object",
    additionalProperties: false,
    required: ["resume", "valeurs", "lisible"],
    properties: {
      resume: { type: "string" },
      valeurs: { type: "array", items: { type: "object", additionalProperties: false, required: ["label", "valeur"], properties: { label: { type: "string" }, valeur: { type: "string" } } } },
      lisible: { type: "boolean" },
    },
  },
  max: {
    type: "object",
    additionalProperties: false,
    required: ["series", "max_estime", "basse", "haute", "confiance", "explication", "conseil_charge"],
    properties: {
      series: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["date", "charge", "reps", "rpe"],
          properties: { date: { type: "string" }, charge: { type: "number" }, reps: { type: "integer" }, rpe: { type: "number" } },
        },
      },
      max_estime: { type: "number" },
      basse: { type: "number" },
      haute: { type: "number" },
      confiance: { type: "string", enum: ["faible", "moyenne", "bonne"] },
      explication: { type: "string" },
      conseil_charge: { type: "string" },
    },
  },
  seance: {
    type: "object",
    additionalProperties: false,
    required: ["titre", "type", "duree_min", "rpe", "exercices", "adequation"],
    properties: {
      titre: { type: "string" },
      type: { type: "string", enum: KINDS },
      duree_min: { type: "integer" },
      rpe: { type: "integer" },
      exercices: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["nom", "realise", "series"],
          properties: {
            nom: { type: "string" },
            realise: { type: "string" },
            series: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["charge", "reps", "rpe"],
                properties: { charge: { type: "number" }, reps: { type: "integer" }, rpe: { type: "number" } },
              },
            },
          },
        },
      },
      adequation: {
        type: "object",
        additionalProperties: false,
        required: ["score", "verdict", "resume", "ecarts", "conseil"],
        properties: {
          score: { type: "integer" },
          verdict: { type: "string", enum: ["conforme", "proche", "ecart"] },
          resume: { type: "string" },
          ecarts: strArr,
          conseil: { type: "string" },
        },
      },
    },
  },
  idee: {
    type: "object",
    additionalProperties: false,
    required: ["verdict", "score", "resume", "points_forts", "risques", "seance_ajustee", "quand"],
    properties: {
      verdict: { type: "string", enum: ["oui", "oui_avec_ajustements", "non"] },
      score: { type: "integer" },
      resume: { type: "string" },
      points_forts: strArr,
      risques: strArr,
      seance_ajustee: {
        type: "object",
        additionalProperties: false,
        required: ["titre", "type", "duree_min", "focus", "exercices"],
        properties: {
          titre: { type: "string" },
          type: { type: "string", enum: KINDS },
          duree_min: { type: "integer" },
          focus: { type: "string" },
          exercices: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["nom", "detail"],
              properties: { nom: { type: "string" }, detail: { type: "string" } },
            },
          },
        },
      },
      quand: { type: "string", format: "date" },
    },
  },
  question: {
    type: "object",
    additionalProperties: false,
    required: ["reponse", "a_retenir"],
    properties: { reponse: { type: "string" }, a_retenir: strArr },
  },
} as const;
