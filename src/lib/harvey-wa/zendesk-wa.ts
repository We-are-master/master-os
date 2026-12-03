/**
 * Parceiro e cliente separados no Zendesk (dono, 29/09/2026: grupos + orgs).
 *
 * O Zendesk abre um ticket para cada conversa de WhatsApp, com um usuário que
 * tem o telefone. O Harvey acha esse usuário pelo número e:
 *  - parceiro: vai para a org dele (🔧, a mesma do sync do OS), tag `partner`,
 *    e o ticket da conversa cai no grupo "Partners"
 *  - cliente (e gente nova): org "Fixfy Customers", tag `customer`, e o perfil
 *    preenchido com o que o OS sabe (nome, e-mail, endereço, id no OS)
 *
 * Grupo, org e campos de usuário são criados na primeira vez (idempotente).
 */

import { externalIdDoLead } from "./primeiro-contato";
import { ACTION_REQUIRED_FIELD_ID, ACTION_REQUIRED_YES } from "@/lib/fila-de-acao";
import { createServiceClient } from "@/lib/supabase/service";
import { responsavel } from "@/lib/responsavel-operacao";
import { zendeskApi, isZendeskConfigured, ZENDESK_REPLY_STATUS_FIELD_ID } from "@/lib/zendesk";
import { syncPartnerToZendesk } from "@/lib/zendesk-partner-sync";
import { ZD_STATUS_NEW, ZD_STATUS_OPEN, ZD_STATUS_PARTNER, ZD_STATUS_WHATSAPP, ZD_STATUS_LEAD, ZD_STATUS_TO_CALL, ZD_STATUS_COMPLAINT, ZD_STATUS_BIDDING, ZD_STATUS_NEEDS_QUOTE, ZD_STATUS_AWAITING_APPROVAL, TAG_NEEDS_ATTENTION } from "@/lib/zendesk-statuses";
import { ticketAntesDoPreco } from "./preco-da-equipe";
import type { Identidade } from "./identidade";
import { umTicketLeadsView, umTicketNotaDoMerge, TAG_CONVERSA_ESPELHADA } from "@/lib/um-ticket/flags";
import { lerFichaDoLead, notaDoMerge } from "@/lib/um-ticket/resumo-do-lead";
import { TITLE_FIELD_ID } from "@/lib/zendesk-espelho";
import { envioComContexto, notaDoContexto, tagDoEnvio, ticketDoJob, type EnvioRecente, type JobDoEnvio } from "./contexto-do-envio";

const GRUPO_PARCEIROS = "Partners";
const ORG_CLIENTES = { external_id: "fixfy:b2c-customers", name: "Fixfy Customers" };
const CAMPOS_USUARIO = [
  { key: "fixfy_contact_type", title: "Fixfy contact type" },
  { key: "fixfy_os_id", title: "Fixfy OS id" },
  { key: "fixfy_postcode", title: "Postcode" },
];

let cache: { grupo?: number; org?: number; campos?: boolean } = {};

async function grupoDosParceiros(): Promise<number> {
  if (cache.grupo) return cache.grupo;
  const { groups } = await zendeskApi<{ groups: Array<{ id: number; name: string }> }>("groups.json?per_page=100");
  let g = groups.find((x) => x.name.toLowerCase() === GRUPO_PARCEIROS.toLowerCase());
  if (!g) g = (await zendeskApi<{ group: { id: number; name: string } }>("groups.json", { method: "POST", body: { group: { name: GRUPO_PARCEIROS, description: "Partners (tradespeople and cleaners): documents, jobs, payouts." } } })).group;
  return (cache.grupo = g.id);
}

async function orgDosClientes(): Promise<number> {
  if (cache.org) return cache.org;
  // A chave de produção não pode criar/atualizar org (403, 08/10/2026): a org já
  // existe, então vai pelo id; create_or_update só sem ele.
  const fixo = Number(process.env.ZENDESK_ORG_CUSTOMERS?.trim() || "6354308808991");
  if (fixo) return (cache.org = fixo);
  const r = await zendeskApi<{ organization: { id: number } }>("organizations/create_or_update.json", {
    method: "POST",
    body: { organization: { ...ORG_CLIENTES, notes: "B2C customers (website, WhatsApp). Filled in by Harvey from the OS." } },
  });
  return (cache.org = r.organization.id);
}

async function camposDeUsuario() {
  if (cache.campos) return;
  const { user_fields } = await zendeskApi<{ user_fields: Array<{ key: string }> }>("user_fields.json");
  const tem = new Set(user_fields.map((f) => f.key));
  for (const c of CAMPOS_USUARIO) {
    if (!tem.has(c.key)) await zendeskApi("user_fields.json", { method: "POST", body: { user_field: { type: "text", key: c.key, title: c.title } } });
  }
  cache.campos = true;
}

type UsuarioZd = { id: number; name: string; email: string | null; tags: string[]; organization_id: number | null };

async function usuarioPeloTelefone(telefone: string): Promise<UsuarioZd | null> {
  const { users } = await zendeskApi<{ users: UsuarioZd[] }>(`users/search.json?query=${encodeURIComponent(telefone)}`);
  return users?.[0] ?? null;
}

/**
 * Status do ticket da conversa: lead da régua 🎯 Lead, parceiro 🟢 Partner. Cliente
 * que não é lead fica New/Open até a equipe classificar. Só troca quando ninguém mexeu
 * ainda (New, Open, o antigo 💬 In Conversation ou o próprio):
 * ticket que a equipe já passou para Quote, Bidding, Job etc. fica como está.
 */
async function statusDaConversa(ticket: number, alvo: number) {
  const { ticket: t } = await zendeskApi<{ ticket: { custom_status_id: number | null } }>(`tickets/${ticket}.json`);
  const livre = [ZD_STATUS_NEW, ZD_STATUS_OPEN, ZD_STATUS_WHATSAPP, ZD_STATUS_PARTNER, null];
  if (t.custom_status_id !== alvo && livre.includes(t.custom_status_id)) {
    await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { custom_status_id: alvo } } });
  }
  // Carimbo de "conversa de lead": a resposta do cliente reabre como Open e o Lead volta (statusLeadNaConversa).
  if (alvo === ZD_STATUS_LEAD) await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: [TAG_CONVERSA_LEAD] } });
}

/** O ticket aberto da conversa de WhatsApp dessa pessoa. */
async function ticketDaConversa(userId: number): Promise<number | null> {
  // Lista da pessoa, não a busca: o índice da busca demora minutos para ver um
  // ticket novo, e o da conversa nasce segundos antes de a gente procurar
  // (ticket do Dan #50964, 08/10/2026, ficou sem o do lead por isso).
  const r = await zendeskApi<{ tickets: Array<{ id: number; status: string; via?: { channel?: string } }> }>(
    `users/${userId}/tickets/requested.json?sort_by=created_at&sort_order=desc&per_page=25`,
  );
  return r.tickets?.find((t) => t.via?.channel === "whatsapp" && !["solved", "closed"].includes(t.status))?.id ?? null;
}

/**
 * O ticket do job é do próprio cliente (aberto e com ele de solicitante, pelo e-mail
 * do OS). Ticket de plataforma (Housekeep, Fantastic) ou de imobiliária fica de fora:
 * juntar ele na conversa do morador levaria a conversa da conta junto.
 */
export async function ticketDoProprioCliente(ticketId: number, emailDoCliente: string | null): Promise<boolean> {
  const { ticket } = await zendeskApi<{ ticket: { status: string; requester_id: number } }>(`tickets/${ticketId}.json`);
  if (!ticket || ["solved", "closed"].includes(ticket.status)) return false;
  return pessoaProvadaPeloEmail(ticket.requester_id, emailDoCliente);
}

/** O solicitante do ticket é o cliente do OS: end-user com o mesmo e-mail. */
async function pessoaProvadaPeloEmail(requesterId: number, emailDoCliente: string | null): Promise<boolean> {
  const email = (emailDoCliente ?? "").trim().toLowerCase();
  if (!email || !requesterId) return false;
  const { user } = await zendeskApi<{ user: { email: string | null; role: string } }>(`users/${requesterId}.json`);
  return user?.role === "end-user" && (user.email ?? "").trim().toLowerCase() === email;
}

