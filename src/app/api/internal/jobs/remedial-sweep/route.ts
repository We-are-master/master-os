/**
 * Retrabalho que o parceiro original não aceitou em 24h volta para a equipe (Fase 4).
 * Chamado pelo fixfy-workers de hora em hora. Auth: x-internal-secret = INTERNAL_SYNC_SECRET ou WORKERS_SECRET.
 * ?dry-run=1 só lista.
 */
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { segredoInternoValido } from "@/lib/internal-secret";
import { devolverRetrabalhoVencido } from "@/lib/retrabalho";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!segredoInternoValido(req.headers.get("x-internal-secret"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const aplicar = req.nextUrl.searchParams.get("dry-run") !== "1";
  return NextResponse.json({ ok: true, ...(await devolverRetrabalhoVencido(createServiceClient(), { aplicar })) });
}
