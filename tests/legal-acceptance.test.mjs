import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const auth = readFileSync(new URL("../src/components/AuthPage.jsx", import.meta.url), "utf8");
const privacy = readFileSync(new URL("../src/publico/PoliticaPrivacidade.jsx", import.meta.url), "utf8");
const terms = readFileSync(new URL("../src/publico/TermosUso.jsx", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/202612020001_legal_document_acceptances.sql", import.meta.url), "utf8");

test("cadastro exige aceite explícito e desmarcado dos dois documentos", () => {
  assert.match(auth, /required checked=\{aceitouDocumentos\}/);
  assert.match(auth, /if \(!aceitouDocumentos\)/);
  assert.match(auth, /\/termos-de-uso/);
  assert.match(auth, /\/privacidade/);
});

test("cadastro identifica as versões aceitas no metadata", () => {
  assert.match(auth, /avespet_terms_version:\s*TERMOS_VERSION/);
  assert.match(auth, /avespet_privacy_version:\s*PRIVACIDADE_VERSION/);
  assert.match(auth, /const TERMOS_VERSION = "2026-12-02"/);
  assert.match(auth, /const PRIVACIDADE_VERSION = "2026-12-02"/);
});

test("migration cria trilha de aceite com timestamp do banco e RLS", () => {
  assert.match(migration, /create table if not exists public\.legal_document_acceptances/i);
  assert.match(migration, /accepted_at timestamptz not null default now\(\)/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /trg_record_signup_legal_acceptance/i);
  assert.match(migration, /prevent_legal_acceptance_mutation/i);
  assert.match(migration, /new\.invited_at is not null/i);
});

test("política descreve dados dos módulos, fornecedores e IA", () => {
  for (const term of ["Supabase", "Vercel", "Resend", "Google Gemini", "clientes e fornecedores", "seus direitos", "fotografias"]) {
    assert.ok(privacy.toLowerCase().includes(term.toLowerCase()), `Política deve mencionar: ${term}`);
  }
});

test("termos descrevem o aceite e a política de privacidade", () => {
  assert.match(terms, /desmarcada por padrão/i);
  assert.match(terms, /Política de Privacidade/);
});
