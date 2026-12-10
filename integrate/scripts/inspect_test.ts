// Bộ lọc của inspect không được để lộ bí mật (sự cố 2026-12-10: get_token_fields.Authorization).
import { ok } from "node:assert";

import { SECRET_VALUE as VALUE, SENSITIVE, SENSITIVE_BRANCH as BRANCH } from "./inspect_rules.ts";

Deno.test("inspect: tên/nhánh/giá trị nhạy cảm bị che", () => {
  for (
    const k of [
      "Authorization",
      "AuthorizationTag",
      "client_secret",
      "x-sapo-access-token",
      "signature",
      "appId",
      "idShop",
    ]
  ) {
    ok(SENSITIVE.test(k), k);
  }
  for (
    const p of ["fields.u", "get_token_fields.Authorization", "replace_field_names.x", "headers.X", "token"]
  ) ok(BRANCH.test(p), p);
  for (
    const v of [
      "Basic c1hiUWZuZ2p4Qkl2Q2RRdTpn",
      "Bearer abcdefghijklmnop",
      "eyJhbGciOiJIUzI1NiJ9.x",
      "0123456789abcdef0123456789abcdef",
    ]
  ) {
    ok(VALUE.test(v), v);
  }
  for (const v of ["online", "Account Info", "1.0", "* * * *"]) ok(!VALUE.test(v), v);
  ok(!BRANCH.test("info.dataFunction[].arrayResponse"));
});
