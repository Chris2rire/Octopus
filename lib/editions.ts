/** Les éditions (documents imprimables) d'Octopus. Le code sert à leur associer un modèle Crystal. */
export const EDITIONS = [{ code: "fiche-bt", label: "Fiche bon de travail" }] as const;
export type EditionCode = (typeof EDITIONS)[number]["code"];
export const editionLabel = (code: string | null) => EDITIONS.find((e) => e.code === code)?.label ?? null;
