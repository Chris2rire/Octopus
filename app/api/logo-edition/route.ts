import { getUser } from "@/lib/auth";
import { printLogoBytes } from "@/lib/data/print-logo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getUser())) return new Response("Connexion requise", { status: 401 });
  const logo = await printLogoBytes();
  if (!logo) return new Response("Aucun logo", { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.mime,
      // L'URL porte la version (?v=…) : le navigateur peut garder l'image en cache.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