/**
 * Express: o cliente respondeu o template de boas-vindas. O ticket do job (aberto
 * pelo OS quando o Ruben aceitou) entra no ticket do WhatsApp e o job passa a
 * apontar para a conversa, para os avisos do job e a equipe ficarem num lugar só.
 */
export async function juntarTicketDoJob(ticketWa: number, j: TicketDoJobDaConversa): Promise<string> {
  if (j.ticketId === ticketWa) return "";
  const { ticket } = await zendeskApi<{ ticket: { status: string; subject: string; requester_id: number } }>(`tickets/${j.ticketId}.json`);
  if (["solved", "closed"].includes(ticket?.status)) return "";
  const doOs = j.emailDoCliente !== undefined;
  const mesmaPessoa = doOs && (await pessoaProvadaPeloEmail(ticket.requester_id, j.emailDoCliente ?? null));
  await herdarDoLead(ticketWa, ticket, doOs ? ["harvey_wa"] : ["harvey_wa", "checkatrade_express"], mesmaPessoa).catch((e) => console.error("[harvey-wa] herdar do job:", e));
  await zendeskApi(`tickets/${ticketWa}/merge.json`, {
    method: "POST",
    body: {
      ids: [j.ticketId],
      source_comment: `The customer replied on WhatsApp. This job continues in #${ticketWa}.`,
      source_comment_is_public: false,
      target_comment: `Job ticket #${j.ticketId}${doOs ? "" : " (Checkatrade Express)"} merged here. The job now points to this conversation.`,
      target_comment_is_public: false,
    },
  });
  const sb = createServiceClient();
  await sb.from("jobs").update({ external_source: "zendesk", external_ref: String(ticketWa) }).eq("id", j.jobId).eq("external_ref", String(j.ticketId));
  await sb.from("harvey_wa_leads").update({ ticket_id: ticketWa }).eq("job_id", j.jobId);
  return `, job #${j.ticketId} juntado`;
}

/** Um ticket aberto antes da conversa (lead do site) entra no ticket do WhatsApp. */
export async function juntarTicketAntigo(ticketWa: number, ticketId: number): Promise<string> {
  if (ticketId === ticketWa) return "";
  const { ticket } = await zendeskApi<{ ticket: { status: string; subject: string; requester_id: number } }>(`tickets/${ticketId}.json`);
  if (["solved", "closed"].includes(ticket?.status)) return "";
  await herdarDoLead(ticketWa, ticket, ["harvey_wa", "website_lead"]).catch((e) => console.error("[harvey-wa] herdar do site:", e));
  await zendeskApi(`tickets/${ticketWa}/merge.json`, {
    method: "POST",
    body: {
      ids: [ticketId],
      source_comment: `The customer replied on WhatsApp. Everything continues in #${ticketWa}.`,
      source_comment_is_public: false,
      target_comment: `Website booking ticket #${ticketId} merged here (abandoned booking, recovery WhatsApp answered).`,
      target_comment_is_public: false,
    },
  });
  return `, ticket do site #${ticketId} juntado`;
}

/**
 * Ticket do job que entra na conversa. `emailDoCliente` existe quando o job veio
 * do OS (cliente sem template nosso): a pessoa do ticket só se junta à do WhatsApp
 * se o e-mail dela for o do cliente no OS. Sem essa prova, num job B2B o
 * solicitante pode ser a imobiliária e o WhatsApp o inquilino.
 */
export type TicketDoJobDaConversa = { ticketId: number; jobId: string; emailDoCliente?: string | null };

export type DadosDoCliente = { nome?: string | null; email?: string | null; endereco?: string | null; postcode?: string | null; osId?: string | null; ticketDoLead?: string | null; ticketDoJob?: TicketDoJobDaConversa | null; ticketAntigo?: number | null };

/**
 * Assunto, prioridade, tags e pessoa do ticket anterior (lead do Checkatrade,
 * reserva do site, job do Express) passam para o ticket da conversa: o Zendesk
 * o cria como "Conversation with <nome do WhatsApp>" e ele fica com o assunto
 * padrão (dono, 08/10/2026).
 */
async function herdarDoLead(ticketWa: number, lead: { subject: string; requester_id: number }, tags: string[] = ["harvey_wa_lead", "lead_checkatrade"], juntarPessoa = true): Promise<void> {
  const { ticket: wa } = await zendeskApi<{ ticket: { requester_id: number } }>(`tickets/${ticketWa}.json`);
  await zendeskApi(`tickets/${ticketWa}.json`, { method: "PUT", body: { ticket: { subject: lead.subject, priority: "high" } } });
  // PUT acrescenta (POST substituiria as tags da conversa).
  await zendeskApi(`tickets/${ticketWa}/tags.json`, { method: "PUT", body: { tags } });
  // Job do Express: o solicitante pode ser a conta (Checkatrade), nunca juntar com o morador.
  if (!juntarPessoa || !wa?.requester_id || wa.requester_id === lead.requester_id) return;
  const { user: doLead } = await zendeskApi<{ user: { id: number; name: string; email: string | null; role: string } }>(`users/${lead.requester_id}.json`);
  // Lead sem e-mail nasce com a Fixfy Team de solicitante: esse não se junta a ninguém.
  if (!doLead || doLead.role !== "end-user" || /@getfixfy\.com$/i.test(doLead.email ?? "")) return;
  // A pessoa do lead (nome e e-mail do Checkatrade) e a do WhatsApp (telefone) viram uma só.
  await zendeskApi(`users/${doLead.id}/merge.json`, { method: "PUT", body: { user: { id: wa.requester_id } } });
  if (doLead.name) await zendeskApi(`users/${wa.requester_id}.json`, { method: "PUT", body: { user: { name: doLead.name } } });
}

/** O texto do primeiro comentário do ticket (a ficha do lead). */
export async function primeiroComentario(ticketId: number): Promise<string | null> {
  const r = await zendeskApi<{ comments: Array<{ body?: string }> }>(`tickets/${ticketId}/comments.json?sort_order=asc&per_page=1`);
  return r.comments?.[0]?.body ?? null;
}

/**
 * O cliente respondeu o template: o ticket do lead (aberto no envio, com a
 * ficha e a nota do template) entra no ticket do WhatsApp. Merge do Zendesk:
 * o do lead fecha e o histórico fica todo na conversa.
 */
export async function juntarTicketDoLead(ticketWa: number, externalId: string): Promise<string> {
  const { tickets } = await zendeskApi<{ tickets: Array<{ id: number; status: string; subject: string; requester_id: number }> }>(`tickets.json?external_id=${encodeURIComponent(externalId)}`);
  const lead = tickets?.find((t) => t.id !== ticketWa && !["solved", "closed"].includes(t.status));
  if (!lead) return "";
  // O ticket da conversa vira o do lead (dono, 08/10/2026: "abre um completamente
  // novo"): o Zendesk sempre cria um ticket para a conversa do WhatsApp, com o nome
  // do perfil do WhatsApp. Ele herda o assunto, a prioridade, as tags e a pessoa do lead.
  // Lead do formulário da Meta leva a tag da origem dele, não a do Checkatrade.
  const tagsDoLead = externalId.startsWith("meta-lead:") ? ["harvey_wa_lead", "lead_meta_form"] : undefined;
  await herdarDoLead(ticketWa, lead, tagsDoLead).catch((e) => console.error("[harvey-wa] herdar do lead:", e));
  // O pedido do Checkatrade vai na nota do merge (dono, 14/10/2026): quem abre o
  // ticket que fica vê o serviço, o postcode e o que o cliente pediu, sem caçar o lead fechado.
  const notaDoAlvo = umTicketNotaDoMerge()
    ? await primeiroComentario(lead.id).then((t) => notaDoMerge(lead.id, lerFichaDoLead(t), t)).catch(() => null)
    : null;
  await zendeskApi(`tickets/${ticketWa}/merge.json`, {
    method: "POST",
    body: {
      ids: [lead.id],
      source_comment: `The customer replied on WhatsApp. Everything continues in #${ticketWa}.`,
      source_comment_is_public: false,
      target_comment: notaDoAlvo ?? `Lead ticket #${lead.id} (first contact, template sent) merged here.`,
      target_comment_is_public: false,
    },
  });
  // O lead entrou na conversa: ela é a linha da view 🎯 Leads agora.
  await desmarcarConversaEspelhada(ticketWa).catch(() => {});
  return `, lead #${lead.id} juntado`;
}

