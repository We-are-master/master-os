import { timingSafeEqual } from "node:crypto";

function confere(dado: string | null | undefined, esperado: string | null | undefined): boolean {
  if (!dado || !esperado || dado.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(dado), Buffer.from(esperado));
}

/**
 * Header `x-internal-secret` das chamadas entre servicos da casa. Vale o INTERNAL_SYNC_SECRET
 * da Vercel ou o WORKERS_SECRET, que e o segredo do fixfy-workers no Railway (o INTERNAL_SYNC_SECRET
 * de la e outro valor). Desde 07/12/2026 o fixfy-workers chama as rotinas que moravam no n8n.
 */
export function segredoInternoValido(dado: string | null | undefined): boolean {
  return confere(dado, process.env.INTERNAL_SYNC_SECRET?.trim()) || confere(dado, process.env.WORKERS_SECRET?.trim());
}
