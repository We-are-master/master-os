import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAuth, isValidUUID } from "@/lib/auth-api";
import { createClient } from "@/lib/supabase/server";
import { blockStaffLogin, unblockStaffLogin } from "@/lib/staff-login-block";
import { sanitizePermissionOverrides } from "@/types/admin-config";

export const dynamic = "force-dynamic";

const ROLES = new Set(["admin", "manager", "operator"]);

async function requireAdmin(): Promise<
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return { ok: false, response: auth };
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", auth.user.id)
    .single();
  if ((data as { role?: string } | null)?.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, userId: auth.user.id };
}

/**
 * Admin-only: update role, active state, or reset password for a profile.
 * Body: { role?, is_active?, new_password? }
 */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await ctx.params;
  if (!isValidUUID(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  let body: {
    role?: string;
    is_active?: boolean;
    full_name?: string;
    new_password?: string;
    email?: string;
    custom_permissions?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.is_active === false && id === gate.userId) {
    return NextResponse.json({ error: "You cannot deactivate your own account" }, { status: 400 });
  }

  const admin = createServiceClient();
  const updates: Record<string, unknown> = {};
  if (typeof body.role === "string") {
    if (!ROLES.has(body.role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    updates.role = body.role;
    // Overrides are a diff against the OLD role's defaults — meaningless (and
    // dangerous: they resurrect on a future demotion) once the role changes.
    // A role change clears them unless the caller sends a fresh set along.
    if (!("custom_permissions" in body)) updates.custom_permissions = null;
  }
  if ("custom_permissions" in body) {
    const cleaned = sanitizePermissionOverrides(body.custom_permissions);
    if (cleaned === undefined) {
      return NextResponse.json({ error: "Invalid custom_permissions" }, { status: 400 });
    }
    updates.custom_permissions = cleaned;
  }
  // Admin ignores overrides everywhere — never store them on an admin profile
  // (matches create-user), so nothing lies dormant for a later demotion.
  if ("custom_permissions" in updates && updates.custom_permissions !== null) {
    const finalRole =
      typeof updates.role === "string"
        ? updates.role
        : ((await admin.from("profiles").select("role").eq("id", id).maybeSingle()).data as {
            role?: string;
          } | null)?.role;
    if (finalRole === "admin") updates.custom_permissions = null;
  }
  if (typeof body.is_active === "boolean") updates.is_active = body.is_active;
  if (typeof body.full_name === "string" && body.full_name.trim()) {
    updates.full_name = body.full_name.trim();
  }

  // Email change — propagate to both auth.users and profiles so the user
  // can sign in with the new address. Do auth first: if it fails (e.g.
  // email already taken by another user), we abort before touching
  // profiles to keep the two in sync.
  if (typeof body.email === "string") {
    const cleanEmail = body.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }
    const { error: emailErr } = await admin.auth.admin.updateUserById(id, {
      email: cleanEmail,
      email_confirm: true,
    });
    if (emailErr) {
      const msg = emailErr.message.toLowerCase();
      if (msg.includes("already") || msg.includes("registered")) {
        return NextResponse.json(
          { error: "That email is already used by another account." },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { error: `Failed to change email: ${emailErr.message}` },
        { status: 500 },
      );
    }
    updates.email = cleanEmail;
  }

  // Reset password via Supabase Auth Admin API — also sets must_change_password
  if (typeof body.new_password === "string") {
    if (body.new_password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }
    const { error: pwErr } = await admin.auth.admin.updateUserById(id, {
      password: body.new_password,
    });
    if (pwErr) {
      return NextResponse.json(
        { error: `Failed to reset password: ${pwErr.message}` },
        { status: 500 },
      );
    }
    updates.must_change_password = true;
  }

  // Reactivating: open the login first, so an "active" account can always sign in.
  if (body.is_active === true) {
    const unblockErr = await unblockStaffLogin(admin, id);
    if (unblockErr) {
      return NextResponse.json({ error: `Failed to reopen the login: ${unblockErr}` }, { status: 500 });
    }
  }

  if (Object.keys(updates).length > 0) {
    updates.updated_at = new Date().toISOString();
    const { data: saved, error } = await admin.from("profiles").update(updates).eq("id", id).select("id");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    // An update that matches no row is not an error for PostgREST: never report it as saved.
    if (!saved?.length) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
  }

  // Deactivating: the profile closes the OS first, then the login.
  if (body.is_active === false) return closeLogin(admin, id);

  return NextResponse.json({ success: true });
}

async function closeLogin(admin: ReturnType<typeof createServiceClient>, id: string) {
  const result = await blockStaffLogin(admin, id);
  if (!result.ok) {
    return NextResponse.json(
      { error: `OS access is off, but the login is still open (${result.error}). Try again.` },
      { status: 500 },
    );
  }
  return NextResponse.json({ success: true, login: result.login });
}

/**
 * Admin-only soft delete: sets profile is_active=false (auth user kept so
 * historical references stay intact). A hard delete would break FK
 * references on jobs/quotes/audit logs.
 */
export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await ctx.params;
  if (!isValidUUID(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  if (id === gate.userId) {
    return NextResponse.json(
      { error: "You cannot deactivate your own account" },
      { status: 400 },
    );
  }

  const admin = createServiceClient();
  const { data: saved, error } = await admin
    .from("profiles")
    .update({
      is_active: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!saved?.length) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return closeLogin(admin, id);
}
