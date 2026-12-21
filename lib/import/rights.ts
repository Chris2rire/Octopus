import { can, type CurrentUser } from "../auth";
import type { ImportKind } from "./columns";

/** Qui peut importer quoi. */
export function importAllowed(user: CurrentUser, kind: ImportKind) {
  switch (kind) {
    case "equipements": return can(user, "equipment", "create");
    case "historique": return can(user, "work_orders", "create");
    case "pieces": return can(user, "stock", "update");
    case "plans": return can(user, "preventive", "create");
  }
}
