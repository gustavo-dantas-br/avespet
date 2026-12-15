import React, { useState, useEffect, useRef, useCallback } from "react";
import { StatCard, TreeCard } from "./features/dashboard/components/CardsDashboard";
import AveCard from "./features/plantel/components/AveCard";
import ListaTab from "./features/plantel/components/ListaTab";
import PanelErrorBoundary from "./components/ui/PanelErrorBoundary";
import { Card, SectionTitle, inputStyle, Field } from "./components/ui/SharedUI";
import SuporteWhatsApp from "./components/SuporteWhatsApp";
import { compressPhoto } from "./features/plantel/utils/comprimirFoto";
import { estaNoPlantel, ehCasalDoPlantel, ehSolteiroDoPlantel, agruparCasaisDoPlantel } from "./features/plantel/utils/filtrosPlantel";
import { emptyAve, emptyDespesa, emptyMutacao, emptyIndicacao, emptyAnuncio, emptyPerfilCriador, emptyPerfilPrivado, emptyCliente, emptyFornecedor } from "./lib/modelos";
import { hojeISO, primeiroDiaMesISO, ultimoDiaMesISO, primeiroDiaAnoISO, money } from "./lib/formatadores";
import { normalizeTelefone, whatsappUrl } from "./lib/telefone";
import { computeFinanceiro, computeFinanceiroPeriodo } from "./features/financeiro/utils/calcularFinanceiro";
import { drawPlaque } from "./features/plantel/utils/desenharPlaca";
import {
  Bird, Plus, Search, GitBranch, Tag, Upload, Trash2, X, Loader2, Save, ChevronLeft, ChevronRight, Menu, CalendarDays,
  Download, Feather, DollarSign, LogOut, LayoutDashboard, Dna, Users, Phone, Pencil, ClipboardCheck, Truck, MessageCircle, Handshake, Megaphone, UserCircle, ShieldCheck, Check, Bell, Eye, MousePointerClick, Egg, BookOpen, Sparkles,
} from "lucide-react";

import { supabase } from "./supabaseClient";
import { finalizarCadastroPendente, lerCadastroPendente } from "./features/aves-perdidas/services/cadastroPendenteAvePerdida";
import { criarAnuncioPerdida } from "./features/aves-perdidas/services/avesPerdidasService";

import {
  listRows, saveRow, deleteRow, uid, getPerfil, savePerfil, getPerfilPrivado, savePerfilPrivado, listAnuncios, saveAnuncio, deleteAnuncio,
  checkIsAdmin, listTodosAnunciosParaAdmin, updateAnuncioStatus, listPerfisAdmin,
  listPerdidas, savePerdida, deletePerdida, buscarPerdidaPorAnilha,
  listAchadosAnilha, atualizarStatusAchado,
  listAnunciosAvesPerdidasAdmin, atualizarStatusAnuncioAvePerdida,
} from "./lib/db";

import AuthPage from "./components/AuthPage";
import { checkIsMaster } from "./lib/masterAccess";
const AvespetIA = React.lazy(() => import("./features/avespet-ia/MeuPrimeiroPet"));
const SupportChatCreator = React.lazy(() => import("./features/master/SupportChat"));
const MasterApp = React.lazy(() => import("./features/master/MasterApp"));
const MasterInvitation = React.lazy(() => import("./features/master/MasterInvitation"));
const MinhasCampanhas = React.lazy(() => import("./features/campanhas/pages/MinhasCampanhas"));
const MinhaAssinatura = React.lazy(() => import("./features/assinaturas/MinhaAssinatura"));
import RequiredPasswordChange from "./components/RequiredPasswordChange";
import NotificationsCenter from "./components/NotificationsCenter";
const PerdiUmaAve = React.lazy(() => import("./features/aves-perdidas").then((m) => ({ default: m.PerdiUmaAve })));
const ConteudoAdmin = React.lazy(() => import("./conteudo/ConteudoAdmin"));
const AdminCampanhas = React.lazy(() => import("./features/campanhas").then((m) => ({ default: m.AdminCampanhas })));
const ModeracaoAvesPerdidasTab = React.lazy(() => import("./features/aves-perdidas/components/ModeracaoAvesPerdidasTab"));
const AchadosTab = React.lazy(() => import("./features/aves-perdidas/components/AchadosTab"));
const AprovacoesTab = React.lazy(() => import("./features/anuncios/components/AprovacoesTab"));
const CalculadoraGenetica = React.lazy(() => import("./features/genetica/components/CalculadoraGeneticaRapida"));
const ReservasTab = React.lazy(() => import("./features/reservas/ReservasTab"));
const DashboardTab = React.lazy(() => import("./features/dashboard/components/DashboardTab"));
const AgendaCriador = React.lazy(() => import("./features/agenda/AgendaCriador"));
const FinanceiroTab = React.lazy(() => import("./features/financeiro/components/FinanceiroTab"));
const ReproducaoTab = React.lazy(() => import("./features/reproducao/components/ReproducaoTab"));
const ClientesTab = React.lazy(() => import("./features/clientes/ClientesTab"));
const FornecedoresTab = React.lazy(() => import("./features/fornecedores/FornecedoresTab"));
const PosVendaTab = React.lazy(() => import("./features/pos-venda/PosVendaTab"));
const IndicacoesTab = React.lazy(() => import("./features/indicacoes/IndicacoesTab"));
const PerfilTab = React.lazy(() => import("./features/perfil/PerfilTab"));
const AnunciosTab = React.lazy(() => import("./features/anuncios/AnunciosTab"));
const FormTab = React.lazy(() => import("./features/plantel/FormTab"));
const SeletorComprador = React.lazy(() => import("./features/plantel/components/SeletoresCadastro").then((m) => ({ default: m.SeletorComprador })));
const SeletorFornecedor = React.lazy(() => import("./features/plantel/components/SeletoresCadastro").then((m) => ({ default: m.SeletorFornecedor })));
const PesoHistorico = React.lazy(() => import("./features/plantel/PesoHistorico"));
const ArvoreTab = React.lazy(() => import("./features/plantel/ArvoreTab"));
const PlacaTab = React.lazy(() => import("./features/plantel/PlacaTab"));
const MutacoesTab = React.lazy(() => import("./features/genetica/MutacoesTab"));
import { Link, navegar, usePath } from "./publico/roteador";

const PLAN_FEATURE_BY_TAB = {
  perfil:"basic_profile",lista:"basic_bird_management",form:"basic_bird_management",anuncios:"basic_ads",
  mutacoes:"advanced_genetics",reproducao:"reproduction_management",financeiro:"financial_management",
  posvenda:"after_sales","avespet-ia":"avespet_ia",
};

// ---------------------------------------------------------------------------
// Design tokens
// bg base:      #2B1D14  (walnut, header/sidebar)
// panel:        #FAF3E6  (parchment card)
// accent gold:  #C69A2E
// accent rust:  #A6402B
// accent sage:  #6E7B57
// ink:          #2B241C
// ---------------------------------------------------------------------------

const ESPECIES = ["Ring Neck", "Calopsita", "Outra"];
const SEXOS = ["Macho", "Femea", "Indefinido"];
const STATUS_AVE = ["No plantel", "A venda", "Reservada", "Vendida", "Falecida", "Perdida"];
const STATUS_PLANTEL = ["No plantel", "A venda", "Reservada"];
const STATUS_POSVENDA = ["Venda realizada", "Entregue", "Primeiro contato", "Acompanhamento", "Cliente satisfeito"];
const SATISFACAO_OPCOES = ["Pendente", "Sim", "Nao"];
const ORIGEM_TIPOS = ["Nasceu no plantel", "Comprada"];
const DESPESA_TIPOS = ["Racao", "Veterinario/Medicamento", "Gaiola/Equipamento", "Anilha", "Outro"];
const TIPOS_HERANCA = [
  "Cor base (selvagem)",
  "Autossomica recessiva",
  "Autossomica dominante",
  "Ligada ao sexo (recessiva)",
  "Ligada ao sexo (dominante)",
  "Codominante",
  "Nao definido / em estudo",
];
const STATUS_INDICACAO = ["Nova", "Em atendimento", "Venda realizada", "Nao converteu"];
const STATUS_ANUNCIO_TONS = { pendente: "#f0dab0", aprovado: "#c8dcb8", rejeitado: "#f0c9c0" };
const STATUS_ANUNCIO_LABEL = { pendente: "EM ANALISE", aprovado: "APROVADO", rejeitado: "REJEITADO" };

// ---------- Compressao de foto ----------
// Historico do cliente e sempre CALCULADO na hora, cruzando pelo telefone com
// as aves ja vendidas. Nao grava nada de novo nas aves, nao duplica dado.
// Historico do fornecedor: espelha historicoCliente, so que olhando pro lado
// da COMPRA (origemTipo === "Comprada") em vez da venda.
// ---------------------------------------------------------------------------

