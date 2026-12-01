import React from "react";
import { Link } from "../roteador";
import { useSEO } from "../seo";
import ReencontrosHome from "./ReencontrosHome";

const FOTOS = {
  ringneck: "https://images.pexels.com/photos/1463295/pexels-photo-1463295.jpeg?auto=compress&cs=tinysrgb&w=1400",
  calopsita: "https://images.pexels.com/photos/32276363/pexels-photo-32276363.jpeg?auto=compress&cs=tinysrgb&w=1400",
  arara: "https://images.pexels.com/photos/19649411/pexels-photo-19649411.jpeg?auto=compress&cs=tinysrgb&w=1400",
};

const GALERIA_PSITACIDEOS = [
  { nome: "Ring Neck", detalhe: "Cores e personalidade", foto: FOTOS.ringneck, alt: "Ring Neck verde em um galho" },
  { nome: "Calopsita", detalhe: "Companhia e encanto", foto: FOTOS.calopsita, alt: "Calopsita em destaque" },
  { nome: "Agapórnis", detalhe: "Pequenos e vibrantes", foto: "https://images.unsplash.com/photo-1518001589401-1743b61d1def?auto=format&fit=crop&w=1400&q=90", alt: "Agapórnis coloridos em um galho" },
  { nome: "Periquito-australiano", detalhe: "Uma variedade de cores", foto: "https://images.pexels.com/photos/12565371/pexels-photo-12565371.jpeg?auto=compress&cs=tinysrgb&w=1400", alt: "Periquito australiano verde e amarelo" },
  { nome: "Arara", detalhe: "Beleza em grande escala", foto: FOTOS.arara, alt: "Arara azul e amarela" },
  { nome: "Jandaia", detalhe: "Energia e cores intensas", foto: "https://images.pexels.com/photos/32923339/pexels-photo-32923339.jpeg?auto=compress&cs=tinysrgb&w=1400", alt: "Jandaia do sol colorida" },
];

const verde = "#174B3B";
const verdeEscuro = "#123A2E";
const verdeClaro = "#E8F1E9";
const tinta = "#1D2B25";
const texto = "#63736A";
const borda = "#E1E9E2";

function Tag({ children, escura = false }) {
  return <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold" style={{ background: escura ? "rgba(255,255,255,.12)" : verdeClaro, color: escura ? "#DCEBDD" : verde }}>{children}</span>;
}

function TituloSecao({ etiqueta, titulo, descricao, claro = false, centralizado = false }) {
  return (
    <div className={"mb-8 max-w-2xl " + (centralizado ? "mx-auto text-center" : "")}>
      {etiqueta && <div className="mb-3"><Tag escura={claro}>{etiqueta}</Tag></div>}
      <h2 className="text-3xl font-bold tracking-tight md:text-4xl" style={{ color: claro ? "#F4F7F2" : tinta, fontFamily: "'Fraunces', Georgia, serif", lineHeight: 1.12 }}>{titulo}</h2>
      {descricao && <p className="mt-3 text-base leading-7" style={{ color: claro ? "#C4D5CA" : texto }}>{descricao}</p>}
    </div>
  );
}

function Acao({ children, onClick, href, secundaria = false, clara = false, larga = false }) {
  const style = clara
    ? { background: "#FFFFFF", color: verde, border: "1px solid #FFFFFF" }
    : secundaria
      ? { background: "transparent", color: verde, border: "1px solid #C9D9CC" }
      : { background: verde, color: "#FFFFFF", border: "1px solid " + verde };
  const classes = "inline-flex items-center justify-center rounded-xl px-5 py-3.5 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 " + (larga ? "w-full sm:w-auto" : "");
  if (href) return <Link para={href} className={classes} style={style}>{children}</Link>;
  return <button type="button" onClick={onClick} className={classes} style={style}>{children}</button>;
}

