import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const tela = readFileSync(new URL("../src/features/reservas/ReservasTab.jsx", import.meta.url), "utf8");
const sql = readFileSync(new URL("../supabase/migrations/20261128194500_reserva_selecionar_ave_conclusao.sql", import.meta.url), "utf8");

test("criação de reserva permite deixar a ave para o momento da entrega", () => {
  assert.ok(tela.includes("Ave (opcional nesta etapa)"));
  assert.ok(tela.includes('ave_id: form.tipo === "ave_existente" && form.ave_id ? form.ave_id : null'));
  assert.ok(!tela.includes('if (form.tipo === "ave_existente" && !form.ave_id)'));
});

test("conclusão abre seletor e envia a ave escolhida para a RPC", () => {
  assert.ok(tela.includes("Concluir venda / entrega"));
  assert.ok(tela.includes("Selecione a ave do plantel"));
  assert.ok(tela.includes("p_ave_id: aveSelecionada"));
  assert.ok(tela.includes("Confirmar venda e entrega"));
});

test("seletor não oferece aves vendidas, falecidas, perdidas ou reservadas em outra reserva", () => {
  assert.ok(tela.includes('["No plantel", "A venda"].includes(a.status || "No plantel")'));
  assert.ok(tela.includes('x.id !== reservaConcluir.id && x.ave_id === a.id'));
  assert.ok(tela.includes('status === "Reservada" && vinculadaNestaReserva'));
});

test("RPC valida propriedade, disponibilidade, cliente e conflitos antes de concluir", () => {
  assert.ok(sql.includes("auth.uid()"));
  assert.ok(sql.includes("FOR UPDATE"));
  assert.ok(sql.includes("r.user_id = v_user_id"));
  assert.ok(sql.includes("Esta ave já está vinculada a outra reserva ativa."));
  assert.ok(sql.includes("'statusPosVenda', 'Entregue'"));
  assert.ok(sql.includes("SET ave_id = p_ave_id"));
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.concluir_reserva_ave(uuid, uuid) TO authenticated"));
});