/**
 * Arruma a pessoa e o ticket da conversa no Zendesk. Devolve o que fez (para o
 * log); nunca derruba a resposta do Harvey.
 */
export async function classificarNoZendesk(telefone: string | null, quem: Identidade, dados: DadosDoCliente = {}): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "sem telefone ou Zendesk";
  const u = await usuarioPeloTelefone(telefone);
  if (!u) return "usuário não achado";
  await camposDeUsuario();
  const ticket = await ticketDaConversa(u.id);

  if (quem.tipo === "parceiro") {
    const p = quem.parceiro;
    let org = p.zendesk_organization_id ? Number(p.zendesk_organization_id) : null;
    if (!org) org = Number((await syncPartnerToZendesk(p.id)).organizationId ?? 0) || null;
    await zendeskApi(`users/${u.id}.json`, {
      method: "PUT",
      body: {
        user: {
          ...(org ? { organization_id: org } : {}),
          tags: [...new Set([...(u.tags ?? []).filter((t) => t !== "customer"), "partner"])],
          user_fields: { fixfy_contact_type: "partner", fixfy_os_id: p.id },
          notes: `Fixfy partner (${p.status}). OS partner id ${p.id}`,
        },
      },
    });
    if (ticket) {
      await zendeskApi(`tickets/${ticket}.json`, {
        method: "PUT",
        body: { ticket: { group_id: await grupoDosParceiros(), ...(org ? { organization_id: org } : {}) } },
      });
      await statusDaConversa(ticket, ZD_STATUS_PARTNER);
      await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: ["partner", "harvey-wa"] } });
    }
    return `parceiro: usuário ${u.id}${ticket ? `, ticket ${ticket} no grupo Partners` : ""}`;
  }

  const org = await orgDosClientes();
  const c = quem.tipo === "cliente" ? quem.cliente : null;
  const nome = dados.nome || c?.full_name || null;
  const email = (dados.email || c?.email || "").trim().toLowerCase() || null;
  const postcode = dados.postcode || c?.postcode || null;
  const osId = dados.osId || c?.id || null;
  const endereco = dados.endereco || c?.address || null;
  const corpo = {
    organization_id: org,
    tags: [...new Set([...(u.tags ?? []).filter((t) => t !== "partner"), "customer"])],
    user_fields: { fixfy_contact_type: "customer", ...(osId ? { fixfy_os_id: osId } : {}), ...(postcode ? { fixfy_postcode: postcode } : {}) },
    ...(nome ? { name: nome } : {}),
    ...(endereco ? { details: [endereco, postcode].filter(Boolean).join(", ") } : {}),
    ...(osId ? { notes: `Fixfy customer. OS: https://app.getfixfy.com/clients?clientId=${osId}` } : {}),
  };
  // O e-mail pode já ser de outro usuário (quem reservou pelo site): aí fica só o resto.
  try {
    await zendeskApi(`users/${u.id}.json`, { method: "PUT", body: { user: { ...corpo, ...(email && !u.email ? { email } : {}) } } });
  } catch {
    await zendeskApi(`users/${u.id}.json`, { method: "PUT", body: { user: corpo } });
  }
  let juntou = "";
  if (ticket) {
    await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: ["customer", "harvey-wa"] } });
    // Dono, 28/10/2026: conversa de cliente que não é de um job entra 🎯 Lead (era New/Open
    // desde 15/10 e ficava no Action Required sem ninguém precisar agir). Conversa do job
    // segue o OS; statusDaConversa só mexe em New/Open, então quote, job e complaint ficam.
    if (dados.ticketDoLead || !dados.ticketDoJob) await statusDaConversa(ticket, ZD_STATUS_LEAD);
    // O job primeiro: ele repõe o ponteiro do job. Lead que virou job pode ser o mesmo ticket,
    // e o merge do lead deixaria o job apontando para um ticket fechado.
    if (dados.ticketDoJob) juntou += await juntarTicketDoJob(ticket, dados.ticketDoJob).catch((e) => `, merge do job falhou: ${e instanceof Error ? e.message : e}`);
    if (dados.ticketDoLead) juntou += await juntarTicketDoLead(ticket, dados.ticketDoLead).catch((e) => `, merge falhou: ${e instanceof Error ? e.message : e}`);
    if (dados.ticketAntigo) juntou += await juntarTicketAntigo(ticket, dados.ticketAntigo).catch((e) => `, merge do ticket do site falhou: ${e instanceof Error ? e.message : e}`);
  }
  return `cliente: usuário ${u.id} na org Fixfy Customers${ticket ? `, ticket ${ticket}` : ""}${juntou}`;
}

/**
 * Junta no ticket da conversa do WhatsApp o ticket que nasceu antes dela (lead
 * do Checkatrade, reserva do site, job do Express). Roda em TODA mensagem do
 * cliente, pausado ou não: antes só rodava depois de o Harvey responder, e com
 * ele pausado (07/10/2026) cada resposta abria um ticket novo e o do lead ficava
 * sozinho. O ticket da conversa pode demorar uns segundos a aparecer.
 */
/**
 * Com o Harvey atendendo, o Zendesk deixa o ticket da conversa como "AI agent"
 * (support_type ai_agent): somente leitura, recusa assunto, nota e junção (Max C,
 * #50998, 08/10/2026). Quando ele passa para a equipe, o MESMO ticket vira
 * normal (support_type agent) e aí a junção acontece.
 */
async function tipoDoTicket(ticket: number): Promise<string> {
  const { ticket: t } = await zendeskApi<{ ticket: { support_type?: string } }>(`tickets/${ticket}.json`);
  return t?.support_type ?? "agent";
}

/**
 * Enquanto o Harvey atende, o ticket anterior (lead, site, Express) fica quieto:
 * grupo 🤖 Harvey e tag harvey_handling (some da view 🎯 Leads), sem nota, e
 * a pessoa do WhatsApp vira a mesma do lead (o histórico dela mostra os dois
 * tickets: é assim que se vê que é o mesmo lead). Uma vez só.
 */
async function espelharNoAnterior(ticketWa: number, anterior: number, emailDoCliente?: string | null): Promise<string> {
  const { ticket: t } = await zendeskApi<{ ticket: { status: string; tags: string[]; subject: string; requester_id: number } }>(`tickets/${anterior}.json`);
  if (!t || ["solved", "closed"].includes(t.status) || t.tags.includes("harvey_handling")) return "";
  // Sem nota (dono, 07/11/2026, #52227): o lead fica quieto e escondido da view 🎯 Leads
  // (tag harvey_handling); a conversa ao vivo é que aparece lá. O merge na passagem guarda o histórico.
  await zendeskApi(`tickets/${anterior}.json`, {
    method: "PUT",
    body: { ticket: { group_id: Number(process.env.ZENDESK_GROUP_HARVEY?.trim() || "6395023678879") } },
  });
  await zendeskApi(`tickets/${anterior}/tags.json`, { method: "PUT", body: { tags: ["harvey_handling", "harvey_wa"] } });
  // A pessoa do lead (nome e e-mail) e a do WhatsApp (telefone) viram uma só.
  const { ticket: wa } = await zendeskApi<{ ticket: { requester_id: number } }>(`tickets/${ticketWa}.json`);
  if (wa?.requester_id && wa.requester_id !== t.requester_id) {
    const { user: doLead } = await zendeskApi<{ user: { id: number; name: string; email: string | null; role: string } }>(`users/${t.requester_id}.json`);
    // Job vindo do OS: só com o e-mail do cliente como prova (ver TicketDoJobDaConversa).
    const provada = emailDoCliente === undefined || (!!emailDoCliente && (doLead?.email ?? "").trim().toLowerCase() === emailDoCliente.trim().toLowerCase());
    if (provada && doLead?.role === "end-user" && !/@getfixfy\.com$/i.test(doLead.email ?? "")) {
      await zendeskApi(`users/${doLead.id}/merge.json`, { method: "PUT", body: { user: { id: wa.requester_id } } }).catch(() => {});
      if (doLead.name) await zendeskApi(`users/${wa.requester_id}.json`, { method: "PUT", body: { user: { name: doLead.name } } }).catch(() => {});
    }
  }
  return `, #${anterior} espelhado (Harvey atendendo)`;
}

