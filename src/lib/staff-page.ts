import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readStaffAccess } from "@/lib/staff-access";

/**
 * Para página de servidor que lê com service role: o RLS não protege essa
 * leitura e o bloqueio do layout é só no navegador. Chamar ANTES de qualquer
 * consulta. Manda para "/" (que mostra "no access") em vez de /auth/sign-out,
 * que é global e derrubaria o portal de quem também é parceiro.
 */
export async function requireStaffPage(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if ((await readStaffAccess(supabase, user.id)) !== "active") redirect("/");
}
