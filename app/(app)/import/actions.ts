"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import type { ImportKind } from "@/lib/import/columns";
import { parseImportFile } from "@/lib/import/parse";
import { importEquipment, importHistory, importParts, importPlans, type ImportReport } from "@/lib/import/run";
import { generateDue } from "@/lib/data/preventive";
import { importAllowed } from "@/lib/import/rights";

export type ImportResult = { report?: ImportReport; error?: string; fileName?: string };

const MAX_BYTES = 15 * 1024 * 1024;

/** mode « check » : tout est vérifié puis annulé. mode « import » : enregistré. */
export async function importAction(kind: ImportKind, mode: "check" | "import", form: FormData): Promise<ImportResult> {
  const user = await requireUser();
  if (!importAllowed(user, kind)) return { error: "Votre profil ne permet pas cet import." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choisissez un fichier Excel (.xlsx) ou CSV." };
  if (file.size > MAX_BYTES) return { error: "Fichier trop lourd (15 Mo au maximum). Découpez-le en plusieurs fichiers." };
  try {
    const parsed = await parseImportFile(kind, file.name, Buffer.from(await file.arrayBuffer()));
    if (parsed.rows.length === 0 && parsed.missing.length === 0) return { error: "Aucune ligne à importer : la première feuille ne contient que les en-têtes.", fileName: file.name };
    const commit = mode === "import";
    const report =
      kind === "equipements"
        ? await importEquipment(user, parsed, { commit, updateExisting: form.get("updateExisting") === "on" })
        : kind === "pieces"
          ? await importParts(user, parsed, { commit, updateExisting: form.get("updateExisting") === "on" })
          : kind === "plans"
            ? await importPlans(user, parsed, { commit, updateExisting: form.get("updateExisting") === "on" })
            : await importHistory(user, parsed, { commit });
    if (commit) {
      revalidatePath("/equipements");
      revalidatePath("/bons");
      revalidatePath("/pieces");
      revalidatePath("/mouvements");
      revalidatePath("/preventif");
      revalidatePath("/planning");
      if (kind === "plans" && report.counts.create + report.counts.update > 0) {
        try {
          const { created } = await generateDue({ userId: user.id, source: "import" });
          if (created.length) report.notes.push(`${created.length} bon(s) de travail préventif(s) créé(s) pour les plans échus.`);
        } catch (e) {
          console.error("Import des plans : génération des BT", e);
          report.notes.push("Les bons des plans échus seront créés lors du prochain passage automatique (dans 30 minutes au plus).");
        }
      }
      revalidatePath("/");
    }
    return { report, fileName: file.name };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Erreurs de lecture prévues (format, fichier vide…) : message tel quel ; sinon message générique.
    if (/^(Format|Ancien format|Le fichier|Trop de lignes|Aucun site)/.test(msg)) return { error: msg, fileName: file.name };
    console.error("Import :", e);
    return { error: "Le fichier n'a pas pu être lu. Vérifiez qu'il s'agit bien d'un fichier Excel (.xlsx) ou CSV non protégé.", fileName: file.name };
  }
}
