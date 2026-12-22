/** Aide en ligne : structure du contenu. Le texte vit dans lib/help/content.ts. */

export type HelpBlock =
  | { p: string }
  | { list: string[] }
  | { steps: string[] }
  | { tip: string }
  | { warn: string }
  | { defs: [string, string][] };

export type HelpTopic = {
  id: string;
  title: string;
  /** « guide » : comprendre le programme ; « ecran » : aide d'un écran ; « parametrage » : mise en route et administration. */
  kind: "guide" | "ecran" | "parametrage";
  /** Rubrique du menu à laquelle l'écran appartient (pour le classement). */
  area?: string;
  summary: string;
  /** Écrans concernés : « /bons/* » = toute page sous /bons/ ; « * » remplace un segment (identifiant). */
  routes?: string[];
  /** Module dont il faut le droit de lecture pour voir la rubrique dans le sommaire (aucun = tout le monde). */
  module?: string;
  sections: { title: string; blocks: HelpBlock[] }[];
  related?: string[];
};