function AppInner({ user, onLogout }) {
  const [aves, setAves] = useState([]);
  const [carePrefill,setCarePrefill]=useState(null);
  const [careRefreshToken,setCareRefreshToken]=useState(0);
  const [despesas, setDespesas] = useState([]);
  const [reservasFinanceiro, setReservasFinanceiro] = useState([]);
  const [pagamentosReservasFinanceiro, setPagamentosReservasFinanceiro] = useState([]);
  const [mutacoes, setMutacoes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [indicacoes, setIndicacoes] = useState([]);
  const [posturas, setPosturas] = useState([]);
  const [anuncios, setAnuncios] = useState([]);
  const [perfil, setPerfil] = useState(emptyPerfilCriador());
  const [perfilPrivado, setPerfilPrivado] = useState(emptyPerfilPrivado());
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [isMasterUser, setIsMasterUser] = useState(false);
  const [anunciosAprovacao, setAnunciosAprovacao] = useState([]);
  const [perfisPublicos, setPerfisPublicos] = useState([]);
  const [achados, setAchados] = useState([]);
  const [anunciosPerdidasAdmin, setAnunciosPerdidasAdmin] = useState([]);
  const [perdidas, setPerdidas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(() => {
    const item = lerCadastroPendente();
    return item && item.email === String(user.email || "").toLowerCase()
      ? "perdi-uma-ave" : "dashboard";
  });
  const [avisoCadastroPendente, setAvisoCadastroPendente] = useState("");
  const [planAccess, setPlanAccess] = useState(null);
  useEffect(()=>{
    let active=true;
    supabase.rpc("my_creator_plan_access").then(({data})=>{if(active)setPlanAccess(data);});
    return ()=>{active=false;};
  },[user.id]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyAve());
  const [saving, setSaving] = useState(false);
  const [placaId, setPlacaId] = useState("");
  const [arvoreId, setArvoreId] = useState("");
  const [statusFilter, setStatusFilter] = useState("plantel"); // categoria inicial do Meu plantel
  const [error, setError] = useState("");
  const canvasRef = useRef(null);
  const mobileMenuButtonRef = useRef(null);

  useEffect(() => {
    const abrirSuporte = () => setTab("suporte");
    window.addEventListener("avespet:abrir-chat-suporte", abrirSuporte);
    return () => window.removeEventListener("avespet:abrir-chat-suporte", abrirSuporte);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const close = (event) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    const desktop = window.matchMedia("(min-width: 768px)");
    const onDesktop = (event) => { if (event.matches) setMobileMenuOpen(false); };
    document.addEventListener("keydown", close);
    desktop.addEventListener?.("change", onDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", close);
      desktop.removeEventListener?.("change", onDesktop);
      mobileMenuButtonRef.current?.focus({ preventScroll: true });
    };
  }, [mobileMenuOpen]);

  const loadAves = useCallback(async () => {
    // Os dados continuam visíveis enquanto são sincronizados. O estado
    // loading=true já cobre somente o carregamento inicial do componente.
    setError("");
    try {
      const items = await listRows("aves", user.id);
      setAves(items.map((a) => ({ ...a, synced: true })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    } catch (e) {
      setError("Nao foi possivel carregar o cadastro. Tenta recarregar. (" + (e?.message || "") + ")");
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  const loadDespesas = useCallback(async () => {
    try {
      const items = await listRows("despesas", user.id);
      setDespesas(items.map((d) => ({ ...d, synced: true })).sort((a, b) => (a.data || "").localeCompare(b.data || "")));
    } catch {
      // silencioso
    }
  }, [user.id]);

  const loadReservasFinanceiro = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([
        supabase.from("reservas_aves").select("id, cliente_id, ave_id, valor_total, status, data_reserva, updated_at").eq("user_id", user.id).eq("status", "concluida"),
        supabase.from("reserva_pagamentos").select("id, reserva_id, valor, data_pagamento, status, descricao, forma_pagamento").eq("user_id", user.id),
      ]);
      if (r.error) throw r.error;
      if (p.error) throw p.error;
      setReservasFinanceiro(r.data || []);
      setPagamentosReservasFinanceiro(p.data || []);
    } catch (e) {
      setError("Não foi possível atualizar os recebimentos das reservas (" + (e?.message || "erro desconhecido") + ").");
    }
  }, [user.id]);

  const loadMutacoes = useCallback(async () => {
    try {
      const items = await listRows("mutacoes", user.id);
      setMutacoes(items.map((m) => ({ ...m, synced: true })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    } catch {
      // silencioso
      }
    }, [user.id]);

 

  const loadClientes = useCallback(async () => {
    try {
      const items = await listRows("clientes", user.id);
      setClientes(items.map((c) => ({ ...c, synced: true })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    } catch {
      // silencioso - se a tabela ainda nao existir no banco, so fica vazio
    }
  }, [user.id]);

  const loadFornecedores = useCallback(async () => {
    try {
      const items = await listRows("fornecedores", user.id);
      setFornecedores(items.map((f) => ({ ...f, synced: true })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    } catch {
      // silencioso - se a tabela ainda nao existir no banco, so fica vazio
    }
  }, [user.id]);

  const loadIndicacoes = useCallback(async () => {
    try {
      const items = await listRows("indicacoes", user.id);
      setIndicacoes(items.map((i) => ({ ...i, synced: true })).sort((a, b) => (b.data || "").localeCompare(a.data || "")));
    } catch {
      // silencioso - se a tabela ainda nao existir no banco, so fica vazio
    }
  }, [user.id]);

  const loadAnuncios = useCallback(async () => {
    try {
      const items = await listAnuncios(user.id);
      setAnuncios(items.map((a) => ({ ...a, synced: true })));
    } catch {
      // silencioso - se a tabela ainda nao existir no banco, so fica vazio
    }
  }, [user.id]);

  // Depender de valores primitivos evita recriar o callback quando o Supabase
  // devolve um novo objeto user_metadata ao confirmar uma sessão existente.
  const metadataNome = user.user_metadata?.nome || "";
  const metadataSobrenome = user.user_metadata?.sobrenome || "";
  const metadataTelefone = user.user_metadata?.telefone || user.user_metadata?.whatsapp || "";

  useEffect(() => {
    const item = lerCadastroPendente();
    if (!item || item.email !== String(user.email || "").toLowerCase()) return;
    let active = true;
    (async () => {
      try {
        const result = await finalizarCadastroPendente(user, criarAnuncioPerdida);
        if (!active || result.status !== "salvo") return;
        setAvisoCadastroPendente("Seu anúncio de ave perdida foi recebido e está aguardando aprovação. Acompanhe o status e edite os dados nesta área.");
        setTab("perdi-uma-ave");
        window.dispatchEvent(new Event("avespet:anuncio-perdida-criado"));
      } catch (error) {
        if (!active) return;
        setAvisoCadastroPendente("Sua conta está ativa, mas o anúncio não foi enviado. Os dados continuam salvos neste navegador. Entre novamente ou fale com o suporte.");
        setTab("perdi-uma-ave");
      }
    })();
    return () => { active = false; };
  }, [user.id, user.email]);

  const loadPerfil = useCallback(async () => {
    try {
      const [p, privado] = await Promise.all([getPerfil(user.id), getPerfilPrivado(user.id)]);
      setPerfilPrivado({ ...emptyPerfilPrivado(), ...privado });
      if (p) {
        setPerfil({ ...emptyPerfilCriador(), ...p, synced: true });
        return;
      }

      // Dados do cadastro ficam no Auth metadata ate o primeiro acesso.
      const nome = metadataNome.trim();
      const sobrenome = metadataSobrenome.trim();
      const telefone = metadataTelefone.trim();
      if (nome || sobrenome || telefone) {
        const perfilInicial = {
          ...emptyPerfilCriador(),
          nome,
          sobrenome,
          nomeCompleto: [nome, sobrenome].filter(Boolean).join(" "),
          telefone,
          whatsapp: telefone,
        };
        await savePerfil(user.id, perfilInicial);
        setPerfil({ ...perfilInicial, synced: true });
      }
    } catch {
      // Mantem o cadastro funcional mesmo se a tabela de perfil estiver indisponivel.
    }
  }, [user.id, metadataNome, metadataSobrenome, metadataTelefone]);

  const loadAdminStatus = useCallback(async () => {
    try {
      const [admin, master] = await Promise.all([
        checkIsAdmin(user.id),
        checkIsMaster(user.id).catch(() => false),
      ]);
      setIsAdminUser(admin);
      setIsMasterUser(master);

      if (admin) {
        const [todos, perfis, achadosData, perdidasData] = await Promise.all([
          listTodosAnunciosParaAdmin(),
          listPerfisAdmin(),
          listAchadosAnilha().catch(() => []),
          listAnunciosAvesPerdidasAdmin().catch(() => []),
        ]);

        setAnunciosAprovacao(todos);
        setPerfisPublicos(perfis);
        setAchados(achadosData);
        setAnunciosPerdidasAdmin(perdidasData);
      }
    } catch {
      setIsMasterUser(false);
      // silencioso - se a tabela 'admins' ainda nao existir, so nao mostra o painel
    }
  }, [user.id]);

  const loadPerdidas = useCallback(async () => {
    try {
      const items = await listPerdidas(user.id);
      setPerdidas(items.map((p) => ({ ...p, synced: true })));
    } catch {
      // silencioso - se a tabela ainda nao existir no banco, so fica vazio
    }
  }, [user.id]);

  const loadPosturas = useCallback(async () => {
    try {
      const items = await listRows("posturas", user.id);
      setPosturas(items.map((p) => ({ ...p, synced: true })));
    } catch {
      // silencioso - se a tabela ainda nao existir no banco, so fica vazio
    }
  }, [user.id]);

  useEffect(() => {
    loadAves();
    loadDespesas();
    loadReservasFinanceiro();
    loadMutacoes();
    loadClientes();
    loadFornecedores();
    loadIndicacoes();
    loadAnuncios();
    loadAdminStatus();
    loadPerdidas();
    loadPosturas();
  }, [loadAves, loadDespesas, loadReservasFinanceiro, loadMutacoes, loadClientes, loadFornecedores, loadIndicacoes, loadAnuncios, loadAdminStatus, loadPerdidas, loadPosturas]);

  // Atualizar dados do perfil não deve recarregar o plantel nem o financeiro.
  useEffect(() => {
    loadPerfil();
  }, [loadPerfil]);

  function startNew() {
    setForm(emptyAve());
    setTab("form");
  }

  function goToLista(filter) {
    setStatusFilter(filter || "plantel");
    if (filter === "sem-sexagem") setSearch("");
    setTab("lista");
  }

  function startEdit(ave) {
    setForm({ ...emptyAve(), ...ave });
    setTab("form");
  }

  async function handleSave() {
    if (!form.nome.trim()) {
      setError("Da um nome pra ave antes de salvar.");
      return;
    }
    if (!form.id && form.status === "A venda" && !(Number(form.anuncioPreco) > 0)) {
      setError("Informe o preco do anuncio para cadastrar uma ave ja a venda.");
      return;
    }
    setSaving(true);
    setError("");
    const id = form.id || uid();
    let toSave = { ...form, id, criadoEm: form.criadoEm || new Date().toISOString() };

    // Vincula (ou cria) automaticamente o Cliente quando a ave e vendida.
    // Se o usuario ja selecionou um cliente existente no formulario, o
    // clienteId ja vem preenchido e nada precisa ser feito aqui.
    if (toSave.status === "Vendida" && !toSave.clienteId && (toSave.compradorNome?.trim() || toSave.compradorTelefone?.trim())) {
      const tel = normalizeTelefone(toSave.compradorTelefone);
      const nomeBusca = (toSave.compradorNome || "").trim().toLowerCase();
      let existente = null;
      if (tel) existente = clientes.find((c) => normalizeTelefone(c.telefone) === tel);
      if (!existente && nomeBusca) existente = clientes.find((c) => (c.nome || "").trim().toLowerCase() === nomeBusca);

      if (existente) {
        toSave.clienteId = existente.id;
      } else {
        const novoCliente = {
          ...emptyCliente(),
          id: uid(),
          nome: toSave.compradorNome?.trim() || "(sem nome)",
          telefone: toSave.compradorTelefone || "",
          endereco: toSave.compradorEndereco || "",
          observacoes: "Cliente criado automaticamente ao registrar essa venda.",
        };
        handleSaveCliente(novoCliente);
        toSave.clienteId = novoCliente.id;
      }
    }

    // Vincula (ou cria) automaticamente o Fornecedor quando a ave foi comprada.
    if (toSave.origemTipo === "Comprada" && !toSave.fornecedorId && (toSave.fornecedorNome?.trim() || toSave.fornecedorTelefone?.trim())) {
      const tel = normalizeTelefone(toSave.fornecedorTelefone);
      const nomeBusca = (toSave.fornecedorNome || "").trim().toLowerCase();
      let existente = null;
      if (tel) existente = fornecedores.find((f) => normalizeTelefone(f.telefone) === tel);
      if (!existente && nomeBusca) existente = fornecedores.find((f) => (f.nome || "").trim().toLowerCase() === nomeBusca);

      if (existente) {
        toSave.fornecedorId = existente.id;
      } else {
        const novoFornecedor = {
          ...emptyFornecedor(),
          id: uid(),
          nome: toSave.fornecedorNome?.trim() || "(sem nome)",
          telefone: toSave.fornecedorTelefone || "",
          endereco: toSave.fornecedorEndereco || "",
          observacoes: "Fornecedor criado automaticamente ao registrar essa compra.",
        };
        handleSaveFornecedor(novoFornecedor);
        toSave.fornecedorId = novoFornecedor.id;
      }
    }

    setAves((prev) => {
      const others = prev.filter((a) => a.id !== id);
      return [...others, { ...toSave, synced: false }].sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
    });
    setTab("lista");

    // Cria ou atualiza o registro publico de "ave perdida" automaticamente,
    // conforme o status mudou pra "Perdida" ou saiu dele.
    const aveAnterior = aves.find((a) => a.id === id);
    const eraPerdida = aveAnterior?.status === "Perdida";
    const agoraPerdida = toSave.status === "Perdida";
    if (agoraPerdida && !eraPerdida) {
      const existente = perdidas.find((p) => p.aveId === id);
      handleSavePerdida({
        ...(existente || {}),
        id: existente?.id,
        aveId: id,
        nomeAve: toSave.nome,
        especie: toSave.especie,
        corMutacao: toSave.corMutacao,
        anilha: toSave.anilha,
        foto: toSave.foto,
        status: "perdida",
      });
    } else if (!agoraPerdida && eraPerdida) {
      const existente = perdidas.find((p) => p.aveId === id);
      if (existente) handleSavePerdida({ ...existente, status: "encontrada" });
    }

    try {
      await saveRow("aves", user.id, toSave);
      setAves((prev) => prev.map((a) => (a.id === id ? { ...a, synced: true } : a)));
      if (!form.id && toSave.status === "A venda" && Number(toSave.anuncioPreco) > 0) {
        handleSaveAnuncio({
          ...emptyAnuncio(), aveId: id, nomeAve: toSave.nome, especie: toSave.especie,
          corMutacao: toSave.corMutacao, sexo: toSave.sexo, nascimento: toSave.nascimento,
          foto: toSave.foto, preco: toSave.anuncioPreco, descricao: toSave.anuncioDescricao || "",
        });
      }
    } catch (e) {
      setError(
        `"${form.nome}" ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Use o botao de sincronizar no card dela pra tentar de novo, ou baixe o backup."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleSavePerdida(perdida) {
    const id = perdida.id || uid();
    const toSave = { ...perdida, id };
    setPerdidas((prev) => {
      const others = prev.filter((p) => p.id !== id);
      return [...others, { ...toSave, synced: false }];
    });
    savePerdida(user.id, toSave)
      .then(() => setPerdidas((prev) => prev.map((p) => (p.id === id ? { ...p, synced: true } : p))))
      .catch((e) => setError(
        `Registro de ave perdida ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se a tabela 'perdidas' ainda nao existe no seu Supabase, roda o schema_fase_perdidas.sql no SQL Editor."
      ));
  }

  async function handleSync(ave) {
    try {
      await saveRow("aves", user.id, ave);
      setAves((prev) => prev.map((a) => (a.id === ave.id ? { ...a, synced: true } : a)));
      setError("");
    } catch (e) {
      setError(`Ainda nao consegui sincronizar "${ave.nome}" (${e?.message || "erro desconhecido"}).`);
    }
  }

  // Atualiza so os campos de pos-venda de uma ave ja vendida, sem passar
  // pelo formulario inteiro de cadastro.
  async function handleUpdatePosVenda(aveId, patch) {
    const atualizada = aves.find((a) => a.id === aveId);
    if (!atualizada) return;
    const toSave = { ...atualizada, ...patch };
    setAves((prev) => prev.map((a) => (a.id === aveId ? { ...toSave, synced: false } : a)));
    try {
      await saveRow("aves", user.id, toSave);
      setAves((prev) => prev.map((a) => (a.id === aveId ? { ...a, synced: true } : a)));
    } catch (e) {
      setError(`Pos-venda de "${atualizada.nome}" ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}).`);
    }
  }

  async function handleDelete(id) {
    const ave = aves.find((item) => item.id === id);
    if (!window.confirm(`Deseja realmente excluir a ave "${ave?.nome || ave?.anilha || "sem nome"}" do cadastro? Essa ação remove o registro do plantel.`)) return false;
    setAves((prev) => prev.filter((a) => a.id !== id));
    try {
      await deleteRow("aves", id);
    } catch {
      setError("Removida da lista, mas pode ainda existir no banco (falha de conexao). Sem problema, ela nao vai reaparecer aqui.");
    }
      return true;
  }

  async function handlePhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressPhoto(file);
      setForm((f) => ({ ...f, foto: dataUrl }));
    } catch {
      setError("Nao consegui processar essa foto.");
    }
  }

  async function handleSaveDespesa(despesa) {
    const id = despesa.id || uid();
    const toSave = { ...despesa, id };
    setDespesas((prev) => {
      const others = prev.filter((d) => d.id !== id);
      return [...others, { ...toSave, synced: false }].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    });
    try {
      await saveRow("despesas", user.id, toSave);
      setDespesas((prev) => prev.map((d) => (d.id === id ? { ...d, synced: true } : d)));
    } catch (e) {
      setError(`Despesa ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}).`);
    }
  }

  async function handleDeleteDespesa(id) {
    const item = despesas.find((d) => d.id === id);
    if (!window.confirm(`Deseja realmente excluir a despesa "${item?.descricao || item?.tipo || "sem descrição"}"?`)) return false;
    setDespesas((prev) => prev.filter((d) => d.id !== id));
    try {
      await deleteRow("despesas", id);
    } catch {
      // ja removida localmente
    }
      return true;
  }

  async function handleSaveMutacao(mutacao) {
    if (!mutacao.nome.trim()) return;
    const id = mutacao.id || uid();
    const toSave = { ...mutacao, id };
    setMutacoes((prev) => {
      const others = prev.filter((m) => m.id !== id);
      return [...others, { ...toSave, synced: false }].sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
    });
    try {
      await saveRow("mutacoes", user.id, toSave);
      setMutacoes((prev) => prev.map((m) => (m.id === id ? { ...m, synced: true } : m)));
      return true;
    } catch (e) {
      setError(
        `Mutacao ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se a tabela 'mutacoes' ainda nao existe no seu Supabase, roda o schema_fase2.sql no SQL Editor."
      );
      return false;
    }
  }

  async function handleDeleteMutacao(id) {
    const item = mutacoes.find((m) => m.id === id);
    if (!window.confirm(`Deseja realmente excluir a mutação "${item?.nome || "sem nome"}" do cadastro?`)) return false;
    setMutacoes((prev) => prev.filter((m) => m.id !== id));
    try {
      await deleteRow("mutacoes", id);
    } catch {
      // ja removida localmente
    }
      return true;
  }

  function handleSaveCliente(cliente) {
    if (!cliente.nome.trim()) return { ok: false, error: "Da um nome pro cliente." };
    const telNorm = normalizeTelefone(cliente.telefone);
    if (telNorm) {
      const duplicado = clientes.find((c) => c.id !== cliente.id && normalizeTelefone(c.telefone) === telNorm);
      if (duplicado) {
        return { ok: false, error: `Ja existe um cliente com esse telefone: ${duplicado.nome}. Edita ele em vez de criar outro.` };
      }
    }
    const id = cliente.id || uid();
    const toSave = { ...cliente, id, criadoEm: cliente.criadoEm || new Date().toISOString() };
    setClientes((prev) => {
      const others = prev.filter((c) => c.id !== id);
      return [...others, { ...toSave, synced: false }].sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
    });
    saveRow("clientes", user.id, toSave)
      .then(() => setClientes((prev) => prev.map((c) => (c.id === id ? { ...c, synced: true } : c))))
      .catch((e) => setError(
        `"${cliente.nome}" ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se a tabela 'clientes' ainda nao existe no seu Supabase, roda o schema_fase_clientes.sql no SQL Editor."
      ));
    return { ok: true };
  }

  // Cadastro rapido da reserva: aguarda o banco confirmar o cliente antes de
  // liberar o ID para uma reserva, evitando referencias a um cadastro nao salvo.
  async function handleCreateClienteReserva(cliente) {
    const nome = String(cliente?.nome || "").trim();
    if (!nome) return { ok: false, error: "Informe o nome do cliente." };
    const telefone = String(cliente?.telefone || "").trim();
    const telNorm = normalizeTelefone(telefone);
    if (telNorm) {
      const duplicado = clientes.find((c) => normalizeTelefone(c.telefone) === telNorm);
      if (duplicado) return { ok: false, error: `Ja existe um cliente com esse telefone: ${duplicado.nome}. Selecione ele na lista.` };
    }
    const toSave = {
      ...emptyCliente(),
      ...cliente,
      id: uid(),
      nome,
      telefone,
      criadoEm: new Date().toISOString(),
    };
    try {
      await saveRow("clientes", user.id, toSave);
      setClientes((prev) => [...prev.filter((c) => c.id !== toSave.id), { ...toSave, synced: true }]
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
      return { ok: true, id: toSave.id };
    } catch (e) {
      return { ok: false, error: "Nao foi possivel salvar o cliente: " + (e?.message || "erro desconhecido") };
    }
  }

  async function handleDeleteCliente(id) {
    const item = clientes.find((c) => c.id === id);
    if (!window.confirm(`Deseja realmente excluir o cliente "${item?.nome || "sem nome"}"? Confira se não há registros relacionados antes de continuar.`)) return false;
    setClientes((prev) => prev.filter((c) => c.id !== id));
    try {
      await deleteRow("clientes", id);
    } catch {
      // ja removido localmente
    }
      return true;
  }

  function handleImportarClientes(candidatos) {
    const novos = candidatos.map((c) => ({
      ...emptyCliente(),
      ...c,
      id: uid(),
      criadoEm: new Date().toISOString(),
    }));
    setClientes((prev) => [...prev, ...novos.map((c) => ({ ...c, synced: false }))].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    novos.forEach((c) => {
      saveRow("clientes", user.id, c)
        .then(() => setClientes((prev) => prev.map((x) => (x.id === c.id ? { ...x, synced: true } : x))))
        .catch(() => setError(`"${c.nome}" foi importado na tela, mas nao sincronizou ainda. Use o botao de sincronizar depois.`));
    });
  }

  function handleSaveFornecedor(fornecedor) {
    if (!fornecedor.nome.trim()) return { ok: false, error: "Da um nome pro fornecedor." };
    const telNorm = normalizeTelefone(fornecedor.telefone);
    if (telNorm) {
      const duplicado = fornecedores.find((f) => f.id !== fornecedor.id && normalizeTelefone(f.telefone) === telNorm);
      if (duplicado) {
        return { ok: false, error: `Ja existe um fornecedor com esse telefone: ${duplicado.nome}. Edita ele em vez de criar outro.` };
      }
    }
    const id = fornecedor.id || uid();
    const toSave = { ...fornecedor, id, criadoEm: fornecedor.criadoEm || new Date().toISOString() };
    setFornecedores((prev) => {
      const others = prev.filter((f) => f.id !== id);
      return [...others, { ...toSave, synced: false }].sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
    });
    saveRow("fornecedores", user.id, toSave)
      .then(() => setFornecedores((prev) => prev.map((f) => (f.id === id ? { ...f, synced: true } : f))))
      .catch((e) => setError(
        `"${fornecedor.nome}" ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se a tabela 'fornecedores' ainda nao existe no seu Supabase, roda o schema_fase_fornecedores.sql no SQL Editor."
      ));
    return { ok: true };
  }

  async function handleDeleteFornecedor(id) {
    const item = fornecedores.find((f) => f.id === id);
    if (!window.confirm(`Deseja realmente excluir o fornecedor "${item?.nome || "sem nome"}"? Confira se não há registros relacionados antes de continuar.`)) return false;
    setFornecedores((prev) => prev.filter((f) => f.id !== id));
    try {
      await deleteRow("fornecedores", id);
    } catch {
      // ja removido localmente
    }
      return true;
  }

  function handleImportarFornecedores(candidatos) {
    const novos = candidatos.map((f) => ({
      ...emptyFornecedor(),
      ...f,
      id: uid(),
      criadoEm: new Date().toISOString(),
    }));
    setFornecedores((prev) => [...prev, ...novos.map((f) => ({ ...f, synced: false }))].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    novos.forEach((f) => {
      saveRow("fornecedores", user.id, f)
        .then(() => setFornecedores((prev) => prev.map((x) => (x.id === f.id ? { ...x, synced: true } : x))))
        .catch(() => setError(`"${f.nome}" foi importado na tela, mas nao sincronizou ainda. Use o botao de sincronizar depois.`));
    });
  }

  function handleSaveIndicacao(indicacao) {
    if (!indicacao.nomeIndicado?.trim()) return { ok: false, error: "Da o nome da pessoa indicada." };
    const id = indicacao.id || uid();
    const toSave = { ...indicacao, id, criadoEm: indicacao.criadoEm || new Date().toISOString() };
    setIndicacoes((prev) => {
      const others = prev.filter((i) => i.id !== id);
      return [...others, { ...toSave, synced: false }].sort((a, b) => (b.data || "").localeCompare(a.data || ""));
    });
    saveRow("indicacoes", user.id, toSave)
      .then(() => setIndicacoes((prev) => prev.map((i) => (i.id === id ? { ...i, synced: true } : i))))
      .catch((e) => setError(
        `Indicacao ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se a tabela 'indicacoes' ainda nao existe no seu Supabase, roda o schema_fase_indicacoes.sql no SQL Editor."
      ));
    return { ok: true };
  }

  async function handleDeleteIndicacao(id) {
    const item = indicacoes.find((i) => i.id === id);
    if (!window.confirm(`Deseja realmente excluir a indicação "${item?.nomeIndicado || item?.nome || "selecionada"}"?`)) return false;
    setIndicacoes((prev) => prev.filter((i) => i.id !== id));
    try {
      await deleteRow("indicacoes", id);
    } catch {
      // ja removida localmente
    }
      return true;
  }

  function handleSavePostura(postura) {
    const { synced, ...limpa } = postura;
    const id = limpa.id || uid();
    const toSave = { ...limpa, id, criadoEm: limpa.criadoEm || new Date().toISOString() };
    setPosturas((prev) => {
      const others = prev.filter((p) => p.id !== id);
      return [...others, { ...toSave, synced: false }];
    });
    saveRow("posturas", user.id, toSave)
      .then(() => setPosturas((prev) => prev.map((p) => (p.id === id ? { ...p, synced: true } : p))))
      .catch((e) => setError(
        `Postura ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se a tabela 'posturas' ainda nao existe no seu Supabase, roda o schema_fase_posturas.sql no SQL Editor."
      ));
  }

  async function handleDeletePostura(id) {
    const item = posturas.find((p) => p.id === id);
    if (!window.confirm(`Deseja realmente excluir esta postura${item?.casalLabel ? ` do casal "${item.casalLabel}"` : ""} e seus ovos? Os filhotes já cadastrados permanecerão no plantel.`)) return false;
    setPosturas((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteRow("posturas", id);
    } catch {
      // ja removida localmente
    }
      return true;
  }

  // Cria a ave filhote (so quando o usuario clica) e liga o ovo a ela.
  async function handleRegistrarNascimento(postura, numeroOvo, { nome, dataEclosao }) {
    const pai = aves.find((a) => a.id === postura.paiId);
    const mae = aves.find((a) => a.id === postura.maeId);
    const aveId = uid();
    const nascimento = formatarDataBR(dataEclosao);
    const novaAve = {
      ...emptyAve(),
      id: aveId,
      nome: (nome || "").trim() || `Filhote ${nascimento.slice(0, 5)}`,
      especie: pai?.especie || mae?.especie || "Ring Neck",
      sexo: "Indefinido",
      nascimento,
      paiId: postura.paiId || "",
      maeId: postura.maeId || "",
      status: "No plantel",
      origemTipo: "Nasceu no plantel",
      criador: pai?.criador || mae?.criador || "Dantas",
      criadoEm: new Date().toISOString(),
    };
    setAves((prev) => [...prev, { ...novaAve, synced: false }].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    handleSavePostura({
      ...postura,
      ovos: (postura.ovos || []).map((o) => (o.n === numeroOvo ? { ...o, status: "Nasceu", aveId, dataEclosao } : o)),
    });
    try {
      await saveRow("aves", user.id, novaAve);
      setAves((prev) => prev.map((a) => (a.id === aveId ? { ...a, synced: true } : a)));
    } catch (e) {
      setError(`O filhote "${novaAve.nome}" ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). Use o botao Sincronizar no card dele.`);
    }
  }

 function handleSaveAnuncio(anuncio) {
  if (!anuncio.aveId) return { ok: false, error: "Selecione a ave pra anunciar." };
  if (!anuncio.preco) return { ok: false, error: "Informe o preco do anuncio." };
  const id = anuncio.id || uid();
  const ehNovo = !anuncio.id;
  const toSave = { ...anuncio, id, criadoEm: anuncio.criadoEm || new Date().toISOString() };
  setAnuncios((prev) => {
    const others = prev.filter((a) => a.id !== id);
    // anuncio novo sempre comeca "pendente" (so entra no ar depois de aprovado)
    return [...others, { ...toSave, status: ehNovo ? (isAdminUser ? "aprovado" : "pendente") : toSave.status, synced: false }];
  });
    saveAnuncio(user.id, toSave)
      .then(() => setAnuncios((prev) => prev.map((a) => (a.id === id ? { ...a, synced: true } : a))))
      .catch((e) => setError(
        `Anuncio ficou na tela, mas nao salvou no banco (${e?.message || "erro desconhecido"}). ` +
        "Se as tabelas 'anuncios'/'perfil_criador' ainda nao existem no seu Supabase, roda o schema_fase_anuncios.sql no SQL Editor."
      ));
    return { ok: true };
    }

  function handleToggleAnuncioAtivo(anuncio) {
    handleSaveAnuncio({ ...anuncio, ativo: !anuncio.ativo });
  }

  async function handleDeleteAnuncio(id) {
    const item = anuncios.find((a) => a.id === id);
    if (!window.confirm(`Deseja realmente excluir o anúncio "${item?.titulo || item?.descricao || "selecionado"}"? Ele deixará de aparecer na plataforma.`)) return false;
    setAnuncios((prev) => prev.filter((a) => a.id !== id));
    try {
      await deleteAnuncio(id);
    } catch {
      // ja removido localmente
    }
      return true;
  }

  async function handleSavePerfil(novoPerfil) {
    setPerfil({ ...novoPerfil, synced: false });
    try {
      const { email, ...publico } = novoPerfil;
      await savePerfil(user.id, publico);
      setPerfil({ ...novoPerfil, synced: true });
    } catch (e) {
      setError(
        `Nao foi possivel salvar o perfil no banco (${e?.message || "erro desconhecido"}). ` +
        "Confira se a tabela 'perfil_criador' esta disponivel."
      );
      throw e;
    }
  }

  async function handleSavePerfilPrivado(dados) {
    try {
      await savePerfilPrivado(user.id, dados);
      setPerfilPrivado(dados);
    } catch (e) {
      setError("Nao foi possivel salvar o endereco privado (" + (e?.message || "erro desconhecido") + ").");
      throw e;
    }
  }

  async function handleUpdateEmail(novoEmail) {
    const { error: authError } = await supabase.auth.updateUser({ email: novoEmail });
    if (authError) throw new Error("Nao foi possivel solicitar a troca de e-mail: " + authError.message);
    return "A solicitacao de troca de e-mail foi enviada; confirme pelo link recebido para concluir a alteracao.";
  }

  async function handleModerarAnuncio(id, novoStatus) {
    setAnunciosAprovacao((prev) => prev.map((a) => (a.id === id ? { ...a, status: novoStatus } : a)));
    try {
      await updateAnuncioStatus(id, novoStatus);
    } catch (e) {
      setError(`Nao consegui atualizar o status desse anuncio (${e?.message || "erro desconhecido"}).`);
    }
  }

  async function handleModerarAvePerdida(id, novoStatus) {
    const anterior = anunciosPerdidasAdmin;
    setAnunciosPerdidasAdmin((prev) => prev.map((a) => a.id === id ? { ...a, status: novoStatus } : a));
    try {
      await atualizarStatusAnuncioAvePerdida(id, novoStatus);
    } catch (e) {
      setAnunciosPerdidasAdmin(anterior);
      setError(`Nao consegui moderar esse anuncio (${e?.message || "erro desconhecido"}).`);
    }
  }

  async function handleAtualizarAchado(id, novoStatus) {
    setAchados((prev) => prev.map((a) => (a.id === id ? { ...a, status: novoStatus } : a)));
    try {
      await atualizarStatusAchado(id, novoStatus);
    } catch (e) {
      setError(`Nao consegui atualizar esse achado (${e?.message || "erro desconhecido"}).`);
    }
  }

  useEffect(() => {
    if (tab !== "placa" || !placaId) return;
    const ave = aves.find((a) => a.id === placaId);
    if (!ave || !canvasRef.current) return;
    if (ave.foto) {
      const img = new Image();
      img.onload = () => drawPlaque(canvasRef.current, ave, img);
      img.src = ave.foto;
    } else {
      drawPlaque(canvasRef.current, ave, null);
    }
  }, [tab, placaId, aves]);

  function downloadPlaca() {
    if (!canvasRef.current) return;
    const ave = aves.find((a) => a.id === placaId);
    const link = document.createElement("a");
    link.download = `placa_${(ave?.nome || "ave").replace(/\s+/g, "_")}.png`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
  }

  // Backup completo: todas as tabelas do criador num unico arquivo ("versao: 2").
  // O formato antigo (so uma lista de aves) continua sendo aceito na importacao.
  function handleExport() {
    const backup = {
      app: "avespet",
      versao: 2,
      exportadoEm: new Date().toISOString(),
      dados: {
        aves: aves.map(semSynced),
        despesas: despesas.map(semSynced),
        mutacoes: mutacoes.map(semSynced),
        clientes: clientes.map(semSynced),
        fornecedores: fornecedores.map(semSynced),
        indicacoes: indicacoes.map(semSynced),
        posturas: posturas.map(semSynced),
        anuncios: anuncios.map(semSynced),
        perdidas: perdidas.map(semSynced),
        perfil: Object.values(semSynced(perfil)).some(Boolean) ? semSynced(perfil) : null,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `backup_avespet_${hojeLocalISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Restaura GRAVANDO no banco (antes so ia pra tela do aparelho). Mescla por id:
  // registros com o mesmo id sao sobrescritos pelos do arquivo, nada e apagado.
  // Pode importar o mesmo arquivo de novo sem duplicar.
  async function handleImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = JSON.parse(await file.text());
      const dados = Array.isArray(imported) ? { aves: imported } : imported?.dados;
      if (!dados || typeof dados !== "object") throw new Error("arquivo invalido");
      const lista = (nome) => (Array.isArray(dados[nome]) ? dados[nome].filter((r) => r && r.id) : []);
      const perfilImp = dados.perfil && typeof dados.perfil === "object" && !Array.isArray(dados.perfil) ? dados.perfil : null;

      const rotulos = {
        aves: "aves", despesas: "despesas", mutacoes: "mutacoes", clientes: "clientes", fornecedores: "fornecedores",
        indicacoes: "indicacoes", posturas: "posturas", anuncios: "anuncios", perdidas: "aves perdidas",
      };
      const resumo = Object.keys(rotulos).map((k) => [rotulos[k], lista(k).length]).filter(([, n]) => n > 0);
      if (!resumo.length && !perfilImp) throw new Error("backup vazio");
      const linhas = resumo.map(([nome, n]) => `- ${n} ${nome}`).concat(perfilImp ? ["- seu perfil de criador"] : []).join("\\n");
      if (!confirm(`Restaurar este backup?

${linhas}

Registros com o mesmo ID serao sobrescritos pelos do arquivo. Nada e apagado.`)) return;

      const tarefas = [];
      ["aves", "despesas", "mutacoes", "clientes", "fornecedores", "indicacoes", "posturas"].forEach((tabela) =>
        lista(tabela).forEach((r) => tarefas.push({ chave: `${tabela}:${r.id}`, run: () => saveRow(tabela, user.id, semSynced(r)) }))
      );
      lista("anuncios").forEach((r) => tarefas.push({ chave: `anuncios:${r.id}`, run: () => saveAnuncio(user.id, semSynced(r)) }));
      lista("perdidas").forEach((r) => tarefas.push({ chave: `perdidas:${r.id}`, run: () => savePerdida(user.id, semSynced(r)) }));
      if (perfilImp) tarefas.push({ chave: "perfil", run: () => savePerfil(user.id, semSynced(perfilImp)) });

      const gravados = new Set();
      let falhas = 0;
      for (let i = 0; i < tarefas.length; i += 5) {
        const lote = tarefas.slice(i, i + 5);
        const resultados = await Promise.allSettled(lote.map((tarefa) => tarefa.run()));
        resultados.forEach((r, j) => {
          if (r.status === "fulfilled") gravados.add(lote[j].chave);
          else falhas++;
        });
      }

      const mesclar = (tabela, prev) => {
        const porId = new Map(prev.map((r) => [r.id, r]));
        lista(tabela).forEach((r) => porId.set(r.id, { ...r, synced: gravados.has(`${tabela}:${r.id}`) }));
        return Array.from(porId.values());
      };
      const porNome = (a, b) => (a.nome || "").localeCompare(b.nome || "");
      setAves((p) => mesclar("aves", p).sort(porNome));
      setDespesas((p) => mesclar("despesas", p).sort((a, b) => (a.data || "").localeCompare(b.data || "")));
      setMutacoes((p) => mesclar("mutacoes", p).sort(porNome));
      setClientes((p) => mesclar("clientes", p).sort(porNome));
      setFornecedores((p) => mesclar("fornecedores", p).sort(porNome));
      setIndicacoes((p) => mesclar("indicacoes", p).sort((a, b) => (b.data || "").localeCompare(a.data || "")));
      setPosturas((p) => mesclar("posturas", p));
      setPerdidas((p) => mesclar("perdidas", p));
      if (perfilImp) setPerfil({ ...emptyPerfilCriador(), ...perfilImp, synced: gravados.has("perfil") });
      // anuncios: o banco decide o status (criador comum volta pra analise), entao recarrega de la
      if (lista("anuncios").length) await loadAnuncios();

      const gravadosOk = tarefas.length - falhas;
      setError(
        falhas === 0
          ? `Backup restaurado: ${gravadosOk} ${gravadosOk === 1 ? "registro gravado" : "registros gravados"} no banco.${lista("anuncios").length && !isAdminUser ? " Os anuncios voltam para analise." : ""}`
          : `Backup restaurado em parte: ${gravadosOk} de ${tarefas.length} gravados no banco, ${falhas} ${falhas === 1 ? "falhou" : "falharam"}. Importe o mesmo arquivo de novo para tentar outra vez (nada e duplicado).`
      );
    } catch {
      setError("Nao consegui ler esse arquivo de backup.");
    } finally {
      e.target.value = "";
    }
  }

  const bySearch = aves.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (a.nome || "").toLowerCase().includes(q) ||
      (a.anilha || "").toLowerCase().includes(q) ||
      (a.especie || "").toLowerCase().includes(q)
    );
  });

  const filtered = bySearch.filter((a) => {
    if (!statusFilter) return true;
    if (statusFilter === "casais") return ehCasalDoPlantel(a, aves);
    if (statusFilter === "solteiros") return ehSolteiroDoPlantel(a, aves);
    if (statusFilter === "plantel") return estaNoPlantel(a);
    if (statusFilter === "sem-sexagem") return STATUS_PLANTEL.includes(a.status) && !a.sexado;
    return a.status === statusFilter;
  });

  const casaisAgrupados = statusFilter === "casais" ? agruparCasaisDoPlantel(filtered) : [];

  const machoOptions = aves.filter((a) => a.sexo === "Macho");
  const femeaOptions = aves.filter((a) => a.sexo === "Femea");
  const parceiroOptions = aves.filter((a) => a.id !== form.id && (form.sexo === "Macho" ? a.sexo === "Femea" : form.sexo === "Femea" ? a.sexo === "Macho" : true));

  const arvoreAve = aves.find((a) => a.id === arvoreId);
  const filhos = arvoreAve ? aves.filter((a) => a.paiId === arvoreAve.id || a.maeId === arvoreAve.id) : [];
  const pai = arvoreAve?.paiId ? aves.find((a) => a.id === arvoreAve.paiId) : null;
  const mae = arvoreAve?.maeId ? aves.find((a) => a.id === arvoreAve.maeId) : null;
  const parceiro = arvoreAve?.parceiroId ? aves.find((a) => a.id === arvoreAve.parceiroId) : null;

  const navGroups = [
    { title: "CONTA", items: [
      { id: "perfil", label: "Meu perfil", icon: UserCircle },
      { id: "assinatura", label: "Minha assinatura", icon: DollarSign },
    ] },
    { title: "VISÃO GERAL", items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }] },
    { title: "MEU CRIATÓRIO", items: [
      { id: "lista", label: "Meu plantel", icon: Bird },
      { id: "reservas", label: "Reservas", icon: CalendarDays },
      { id: "form", label: "Cadastrar", icon: Plus },
      { id: "arvore", label: "Árvore genealógica", icon: GitBranch },
      { id: "reproducao", label: "Reprodução", icon: Egg },
      { id: "agenda", label: "Agenda", icon: CalendarDays },
      { id: "mutacoes", label: "Genética", icon: Dna },
      { id: "avespet-ia", label: "Avespet IA", icon: Sparkles },
      { id: "placa", label: "Placa", icon: Tag },
    ] },
    { title: "GESTÃO", items: [
      { id: "financeiro", label: "Financeiro", icon: DollarSign },
      { id: "clientes", label: "Clientes", icon: Users },
      { id: "fornecedores", label: "Fornecedores", icon: Truck },
      { id: "posvenda", label: "Pós-venda", icon: ClipboardCheck },
      { id: "indicacoes", label: "Indicações", icon: Handshake },
    ] },
    { title: "AVESPET", items: [
      { id: "anuncios", label: "Anúncios", icon: Megaphone },
      { id: "perdi-uma-ave", label: "Ave perdida", icon: Bird },
      { id: "suporte", label: "Suporte", icon: MessageCircle },
    ] },
    ...(isAdminUser ? [{ title: "ADMINISTRAÇÃO", items: [
      { id: "aprovacoes", label: "Aprovações", icon: ShieldCheck },
      { id: "achados", label: "Achados", icon: Bell },
      { id: "aves-perdidas-admin", label: "Aves perdidas", icon: Bird },
      { id: "campanhas-admin", label: "Campanhas", icon: Megaphone },
      { id: "conteudo", label: "Conteúdo", icon: BookOpen },
    ] }] : []),
  ];

  const planFeature=PLAN_FEATURE_BY_TAB[tab];
  const readOnlyPlan=planAccess?.controlled && planFeature && !planAccess.features?.[planFeature];
  const hasReadOnlyControls=["financeiro","reproducao","mutacoes","posvenda"].includes(tab);
  const renderNav = (compact = false, mobile = false) => navGroups.map((group) => (
    <div key={group.title} className={mobile ? "mb-2" : "mb-3"}>
      {!compact && <div className="ui-sans px-3 pt-3 pb-2 text-[10px] font-bold tracking-[0.14em]" style={{ color: "#526A5B" }}>{group.title}</div>}
      <div className={mobile ? "grid grid-cols-2 gap-2" : "flex flex-col gap-1"}>
        {group.items.map(({ id, label: lbl, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              if (id === "form") startNew();
              else if (id === "lista") goToLista(null);
              else if (id === "assinatura") navegar("/minha-assinatura");
              else setTab(id);
              if (mobile) setMobileMenuOpen(false);
            }}
            title={compact ? lbl : undefined}
            aria-label={lbl}
            aria-current={tab === id ? "page" : undefined}
            className={`ui-sans min-w-0 w-full flex items-center ${compact ? "justify-center px-2" : mobile ? "gap-2 px-2.5 border border-[#E2EBE4]" : "gap-3 px-3"} py-2.5 rounded-xl text-sm text-left transition-colors`}
            style={{
              background: tab === id ? "#E5F2E9" : "transparent",
              color: tab === id ? "#176B45" : "#52665B",
              fontWeight: tab === id ? 700 : 500,
              minHeight: mobile ? 52 : 42,
            }}
          >
            <Icon size={18} className="shrink-0" />
            {!compact && <span className={mobile ? "min-w-0 break-words leading-tight" : "truncate"}>{lbl}</span>}
            {!compact && !mobile && tab === id && <span className="ml-auto h-1.5 w-1.5 rounded-full" style={{ background: "#23935F" }} />}
          </button>
        ))}
      </div>
    </div>
  ));

  return (
    <div className="min-h-screen w-full flex" style={{ background: "#F3F7F4", fontFamily: "'Inter', sans-serif", color: "#20352A" }}>
      <style>{`
        .ui-sans { font-family: 'Inter', sans-serif; }
        .ui-mono { font-family: 'IBM Plex Mono', monospace; }
        ::selection { background: #CDE8D6; color: #174C34; }
        .avespet-workspace { min-width: 0; }
        @media (max-width: 767px) {
          .avespet-workspace { width: 100%; min-height: 100dvh; }
          .avespet-mobile-header {
            padding-top: calc(12px + env(safe-area-inset-top, 0px));
            padding-left: max(12px, env(safe-area-inset-left, 0px));
            padding-right: max(12px, env(safe-area-inset-right, 0px));
          }
          .avespet-mobile-drawer {
            height: 100dvh;
            max-height: 100dvh;
            padding-top: env(safe-area-inset-top, 0px);
            padding-left: env(safe-area-inset-left, 0px);
            padding-right: env(safe-area-inset-right, 0px);
            padding-bottom: env(safe-area-inset-bottom, 0px);
          }
          .avespet-mobile-content {
            padding-left: max(12px, env(safe-area-inset-left, 0px));
            padding-right: max(12px, env(safe-area-inset-right, 0px));
            padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
          }
          .avespet-mobile-content input:not([type=checkbox]):not([type=radio]),
          .avespet-mobile-content select, .avespet-mobile-content textarea { font-size: 16px; }
        }
      `}</style>

      <aside
        className={`hidden md:flex fixed inset-y-0 left-0 z-30 flex-col border-r transition-[width] duration-200 ${sidebarCollapsed ? "w-[76px]" : "w-[264px]"}`}
        style={{ background: "#FFFFFF", borderColor: "#E2EBE4", boxShadow: "4px 0 24px rgba(31, 73, 48, 0.035)" }}
      >
        <div className={`flex items-center ${sidebarCollapsed ? "justify-center" : "justify-between"} px-4 py-5 border-b`} style={{ borderColor: "#EDF2EE", minHeight: 76 }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: "#E5F2E9", color: "#1D754B" }}><Feather size={21} /></div>
            {!sidebarCollapsed && <div className="min-w-0">
              <div className="text-lg font-extrabold tracking-tight" style={{ color: "#1D3B2B" }}>Aves<span style={{ color: "#26945F" }}>pet</span></div>
              <div className="text-[10px] font-semibold tracking-[0.12em]" style={{ color: "#526A5B" }}>ÁREA DO CRIADOR</div>
            </div>}
            {!sidebarCollapsed && perfil.logoUrl && <img src={perfil.logoUrl} alt="Logo do criatório" className="h-10 w-10 shrink-0 rounded-xl border border-[#E2EBE4] bg-white object-contain p-0.5" />}
          </div>
          {!sidebarCollapsed && <button onClick={() => setSidebarCollapsed(true)} aria-label="Recolher menu" title="Recolher menu" className="rounded-lg p-2 hover:bg-[#F1F6F2]" style={{ color: "#3F5D49" }}><ChevronLeft size={18} /></button>}
          {sidebarCollapsed && <button onClick={() => setSidebarCollapsed(false)} aria-label="Expandir menu" title="Expandir menu" className="absolute -right-3 top-7 rounded-full border bg-white p-1.5 shadow-sm" style={{ borderColor: "#E2EBE4", color: "#267A50" }}><ChevronRight size={16} /></button>}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3">{renderNav(sidebarCollapsed)}</nav>
        <div className={`border-t p-3 ${sidebarCollapsed ? "text-center" : ""}`} style={{ borderColor: "#EDF2EE" }}>
          {!sidebarCollapsed && <div className="mb-2 truncate px-2 text-[11px]" style={{ color: "#526A5B" }}>{aves.length} {aves.length === 1 ? "ave cadastrada" : "aves cadastradas"}</div>}
          <div className={`flex items-center ${sidebarCollapsed ? "justify-center" : "gap-2"}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: "#E5F2E9", color: "#267A50" }}>{(perfil.nome || user.email || "C").slice(0,1).toUpperCase()}</div>
            {!sidebarCollapsed && <div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold" style={{ color: "#294536" }}>{perfil.nome || "Minha conta"}</div><div className="truncate text-[10px]" style={{ color: "#526A5B" }}>{user.email}</div></div>}
            <button onClick={onLogout} title="Sair" aria-label="Sair" className="rounded-lg p-2 hover:bg-[#FCEFED]" style={{ color: "#9B625B" }}><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      <div className={`avespet-workspace min-h-screen flex-1 flex flex-col transition-[margin] duration-200 ${sidebarCollapsed ? "md:ml-[76px]" : "md:ml-[264px]"}`}>
        <header className="avespet-mobile-header sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-white/95 px-4 py-3 backdrop-blur md:gap-3 md:px-7" style={{ borderColor: "#D7E4DA", minHeight: 68, boxShadow: "0 2px 10px rgba(28, 67, 43, 0.04)" }}>
          <div className="flex items-center gap-3 min-w-0">
            <button ref={mobileMenuButtonRef} type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Abrir menu" aria-expanded={mobileMenuOpen} aria-controls="avespet-mobile-menu" className="md:hidden inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl px-3 font-semibold text-xs" style={{ background: "#EAF4ED", color: "#267A50" }}><Menu size={22} /><span>Menu</span></button>
            <div className="hidden sm:flex md:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "#E5F2E9", color: "#1D754B" }}><Feather size={19} /></div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold md:text-base" style={{ color: "#234332" }}>{navGroups.flatMap((g) => g.items).find((item) => item.id === tab)?.label || "Painel do criador"}</div>
              <div className="hidden text-[11px] sm:block" style={{ color: "#526A5B" }}>Gestão do seu criatório</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden sm:block text-right"><div className="text-xs font-semibold" style={{ color: "#345442" }}>{perfil.nome || "Criador"}</div><div className="text-[10px]" style={{ color: "#526A5B" }}>Área do criador</div></div>
            {perfil.logoUrl && <img src={perfil.logoUrl} alt="Logo do criatório" className="h-9 w-9 rounded-lg border border-[#D7E4DA] bg-white object-contain p-0.5" />}
            <div className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold" style={{ background: "#E5F2E9", color: "#267A50" }}>{(perfil.nome || user.email || "C").slice(0,1).toUpperCase()}</div>
          </div>
        </header>

        {mobileMenuOpen && <div className="fixed inset-0 z-50 md:hidden">
          <button aria-label="Fechar menu" onClick={() => setMobileMenuOpen(false)} className="absolute inset-0 bg-black/40" />
          <div id="avespet-mobile-menu" role="dialog" aria-modal="true" aria-label="Menu do criador" className="avespet-mobile-drawer absolute inset-y-0 left-0 flex w-full max-w-[480px] flex-col overflow-hidden bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b px-4 py-3" style={{ borderColor: "#E5EDE7" }}>
              <div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "#E5F2E9", color: "#1D754B" }}><Feather size={19} /></div><div className="font-extrabold" style={{ color: "#1D3B2B" }}>Aves<span style={{ color: "#26945F" }}>pet</span></div>{perfil.logoUrl && <img src={perfil.logoUrl} alt="Logo do criatório" className="h-9 w-9 rounded-lg border border-[#E2EBE4] bg-white object-contain p-0.5" />}</div>
              <button type="button" autoFocus onClick={() => setMobileMenuOpen(false)} aria-label="Fechar menu" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF4ED]" style={{ color: "#3F5D49" }}><X size={24} /></button>
            </div>
            <nav aria-label="Todos os menus do criador" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2" style={{ WebkitOverflowScrolling: "touch" }}>{renderNav(false, true)}</nav>
            <div className="shrink-0 border-t px-4 py-3" style={{ borderColor: "#EDF2EE" }}>
              <div className="mb-3 truncate text-xs" style={{ color: "#526A5B" }}>{user.email}</div>
              <button onClick={onLogout} className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold" style={{ background: "#FCEFED", color: "#9B5148" }}><LogOut size={17} /> Sair da conta</button>
            </div>
          </div>
        </div>}

        <main className="avespet-mobile-content flex-1 p-4 md:p-7 lg:p-8 overflow-y-auto w-full min-w-0" style={{ minHeight: "60vh" }}>
        {tab === "dashboard" && <Link para="/minhas-campanhas" className="mb-4 inline-flex min-h-11 items-center rounded-xl border border-[#D7E4DA] bg-white px-4 text-sm font-semibold text-[#174B3B]">Minhas campanhas</Link>}
        {tab === "dashboard" && <section aria-label="Atalhos do painel" className="mb-4 rounded-2xl border border-[#D7E4DA] bg-white p-3 md:hidden">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold" style={{color:"#234332"}}>Acesso rápido</h2>
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="min-h-[44px] px-2 text-xs font-semibold text-[#176B45]">Todos os menus</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {navGroups.flatMap(group => group.items).filter(item => ["lista","form","reproducao","mutacoes"].includes(item.id)).map(({id,label,icon:Icon}) => (
              <button type="button" key={id} onClick={() => id === "form" ? startNew() : id === "lista" ? goToLista(null) : setTab(id)} className="flex min-h-[48px] min-w-0 items-center gap-2 rounded-xl bg-[#EAF4ED] px-2.5 text-left text-xs font-semibold text-[#234332]"><Icon size={19} className="shrink-0"/><span className="min-w-0 break-words">{label}</span></button>
            ))}
          </div>
        </section>}
        {avisoCadastroPendente && <div role="status" className="mb-4 flex flex-wrap items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
          <span>{avisoCadastroPendente}</span>
          <button type="button" className="text-xs font-bold underline" onClick={() => setAvisoCadastroPendente("")}>Fechar</button>
        </div>}
        <NotificationsCenter userId={user.id} isAdmin={isAdminUser} isMaster={isMasterUser} onNavigate={setTab} aves={aves} careRefreshToken={careRefreshToken} onRegistrarCuidado={info=>{setCarePrefill({...info,token:Date.now()});setTab("agenda");}} />
        {error && (
          <div className="ui-sans mb-4 px-4 py-2.5 rounded-lg flex items-center justify-between" style={{ background: "#4a2018", color: "#f2c9c0", border: "1px solid #7a3226" }}>
            <span className="text-sm">{error}</span>
            <button onClick={() => setError("")}><X size={16} /></button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 ui-sans" style={{ color: "#F1E6D2" }}>
            <Loader2 className="animate-spin" size={18} /> Carregando cadastro...
          </div>
        ) : (
          <>
            <PanelErrorBoundary key={tab} area={navGroups.flatMap((group) => group.items).find((item) => item.id === tab)?.label || "Painel do criador"} onGoHome={() => setTab("dashboard")}>
            {readOnlyPlan&&<p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Este módulo está em modo de consulta. <Link para="/minha-assinatura" className="font-semibold underline">Ver meu plano</Link>
            </p>}
            <fieldset disabled={Boolean(readOnlyPlan)&&!hasReadOnlyControls} className="m-0 min-w-0 border-0 p-0">
            <React.Suspense fallback={<div className="flex items-center gap-2 ui-sans py-6" style={{ color: "#F1E6D2" }}><Loader2 className="animate-spin" size={18} /> Carregando funcionalidade...</div>}>
            {tab === "dashboard" && <DashboardTab aves={aves} despesas={despesas} clientes={clientes} indicacoes={indicacoes} posturas={posturas} setTab={setTab} goToLista={goToLista} STATUS_PLANTEL={STATUS_PLANTEL} SectionTitle={SectionTitle} StatCard={StatCard} money={money} Card={Card} />}

            {tab === "agenda" && <AgendaCriador userId={user.id} posturas={posturas} aves={aves} onNavigate={setTab} carePrefill={carePrefill} onCareSaved={()=>{setCareRefreshToken(v=>v+1);setCarePrefill(null)}} />}
            {tab === "avespet-ia" && <AvespetIA aves={aves} userId={user.id} onOpenGenetica={() => setTab("mutacoes")} />}
            {tab === "reproducao" && (
              <ReproducaoTab readOnly={readOnlyPlan} aves={aves} posturas={posturas} onSave={handleSavePostura} onDelete={handleDeletePostura} onNascimento={handleRegistrarNascimento} Card={Card} Field={Field} inputStyle={inputStyle} SectionTitle={SectionTitle} />
            )}

            {tab === "reservas" && <ReservasTab userId={user.id} perfil={perfil} clientes={clientes} aves={aves} posturas={posturas} onCreateCliente={handleCreateClienteReserva} emptyCliente={emptyCliente} onReservaConcluida={loadAves} onFinanceiroAtualizado={loadReservasFinanceiro} Card={Card} SectionTitle={SectionTitle} />}

            {tab === "lista" && (
              <ListaTab
                aves={filtered} todasAves={aves} posturas={posturas} clientes={clientes} search={search} setSearch={setSearch}
                onEdit={startEdit} onDelete={handleDelete} onNew={startNew}
                onSync={handleSync} onExport={handleExport} onImport={handleImport}
                statusFilter={statusFilter} setStatusFilter={setStatusFilter}
                casaisAgrupados={casaisAgrupados}
                Card={Card} SectionTitle={SectionTitle} AveCard={AveCard} FILTER_LABELS={FILTER_LABELS}
              />
            )}

            {tab === "form" && (
              <FormTab
                form={form} setForm={setForm} onSave={handleSave} onPhoto={handlePhoto} saving={saving}
                machoOptions={machoOptions} femeaOptions={femeaOptions} parceiroOptions={parceiroOptions}
                mutacoes={mutacoes} clientes={clientes} fornecedores={fornecedores} onCancel={() => setTab("lista")}
                Card={Card} Field={Field} SectionTitle={SectionTitle} inputStyle={inputStyle}
                ESPECIES={ESPECIES} SEXOS={SEXOS} STATUS_AVE={STATUS_AVE} ORIGEM_TIPOS={ORIGEM_TIPOS}
                SeletorComprador={SeletorComprador} SeletorFornecedor={SeletorFornecedor} PesoHistorico={PesoHistorico}
              />
            )}

            {tab === "arvore" && (
              <ArvoreTab aves={aves} arvoreId={arvoreId} setArvoreId={setArvoreId} arvoreAve={arvoreAve} pai={pai} mae={mae} parceiro={parceiro} filhos={filhos} SectionTitle={SectionTitle} Field={Field} inputStyle={inputStyle} Card={Card} />
            )}

            {tab === "placa" && (
              <PlacaTab aves={aves} placaId={placaId} setPlacaId={setPlacaId} canvasRef={canvasRef} onDownload={downloadPlaca} SectionTitle={SectionTitle} Field={Field} inputStyle={inputStyle} Card={Card} />
            )}

            {tab === "financeiro" && (
              <FinanceiroTab readOnly={readOnlyPlan} aves={aves} despesas={despesas} reservasFinanceiro={reservasFinanceiro} pagamentosReservasFinanceiro={pagamentosReservasFinanceiro} clientes={clientes} onSaveDespesa={handleSaveDespesa} onDeleteDespesa={handleDeleteDespesa} emptyDespesa={emptyDespesa} primeiroDiaMesISO={primeiroDiaMesISO} hojeISO={hojeISO} ultimoDiaMesISO={ultimoDiaMesISO} primeiroDiaAnoISO={primeiroDiaAnoISO} computeFinanceiro={computeFinanceiro} computeFinanceiroPeriodo={computeFinanceiroPeriodo} money={money} DESPESA_TIPOS={DESPESA_TIPOS} inputStyle={inputStyle} SectionTitle={SectionTitle} Card={Card} Field={Field} />
            )}

            {tab === "mutacoes" && (
  <>
              <CalculadoraGenetica aves={aves} mutacoes={mutacoes} />
              {isAdminUser && <div className="my-8 h-px" style={{ background: "#e3d3b4" }} />}

              <MutacoesTab
                readOnly={readOnlyPlan}
                mutacoes={mutacoes}
                onSave={handleSaveMutacao}
                onDelete={handleDeleteMutacao}
                emptyMutacao={emptyMutacao}
                TIPOS_HERANCA={TIPOS_HERANCA}
                SectionTitle={SectionTitle}
                Field={Field}
                inputStyle={inputStyle}
                Card={Card}
              />
  </>
            )}

            {tab === "clientes" && (
              <ClientesTab clientes={clientes} aves={aves} onSave={handleSaveCliente} onDelete={handleDeleteCliente} onImportar={handleImportarClientes} Card={Card} Field={Field} SectionTitle={SectionTitle} SummaryCard={StatCard} money={money} whatsappUrl={whatsappUrl} emptyCliente={emptyCliente} inputStyle={inputStyle} />
            )}

            {tab === "fornecedores" && (
              <FornecedoresTab fornecedores={fornecedores} aves={aves} onSave={handleSaveFornecedor} onDelete={handleDeleteFornecedor} onImportar={handleImportarFornecedores} Card={Card} Field={Field} SectionTitle={SectionTitle} SummaryCard={StatCard} money={money} whatsappUrl={whatsappUrl} emptyFornecedor={emptyFornecedor} inputStyle={inputStyle} />
            )}

            {tab === "posvenda" && (
              <PosVendaTab readOnly={readOnlyPlan} aves={aves} clientes={clientes} onUpdate={handleUpdatePosVenda} Card={Card} Field={Field} SectionTitle={SectionTitle} inputStyle={inputStyle} STATUS_POSVENDA={STATUS_POSVENDA} SATISFACAO_OPCOES={SATISFACAO_OPCOES} />
            )}

            {tab === "indicacoes" && (
              <IndicacoesTab indicacoes={indicacoes} clientes={clientes} onSave={handleSaveIndicacao} onDelete={handleDeleteIndicacao} Card={Card} Field={Field} SectionTitle={SectionTitle} SummaryCard={StatCard} inputStyle={inputStyle} STATUS_INDICACAO={STATUS_INDICACAO} emptyIndicacao={emptyIndicacao} hojeISO={hojeISO} />
            )}

            {tab === "perdi-uma-ave" && <PerdiUmaAve key={user.id} userId={user.id} />}
            {tab === "suporte" && <SupportChatCreator user={user} mode="creator" />}

            {tab === "anuncios" && (
              <AnunciosTab
                aves={aves} anuncios={anuncios} perfil={perfil}
                onSave={handleSaveAnuncio} onToggleAtivo={handleToggleAnuncioAtivo} onDelete={handleDeleteAnuncio}
                setTab={setTab}
                Card={Card} Field={Field} SectionTitle={SectionTitle}
                inputStyle={inputStyle} emptyAnuncio={emptyAnuncio} money={money}
              />
            )}

            {tab === "perfil" && (
              <PerfilTab perfil={perfil} privado={perfilPrivado} email={user.email} onSave={handleSavePerfil} onSavePrivado={handleSavePerfilPrivado} onUpdateEmail={handleUpdateEmail} Card={Card} Field={Field} SectionTitle={SectionTitle} inputStyle={inputStyle} />
            )}


            {tab === "aprovacoes" && isAdminUser && (
              <AprovacoesTab anuncios={anunciosAprovacao} perfis={perfisPublicos} onModerar={handleModerarAnuncio} Card={Card} SectionTitle={SectionTitle} money={money} STATUS_ANUNCIO_TONS={STATUS_ANUNCIO_TONS} STATUS_ANUNCIO_LABEL={STATUS_ANUNCIO_LABEL} />
            )}

            {tab === "achados" && isAdminUser && (
              <AchadosTab achados={achados} perfis={perfisPublicos} anuncios={anunciosPerdidasAdmin} onAtualizar={handleAtualizarAchado} />
            )}

            {tab === "aves-perdidas-admin" && isAdminUser && (
              <ModeracaoAvesPerdidasTab anuncios={anunciosPerdidasAdmin} onModerar={handleModerarAvePerdida} />
            )}

            {tab === "campanhas-admin" && isAdminUser && <AdminCampanhas />}

            {tab === "conteudo" && isAdminUser && <ConteudoAdmin />}
            </React.Suspense>
            </fieldset>
            </PanelErrorBoundary>
          </>
        )}
      </main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// UI compartilhada
// ---------------------------------------------------------------------------

// Dashboard
// ---------------------------------------------------------------------------

const FILTER_LABELS = {
  "A venda": "Aves a venda",
  Vendida: "Aves vendidas",
  Falecida: "Aves falecidas",
  casais: "Casais",
  solteiros: "Solteiros (sem parceiro)",
  plantel: "Plantel (sob sua responsabilidade)",
  "sem-sexagem": "Aves do plantel sem sexagem",
};

// ---------------------------------------------------------------------------
// Placa
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Financeiro
// ---------------------------------------------------------------------------

// Banco de Genetica
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Motor genetico multi-loci - usado pela CalculadoraGenetica
// Suporta: Autossomica recessiva/dominante, Codominante, Ligada ao sexo
// (recessiva/dominante). Assume loci independentes entre si (aproximacao
// padrao usada em calculadoras de criadores - nao modela ligacao fisica
// entre genes no mesmo cromossomo).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Clientes (Fase 1)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Fornecedores (espelha Clientes, so que do lado da compra)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Indicacoes (Fase 6)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Perfil do Criador (Fase 8C)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Aprovacoes (Fase 8D) - so visivel/carregado pra quem esta na tabela admins
// ---------------------------------------------------------------------------

// Reproducao: posturas, ovos e nascimentos
// ---------------------------------------------------------------------------

export default function App() {
  const [session, setSession] = useState(undefined);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [passwordGate, setPasswordGate] = useState("checking");
  const [passwordCheckRetry, setPasswordCheckRetry] = useState(0);
  const [masterAccess, setMasterAccess] = useState(null);
  const [masterAccessError, setMasterAccessError] = useState(false);
  const [masterRetry, setMasterRetry] = useState(0);
  const caminho = usePath();

  useEffect(() => {
    let ativo = true;
    supabase.auth.getSession().then(({ data }) => {
      if (ativo) setSession((atual) => atual === undefined ? data.session : atual);
    }).catch(() => {
      if (ativo) setSession((atual) => atual === undefined ? null : atual);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      // SIGNED_IN pode ser emitido ao retornar para a aba; TOKEN_REFRESHED
      // renova os tokens internamente no Supabase. Nenhum desses eventos deve
      // reinicializar os cadastros quando o usuário continua sendo o mesmo.
      setSession((atual) => {
        if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") &&
            atual?.user?.id && atual.user.id === newSession?.user?.id) {
          return atual;
        }
        return newSession;
      });
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
    });
    return () => {
      ativo = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Registra atividade real ao abrir o Avespet logado, sem qualquer e-mail.
  useEffect(() => {
    if (!session?.user?.id) return;
    supabase.rpc("mark_app_visit").then(({error}) => {
      if (error) console.warn("Não foi possível registrar atividade de sessão");
    }).catch(() => {});
  }, [session?.user?.id]);

  // Confere no banco a exigência de troca de senha; não depende do app_metadata possivelmente antigo da sessão.
  useEffect(() => {
    if (session === undefined) {
      setPasswordGate("checking");
      return;
    }
    if (!session?.user?.id) {
      setPasswordGate("clear");
      return;
    }

    let active = true;
    setPasswordGate("checking");
    supabase.functions.invoke("master-manage-creator", {
      body: { action: "check_password_change_required" },
    }).then(({ data, error }) => {
      if (!active) return;
      if (error || data?.error || typeof data?.required !== "boolean") {
        setPasswordGate("error");
        return;
      }
      setPasswordGate(data.required ? "required" : "clear");
    }).catch(() => {
      if (active) setPasswordGate("error");
    });

    return () => { active = false; };
  }, [session?.user?.id, passwordCheckRetry]);

  // A verificacao de acesso Master acontece somente na rota administrativa /adm.
  const isMasterRoute = caminho === "/adm" || caminho.startsWith("/adm/");

  useEffect(() => {
    if (session === undefined) return;
    if (!isMasterRoute || !session?.user?.id) {
      setMasterAccess(false);
      setMasterAccessError(false);
      return;
    }

    let active = true;
    setMasterAccess(null);
    setMasterAccessError(false);
    checkIsMaster(session.user.id)
      .then((allowed) => {
        if (active) setMasterAccess(allowed);
      })
      .catch(() => {
        // Falha na consulta nunca deve liberar o painel administrativo.
        if (active) {
          setMasterAccess(null);
          setMasterAccessError(true);
        }
      });

    return () => { active = false; };
  }, [session?.user?.id, masterRetry, isMasterRoute]);

  if (session === undefined) {
    return (
      <div role="status" aria-label="Carregando Avespet" className="min-h-screen w-full flex flex-col items-center justify-center gap-3" style={{ background: "#174B3B" }}>
        <img src="/avespet-assinatura.png" alt="Avespet" className="w-24 h-24 object-contain" />
        <span className="text-sm font-medium tracking-wide" style={{ color: "#FFFFFF" }}>Preparando seu ambiente...</span>
      </div>
    );
  }

  if (passwordRecovery) {
    return <AuthPage logado={!!session} redefinirSenha onSenhaAtualizada={() => setPasswordRecovery(false)} />;
  }

  if (session?.user?.id && passwordGate === "checking") {
    return (
      <div role="status" aria-label="Carregando Avespet" className="min-h-screen w-full flex flex-col items-center justify-center gap-3" style={{ background: "#174B3B" }}>
        <img src="/avespet-assinatura.png" alt="Avespet" className="w-24 h-24 object-contain" />
        <span className="text-sm font-medium tracking-wide" style={{ color: "#FFFFFF" }}>Preparando seu ambiente...</span>
      </div>
    );
  }

  if (session?.user?.id && passwordGate === "error") {
    return (
      <div className="min-h-screen flex items-center justify-center px-5" style={{ background: "#174B3B" }}>
        <div className="w-full max-w-md rounded-2xl p-6 text-center" style={{ background: "#FAF3E6", color: "#2B241C" }}>
          <ShieldCheck size={30} className="mx-auto mb-3" color="#A6402B" />
          <h1 className="text-xl font-bold">Não foi possível validar sua senha</h1>
          <p className="mt-2 text-sm">Por segurança, o acesso ficará bloqueado até a verificação ser concluída.</p>
          <button type="button" onClick={() => setPasswordCheckRetry((value) => value + 1)} className="w-full mt-5 rounded-lg px-4 py-3 font-semibold" style={{ background: "#2B1D14", color: "#FAF3E6" }}>Tentar novamente</button>
        </div>
      </div>
    );
  }

  if (session?.user?.id && passwordGate === "required") {
    return <RequiredPasswordChange onComplete={(nextSession) => { setSession(nextSession); setPasswordCheckRetry((value) => value + 1); }} />;
  }

if (caminho === "/adm/convite") {
  if (session && masterAccess === null && !masterAccessError) return <div role="status" className="p-6">Validando convite...</div>;
  return <React.Suspense fallback={<div role="status" className="p-6">Carregando convite...</div>}><MasterInvitation session={session} authorized={masterAccess === true && !masterAccessError} /></React.Suspense>;
}

if ((caminho === "/minhas-campanhas" || caminho === "/checkout") && session?.user) {
  return <React.Suspense fallback={<div role="status" className="p-6">Carregando campanhas…</div>}>
    <MinhasCampanhas key={`${session.user.id}:${caminho}`} user={session.user} checkout={caminho === "/checkout"} />
  </React.Suspense>;
}
if (caminho === "/minha-assinatura" && session?.user) {
  return <React.Suspense fallback={<p role="status" className="p-6">Carregando assinatura…</p>}>
    <MinhaAssinatura key={session.user.id} user={session.user} />
  </React.Suspense>;
}

// Visitante ve a area publica; quem esta logado tambem, mas so quando abre um guia/video (links compartilhados).
const emConteudo = /^\/(guias|videos)(\/|$)/.test(caminho) || caminho === "/campanha-ave-perdida";
if (!session || emConteudo) {
  return (
    <>
      <AuthPage logado={!!session} userId={session?.user?.id} />
      <SuporteWhatsApp />
    </>
  );
}

if (masterAccessError) {
  return (
    <div className="min-h-screen flex items-center justify-center px-5" style={{ background: "#174B3B" }}>
      <div className="w-full max-w-md rounded-2xl p-6 text-center" style={{ background: "#FAF3E6", color: "#2B241C" }}>
        <ShieldCheck size={30} className="mx-auto mb-3" color="#A6402B" />
        <h1 className="text-xl font-bold">Não foi possível validar suas permissões</h1>
        <p className="mt-2 text-sm">Por segurança, o acesso ao painel ficará bloqueado até que a verificação seja concluída.</p>
        <button
          type="button"
          onClick={() => setMasterRetry((value) => value + 1)}
          className="w-full mt-5 rounded-lg px-4 py-3 font-semibold"
          style={{ background: "#2B1D14", color: "#FAF3E6" }}
        >
          Tentar novamente
        </button>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="w-full mt-2 rounded-lg px-4 py-3 text-sm"
        >
          Sair da conta
        </button>
      </div>
    </div>
  );
}

if (masterAccess === null) {
  return (
    <div role="status" aria-label="Carregando Avespet" className="min-h-screen w-full flex flex-col items-center justify-center gap-3" style={{ background: "#174B3B" }}>
        <img src="/avespet-assinatura.png" alt="Avespet" className="w-24 h-24 object-contain" />
        <span className="text-sm font-medium tracking-wide" style={{ color: "#FFFFFF" }}>Preparando seu ambiente...</span>
      </div>
  );
}

if (!isMasterRoute) {
  return (
    <>
      <AppInner
        key={session.user.id}
        user={session.user}
        onLogout={() => supabase.auth.signOut()}
      />
      <SuporteWhatsApp showSupportChat />
    </>
  );
}

if (masterAccess) {
  return (
    <React.Suspense fallback={<div role="status" aria-label="Carregando Avespet" className="min-h-screen w-full flex flex-col items-center justify-center gap-3" style={{ background: "#174B3B" }}><img src="/avespet-assinatura.png" alt="Avespet" className="w-24 h-24 object-contain" /><span className="text-sm font-medium tracking-wide" style={{ color: "#FFFFFF" }}>Preparando seu ambiente...</span></div>}>
      <MasterApp user={session.user} onLogout={() => supabase.auth.signOut()} />
    </React.Suspense>
  );
}

return (
  <div className="min-h-screen flex items-center justify-center px-5" style={{ background: "#182b45" }}>
    <div className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-xl">
      <ShieldCheck size={34} className="mx-auto mb-3" color="#a27b2e" />
      <h1 className="text-xl font-bold text-slate-900">Acesso administrativo restrito</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Esta conta não possui autorização para acessar o painel Master do Avespet.</p>
      <a href="/" className="mt-5 block w-full rounded-lg px-4 py-3 text-sm font-semibold text-white" style={{ background: "#182b45" }}>Voltar ao Avespet</a>
      <button
        type="button"
        onClick={() => supabase.auth.signOut()}
        className="mt-2 w-full rounded-lg px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
      >
        Sair da conta
      </button>
    </div>
  </div>
);
}