/**
 * View 🎯 Leads com UMA linha por cliente enquanto o Harvey atende (dono,
 * 14/10/2026). O lead (com a ficha do Checkatrade) e a conversa do WhatsApp
 * apareciam os dois. Desde 07/11/2026 a conversa ao vivo vai para a ⚡ Action Required
 * com Yes na hora em que o lead responde (dono: "to sem acesso nessas conversas"); quem
 * põe No tira (scripts/zendesk-leads-conversa-viva.mts). A conversa "AI agent" recusa assunto, nota e merge, mas
 * aceita tag pela API (auditoria do #51328, 14/10/2026: harvey_ai, harvey_wa,
 * harvey_wa_lead e lead_checkatrade gravados com ela em ai_agent). Ela ganha
 * `lead_mirrored`, e a view esconde quem tem a tag (scripts/zendesk-view-leads-uma-linha.mts).
 * Só marca quando algum ticket anterior está aberto: é ele que fica na view.
 */
async function marcarConversaEspelhada(ticketWa: number, anteriores: number[]): Promise<string> {
  if (!anteriores.length) return "";
  const { tickets } = await zendeskApi<{ tickets: Array<{ id: number; status: string }> }>(`tickets/show_many.json?ids=${anteriores.join(",")}`);
  if (!(tickets ?? []).some((t) => t.id !== ticketWa && !["solved", "closed"].includes(t.status))) return "";
  const { ticket: t } = await zendeskApi<{ ticket: { tags: string[] } }>(`tickets/${ticketWa}.json`);
  if (t?.tags?.includes(TAG_CONVERSA_ESPELHADA)) return "";
  // PUT acrescenta (POST substituiria as tags da conversa).
  await zendeskApi(`tickets/${ticketWa}/tags.json`, { method: "PUT", body: { tags: [TAG_CONVERSA_ESPELHADA] } });
  // O Action Required Yes da conversa ao vivo mora em conversaNaFilaUmaVez (toda conversa de
  // cliente, com ou sem lead anterior), chamada pelo Reply Status a cada mensagem.
  return `, #${ticketWa} fora da view Leads`;
}

/** Carimbo de "já pus esta conversa no Action Required uma vez". Quem põe No tira para sempre. */
export const TAG_AR_DA_CONVERSA = "harvey_ar_once";

/** A conversa é de lead (o Harvey pôs 🎯 Lead nela uma vez). */
export const TAG_CONVERSA_LEAD = "harvey_conversa_lead";

/**
 * Conversa no Action Required fica 🎯 Lead, não Open (dono, 09/11/2026: "as conversas que estão
 * no Action Required quero elas não Open e sim como Leads"). A mensagem do cliente reabre o
 * ticket como Open; aqui o Lead volta. Só troca status genérico (New, Open, antigo In
 * Conversation, vazio): To Call, Needs Quote, Bidding, job e complaint ficam como estão.
 * Parceiro e harvey_off ficam de fora.
 */
export function statusLeadNaConversa(a: { statusAtual: number | null | undefined; tags: string[]; acompanhar: boolean; valor: "reply_awaiting" | "reply_replied" }): boolean {
  if (a.valor !== "reply_awaiting") return false;
  if (a.tags.includes("partner") || a.tags.includes("harvey_off")) return false;
  if (![ZD_STATUS_NEW, ZD_STATUS_OPEN, ZD_STATUS_WHATSAPP, null, undefined].includes(a.statusAtual as number | null | undefined)) return false;
  return a.acompanhar || a.tags.includes(TAG_CONVERSA_LEAD);
}

/**
 * A conversa do Harvey na ⚡ Action Required (dono, 09/11/2026): "o Harvey manda a primeira
 * mensagem e a conversa dele fica em Action Required Yes até eu tirar".
 *
 * Na primeira mensagem do cliente a conversa ganha Yes, uma vez (tag harvey_ar_once). Fica
 * lá enquanto o Harvey responde, porque a view só esconde quem tem `harvey_ai`. Quem não
 * quer mais ver põe No, e ninguém religa: o carimbo fica.
 *
 * Antes (07/11/2026) o Yes só entrava em conversa com ticket de lead anterior aberto, e uma
 * vez só junto com a tag lead_mirrored: conversa que nasceu no WhatsApp nunca entrava, e
 * quem já tinha a tag ficava de fora (Carolyn, Katy, Eliza e Lydia, 09/11). Agora o campo vai
 * no mesmo PUT do Reply Status, que a conversa "AI agent" aceita. Parceiro fica de fora.
 */
export function conversaVaiParaAFila(t: { tags: string[]; custom_fields?: Array<{ id: number; value: unknown }> }, valor: "reply_awaiting" | "reply_replied"): boolean {
  if (valor !== "reply_awaiting") return false;
  if (t.tags.includes(TAG_AR_DA_CONVERSA) || t.tags.includes("partner") || t.tags.includes("harvey_off")) return false;
  // Campo já com Yes ou No: alguém (ou a regra de 07/11) já decidiu. Quem pôs No não vê a conversa voltar.
  const ar = t.custom_fields?.find((f) => Number(f.id) === ACTION_REQUIRED_FIELD_ID)?.value;
  return !(typeof ar === "string" && ar.trim());
}

/**
 * Title da conversa na hora em que o Harvey assume (dono, 26/10/2026, #51815 "Conversation
 * with Ten" sem Title enquanto o lead #51814 já tinha "Lead · Handyman work · Tenesan ·
 * SW9 9RZ"). O assunto da conversa "AI agent" não muda, mas o Title é campo: copia o do
 * ticket anterior (lead, job ou site), sem esperar o espelho de 10 min. Recusa: segue.
 */
async function copiarTituloDoAnterior(ticketWa: number, anteriores: number[]): Promise<string> {
  if (!anteriores.length) return "";
  type T = { id: number; subject: string | null; custom_fields?: Array<{ id: number; value: unknown }> };
  const { tickets } = await zendeskApi<{ tickets: T[] }>(`tickets/show_many.json?ids=${[ticketWa, ...anteriores].join(",")}`);
  const titulo = (t?: T) => {
    const v = t?.custom_fields?.find((f) => Number(f.id) === TITLE_FIELD_ID)?.value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
  };
  const conversa = tickets?.find((t) => t.id === ticketWa);
  if (titulo(conversa)) return "";
  const doAnterior = anteriores.map((id) => tickets?.find((t) => t.id === id)).map((t) => titulo(t) ?? (t?.subject?.trim() || null)).find(Boolean);
  if (!doAnterior) return "";
  await zendeskApi(`tickets/${ticketWa}.json`, { method: "PUT", body: { ticket: { custom_fields: [{ id: TITLE_FIELD_ID, value: doAnterior }] } } });
  return `, title "${doAnterior}"`;
}

/**
 * O Title da conversa: o do ticket mais recente da mesma pessoa que tem Title (o lead,
 * "Lead · Handyman work · Nome · Postcode", ou o job), senão "WhatsApp · <nome do perfil>".
 */
export function tituloDeReserva(assunto: string | null | undefined): string {
  const nome = String(assunto ?? "").replace(/^conversation with\s*/i, "").trim();
  return `WhatsApp · ${nome || "new conversation"}`;
}