function CartaoServico({ foto, alt, etiqueta, titulo, descricao, href, acao, numero }) {
  return (
    <article className="group overflow-hidden rounded-2xl bg-white transition duration-300 hover:-translate-y-1" style={{ border: "1px solid " + borda, boxShadow: "0 12px 34px rgba(22,58,42,.045)" }}>
      <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
        <img src={foto} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        <span className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold shadow-sm" style={{ color: verde }}>{numero}</span>
      </div>
      <div className="p-5 md:p-6">
        <div className="mb-3"><Tag>{etiqueta}</Tag></div>
        <h3 className="text-xl font-bold" style={{ color: tinta }}>{titulo}</h3>
        <p className="mt-2 min-h-[72px] text-sm leading-6" style={{ color: texto }}>{descricao}</p>
        <Link para={href} className="mt-4 inline-flex items-center gap-2 text-sm font-bold focus-visible:outline focus-visible:outline-2" style={{ color: verde }}>{acao}<span aria-hidden="true">→</span></Link>
      </div>
    </article>
  );
}

function Beneficio({ titulo, descricao, icone }) {
  return (
    <div className="flex gap-3 rounded-xl bg-white p-4" style={{ border: "1px solid " + borda }}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold" style={{ background: verdeClaro, color: verde }} aria-hidden="true">{icone}</span>
      <div><h3 className="text-sm font-bold" style={{ color: tinta }}>{titulo}</h3><p className="mt-1 text-sm leading-5" style={{ color: texto }}>{descricao}</p></div>
    </div>
  );
}


