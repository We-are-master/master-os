/**
 * "Stop promotions" (botão do template de oferta) ou "STOP" digitado no
 * WhatsApp: o Harvey não responde, tira o número de toda campanha e resolve o
 * ticket da conversa com a tag `marketing-stop` (dono, 03/12/2026: "toda msg de
 * stop promotions já dá solved automático", e pediu que fosse o Harvey).
 *
 * Antes isso dependia de uma varredura do n8n no Mac a cada 10 min
 * (zendesk-respostas.ts); a varredura segue como rede de segurança.
 */

import { ehPedidoDeSaida } from "@/lib/marketing/whatsapp";

/** O texto que conta: o payload do botão ou o texto digitado. */
export function frasesDaMensagem(content: { type: string; text?: string; payload?: string }): string[] {
  return [content.payload, content.type === "text" ? content.text : undefined].map((t) => t?.trim() ?? "").filter(Boolean);
}

export function pediuParaSair(content: { type: string; text?: string; payload?: string }): string | null {
  return frasesDaMensagem(content).find((t) => ehPedidoDeSaida(t)) ?? null;
}

type Passos = {
  tirarDaLista: (telefone: string) => Promise<unknown>;
  passarParaEquipe: (conversationId: string, motivo: string) => Promise<unknown>;
  marcarEstadoEquipe: (conversationId: string, motivo: string) => Promise<void>;
  resolverTicketDaConversa: (telefone: string, nota: string) => Promise<string>;
};

export async function sairDasPromocoes(a: { conversationId: string; telefone: string; frase: string }, p: Passos): Promise<string> {
  const nota = `Opted out: the customer sent "${a.frase}" on WhatsApp. Removed from every campaign and solved by Harvey; it reopens by itself if they write again.`;
  const r: string[] = [];
  r.push(await p.tirarDaLista(a.telefone).then(() => "fora das campanhas").catch((e) => `lista: ${e instanceof Error ? e.message : e}`));
  const motivo = "Opted out of promotions";
  await p.passarParaEquipe(a.conversationId, motivo).catch(() => null);
  await p.marcarEstadoEquipe(a.conversationId, motivo).catch(() => null);
  r.push(await p.resolverTicketDaConversa(a.telefone, nota).catch((e) => `conversa: ${e instanceof Error ? e.message : e}`));
  return r.join(" · ");
}
