/**
 * Inbox do WhatsApp (7983) e CRM (Pipeline e Leads) fora do OS desde 13/12/2026 (dono).
 * O painel lateral da Inbox recarregava 60 dias de mensagens (1,25 MB) a cada 30 s em
 * toda tela e era o maior gasto de saída do Supabase no Railway.
 *
 * Pausado não é apagado: telas, APIs e dados continuam no código e no banco, e o
 * webhook do WhatsApp segue gravando. Para religar, volte INBOX_E_CRM_NO_AR para true
 * e devolva os itens "CRM" e "Inbox" ao menu em src/lib/constants.ts.
 */
export const INBOX_E_CRM_NO_AR = false;

/** Telas que saem do ar com o módulo: o menu não mostra e o middleware manda para o Overview. */
export const ROTAS_PAUSADAS = ["/inbox", "/leads", "/crm", "/website-leads"] as const;

export function rotaPausada(pathname: string): boolean {
  if (INBOX_E_CRM_NO_AR) return false;
  return ROTAS_PAUSADAS.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
