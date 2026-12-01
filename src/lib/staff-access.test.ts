import assert from "node:assert/strict";
import { test } from "node:test";
import { isHouseEmail, readStaffAccess, shouldBlockLogin, staffAccessFrom } from "./staff-access";

test("only an active profile gets in", () => {
  assert.equal(staffAccessFrom({ is_active: true }), "active");
  assert.equal(staffAccessFrom({ is_active: null }), "active");
  assert.equal(staffAccessFrom({ is_active: false }), "denied");
  assert.equal(staffAccessFrom(null), "denied");
});

test("a failed lookup never lets anyone in", () => {
  assert.equal(staffAccessFrom({ is_active: true }, new Error("timeout")), "unavailable");
});

test("readStaffAccess looks up the signed-in user", async () => {
  const seen: unknown[] = [];
  const fake = {
    from: (t: string) => ({
      select: () => ({
        eq: (c: string, v: string) => {
          seen.push(t, c, v);
          return { maybeSingle: async () => ({ data: { is_active: false }, error: null }) };
        },
      }),
    }),
  };
  assert.equal(await readStaffAccess(fake as never, "u1"), "denied");
  assert.deepEqual(seen, ["profiles", "id", "u1"]);
});

test("house emails need the exact domain", () => {
  assert.equal(isHouseEmail("Leonardo@getfixfy.com"), true);
  assert.equal(isHouseEmail("a@wearemaster.com"), true);
  assert.equal(isHouseEmail("a@getfixfy.com.evil.com"), false);
  assert.equal(isHouseEmail(null), false);
});

test("partner and client portal logins stay open", () => {
  const base = { linkedToPartner: false, linkedToClientPortal: false };
  assert.equal(shouldBlockLogin({ ...base, email: "x@gmail.com" }), true);
  assert.equal(shouldBlockLogin({ ...base, email: "x@gmail.com", linkedToPartner: true }), false);
  assert.equal(shouldBlockLogin({ ...base, email: "x@gmail.com", linkedToClientPortal: true }), false);
  assert.equal(shouldBlockLogin({ ...base, email: "g@getfixfy.com", linkedToPartner: true }), true);
});