async function tituloParaConversa(ticket: number, requesterId: number, assunto: string | null): Promise<string> {
  type T = { id: number; subject: string | null; custom_fields?: Array<{ id: number; value: unknown }> };
  const { tickets } = await zendeskApi<{ tickets: T[] }>(`users/${requesterId}/tickets/requested.json?per_page=20&sort_by=created_at&sort_order=desc`);
  const doAnterior = (tickets ?? [])
    .filter((x) => x.id !== ticket)
    .map((x) => x.custom_fields?.find((f) => Number(f.id) === TITLE_FIELD_ID)?.value)
    .find((v): v is string => typeof v === "string" && !!v.trim());
  return doAnterior?.trim() || tituloDeReserva(assunto);
}

async function desmarcarConversaEspelhada(ticketWa: number): Promise<void> {
  const { ticket: t } = await zendeskApi<{ ticket: { tags: string[] } }>(`tickets/${ticketWa}.json`);
  if (!t?.tags?.includes(TAG_CONVERSA_ESPELHADA)) return;
  await zendeskApi(`tickets/${ticketWa}/tags.json`, { method: "DELETE", body: { tags: [TAG_CONVERSA_ESPELHADA] } });
}

async function ticketsAnteriores(dados: Pick<DadosDoCliente, "ticketDoLead" | "ticketAntigo" | "ticketDoJob">): Promise<number[]> {
  const ids: number[] = [];
  if (dados.ticketDoLead) {
    const { tickets } = await zendeskApi<{ tickets: Array<{ id: number; status: string }> }>(`tickets.json?external_id=${encodeURIComponent(dados.ticketDoLead)}`);
    const t = tickets?.find((x) => !["solved", "closed"].includes(x.status));
    if (t) ids.push(t.id);
  }
  if (dados.ticketAntigo) ids.push(dados.ticketAntigo);
  if (dados.ticketDoJob) ids.push(dados.ticketDoJob.ticketId);
  return ids;
}

export async function juntarTicketsDaConversa(
  telefone: string,
  dados: Pick<DadosDoCliente, "ticketDoLead" | "ticketAntigo" | "ticketDoJob">,
  { esperarEquipe = false }: { esperarEquipe?: boolean } = {},
): Promise<string> {
  if (!isZendeskConfigured() || (!dados.ticketDoLead && !dados.ticketAntigo && !dados.ticketDoJob)) return "";
  const u = await usuarioPeloTelefone(telefone);
  if (!u) return "usuário não achado";
  let ticket: number | null = null;
  for (let tentativa = 0; tentativa < 4 && !ticket; tentativa++) {
    ticket = await ticketDaConversa(u.id);
    if (!ticket) await new Promise((r) => setTimeout(r, 2500));
  }
  if (!ticket) return "ticket da conversa não apareceu";
  // Passou para a equipe agora: o ticket leva um instante para deixar de ser "AI agent".
  let tipo = await tipoDoTicket(ticket);
  for (let tentativa = 0; esperarEquipe && tipo === "ai_agent" && tentativa < 6; tentativa++) {
    await new Promise((r) => setTimeout(r, 2500));
    tipo = await tipoDoTicket(ticket);
  }
  if (tipo === "ai_agent") {
    let espelho = "";
    const anteriores = await ticketsAnteriores(dados);
    const provaDoJob = dados.ticketDoJob && dados.ticketDoJob.emailDoCliente !== undefined ? dados.ticketDoJob : null;
    for (const anterior of anteriores)
      espelho += await espelharNoAnterior(ticket, anterior, provaDoJob?.ticketId === anterior ? (provaDoJob.emailDoCliente ?? null) : undefined).catch((e) => `, espelho falhou: ${e instanceof Error ? e.message : e}`);
    if (umTicketLeadsView()) espelho += await marcarConversaEspelhada(ticket, anteriores).catch((e) => `, tag de espelho falhou: ${e instanceof Error ? e.message : e}`);
    espelho += await copiarTituloDoAnterior(ticket, anteriores).catch((e) => `, title não copiado: ${e instanceof Error ? e.message : e}`);
    return `ticket ${ticket} (AI agent)${espelho}`;
  }
  // Passou para a equipe: a conversa volta a aparecer na view 🎯 Leads (o lead entra nela pelo merge).
  // Tira a tag mesmo com a chave desligada: tag esquecida esconderia o ticket para sempre.
  await desmarcarConversaEspelhada(ticket).catch((e) => console.warn("[harvey-wa] tirar tag de espelho:", e instanceof Error ? e.message : e));
  let juntou = "";
  if (dados.ticketDoJob) juntou += await juntarTicketDoJob(ticket, dados.ticketDoJob).catch((e) => `, merge do job falhou: ${e instanceof Error ? e.message : e}`);
  if (dados.ticketDoLead) juntou += await juntarTicketDoLead(ticket, dados.ticketDoLead).catch((e) => `, merge falhou: ${e instanceof Error ? e.message : e}`);
  if (dados.ticketAntigo) juntou += await juntarTicketAntigo(ticket, dados.ticketAntigo).catch((e) => `, merge do ticket do site falhou: ${e instanceof Error ? e.message : e}`);
  return `ticket ${ticket}${juntou}`;
}

/**
 * Nota interna com o último WhatsApp nosso (lembrete, cobrança de quote) no ticket da
 * conversa, para quem abre saber a que o cliente responde (dono, 27/10/2026, #51865).
 * Uma nota por envio (tag); conversa "AI agent" recusa nota e tenta de novo na próxima
 * mensagem; conversa que já é o ticket do job (merge) não precisa.
 */
export async function anotarContextoDoEnvio(telefone: string): Promise<string> {
  if (!isZendeskConfigured()) return "";
  const sb = createServiceClient();
  const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data } = await sb
    .from("outbound_messages")
    .select("dedupe_key, purpose, job_id, quote_id, zendesk_ticket_id, template, sent_at, reserved_at")
    .eq("channel", "whatsapp")
    .eq("recipient", telefone)
    .eq("status", "sent")
    .gte("reserved_at", desde)
    .order("reserved_at", { ascending: false })
    .limit(1);
  const envio = (data?.[0] ?? null) as EnvioRecente | null;
  if (!envio || !envioComContexto(envio)) return "";
  const u = await usuarioPeloTelefone(telefone);
  const ticket = u ? await ticketDaConversa(u.id) : null;
  if (!ticket) return "";
  const { ticket: t } = await zendeskApi<{ ticket: { tags: string[]; support_type?: string } }>(`tickets/${ticket}.json`);
  const tag = tagDoEnvio(envio);
  if (t?.tags?.includes(tag) || t?.support_type === "ai_agent") return "";
  let job: JobDoEnvio | null = null;
  if (envio.job_id) {
    const { data: j } = await sb
      .from("jobs")
      .select("id, reference, title, property_address, scheduled_start_at, scheduled_end_at, scheduled_date, external_source, external_ref")
      .eq("id", envio.job_id)
      .maybeSingle();
    job = (j as JobDoEnvio | null) ?? null;
  }
  if (ticketDoJob(job) === ticket) {
    await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: [tag] } });
    return "";
  }
  await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { comment: { body: notaDoContexto(envio, telefone, job), public: false } } } });
  await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: [tag] } });
  return `contexto de ${envio.purpose} anotado em #${ticket}`;
}

/**
 * Reply status do ticket da conversa (campo do Zendesk, o mesmo dos tickets de
 * e-mail): 🔴 reply_awaiting quando o cliente escreveu por último, 🟢
 * reply_replied quando fomos nós (equipe, Harvey ou template). Os gatilhos do
 * Zendesk não servem aqui: no WhatsApp quem escreve no ticket é o sistema (o
 * bloco do chat transcript), então "role is end_user/agent" nunca casa (dono,
 * 08/10/2026). A tag harvey_wa vai junto: é ela que segura o e-mail de cópia
 * da conversa para o cliente (gatilho "Notify requester and CCs").
 */
