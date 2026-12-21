import "server-only";
import { sql } from "../db";

/**
 * Logo de l'entreprise imprimé en haut des éditions (fiche BT…).
 * Stocké dans la base (table settings) : il suit les sauvegardes et ne passe jamais par le dépôt du code.
 */
const KEY = "print_logo";
export const LOGO_MAX_BYTES = 1024 * 1024;

type Stored = { mime: string; data: string; name: string };

/** Formats acceptés, reconnus par leur signature (pas par l'extension). SVG refusé : il peut contenir du script. */
export function sniffImage(buf: Buffer): string | null {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function printLogoInfo() {
  const [r] = await sql<{ updatedAt: Date; name: string }[]>`select updated_at, value->>'name' as name from settings where key = ${KEY}`;
  return r ? { version: r.updatedAt.getTime(), name: r.name } : null;
}

export async function printLogoBytes() {
  const [r] = await sql<{ value: Stored }[]>`select value from settings where key = ${KEY}`;
  return r ? { mime: r.value.mime, bytes: Buffer.from(r.value.data, "base64") } : null;
}

export async function savePrintLogo(userId: string, name: string, buf: Buffer) {
  const mime = sniffImage(buf);
  if (!mime) return { error: "Format non reconnu : choisissez une image PNG, JPEG ou WebP." };
  if (buf.length > LOGO_MAX_BYTES) return { error: "Image trop lourde (1 Mo au maximum)." };
  const value: Stored = { mime, data: buf.toString("base64"), name: name.slice(0, 120) };
  await sql.begin(async (tx) => {
    await tx`insert into settings (key, value, updated_at) values (${KEY}, ${tx.json(value)}, now())
             on conflict (key) do update set value = excluded.value, updated_at = now()`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('settings', gen_random_uuid(), 'print_logo:update', ${userId})`;
  });
  return { ok: true as const };
}

export async function clearPrintLogo(userId: string) {
  await sql.begin(async (tx) => {
    await tx`delete from settings where key = ${KEY}`;
    await tx`insert into audit_log (entity_type, entity_id, action, user_id) values ('settings', gen_random_uuid(), 'print_logo:delete', ${userId})`;
  });
}
