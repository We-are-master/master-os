import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";
import { isValidUUID } from "@/lib/uuid";
import { readStaffAccess } from "@/lib/staff-access";

export { isValidUUID };

export type AuthResult = { user: User };

/**
 * Use in staff API Route Handlers: requires a signed-in user with an ACTIVE profile.
 * Portals have their own gates (`requirePortalUser`, `requireTradePartner`).
 * Uses `getUser()` so the identity is verified with Supabase Auth (not only read from cookies).
 * Returns `{ user }`, or a 401 / 403 / 503 NextResponse. A failed lookup is refused, never let through.
 */
export async function requireAuth(): Promise<AuthResult | NextResponse> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json(
      { error: "Unauthorized", message: "Authentication required" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } }
    );
  }

  const access = await readStaffAccess(supabase, user.id);
  if (access === "unavailable") {
    return NextResponse.json(
      { error: "Unavailable", message: "Could not check your access. Try again." },
      { status: 503 }
    );
  }
  if (access === "denied") {
    return NextResponse.json(
      { error: "Forbidden", message: "This account has no access to Fixfy OS" },
      { status: 403 }
    );
  }

  return { user };
}