export async function marcarReplyStatusNaConversa(telefone: string, valor: "reply_awaiting" | "reply_replied", esperarTicket: boolean): Promise<string> {
  if (!isZendeskConfigured()) return "";
  const u = await usuarioPeloTelefone(telefone);
  if (!u) return "usuário não achado";
  let ticket: number | null = null;
  for (let tentativa = 0; tentativa < (esperarTicket ? 4 : 1) && !ticket; tentativa++) {
    ticket = await ticketDaConversa(u.id);
    if (!ticket && esperarTicket) await new Promise((r) => setTimeout(r, 2500));
  }
  if (!ticket) return "sem ticket";
  const { ticket: t } = await zendeskApi<{ ticket: { tags: string[]; support_type?: string; requester_id: number; subject: string | null; custom_status_id?: number | null; custom_fields: Array<{ id: number; value: unknown }> } }>(`tickets/${ticket}.json`);
  // harvey_ai: o Harvey está atendendo (ticket "AI agent", só leitura). A Action Required
  // ignora essa tag; ela sai quando a conversa passa para a equipe (dono, 08/10/2026).
  // Com Action Required Yes a conversa fica na view para acompanhar (dono, 07/11/2026):
  // sem harvey_ai. Quem põe No tira da view (o gatilho do Zendesk devolve a tag).
  // Primeira mensagem do cliente: a conversa entra na fila uma vez (conversaVaiParaAFila).
  const naFilaAgora = conversaVaiParaAFila(t, valor);
  const acompanhar = naFilaAgora || t.custom_fields.find((f) => f.id === ACTION_REQUIRED_FIELD_ID)?.value === ACTION_REQUIRED_YES;
  const comHarvey = t.support_type === "ai_agent" && !acompanhar;
  if (comHarvey && !t.tags.includes("harvey_ai")) await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: ["harvey_ai"] } });
  if (!comHarvey && t.tags.includes("harvey_ai")) await zendeskApi(`tickets/${ticket}/tags.json`, { method: "DELETE", body: { tags: ["harvey_ai"] } });
  const atual = t.custom_fields.find((f) => f.id === ZENDESK_REPLY_STATUS_FIELD_ID)?.value;
  const campos: Array<{ id: number; value: unknown }> = [];
  if (atual !== valor) campos.push({ id: ZENDESK_REPLY_STATUS_FIELD_ID, value: valor });
  if (naFilaAgora) campos.push({ id: ACTION_REQUIRED_FIELD_ID, value: ACTION_REQUIRED_YES });
  // Toda conversa com Title (dono, 07/11/2026: "a gente se perde"). A cópia na hora do
  // espelho falhava calada; aqui vai junto com o Reply Status, que a conversa "AI agent" aceita.
  const tituloAtual = t.custom_fields.find((f) => Number(f.id) === TITLE_FIELD_ID)?.value;
  if (!(typeof tituloAtual === "string" && tituloAtual.trim())) {
    const titulo = await tituloParaConversa(ticket, t.requester_id, t.subject).catch(() => null);
    if (titulo) campos.push({ id: TITLE_FIELD_ID, value: titulo });
  }
  if (campos.length) await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { custom_fields: campos } } });
  // Open → 🎯 Lead. PUT à parte: se a conversa "AI agent" recusar o status, o Reply Status já foi.
  let virouLead = false;
  if (statusLeadNaConversa({ statusAtual: t.custom_status_id, tags: t.tags, acompanhar, valor })) {
    virouLead = await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { custom_status_id: ZD_STATUS_LEAD } } }).then(() => true, () => false);
  }
  // PUT acrescenta (POST substituiria as tags da conversa).
  if (!t.tags.includes("harvey_wa")) await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: ["harvey_wa"] } });
  // O carimbo depois do campo: se o PUT do campo falhar, a próxima mensagem tenta de novo.
  if (naFilaAgora) await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: [TAG_AR_DA_CONVERSA] } });
  return `ticket ${ticket}: ${valor}${naFilaAgora ? ", Action Required Yes" : ""}${virouLead ? ", Lead" : ""}`;
}

/**
 * Grupo do ticket da conversa: "🤖 Harvey" enquanto ele atende, "Fixfy Support"
 * quando está com a equipe (dono, 08/10/2026: ver na view quem está com o quê;
 * Assignee pediria uma licença de agente). Nenhuma view, gatilho ou SLA usa grupo.
 */
const GRUPO_HARVEY = Number(process.env.ZENDESK_GROUP_HARVEY?.trim() || "6395023678879");
const GRUPO_EQUIPE = Number(process.env.ZENDESK_GROUP_SUPPORT?.trim() || "5679178036639");

export async function grupoDaConversa(telefone: string | null, comHarvey: boolean): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "";
  const ticket = await ticketPeloTelefone(telefone);
  if (!ticket) return "sem ticket";
  const { ticket: t } = await zendeskApi<{ ticket: { group_id: number | null } }>(`tickets/${ticket}.json`);
  const alvo = comHarvey ? GRUPO_HARVEY : GRUPO_EQUIPE;
  // Só troca entre os dois: ticket que a equipe pôs em outro grupo (Partners etc.) fica.
  if (t.group_id === alvo || (t.group_id && ![GRUPO_HARVEY, GRUPO_EQUIPE].includes(t.group_id))) return "";
  await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { group_id: alvo } } });
  return `ticket ${ticket} → ${comHarvey ? "Harvey" : "Fixfy Support"}`;
}

/**
 * Conversa que começou direto no WhatsApp (anúncio, cliente que já tinha o
 * número): sem ticket anterior para herdar, o ticket fica "Conversation with
 * <nome>". Na primeira cotação ele ganha o assunto padrão. Só troca o assunto
 * que o Zendesk criou; assunto que alguém já mudou fica.
 */
export async function assuntoPadraoNaConversa(telefone: string | null, a: { origem: string; servico: string; nome: string | null; postcode: string | null }): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "";
  const u = await usuarioPeloTelefone(telefone);
  if (!u) return "";
  const ticket = await ticketDaConversa(u.id);
  if (!ticket) return "";
  const { ticket: t } = await zendeskApi<{ ticket: { subject: string | null } }>(`tickets/${ticket}.json`);
  if (t?.subject && !/^conversation with/i.test(t.subject.trim())) return "";
  // "Plumber: half day + Gas safety certificate (CP12)" → "Plumber + Gas safety certificate (CP12)".
  const s = a.servico.split(" + ").map((x) => x.split(":")[0].trim()).filter(Boolean).join(" + ");
  const assunto = ["Lead", s.charAt(0).toUpperCase() + s.slice(1), a.nome?.trim() || u.name || "No name", a.postcode?.trim().toUpperCase()].filter(Boolean).join(" · ");
  await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { subject: assunto } } });
  return `assunto: ${assunto}`;
}

/**
 * Conversa que espera cotação (o Harvey pediu ou passou por causa dela): o ticket
 * vai para 🟤 Sourcing e aparece na view 💰 Quoting (dono, 08/10/2026). Só mexe
 * em ticket ainda em New, Open ou WhatsApp.
 */
export async function ticketParaCotacao(telefone: string | null): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "";
  const ticket = await ticketPeloTelefone(telefone);
  if (!ticket) return "sem ticket";
  for (let espera = 0; espera < 6 && (await tipoDoTicket(ticket)) === "ai_agent"; espera++) await new Promise((r) => setTimeout(r, 2500));
  const { ticket: t } = await zendeskApi<{ ticket: { custom_status_id: number | null } }>(`tickets/${ticket}.json`);
  if (![ZD_STATUS_NEW, ZD_STATUS_OPEN, ZD_STATUS_WHATSAPP, null].includes(t.custom_status_id)) return "";
  await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { custom_status_id: Number(process.env.ZENDESK_STATUS_BIDDING?.trim() || "5688282472223") } } });
  return `ticket ${ticket} → Bidding`;
}

/**
 * Etapa do funil ao passar a conversa para a equipe: 📞 To Call ou 📝 Needs Quote.
 * Só mexe em ticket que ainda está no funil de lead (New, Open, In Conversation, Lead):
 * depois que existe cotação ou serviço, quem manda no status é o OS.
 */
