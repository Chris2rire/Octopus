import "server-only";
import { can, type CurrentUser, type Module } from "../auth";
import { TOPICS } from "./content";
import type { HelpTopic } from "./types";

/** Les rubriques que l'utilisateur peut voir dans le sommaire (selon les écrans auxquels il a accès). */
export const visibleTopics = (user: CurrentUser) => TOPICS.filter((t) => !t.module || can(user, t.module as Module, "read"));

/** Texte brut d'une rubrique, pour la recherche du sommaire. */
export const topicText = (t: HelpTopic) =>
  [t.title, t.summary, ...t.sections.flatMap((s) => [s.title, ...s.blocks.flatMap((b) =>
    "p" in b ? [b.p] : "list" in b ? b.list : "steps" in b ? b.steps : "tip" in b ? [b.tip] : "warn" in b ? [b.warn] : b.defs.flat())])].join(" ");
