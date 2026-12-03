import { getDb } from "@/db";
import { getPhoto } from "@/lib/services/history";
import { getActor } from "@/lib/server/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const photo = await getPhoto(await getDb(), actor, id);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(photo.dataBase64, "base64"), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=86400" },
  });
}
