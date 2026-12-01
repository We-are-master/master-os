import type { SupabaseClient } from "@supabase/supabase-js";
import { shouldBlockLogin } from "@/lib/staff-access";

/** ~100 anos. O GoTrue não tem "para sempre"; reativar usa "none". */
const LONG_BLOCK = "876000h";

export type LoginBlockResult =
  | { ok: true; login: "blocked" | "kept_for_portal" }
  | { ok: false; error: string };

/**
 * Bloqueia o login de quem saiu da equipe: não entra de novo nem renova a
 * sessão. O token que já está aberto vale até vencer, mas `requireAuth` e as
 * páginas já recusam a conta desativada. Se não der para saber se a pessoa usa
 * um portal, não bloqueia: devolve erro para tentar de novo.
 */
export async function blockStaffLogin(admin: SupabaseClient, userId: string): Promise<LoginBlockResult> {
  const { data, error: userErr } = await admin.auth.admin.getUserById(userId);
  if (userErr || !data.user) return { ok: false, error: userErr?.message ?? "Login not found" };

  // Parceiro cadastrado pode ainda não estar ligado ao login (auth_user_id vazio):
  // o e-mail também conta. `%` e `_` são curingas do ilike e precisam de escape.
  const email = (data.user.email ?? "").trim().replace(/[\\%_]/g, "\\$&");
  const [partner, partnerByEmail, appJob, portal] = await Promise.all([
    admin.from("partners").select("id").eq("auth_user_id", userId).limit(1),
    email
      ? admin.from("partners").select("id").ilike("email", email).limit(1)
      : Promise.resolve({ data: [] as { id: string }[], error: null }),
    admin.from("jobs").select("id").eq("partner_id", userId).limit(1),
    admin.from("account_portal_users").select("id").eq("id", userId).limit(1),
  ]);
  const lookupErr = partner.error ?? partnerByEmail.error ?? appJob.error ?? portal.error;
  if (lookupErr) return { ok: false, error: lookupErr.message };

  const block = shouldBlockLogin({
    email: data.user.email,
    linkedToPartner: [partner, partnerByEmail, appJob].some((r) => (r.data ?? []).length > 0),
    linkedToClientPortal: (portal.data ?? []).length > 0,
  });
  if (!block) return { ok: true, login: "kept_for_portal" };

  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: LONG_BLOCK });
  return error ? { ok: false, error: error.message } : { ok: true, login: "blocked" };
}

/** Desfaz o bloqueio quando a pessoa volta para a equipe. */
export async function unblockStaffLogin(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
  return error ? error.message : null;
}