function PreviaSistema() {
  const metricas = [
    { label: "Total de aves", value: "128", detalhe: "Registros do criatório" },
    { label: "No plantel", value: "86", detalhe: "Aves ativas" },
    { label: "Casais", value: "24", detalhe: "Pares organizados" },
    { label: "À venda", value: "12", detalhe: "Disponíveis" },
  ];
  const modulos = ["Visão geral", "Meu plantel", "Reprodução", "Genética", "Financeiro"];
  const aves = [
    { nome: "Mel", especie: "Ring Neck · Verde", status: "No plantel", cor: "#DDEDE0" },
    { nome: "Safira", especie: "Ring Neck · Azul", status: "À venda", cor: "#DCEAF4" },
    { nome: "Luna", especie: "Calopsita · Arlequim", status: "No plantel", cor: "#F5EBD8" },
  ];
  return (
    <section className="px-5 py-14 md:px-8 md:py-20" style={{ background: "#FFFFFF" }}>
      <div className="mx-auto grid max-w-7xl items-center gap-9 lg:grid-cols-[.72fr_1.28fr]">
        <div>
          <div className="mb-3"><Tag>Conheça o sistema por dentro</Tag></div>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl" style={{ color: tinta, fontFamily: "'Fraunces', Georgia, serif", lineHeight: 1.12 }}>
            Muito mais que uma vitrine. <span style={{ color: verde }}>Um sistema para cuidar de toda a criação.</span>
          </h2>
          <p className="mt-4 text-base leading-7" style={{ color: texto }}>
            No painel do Avespet, o criador acompanha o plantel, organiza casais, registra posturas, consulta informações genéticas e controla a movimentação financeira em um só lugar.
          </p>
          <div className="mt-6 space-y-3">
            {[
              ["Plantel organizado", "Cadastros, identificação, status e histórico de cada ave."],
              ["Reprodução acompanhada", "Casais, posturas, ovos, previsões e nascimentos."],
              ["Gestão em um só painel", "Indicadores e informações para acompanhar o criatório."],
            ].map(([titulo, descricao]) => (
              <div key={titulo} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold" style={{ background: verdeClaro, color: verde }}>✓</span>
                <div><h3 className="text-sm font-bold" style={{ color: tinta }}>{titulo}</h3><p className="mt-1 text-sm leading-5" style={{ color: texto }}>{descricao}</p></div>
              </div>
            ))}
          </div>
          <div className="mt-7"><Acao onClick={() => document.getElementById("criadores")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Explorar recursos para criadores</Acao></div>
        </div>

        <div className="overflow-hidden rounded-[1.5rem] bg-white" style={{ border: "1px solid #D9E5DC", boxShadow: "0 24px 70px rgba(22,58,42,.13)" }}>
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3 md:px-5" style={{ borderColor: borda, background: "#FBFDFC" }}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black text-white" style={{ background: verde }}>A</div>
              <div><div className="text-sm font-bold" style={{ color: tinta }}>Avespet</div><div className="text-[10px]" style={{ color: texto }}>Painel do criador</div></div>
            </div>
            <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ background: verdeClaro, color: verde }}>PRÉVIA ILUSTRATIVA · DADOS FICTÍCIOS</span>
          </div>
          <div className="grid min-h-[360px] grid-cols-[112px_1fr] sm:grid-cols-[150px_1fr]">
            <aside className="border-r p-2.5 sm:p-3" style={{ borderColor: borda, background: "#F7FAF7" }}>
              <div className="mb-3 px-2 text-[9px] font-bold uppercase tracking-wider" style={{ color: "#829187" }}>Menu</div>
              {modulos.map((modulo, index) => (
                <div key={modulo} className="mb-1 flex items-center gap-1.5 rounded-lg px-2 py-2 text-[10px] font-semibold sm:gap-2 sm:px-2.5 sm:text-xs" style={{ background: index === 0 ? verdeClaro : "transparent", color: index === 0 ? verde : "#65756B" }}>
                  <span className="text-xs" aria-hidden="true">{["▦", "♧", "◷", "✧", "＄"][index]}</span><span className="truncate">{modulo}</span>
                </div>
              ))}
              <div className="mt-5 rounded-lg p-2" style={{ background: "#EAF2EA" }}>
                <div className="text-[9px] font-bold" style={{ color: verde }}>Seu criatório</div>
                <div className="mt-1 text-[9px] leading-4" style={{ color: "#65756B" }}>Informações reunidas em um só lugar.</div>
              </div>
            </aside>
            <div className="min-w-0 p-3 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><div className="text-base font-bold sm:text-lg" style={{ color: tinta }}>Visão geral</div><div className="mt-1 text-[10px] sm:text-xs" style={{ color: texto }}>Acompanhe os principais números do seu criatório.</div></div>
                <span className="rounded-lg border px-2 py-1 text-[9px] font-semibold sm:text-[10px]" style={{ borderColor: borda, color: verde }}>Painel demonstrativo</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {metricas.map((m) => <div key={m.label} className="min-w-0 rounded-xl border p-2.5 sm:p-3" style={{ borderColor: borda, background: "#FFFFFF" }}><div className="truncate text-[9px] font-semibold sm:text-[10px]" style={{ color: texto }}>{m.label}</div><div className="mt-1 text-xl font-bold sm:text-2xl" style={{ color: verde }}>{m.value}</div><div className="mt-1 hidden truncate text-[9px] sm:block" style={{ color: "#819087" }}>{m.detalhe}</div></div>)}
              </div>
              <div className="mt-3 rounded-xl border p-3 sm:p-4" style={{ borderColor: borda }}>
                <div className="flex items-center justify-between gap-2"><div className="text-xs font-bold sm:text-sm" style={{ color: tinta }}>Próximas ações do criatório</div><span className="text-[9px] font-semibold" style={{ color: verde }}>Agenda</span></div>
                <div className="mt-3 space-y-2">
                  {["Acompanhar previsão de eclosão", "Conferir registros de sexagem"].map((item) => <div key={item} className="flex items-center gap-2 rounded-lg p-2" style={{ background: "#F7FAF7" }}><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "#C18A24" }} /><span className="text-[10px] sm:text-xs" style={{ color: "#52665A" }}>{item}</span></div>)}
                </div>
              </div>
              <div className="mt-3 rounded-xl border p-3 sm:p-4" style={{ borderColor: borda }}>
                <div className="flex items-center justify-between gap-2"><div className="text-xs font-bold sm:text-sm" style={{ color: tinta }}>Aves cadastradas recentemente</div><span className="text-[9px] font-semibold" style={{ color: verde }}>Meu plantel →</span></div>
                <div className="mt-2 divide-y" style={{ borderColor: borda }}>
                  {aves.map((ave) => <div key={ave.nome} className="flex items-center gap-2.5 py-2"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold" style={{ background: ave.cor, color: verde }}>♧</span><div className="min-w-0 flex-1"><div className="text-[10px] font-bold sm:text-xs" style={{ color: tinta }}>{ave.nome}</div><div className="truncate text-[9px] sm:text-[10px]" style={{ color: texto }}>{ave.especie}</div></div><span className="rounded-full px-2 py-1 text-[8px] font-semibold sm:text-[9px]" style={{ background: ave.status === "À venda" ? "#FFF5E4" : verdeClaro, color: ave.status === "À venda" ? "#8B641D" : verde }}>{ave.status}</span></div>)}
                </div>
              </div>
            </div>
          </div>
          <div className="border-t px-4 py-2.5 text-center text-[9px] sm:text-[10px]" style={{ borderColor: borda, background: "#FBFDFC", color: "#718176" }}>
            Interface demonstrativa baseada nos módulos existentes do Avespet. Os dados exibidos são fictícios.
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Inicio({ BuscaAnilha, VitrinePublica, GuiasEmDestaque, onEntrar }) {
  const galeriaRef = React.useRef(null);
  const [galeriaPausada, setGaleriaPausada] = React.useState(false);
  const [interacaoGaleria, setInteracaoGaleria] = React.useState(false);
  const [movimentoReduzido, setMovimentoReduzido] = React.useState(false);

  useSEO({
    titulo: "Cuidado, reencontro e gestão para quem ama aves",
    descricao: "Cadastre aves perdidas gratuitamente, consulte anilhas, encontre criadores e organize seu criatório. Conheça o Avespet.",
    caminho: "/",
  });

  React.useEffect(() => {
    const preferencia = window.matchMedia("(prefers-reduced-motion: reduce)");
    const atualizarPreferencia = () => setMovimentoReduzido(preferencia.matches);
    atualizarPreferencia();
    preferencia.addEventListener("change", atualizarPreferencia);
    return () => preferencia.removeEventListener("change", atualizarPreferencia);
  }, []);

  React.useEffect(() => {
    const galeria = galeriaRef.current;
    if (!galeria || galeriaPausada || interacaoGaleria || movimentoReduzido) return undefined;
    const avancarGaleria = () => {
      const primeiroCartao = galeria.querySelector("article");
      if (!primeiroCartao) return;
      const distancia = primeiroCartao.getBoundingClientRect().width + 16;
      const chegouAoFim = galeria.scrollLeft + galeria.clientWidth >= galeria.scrollWidth - 8;
      galeria.scrollTo({ left: chegouAoFim ? 0 : galeria.scrollLeft + distancia, behavior: "smooth" });
    };
    const intervalo = window.setInterval(avancarGaleria, 7000);
    return () => window.clearInterval(intervalo);
  }, [galeriaPausada, interacaoGaleria, movimentoReduzido]);

  const rolarGaleria = (distancia) => galeriaRef.current?.scrollBy({ left: distancia, behavior: movimentoReduzido ? "auto" : "smooth" });
  const irPara = (id) => document.getElementById(id)?.scrollIntoView({ behavior: movimentoReduzido ? "auto" : "smooth", block: "start" });

  return (
    <div className="pb-12" style={{ background: "#F7F9F6", color: tinta }}>
      <section className="relative overflow-hidden" style={{ background: "#F0F5EF" }}>
        <div className="pointer-events-none absolute -right-24 -top-28 h-96 w-96 rounded-full" style={{ background: "rgba(126,170,132,.13)" }} />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 md:grid-cols-[1.04fr_.96fr] md:px-8 md:py-20">
          <div className="relative z-10">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold tracking-wide" style={{ color: verde, background: "#FFFFFF", borderColor: "#DCE8DD" }}>
              <span className="h-2 w-2 rounded-full" style={{ background: "#6EAA7C" }} />
              CUIDADO • CONEXÃO • ORGANIZAÇÃO
            </div>
            <h1 className="max-w-2xl text-4xl font-bold tracking-tight md:text-6xl" style={{ color: tinta, fontFamily: "'Fraunces', Georgia, serif", lineHeight: 1.04 }}>
              Uma plataforma para <span style={{ color: verde }}>cuidar, encontrar e criar</span> aves com mais organização.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 md:text-lg" style={{ color: texto }}>
              Do cuidado com sua companheira ao dia a dia do criatório: o Avespet conecta tutores, pessoas que encontram aves e criadores em um só lugar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Acao onClick={() => irPara("tutores")}>Quero proteger minha ave</Acao>
              <Acao secundaria onClick={() => irPara("criadores")}>Conhecer a área do criador</Acao>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium" style={{ color: "#53675A" }}>
              <span>✓ Cadastro gratuito de ave perdida</span><span>✓ Consulta pública de anilhas</span><span>✓ Gestão para criadores</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute -inset-3 rounded-[2rem] rotate-2" style={{ background: "#DCE9DC" }} />
            <div className="relative overflow-hidden rounded-[1.7rem] bg-white p-3 shadow-xl" style={{ border: "1px solid #DCE7DE" }} onMouseEnter={() => setInteracaoGaleria(true)} onMouseLeave={() => setInteracaoGaleria(false)} onFocusCapture={() => setInteracaoGaleria(true)} onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setInteracaoGaleria(false); }} onTouchStart={() => setInteracaoGaleria(true)} onTouchEnd={() => setInteracaoGaleria(false)}>
              <div className="mb-3 flex items-center justify-between gap-3 px-2 pt-1">
                <div><div className="text-[11px] font-bold uppercase tracking-[.16em]" style={{ color: verde }}>Universo Avespet</div><div className="mt-1 text-lg font-bold" style={{ color: tinta }}>Aves que inspiram cuidado</div></div>
                <div className="flex gap-2">
                  <button type="button" aria-label="Ver aves anteriores" onClick={() => rolarGaleria(-290)} className="h-9 w-9 rounded-full border bg-white text-lg" style={{ borderColor: borda, color: verde }}>‹</button>
                  <button type="button" aria-label="Ver próximas aves" onClick={() => rolarGaleria(290)} className="h-9 w-9 rounded-full border bg-white text-lg" style={{ borderColor: borda, color: verde }}>›</button>
                </div>
              </div>
              <div
                ref={galeriaRef}
                className={"flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 " + (movimentoReduzido ? "" : "scroll-smooth")} role="region" aria-roledescription="carrossel"
                style={{ scrollbarWidth: "thin" }}
                aria-label="Galeria de aves" aria-live="off"
              >
                {GALERIA_PSITACIDEOS.map((ave, index) => (
                  <article key={ave.nome} className="w-[88%] shrink-0 snap-start overflow-hidden rounded-2xl sm:w-[76%]">
                    <div className="relative h-[300px] overflow-hidden bg-[#E8F1E9] sm:h-[360px]">
                      <img src={ave.foto} alt={ave.alt} loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} decoding="async" className="h-full w-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-5 pb-5 pt-16">
                        <div className="text-xl font-bold text-white">{ave.nome}</div><div className="mt-1 text-sm text-white/90">{ave.detalhe}</div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              <div className="flex items-center justify-between px-2 pb-1 pt-2">
                <span className="text-xs" style={{ color: texto }}>Conheça a diversidade das aves</span>
                <button type="button" onClick={() => setGaleriaPausada((pausada) => !pausada)} disabled={movimentoReduzido} aria-pressed={galeriaPausada} className="text-xs font-semibold underline disabled:opacity-50" style={{ color: verde }}>
                  {movimentoReduzido ? "Movimento reduzido" : galeriaPausada ? "Retomar galeria" : "Pausar galeria"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <PreviaSistema />

      <section className="px-5 py-12 md:px-8 md:py-16">
        <div className="mx-auto max-w-7xl">
          <TituloSecao etiqueta="Dois caminhos, uma comunidade" titulo="O que você veio fazer por aqui?" descricao="Encontre o caminho certo para sua relação com as aves: proteção e reencontro ou organização e evolução da criação." />
          <div className="grid gap-5 md:grid-cols-2">
            <button type="button" onClick={() => irPara("tutores")} className="group flex items-start gap-4 rounded-2xl bg-white p-6 text-left transition hover:-translate-y-1 md:p-8" style={{ border: "1px solid " + borda, boxShadow: "0 12px 32px rgba(22,58,42,.04)" }}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl" style={{ background: verdeClaro, color: verde }} aria-hidden="true">♡</span>
              <span><span className="block text-xl font-bold" style={{ color: tinta }}>Sou tutor ou apaixonado por aves</span><span className="mt-2 block text-sm leading-6" style={{ color: texto }}>Cadastre sua ave, divulgue uma busca ou consulte a identificação de uma ave encontrada.</span><span className="mt-4 inline-flex text-sm font-bold" style={{ color: verde }}>Conhecer recursos para tutores →</span></span>
            </button>
            <button type="button" onClick={() => irPara("criadores")} className="group flex items-start gap-4 rounded-2xl bg-white p-6 text-left transition hover:-translate-y-1 md:p-8" style={{ border: "1px solid " + borda, boxShadow: "0 12px 32px rgba(22,58,42,.04)" }}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl" style={{ background: verdeClaro, color: verde }} aria-hidden="true">⌂</span>
              <span><span className="block text-xl font-bold" style={{ color: tinta }}>Sou criador de aves</span><span className="mt-2 block text-sm leading-6" style={{ color: texto }}>Organize seu plantel, acompanhe a reprodução, registre informações e divulgue aves disponíveis.</span><span className="mt-4 inline-flex text-sm font-bold" style={{ color: verde }}>Conhecer recursos para criadores →</span></span>
            </button>
          </div>
        </div>
      </section>

      <ReencontrosHome />

      <section id="tutores" className="scroll-mt-8 px-5 py-14 md:px-8 md:py-20">
        <div className="mx-auto max-w-7xl">
          <TituloSecao etiqueta="Para tutores e apaixonados por aves" titulo="Proteção começa antes do desaparecimento." descricao="Mantenha as informações da sua ave organizadas. Se ela desaparecer, um registro com identificação e divulgação pode ajudar a aproximar quem procura de quem encontrou." />
          <div className="grid gap-5 md:grid-cols-3">
            <CartaoServico numero="01" foto={FOTOS.calopsita} alt="Calopsita em um galho" etiqueta="Cadastro gratuito" titulo="Cadastre sua ave" descricao="Registre as informações de identificação e deixe os dados importantes organizados para uma eventual necessidade." href="/aves-perdidas" acao="Cadastrar ou buscar" />
            <CartaoServico numero="02" foto={FOTOS.ringneck} alt="Ring Neck verde" etiqueta="Consulta pública" titulo="Encontrou uma ave?" descricao="Consulte o número da anilha e verifique se existe um registro de desaparecimento no Avespet." href="/achei-uma-ave" acao="Consultar anilha" />
            <CartaoServico numero="03" foto={FOTOS.arara} alt="Arara azul e amarela" etiqueta="Divulgação regional" titulo="Amplie sua busca" descricao="Conheça a opção de campanha regional para ampliar a divulgação do desaparecimento da sua ave." href="/campanha-ave-perdida" acao="Conhecer campanhas" />
          </div>
          <div className="mt-7 flex flex-col items-start justify-between gap-4 rounded-2xl p-6 md:flex-row md:items-center md:p-8" style={{ background: verdeClaro }}>
            <div className="max-w-2xl"><h3 className="text-xl font-bold" style={{ color: verde }}>Não espere sua ave desaparecer para se preparar.</h3><p className="mt-2 text-sm leading-6" style={{ color: "#4E6758" }}>Crie sua conta gratuitamente e conheça os recursos de identificação e proteção do Avespet.</p></div>
            <Acao onClick={onEntrar}>Criar minha conta gratuita</Acao>
          </div>
        </div>
      </section>

      <section className="px-5 py-12 md:px-8 md:py-16">
        <div className="mx-auto grid max-w-7xl items-center gap-8 rounded-[2rem] px-5 py-9 md:grid-cols-[.85fr_1.15fr] md:px-10 md:py-12" style={{ background: verdeEscuro }}>
          <div>
            <TituloSecao etiqueta="Identificação e reencontro" titulo="Encontrou uma ave? A anilha pode ajudar." descricao="Consulte a identificação e verifique se existe um registro público de ave desaparecida. Se não localizar um anúncio, veja como avisar nossa equipe." claro />
            <Link para="/achei-uma-ave" className="inline-flex rounded-xl px-5 py-3 text-sm font-bold" style={{ background: "#E1EEE1", color: verde }}>Entender como funciona →</Link>
          </div>
          <div className="rounded-2xl p-4 md:p-6" style={{ background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.14)" }}>
            <BuscaAnilha />
          </div>
        </div>
      </section>

      <section id="criadores" className="scroll-mt-8 px-5 py-14 md:px-8 md:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 md:grid-cols-[.9fr_1.1fr]">
          <div className="relative overflow-hidden rounded-[2rem] shadow-xl">
            <img src={FOTOS.arara} alt="Arara em ambiente natural" loading="lazy" decoding="async" className="h-[340px] w-full object-cover md:h-[470px]" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent p-6 pt-20"><span className="text-sm font-semibold text-white">Acompanhe cada etapa da sua criação.</span></div>
          </div>
          <div>
            <TituloSecao etiqueta="Para criadores" titulo="Seu criatório organizado. Sua criação em evolução." descricao="Reúna as informações do plantel e acompanhe a rotina do criatório com ferramentas que ajudam da organização à divulgação." />
            <div className="mb-7 grid gap-3 sm:grid-cols-2">
              <Beneficio icone="01" titulo="Plantel e histórico" descricao="Cadastro e acompanhamento das aves." />
              <Beneficio icone="02" titulo="Genética" descricao="Informações genéticas e árvore genealógica." />
              <Beneficio icone="03" titulo="Reprodução" descricao="Registros e acompanhamento reprodutivo." />
              <Beneficio icone="04" titulo="Financeiro" descricao="Organização de despesas e movimentações." />
              <Beneficio icone="05" titulo="Relacionamento" descricao="Clientes e fornecedores organizados." />
              <Beneficio icone="06" titulo="Vendas" descricao="Anúncios e acompanhamento pós-venda." />
            </div>
            <div className="flex flex-wrap gap-3"><Acao onClick={onEntrar}>Criar conta gratuita</Acao><Acao href="/aves-a-venda" secundaria>Ver aves anunciadas</Acao></div>
            <p className="mt-3 text-xs" style={{ color: texto }}>Comece gratuitamente. Recursos e serviços adicionais podem ter condições próprias.</p>
          </div>
        </div>
      </section>

      <section className="px-5 py-14 md:px-8 md:py-20" style={{ background: "#EDF3ED" }}>
        <div className="mx-auto max-w-7xl">
          <TituloSecao etiqueta="Vitrine pública" titulo="Aves disponíveis para conhecer" descricao="Explore anúncios publicados por criadores cadastrados no Avespet." />
          <VitrinePublica />
          <div className="mt-7 text-center"><Link para="/aves-a-venda" className="inline-flex rounded-xl border bg-white px-5 py-3 text-sm font-bold" style={{ borderColor: "#D5E2D7", color: verde }}>Explorar todas as aves à venda →</Link></div>
        </div>
      </section>

      <section className="px-5 py-14 md:px-8 md:py-20">
        <div className="mx-auto max-w-7xl">
          <TituloSecao etiqueta="Aprenda e compartilhe" titulo="Conhecimento para cuidar melhor." descricao="Guias e vídeos para quem está começando ou quer aprofundar seus conhecimentos sobre aves." />
          <GuiasEmDestaque />
        </div>
      </section>

      <section id="historias" className="px-5 py-14 md:px-8 md:py-20" style={{ background: "#F0F5EF" }}>
        <div className="mx-auto max-w-7xl">
          <TituloSecao etiqueta="Uma comunidade em construção" titulo="Mais cuidado, informação e conexão." descricao="O Avespet reúne recursos para apoiar quem cuida, encontra e cria aves. Conheça os pilares que orientam a plataforma." centralizado />
          <div className="grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl bg-white p-6" style={{ border: "1px solid " + borda }}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl font-bold" style={{ background: verdeClaro, color: verde }}>01</div><h3 className="text-xl font-bold" style={{ color: tinta, fontFamily: "'Fraunces', Georgia, serif" }}>Organização para criadores</h3><p className="mt-3 text-sm leading-6" style={{ color: texto }}>Informações do plantel, reprodução e rotina reunidas para facilitar o acompanhamento da criação.</p></article>
            <article className="rounded-2xl bg-white p-6" style={{ border: "1px solid " + borda }}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl font-bold" style={{ background: verdeClaro, color: verde }}>02</div><h3 className="text-xl font-bold" style={{ color: tinta, fontFamily: "'Fraunces', Georgia, serif" }}>Apoio ao reencontro</h3><p className="mt-3 text-sm leading-6" style={{ color: texto }}>Cadastro de aves perdidas e consulta pública de anilhas para ajudar a conectar pessoas.</p></article>
            <article className="rounded-2xl bg-white p-6" style={{ border: "1px solid " + borda }}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl font-bold" style={{ background: verdeClaro, color: verde }}>03</div><h3 className="text-xl font-bold" style={{ color: tinta, fontFamily: "'Fraunces', Georgia, serif" }}>Conhecimento acessível</h3><p className="mt-3 text-sm leading-6" style={{ color: texto }}>Conteúdos e ferramentas para apoiar decisões e incentivar boas práticas no cuidado com as aves.</p></article>
          </div>
        </div>
      </section>

      <section className="px-5 pb-5 pt-2 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-[2rem] p-7 md:flex-row md:items-center md:p-10" style={{ background: verdeEscuro }}>
          <div><div className="mb-3"><Tag escura>Faça parte</Tag></div><h2 className="text-2xl font-bold md:text-3xl" style={{ color: "#FFFFFF", fontFamily: "'Fraunces', Georgia, serif" }}>O universo das aves fica melhor quando estamos conectados.</h2><p className="mt-2 max-w-xl text-sm leading-6" style={{ color: "#C4D5CA" }}>Crie sua conta gratuitamente e descubra os recursos do Avespet para cuidar, encontrar e criar aves.</p></div>
          <Acao onClick={onEntrar} clara>Começar gratuitamente</Acao>
        </div>
      </section>
    </div>
  );
}
