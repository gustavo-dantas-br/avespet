import React, { useState } from "react";
import { CircleAlert, CircleCheck, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { supabase } from "../../supabaseClient";

const environmentLabels = { sandbox: "Sandbox", production: "Produção" };
const outcomeLabels = {
  connected: "Conexão validada.",
  not_configured: "Asaas ainda não configurado nos secrets do backend.",
  invalid_credentials: "O Asaas recusou a credencial configurada.",
  rate_limited: "O Asaas limitou temporariamente as consultas.",
  unavailable: "O Asaas está indisponível ou demorou para responder.",
  provider_error: "O Asaas não aceitou a consulta de conexão.",
  invalid_response: "O Asaas retornou uma resposta inválida.",
};

export default function AsaasConnectionCheck() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function checkConnection() {
    if (checking) return;
    setChecking(true);
    setResult(null);
    setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("master-asaas-connection", {
        body: {},
      });
      if (invokeError || !data) throw new Error("Não foi possível consultar a conexão com o Asaas.");
      setResult(data);
    } catch {
      setError("Não foi possível consultar a conexão. Tente novamente em instantes.");
    } finally {
      setChecking(false);
    }
  }

  const connected = result?.success === true;

  return (
    <section className="max-w-3xl space-y-5">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-amber-700">Integração de pagamentos</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Conexão com Asaas</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Verifique a configuração do ambiente no backend. Este teste é somente de leitura e não cria clientes ou cobranças.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-blue-50 p-2.5 text-blue-800"><ShieldCheck size={20} /></span>
          <div>
            <h2 className="font-semibold text-slate-900">Credenciais protegidas</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              As chaves são lidas exclusivamente pela Edge Function. O painel recebe apenas o ambiente e o resultado do teste.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={checkConnection}
          disabled={checking}
          className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          style={{ background: "#1d3553" }}
        >
          {checking ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={15} />}
          {checking ? "Verificando..." : "Testar conexão"}
        </button>

        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {result && (
          <div role={connected ? "status" : "alert"} className={`mt-4 rounded-xl border p-4 ${connected ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
            <div className="flex items-start gap-2.5">
              {connected ? <CircleCheck size={18} className="mt-0.5 shrink-0" /> : <CircleAlert size={18} className="mt-0.5 shrink-0" />}
              <div>
                <p className="text-sm font-semibold">{outcomeLabels[result.category] || "Resultado de conexão indisponível."}</p>
                {result.environment && <p className="mt-1 text-xs">Ambiente: {environmentLabels[result.environment] || "desconhecido"}</p>}
                {result.checked_at && <p className="mt-1 text-xs opacity-80">Verificado em {new Date(result.checked_at).toLocaleString("pt-BR")}</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-xs leading-5 text-blue-900">
        <p className="font-semibold">Configuração do backend</p>
        <p className="mt-1">Configure <code>ASAAS_ENV</code> e <code>ASAAS_API_KEY</code> nos secrets do Supabase para cada ambiente. Use uma chave Sandbox com Sandbox e uma chave de produção com produção.</p>
      </div>
    </section>
  );
}
