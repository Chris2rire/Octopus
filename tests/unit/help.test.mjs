// Aide en ligne : chaque écran a sa rubrique, les liens « Voir aussi » existent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { TOPICS, topicById, topicForPath } from "../../lib/help/content.ts";

test("rubrique de l'écran affiché", () => {
  const cases = {
    "/": "accueil", "/bons": "bons", "/bons/nouveau": "bon-nouveau", "/bons/3f2a": "bon-detail",
    "/demandes/nouvelle": "demande-nouvelle", "/demandes/12ab": "demande-detail", "/equipements/x/modifier": "equipement-detail",
    "/preventif/nouveau": "plan-detail", "/preventif": "preventif", "/parametres": "parametres", "/parametres/magasins": "magasins",
    "/taches/preventive": "taches", "/fiche-bt/abc": "bon-fiche", "/achats": "a-venir", "/import": "import", "/aide": null,
  };
  for (const [path, id] of Object.entries(cases)) assert.equal(topicForPath(path)?.id ?? null, id, path);
});

test("identifiants uniques et liens valides", () => {
  const ids = TOPICS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of TOPICS) for (const r of t.related ?? []) assert.ok(topicById(r), `${t.id} → ${r}`);
});

test("chaque écran de l'application a son aide", () => {
  const root = new URL("../../app/", import.meta.url).pathname;
  const pages = [];
  const walk = (dir, url) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        const seg = /^\(.*\)$/.test(f) ? null : /^\[.*\]$/.test(f) ? "x" : f;
        if (["api", "design", "aide", "acces-refuse", "(auth)"].includes(f)) continue;
        walk(p, seg ? `${url}/${seg}` : url);
      } else if (f === "page.tsx") pages.push(url || "/");
    }
  };
  walk(root, "");
  const missing = pages.filter((p) => !topicForPath(p));
  assert.deepEqual(missing, []);
  assert.ok(pages.length > 30);
});