export async function ticketParaEtapa(telefone: string | null, statusId: number): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "";
  const ticket = await ticketPeloTelefone(telefone);
  if (!ticket) return "sem ticket";
  for (let espera = 0; espera < 6 && (await tipoDoTicket(ticket)) === "ai_agent"; espera++) await new Promise((r) => setTimeout(r, 2500));
  const { ticket: t } = await zendeskApi<{ ticket: { custom_status_id: number | null } }>(`tickets/${ticket}.json`);
  if (![ZD_STATUS_NEW, ZD_STATUS_OPEN, ZD_STATUS_WHATSAPP, ZD_STATUS_LEAD, null].includes(t.custom_status_id)) return "";
  await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { custom_status_id: statusId } } });
  return `ticket ${ticket} → ${statusId === ZD_STATUS_TO_CALL ? "To Call" : statusId === ZD_STATUS_COMPLAINT ? "Complaint" : "Needs Quote"}`;
}

/**
 * A equipe deu o preço no chat (dono, 15/10/2026): o ticket que ainda estava antes do
 * preço (Lead, Open, New, Needs Quote, In Conversation) vai para 🟠 Awaiting approval, Reply
 * Status 🟢 e nota interna. O Action Required sai por fila-de-acao.ts (quem chama).
 * Devolve "" quando não mexeu (ticket já adiante no funil, ou sem ticket editável).
 */
export async function ticketParaAprovacao(telefone: string | null, quem: string, achado: { preco: number; outros: number[] }): Promise<{ ticket: number | null; linha: string }> {
  if (!telefone || !isZendeskConfigured()) return { ticket: null, linha: "" };
  const ticket = await ticketPeloTelefone(telefone);
  if (!ticket) return { ticket: null, linha: "" };
  const { ticket: t } = await zendeskApi<{ ticket: { custom_status_id: number | null; support_type?: string; status: string } }>(`tickets/${ticket}.json`);
  if (t.support_type === "ai_agent" || ["solved", "closed"].includes(t.status)) return { ticket, linha: "" };
  if (!ticketAntesDoPreco(t.custom_status_id, [ZD_STATUS_LEAD, ZD_STATUS_OPEN, ZD_STATUS_NEW, ZD_STATUS_NEEDS_QUOTE, ZD_STATUS_WHATSAPP])) return { ticket, linha: "" };
  const libras = (v: number) => `£${v.toFixed(2).replace(/\.00$/, "")}`;
  const outros = achado.outros.length ? ` (also in the message: ${achado.outros.map(libras).join(", ")})` : "";
  await zendeskApi(`tickets/${ticket}.json`, {
    method: "PUT",
    body: {
      ticket: {
        custom_status_id: ZD_STATUS_AWAITING_APPROVAL,
        custom_fields: [{ id: ZENDESK_REPLY_STATUS_FIELD_ID, value: "reply_replied" }],
        comment: { public: false, body: `Price given in chat by ${quem}: ${libras(achado.preco)}${outros}. Moved to Approval.` },
      },
    },
  });
  return { ticket, linha: `ticket ${ticket} → Approval (${libras(achado.preco)})` };
}

/**
 * Reclamação e assunto de operação são do responsável de operação (papel "operacao" em
 * responsavel-operacao.ts, editável em /agents/harvey): tag ops_attention (🚨 Needs Attention;
 * o nome da tag fica, views e gatilhos do Zendesk dependem dele) e o ticket atribuído a
 * essa pessoa. Reclamação também vira 🚨 Complaint, mesmo em ticket de job: o job em si
 * não muda, só o ticket.
 */
export async function ticketParaOperacao(telefone: string | null, reclamacao: boolean, motivo: string): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "";
  const ticket = await ticketPeloTelefone(telefone);
  if (!ticket) return "sem ticket";
  for (let espera = 0; espera < 6 && (await tipoDoTicket(ticket)) === "ai_agent"; espera++) await new Promise((r) => setTimeout(r, 2500));
  const dono = await responsavel("operacao");
  await zendeskApi(`tickets/${ticket}.json`, {
    method: "PUT",
    body: { ticket: { assignee_id: dono.zendesk_user_id, ...(reclamacao ? { custom_status_id: ZD_STATUS_COMPLAINT } : {}), comment: { public: false, body: `${reclamacao ? "Complaint" : "Operations"}, for ${dono.nome}: ${motivo}` } } },
  });
  await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags: [TAG_NEEDS_ATTENTION] } });
  return `ticket ${ticket} → ${dono.nome}${reclamacao ? " (Complaint)" : ""}`;
}

/** Os tickets abertos que nasceram antes da conversa desta pessoa (lead do Checkatrade, site). */
async function ticketsDoLeadPeloTelefone(telefone: string): Promise<number[]> {
  const { data: lw } = await createServiceClient().from("harvey_wa_leads").select("lead_externo, ticket_id, origem").eq("chave", telefone.replace(/\D/g, "").slice(-10)).maybeSingle();
  if (!lw) return [];
  const ids: number[] = [];
  if (lw.lead_externo && lw.origem !== "site") {
    const { tickets } = await zendeskApi<{ tickets: Array<{ id: number; status: string }> }>(`tickets.json?external_id=${encodeURIComponent(externalIdDoLead(lw.lead_externo))}`);
    ids.push(...(tickets ?? []).filter((t) => !["solved", "closed"].includes(t.status)).map((t) => t.id));
  }
  if (lw.ticket_id) ids.push(Number(lw.ticket_id));
  return [...new Set(ids)];
}

/**
 * O ticket onde a equipe trabalha agora: o da conversa, ou, com o Harvey
 * atendendo (ticket "AI agent", só leitura), o do lead.
 */
export async function ticketDeTrabalho(telefone: string): Promise<{ conversa: number | null; editavel: number[] }> {
  const conversa = await ticketPeloTelefone(telefone);
  if (conversa && (await tipoDoTicket(conversa)) !== "ai_agent") return { conversa, editavel: [conversa] };
  return { conversa, editavel: await ticketsDoLeadPeloTelefone(telefone) };
}

/** Nota no ticket de trabalho (botões do template, avisos). */
export async function notaNoTicketDeTrabalho(telefone: string, texto: string, tags: string[]): Promise<string> {
  if (!isZendeskConfigured()) return "";
  const { editavel } = await ticketDeTrabalho(telefone);
  for (const id of editavel) {
    await zendeskApi(`tickets/${id}.json`, { method: "PUT", body: { ticket: { comment: { body: texto, public: false } } } });
    await zendeskApi(`tickets/${id}/tags.json`, { method: "PUT", body: { tags } });
  }
  return editavel.length ? `nota em ${editavel.map((i) => `#${i}`).join(", ")}` : "sem ticket editável";
}

/**
 * O cliente tocou "No longer needed" (dono, 08/10/2026: a Sha respondeu isso ao
 * lembrete e o lead ficou aberto na view Leads). Fecha como perdido: resolvido,
 * Resolution "cancelled", tag lead_lost. O follow-up para (ele já respondeu) e
 * o ticket reabre sozinho se a pessoa escrever de novo.
 */
/** Um ticket como perdido (solved, Resolution cancelled, tag lead_lost). true = ficou solved. */
export async function encerrarTicketPerdido(id: number, texto: string): Promise<boolean> {
  try {
    await zendeskApi(`tickets/${id}.json`, {
      method: "PUT",
      body: { ticket: { status: "solved", custom_fields: [{ id: 5872761703199, value: "res_cancelled" }, { id: Number(process.env.ZENDESK_WHAT_HAPPENED_FIELD_ID?.trim() || "5687150349343"), value: "other" }, { id: Number(process.env.ZENDESK_CLOSING_SUMMARY_FIELD_ID?.trim() || "6417950403231"), value: "Lead lost on WhatsApp (closed by Harvey)." }], comment: { body: texto, public: false } } },
    });
    await zendeskApi(`tickets/${id}/tags.json`, { method: "PUT", body: { tags: ["lead_lost", "harvey_wa"] } });
    const t = await zendeskApi<{ ticket?: { status?: string } }>(`tickets/${id}.json`);
    return t.ticket?.status === "solved" || t.ticket?.status === "closed";
  } catch {
    return false;
  }
}

