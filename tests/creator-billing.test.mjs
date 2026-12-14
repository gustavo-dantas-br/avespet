import assert from "node:assert/strict";
import test from "node:test";
import { creatorPaymentTime } from "../supabase/functions/_shared/creatorPaymentTime.ts";

test("usa o instante confirmado pelo provedor quando há fuso horário explícito", () => {
  assert.deepEqual(creatorPaymentTime({confirmedDate:"2026-12-13T10:15:00-03:00"}),{
    p_paid_at:"2026-12-13T13:15:00.000Z",p_paid_on:null,
  });
});

test("preserva a precisão de data quando o provedor omite horário ou fuso", () => {
  assert.deepEqual(creatorPaymentTime({confirmedDate:"2026-12-13"}),{p_paid_at:null,p_paid_on:"2026-12-13"});
  assert.deepEqual(creatorPaymentTime({confirmedDate:"2026-12-13T10:15:00"}),{p_paid_at:null,p_paid_on:null});
  assert.deepEqual(creatorPaymentTime({confirmedDate:"2026-02-30"}),{p_paid_at:null,p_paid_on:null});
});
