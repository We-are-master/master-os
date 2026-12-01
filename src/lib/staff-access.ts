import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Só a equipe ativa usa o OS. Sem perfil (parceiro, cliente do portal), perfil
 * desativado ou consulta que falhou: não entra. `is_active` nulo é conta ativa,
 * a mesma regra de `is_internal_staff()`.
 */
export type StaffAccess = "active" | "denied" | "unavailable";

export function staffAccessFrom(
  profile: { is_active?: boolean | null } | null | undefined,
  error?: unknown,
): StaffAccess {
  if (error) return "unavailable";
  if (!profile || profile.is_active === false) return "denied";
  return "active";
}

export async function readStaffAccess(supabase: SupabaseClient, userId: string): Promise<StaffAccess> {
  const { data, error } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", userId)
    .maybeSingle();
  return staffAccessFrom(data as { is_active?: boolean | null } | null, error);
}

/** E-mail da casa é sempre equipe, mesmo com um parceiro de teste ligado ao login. */
export function isHouseEmail(email: string | null | undefined): boolean {
  return /@(getfixfy\.com|wearemaster\.com)$/i.test((email ?? "").trim());
}

/**
 * O login (auth.users) é um só para o OS e para os portais. Bloquear o login de
 * quem também é parceiro ou cliente do portal tiraria essa pessoa do portal,
 * então nesses casos só o OS fecha.
 */
export function shouldBlockLogin(input: {
  email: string | null | undefined;
  linkedToPartner: boolean;
  linkedToClientPortal: boolean;
}): boolean {
  if (isHouseEmail(input.email)) return true;
  return !input.linkedToPartner && !input.linkedToClientPortal;
}
