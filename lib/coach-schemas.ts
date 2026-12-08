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

/** Programme d'un profil invité (voir types : GuestBlockDef, CoachPlan). */
export interface ProgrammeResult {
  resume: string;
  objectif_reformule: string;
  echeance: string;
  points_de_vigilance: string[];
  principes: string[];
  phases: { nom: string; semaines: number; objectif: string }[];
  reperes: { nom: string; comment: string }[];
  bloc: import("./types").GuestBlockDef;
}

export interface BlocResult {
  bilan: string;
  ajustements: string[];
  bloc: import("./types").GuestBlockDef;
}

const obj = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });
const GUEST_EXERCISE = obj({
  nom: { type: "string" }, detail: { type: "string" }, series: { type: "integer" }, reps: { type: "integer" },
  rpe: { type: "number" }, repos_s: { type: "integer" }, consigne: { type: "string" },
});
const GUEST_SESSION = obj({
  jour: { type: "integer", enum: [1, 2, 3, 4, 5, 6, 7] },
  titre: { type: "string" },
  type: { type: "string", enum: ["force", "endurance", "mixte", "mobilite", "repos"] },
  duree_min: { type: "integer" },
  objectif: { type: "string" },
  sections: { type: "array", items: obj({ titre: { type: "string" }, exercices: { type: "array", items: GUEST_EXERCISE } }) },
});
const GUEST_BLOCK = obj({
  nom: { type: "string" },
  type: { type: "string", enum: ["tests", "accumulation", "intensification", "specifique", "affutage", "recuperation"] },
  objectif: { type: "string" },
  semaine_type: { type: "array", items: GUEST_SESSION },
  progression: { type: "array", items: obj({
    theme: { type: "string" }, allegee: { type: "boolean" }, series_en_plus: { type: "integer" },
    rpe_en_plus: { type: "number" }, consigne: { type: "string" },
  }) },
});

export const SCHEMAS = {
  programme: obj({
    resume: { type: "string" },
    objectif_reformule: { type: "string" },
    echeance: { type: "string", format: "date" },
    points_de_vigilance: strArr,
    principes: strArr,
    phases: { type: "array", items: obj({ nom: { type: "string" }, semaines: { type: "integer" }, objectif: { type: "string" } }) },
    reperes: { type: "array", items: obj({ nom: { type: "string" }, comment: { type: "string" } }) },
    bloc: GUEST_BLOCK,
  }),
  bloc: obj({ bilan: { type: "string" }, ajustements: strArr, bloc: GUEST_BLOCK }),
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
