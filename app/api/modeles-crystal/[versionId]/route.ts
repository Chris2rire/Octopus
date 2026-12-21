import { can, getUser } from "@/lib/auth";
import { templateFile } from "@/lib/data/report-templates";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const user = await getUser();
  if (!user) return new Response("Connexion requise", { status: 401 });
  if (!can(user, "admin", "read")) return new Response("Accès réservé", { status: 403 });
  const f = await templateFile((await params).versionId);
  if (!f) return new Response("Modèle introuvable", { status: 404 });
  const ascii = f.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new Response(new Uint8Array(f.content), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