/** "Stop promotions": resolve o ticket da conversa com a tag `marketing-stop` (Solved pede "What Happened"). */
export async function encerrarTicketDeSaida(id: number, texto: string): Promise<boolean> {
  try {
    await zendeskApi(`tickets/${id}.json`, {
      method: "PUT",
      body: { ticket: { status: "solved", custom_fields: [{ id: 5872761703199, value: "res_cancelled" }, { id: Number(process.env.ZENDESK_WHAT_HAPPENED_FIELD_ID?.trim() || "5687150349343"), value: "other" }, { id: Number(process.env.ZENDESK_CLOSING_SUMMARY_FIELD_ID?.trim() || "6417950403231"), value: "Opted out of promotions on WhatsApp (closed by Harvey)." }], comment: { body: texto, public: false } } },
    });
    // PUT em tags.json soma às que já existem.
    await zendeskApi(`tickets/${id}/tags.json`, { method: "PUT", body: { tags: ["marketing-stop", "harvey_wa"] } });
    const t = await zendeskApi<{ ticket?: { status?: string } }>(`tickets/${id}.json`);
    return t.ticket?.status === "solved" || t.ticket?.status === "closed";
  } catch {
    return false;
  }
}

export async function encerrarLeadPerdido(telefone: string, texto: string): Promise<string> {
  if (!isZendeskConfigured()) return "";
  const { editavel } = await ticketDeTrabalho(telefone);
  for (const id of editavel) {
    await zendeskApi(`tickets/${id}.json`, {
      method: "PUT",
      // Solved exige "What Happened" no formulário Job (422 sem ele, 23/10/2026).
      body: { ticket: { status: "solved", custom_fields: [{ id: 5872761703199, value: "res_cancelled" }, { id: Number(process.env.ZENDESK_WHAT_HAPPENED_FIELD_ID?.trim() || "5687150349343"), value: "other" }, { id: Number(process.env.ZENDESK_CLOSING_SUMMARY_FIELD_ID?.trim() || "6417950403231"), value: "Lead lost on WhatsApp (closed by Harvey)." }], comment: { body: texto, public: false } } },
    });
    await zendeskApi(`tickets/${id}/tags.json`, { method: "PUT", body: { tags: ["lead_lost", "harvey_wa"] } });
  }
  return editavel.length ? `perdido: ${editavel.map((i) => `#${i}`).join(", ")}` : "sem ticket editável";
}

/**
 * Nota interna no ticket da conversa quando o Harvey passa para a equipe: o
 * motivo e tudo que ele já sabe, para ninguém perguntar de novo ao cliente.
 * O ticket pode demorar uns segundos a aparecer depois da passagem.
 */
export async function notaInternaNaConversa(telefone: string | null, texto: string, tags: string[] = ["harvey_passou"]): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "sem telefone ou Zendesk";
  const u = await usuarioPeloTelefone(telefone);
  if (!u) return "usuário não achado";
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const ticket = await ticketDaConversa(u.id);
    if (ticket) {
      // Acabou de passar para a equipe: o ticket leva um instante para deixar de ser "AI agent".
      for (let espera = 0; espera < 6 && (await tipoDoTicket(ticket)) === "ai_agent"; espera++) await new Promise((r) => setTimeout(r, 2500));
      await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { comment: { body: texto, public: false } } } });
      await zendeskApi(`tickets/${ticket}/tags.json`, { method: "PUT", body: { tags } });
      return `nota no ticket ${ticket}`;
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  return "ticket não apareceu";
}

/**
 * Pagou o link: nota interna com a reserva. O ticket NÃO fecha: desde 07/10/2026
 * o job pago nasce neste mesmo ticket (o site manda o id como ticket_id).
 */
export async function anotarPagamentoNaConversa(telefone: string | null, texto: string): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "sem telefone ou Zendesk";
  const u = await usuarioPeloTelefone(telefone);
  const ticket = u ? await ticketDaConversa(u.id) : null;
  if (!ticket) return "ticket não achado";
  await zendeskApi(`tickets/${ticket}.json`, { method: "PUT", body: { ticket: { comment: { body: texto, public: false } } } });
  return `nota no ticket ${ticket}`;
}

/** O ticket aberto da conversa de WhatsApp de quem tem esse telefone. */
export async function ticketPeloTelefone(telefone: string | null): Promise<number | null> {
  if (!telefone || !isZendeskConfigured()) return null;
  const u = await usuarioPeloTelefone(telefone);
  return u ? ticketDaConversa(u.id) : null;
}

/**
 * Cotação pedida no WhatsApp com o Harvey FICANDO na conversa (Fase 1, dono
 * 15/10/2026): o ticket vai para 🟤 Sourcing e a nota interna conta à equipe o
 * que foi pedido, sem tirar a conversa dele.
 *
 * Com o Harvey atendendo, o ticket da conversa é "AI agent" (só leitura): a
 * nota vai no ticket de trabalho (o do lead), e a troca de status no da
 * conversa é tentativa. Cada passo falha sozinho, sem derrubar o outro.
 */
export async function cotacaoPedidaNoTicket(telefone: string | null, nota: string): Promise<string> {
  if (!telefone || !isZendeskConfigured()) return "sem telefone ou Zendesk";
  const { conversa, editavel } = await ticketDeTrabalho(telefone);
  const alvos = [...new Set([...(conversa ? [conversa] : []), ...editavel])];
  if (!alvos.length) return "sem ticket";
  const feito: string[] = [];
  for (const id of alvos) {
    try {
      const { ticket: t } = await zendeskApi<{ ticket: { custom_status_id: number | null } }>(`tickets/${id}.json`);
      // Só tira do funil de lead: ticket que já está em Quote, Job etc. fica como está.
      const noFunil = [ZD_STATUS_NEW, ZD_STATUS_OPEN, ZD_STATUS_WHATSAPP, ZD_STATUS_LEAD, ZD_STATUS_NEEDS_QUOTE, null].includes(t.custom_status_id);
      const anota = editavel.includes(id);
      if (!noFunil && !anota) continue;
      await zendeskApi(`tickets/${id}.json`, {
        method: "PUT",
        body: { ticket: { ...(noFunil ? { custom_status_id: ZD_STATUS_BIDDING } : {}), ...(anota ? { comment: { public: false, body: nota } } : {}) } },
      });
      if (anota) await zendeskApi(`tickets/${id}/tags.json`, { method: "PUT", body: { tags: ["harvey_quote_requested"] } });
      feito.push(`#${id}${noFunil ? " → Bidding" : ""}${anota ? " + nota" : ""}`);
    } catch (e) {
      feito.push(`#${id} falhou: ${e instanceof Error ? e.message.slice(0, 80) : e}`);
    }
  }
  return feito.join(", ") || "nada a mudar";
}

/**
 * Nota interna no ticket de uma quote, com reserva: se o ticket é o da conversa
 * e o Harvey ainda está nele ("AI agent", recusa nota), escreve no ticket do
 * lead da mesma pessoa. Sem nenhum, devolve o erro original.
 */
export function notaComReserva(postar: (ticketId: number, corpo: string) => Promise<void>): (ticketId: number, corpo: string) => Promise<void> {
  return async (ticketId, corpo) => {
    try {
      await postar(ticketId, corpo);
    } catch (erro) {
      if ((await tipoDoTicket(ticketId).catch(() => "agent")) !== "ai_agent") throw erro;
      const { ticket } = await zendeskApi<{ ticket: { requester_id: number | null } }>(`tickets/${ticketId}.json`);
      const { user } = ticket?.requester_id ? await zendeskApi<{ user: { phone: string | null } }>(`users/${ticket.requester_id}.json`) : { user: null };
      const ids = user?.phone ? await ticketsDoLeadPeloTelefone(user.phone) : [];
      if (!ids.length) throw erro;
      for (const id of ids) await postar(id, `(From WhatsApp ticket #${ticketId}, which Harvey is still handling.)\n\n${corpo}`);
    }
  };
}
