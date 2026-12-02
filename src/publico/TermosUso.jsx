import React from "react";
import { FileText, Mail, MapPin, ShieldCheck } from "lucide-react";
import { Link } from "../publico/roteador";
import { PaginaPublica, CartaoPublico, TEMA_PUBLICO } from "../publico/ComponentesPublicos";
import { useSEO } from "../publico/seo";

const EMAIL_PRIVACIDADE = "contato@nebulaclw.com";
const EMAIL_SUPORTE = "suporte@avespet.com.br";

function Secao({ titulo, children }) {
  return <section><h2 className="text-lg font-bold mb-2">{titulo}</h2><div className="space-y-3">{children}</div></section>;
}

export default function TermosUso() {
  useSEO({
    titulo: "Termos de Uso | Avespet",
    descricao: "Consulte os Termos de Uso da plataforma Avespet, seus recursos, regras e responsabilidades.",
    caminho: "/termos-de-uso",
  });

  return (
    <main style={{ background: TEMA_PUBLICO.fundo, minHeight: "70vh" }}>
      <PaginaPublica largura="max-w-4xl">
        <Link para="/" className="text-sm font-semibold underline" style={{ color: TEMA_PUBLICO.verde }}>← Voltar ao Avespet</Link>
        <div className="mt-6 mb-8">
          <span className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold" style={{ background: TEMA_PUBLICO.verdeClaro, color: TEMA_PUBLICO.verde }}>
            <FileText size={15} /> Regras de utilização da plataforma
          </span>
          <h1 className="mt-4 text-3xl font-bold md:text-4xl" style={{ color: TEMA_PUBLICO.tinta, fontFamily: "'Fraunces', Georgia, serif" }}>Termos de Uso do Avespet</h1>
          <p className="mt-3 text-sm leading-6" style={{ color: TEMA_PUBLICO.texto }}>Versão inicial — 2 de dezembro de 2026. Este documento estabelece as condições gerais de utilização do Avespet e poderá ser atualizado para refletir a evolução da plataforma e a revisão de suas práticas.</p>
        </div>

        <CartaoPublico className="p-4 mb-6">
          <div className="flex items-start gap-3">
            <ShieldCheck size={20} style={{ color: TEMA_PUBLICO.verde, flexShrink: 0, marginTop: 2 }} />
            <div className="text-sm leading-6" style={{ color: TEMA_PUBLICO.tinta }}>
              <strong>Versão inicial:</strong> estes Termos estão sendo disponibilizados para transparência das regras do serviço e poderão receber ajustes. A publicação não substitui a revisão jurídica especializada. Nenhuma disposição afasta direitos obrigatórios previstos na legislação brasileira.
            </div>
          </div>
        </CartaoPublico>

        <CartaoPublico className="p-5 md:p-8">
          <div className="space-y-7 text-sm leading-7" style={{ color: TEMA_PUBLICO.tinta }}>
            <Secao titulo="1. Identificação da plataforma">
              <p>O Avespet é uma plataforma digital destinada a auxiliar criadores e responsáveis por aves na organização de informações de plantel e no acesso a funcionalidades relacionadas a anúncios, aves perdidas, conteúdo educativo e ferramentas digitais.</p>
              <p>O serviço é operado por <strong>NEBULA CLW LTDA</strong>, CNPJ <strong>67.073.285/0001-61</strong>, com endereço na Rua Celestino Marinelli, 10 — Parque São Domingos, São Paulo/SP — CEP 05126-120.</p>
              <p>Contato institucional e privacidade: <a className="font-semibold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a>. Suporte ao usuário: <a className="font-semibold underline" href={`mailto:${EMAIL_SUPORTE}`}>{EMAIL_SUPORTE}</a>.</p>
            </Secao>

            <Secao titulo="2. Aceitação e atualização destes Termos">
              <p>Para criar uma conta, o usuário deverá marcar, de forma livre e desmarcada por padrão, a confirmação de que leu e aceita estes Termos e a <Link para="/privacidade" className="font-semibold underline">Política de Privacidade</Link>. O cadastro registra as versões dos documentos aceitas e a data e hora do registro. O acesso posterior à conta não exige repetir o aceite a cada login. Quando houver alteração material que exija nova concordância, o Avespet solicitará novo aceite antes de disponibilizar a funcionalidade afetada.</p>
              <p>O Avespet poderá atualizar este documento para refletir mudanças no serviço, na legislação ou em requisitos de segurança. Alterações relevantes serão comunicadas por meio apropriado. Quando a legislação exigir novo aceite, ele será solicitado. A versão e a data de atualização serão indicadas nesta página.</p>
            </Secao>

            <Secao titulo="3. Cadastro, elegibilidade e segurança da conta">
              <p>O usuário deve fornecer informações verdadeiras, atuais e completas, manter seus dados de contato atualizados e proteger suas credenciais. É responsável pelas atividades realizadas em sua conta, ressalvadas falhas atribuíveis ao Avespet e hipóteses previstas em lei.</p>
              <p>Não é permitido criar contas em nome de terceiros sem autorização, acessar contas ou dados alheios, contornar controles de acesso, explorar vulnerabilidades, comprometer o funcionamento da plataforma ou inserir conteúdo ilícito, fraudulento, abusivo ou que viole direitos de terceiros.</p>
              <p>O Avespet poderá adotar medidas proporcionais de segurança, solicitar confirmação de dados ou limitar temporariamente funcionalidades diante de indícios razoáveis de fraude, abuso ou risco, observados a legislação e os direitos do usuário.</p>
            </Secao>

            <Secao titulo="4. Plantel e informações das aves">
              <p>As ferramentas de plantel destinam-se à organização das informações inseridas pelo usuário. Cabe ao usuário manter a exatidão e a legitimidade dos dados cadastrados, incluindo identificação, sexo, mutações, genealogia, reprodução, saúde, origem, anilhas, fotografias e histórico.</p>
              <p>Calculadoras genéticas, estimativas, sugestões e conteúdos automatizados são informativos e dependem da qualidade dos dados fornecidos. Não constituem diagnóstico veterinário, comprovação documental ou garantia de resultado reprodutivo. O usuário deve manter cópias próprias de informações importantes.</p>
            </Secao>

            <Secao titulo="5. Anúncios e negociações">
              <p>Quando a plataforma disponibilizar anúncios de aves, o anunciante será responsável pelo conteúdo, imagens, veracidade das informações e legalidade da oferta. O fluxo de classificados pode exigir que a ave esteja marcada como “A venda” e autorização para divulgação do contato comercial.</p>
              <p>Salvo indicação expressa em contrário, o Avespet atua como ferramenta de publicação e aproximação. Não é vendedor, comprador, proprietário, transportador ou garantidor da ave anunciada e não participa automaticamente do contrato celebrado entre anunciante e interessado.</p>
              <p>Antes de negociar, as partes devem verificar identidade, legitimidade, espécie, identificação, estado da ave, documentos, autorizações, origem, pagamento, retirada, entrega e transporte. É proibida a oferta em desacordo com a legislação ambiental, administrativa, sanitária ou demais normas aplicáveis.</p>
              <p>Os anúncios podem passar por análise antes da publicação. A equipe autorizada poderá aprovar, rejeitar, ocultar ou remover conteúdo que viole estes Termos, regras específicas ou a legislação. A aprovação não certifica origem, saúde, documentação ou veracidade integral da oferta.</p>
            </Secao>

            <Secao titulo="6. Aves Perdidas e aves encontradas">
              <p>Os recursos de Aves Perdidas e aves encontradas buscam facilitar a divulgação de informações para possível reencontro. O cadastro de ocorrência exige conta Avespet e pode ser submetido à análise da equipe; a publicação pública depende de aprovação.</p>
              <p>O usuário deve fornecer dados verdadeiros e possuir autorização para publicar fotos e informações. Evite incluir documentos, rostos de terceiros, endereços residenciais completos ou dados pessoais excessivos em campos e imagens públicas.</p>
              <p>O Avespet poderá revisar registros, solicitar informações adicionais e intermediar contatos conforme os recursos disponíveis. O cadastro ou a divulgação não garante localização, recuperação da ave ou identificação de seu responsável.</p>
              <p>Na vitrine pública, o Avespet não exibe automaticamente o WhatsApp nem o número da anilha informados no cadastro. Alterações em uma ocorrência poderão retornar à análise antes de nova publicação. O tratamento dos dados seguirá a Política de Privacidade e as informações apresentadas no fluxo.</p>
            </Secao>

            <Secao titulo="7. Planos, recursos e pagamentos">
              <p>O Avespet adota uma estratégia de acesso gratuito para permitir que criadores conheçam a plataforma e organizem seu plantel, com possibilidade de modalidades pagas para recursos avançados. A oferta vigente, os recursos incluídos e os limites aplicáveis serão apresentados na própria plataforma.</p>
              <p>O plano Gratuito é destinado ao perfil e à gestão inicial do plantel, com acesso limitado a recursos básicos. Ferramentas avançadas poderão ser reservadas a planos pagos. O limite de aves e eventuais alterações de acesso somente serão aplicados após comunicação clara aos usuários; esta versão não anuncia a ativação de bloqueios retroativos.</p>
              <p>As modalidades Essencial e Profissional estão em preparação e não devem ser consideradas disponíveis para contratação enquanto não houver oferta ativa com benefícios, limites e condições definidos. Avespet IA também não é garantida como benefício de um plano específico nesta versão.</p>
              <p>Os pacotes de divulgação patrocinada de Aves Perdidas são independentes das assinaturas SaaS. Quando disponíveis, deverão informar preço, duração, área, canais e conteúdo da divulgação antes da contratação. O cadastro gratuito de ocorrência não depende da compra de pacote.</p>
              <p>Solicitar uma campanha ou orçamento não realiza cobrança automática nem inicia divulgação patrocinada. A campanha depende de análise, apresentação das condições e confirmação expressa do usuário.</p>
              <p>Antes de ativar qualquer oferta paga, o Avespet apresentará de forma clara preço total, serviço incluído, duração, forma e momento de pagamento, eventual renovação, cancelamento e condições de reembolso. A contratação dependerá de manifestação expressa. Serão respeitados o direito de arrependimento e os demais direitos obrigatórios do consumidor, conforme a legislação.</p>
            </Secao>

            <Secao titulo="8. Avespet IA e conteúdo informativo">
              <p>Quando disponibilizados, recursos de inteligência artificial poderão auxiliar na organização de informações e em consultas relacionadas à criação de aves. Respostas automatizadas podem conter erros, omissões ou informações desatualizadas.</p>
              <p>O conteúdo não constitui diagnóstico, prescrição, laudo, comprovação genética ou substituição de orientação profissional. Em situações de doença, emergência, medicação, alimentação de filhotes ou manejo que possa afetar a saúde e o bem-estar da ave, procure médico-veterinário ou profissional qualificado.</p>
              <p>O usuário deve evitar inserir dados pessoais desnecessários, documentos, credenciais ou informações confidenciais de terceiros. O tratamento por fornecedores externos deverá ser informado na Política de Privacidade e nos avisos do recurso.</p>
            </Secao>

            <Secao titulo="9. Conteúdo enviado e direitos de terceiros">
              <p>O usuário declara possuir os direitos ou autorizações necessários para enviar textos, fotografias, vídeos, marcas e demais materiais. O usuário mantém seus direitos sobre o conteúdo enviado e autoriza o Avespet, de forma não exclusiva e limitada, a armazenar, processar, exibir e distribuir tecnicamente esse conteúdo na medida necessária às funcionalidades escolhidas, à segurança e às finalidades informadas.</p>
              <p>Não envie conteúdo que viole direitos autorais, marcas, imagem, privacidade ou outros direitos de terceiros. O Avespet poderá analisar denúncias e remover conteúdo diante de indícios de violação, observados os procedimentos aplicáveis.</p>
            </Secao>

            <Secao titulo="10. Disponibilidade e segurança do serviço">
              <p>O Avespet busca manter a plataforma disponível e segura, mas poderão ocorrer indisponibilidades por manutenção, falhas técnicas, conectividade, serviços de terceiros, incidentes ou eventos fora de seu controle.</p>
              <p>Funcionalidades poderão ser modificadas, suspensas ou descontinuadas, com comunicação prévia de mudanças relevantes sempre que razoavelmente possível e respeitando contratos vigentes e direitos legais. O usuário não deve comprometer a infraestrutura, os sistemas, os dados ou a disponibilidade da plataforma.</p>
            </Secao>

            <Secao titulo="11. Privacidade e proteção de dados">
              <p>O tratamento de dados pessoais é explicado na <Link para="/privacidade" className="font-semibold underline">Política de Privacidade do Avespet</Link>, que informa categorias de dados, finalidades, compartilhamentos e direitos dos titulares. O usuário pode encaminhar solicitações de privacidade para {EMAIL_PRIVACIDADE}.</p>
            </Secao>

            <Secao titulo="12. Suspensão, encerramento e exclusão da conta">
              <p>O usuário poderá solicitar o encerramento de sua conta pelos canais disponibilizados. O encerramento poderá afetar o acesso a funcionalidades e conteúdos vinculados à conta. Registros poderão ser mantidos pelo período necessário ao cumprimento de obrigações legais, prevenção a fraude ou exercício regular de direitos, conforme a Política de Privacidade.</p>
              <p>O Avespet poderá suspender ou encerrar contas em caso de violação destes Termos, uso ilícito, fraude, risco de segurança ou determinação legal, observados proporcionalidade, comunicação e possibilidade de esclarecimento quando cabíveis.</p>
            </Secao>

            <Secao titulo="13. Responsabilidades">
              <p>O Avespet não garante resultados de reprodução, venda, compra, localização ou recuperação de aves, alcance de anúncios ou adequação de decisões tomadas com base em conteúdo informativo ou automatizado.</p>
              <p>O Avespet não controla integralmente a conduta de usuários, a veracidade de conteúdo inserido por terceiros ou a execução de negociações realizadas diretamente entre usuários. Esta disposição não exclui responsabilidades que a legislação atribua à plataforma nem afasta direitos obrigatórios do consumidor.</p>
            </Secao>

            <Secao titulo="14. Atendimento e comunicações">
              <p>Dúvidas, solicitações e reclamações podem ser encaminhadas pelos canais oficiais: <a className="font-semibold underline" href={`mailto:${EMAIL_SUPORTE}`}>{EMAIL_SUPORTE}</a> (suporte ao usuário) e <a className="font-semibold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a> (assuntos institucionais e privacidade).</p>
            </Secao>

            <Secao titulo="15. Lei aplicável e solução de conflitos">
              <p>Estes Termos serão interpretados de acordo com as leis da República Federativa do Brasil, respeitadas as normas de competência e os direitos do consumidor. Nenhuma disposição impõe renúncia a foro ou direito assegurado por lei.</p>
            </Secao>

            <Secao titulo="16. Disposições finais">
              <p>Se alguma disposição for considerada inválida, as demais permanecerão aplicáveis na medida permitida pela legislação. A tolerância a eventual descumprimento não representa renúncia de direitos. A versão vigente será disponibilizada nesta página com sua data de atualização.</p>
            </Secao>

            <section className="rounded-xl p-4" style={{ background: TEMA_PUBLICO.verdeClaro }}>
              <h2 className="flex items-center gap-2 text-lg font-bold"><Mail size={18}/> Contato do Avespet</h2>
              <p><strong>NEBULA CLW LTDA</strong> — CNPJ 67.073.285/0001-61</p>
              <p><a className="font-bold underline" href={`mailto:${EMAIL_SUPORTE}`}>{EMAIL_SUPORTE}</a> — suporte ao usuário</p>
              <p><a className="font-bold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a> — privacidade e contato institucional</p>
              <p className="flex items-start gap-2"><MapPin size={16} className="mt-1 shrink-0"/> Rua Celestino Marinelli, 10 — Parque São Domingos, São Paulo/SP — CEP 05126-120.</p>
            </section>
          </div>
        </CartaoPublico>

        <p className="mt-5 text-xs leading-5" style={{ color: TEMA_PUBLICO.texto }}>Documento em versão inicial, sujeito a atualização e revisão jurídica. A publicação não substitui a conferência periódica das funcionalidades, ofertas, fornecedores e práticas efetivamente adotadas pelo Avespet.</p>
      </PaginaPublica>
    </main>
  );
}
