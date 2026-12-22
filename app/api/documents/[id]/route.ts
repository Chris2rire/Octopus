import { getUser } from "@/lib/auth";
import { documentFile, isViewable } from "@/lib/data/documents";

export const dynamic = "force-dynamic";

/** Consultation d'un document associé : affiché dans le navigateur (PDF, image, texte) ou téléchargé (?telecharger=1 ou autre type). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new Response("Connexion requise", { status: 401 });
  const f = await documentFile(user, (await params).id);
  if (!f) return new Response("Document introuvable", { status: 404 });
  const inline = isViewable(f.mimeType) && !new URL(req.url).searchParams.has("telecharger");
  const ascii = f.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return new Response(new Uint8Array(f.content), {
    headers: {
      "Content-Type": inline ? f.mimeType : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
      "Content-Length": String(f.content.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Le lecteur PDF de Chrome refuse les pages « sandbox » : la protection s'applique aux autres types.
      ...(f.mimeType === "application/pdf" ? {} : { "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" }),
    },
  });
}
