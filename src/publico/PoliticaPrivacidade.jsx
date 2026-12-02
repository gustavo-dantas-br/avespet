import React from "react";
import { Mail, MapPin, ShieldCheck } from "lucide-react";
import { Link } from "../publico/roteador";
import { PaginaPublica, CartaoPublico, TEMA_PUBLICO } from "../publico/ComponentesPublicos";
import { useSEO } from "../publico/seo";

const EMAIL_PRIVACIDADE = "contato@nebulaclw.com";

export default function PoliticaPrivacidade() {
  useSEO({
    titulo: "Política de Privacidade | Avespet",
    descricao: "Saiba como a NEBULA CLW LTDA trata os dados pessoais utilizados nos serviços Avespet.",
    caminho: "/privacidade",
  });

  return (
    <main style={{ background: TEMA_PUBLICO.fundo, minHeight: "70vh" }}>
      <PaginaPublica largura="max-w-4xl">
        <Link para="/" className="text-sm font-semibold underline" style={{ color: TEMA_PUBLICO.verde }}>← Voltar ao Avespet</Link>
        <div className="mt-6 mb-8">
          <span className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold" style={{ background: TEMA_PUBLICO.verdeClaro, color: TEMA_PUBLICO.verde }}>
            <ShieldCheck size={15} /> Privacidade e proteção de dados
          </span>
          <h1 className="mt-4 text-3xl font-bold md:text-4xl" style={{ color: TEMA_PUBLICO.tinta, fontFamily: "'Fraunces', Georgia, serif" }}>Política de Privacidade do Avespet</h1>
          <p className="mt-3 text-sm leading-6" style={{ color: TEMA_PUBLICO.texto }}>Versão 2 — 2 de dezembro de 2026. Esta política descreve, em caráter informativo, os tratamentos identificados nas funcionalidades públicas e autenticadas do Avespet. A descrição deve ser conferida periodicamente com as configurações efetivas dos serviços, contratos com fornecedores e fluxos em produção.</p>
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <CartaoPublico className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: TEMA_PUBLICO.texto }}>Controlador informado</p>
            <p className="mt-2 font-bold" style={{ color: TEMA_PUBLICO.tinta }}>NEBULA CLW LTDA</p>
            <p className="mt-1 text-sm" style={{ color: TEMA_PUBLICO.texto }}>CNPJ 67.073.285/0001-61</p>
          </CartaoPublico>
          <CartaoPublico className="p-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide" style={{ color: TEMA_PUBLICO.texto }}><MapPin size={14}/> Endereço informado</p>
            <p className="mt-2 text-sm leading-6" style={{ color: TEMA_PUBLICO.tinta }}>Rua Celestino Marinelli, 10 — Parque São Domingos, São Paulo/SP — CEP 05126-120</p>
          </CartaoPublico>
        </div>

        <CartaoPublico className="p-5 md:p-8">
          <div className="space-y-7 text-sm leading-7" style={{ color: TEMA_PUBLICO.tinta }}>
            <section>
              <h2 className="text-lg font-bold">1. Quem é responsável pelos dados?</h2>
              <p>A controladora informada do Avespet é NEBULA CLW LTDA, CNPJ 67.073.285/0001-61, no endereço acima. Para dúvidas, solicitações ou exercício de direitos relacionados a dados pessoais, entre em contato pelo e-mail <a className="font-semibold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a>.</p>
              <p>Este canal recebe solicitações de privacidade. A indicação de um encarregado formal e seus dados de contato serão divulgados quando aplicável.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">2. Quais dados podemos tratar?</h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>Conta e perfil: nome, sobrenome, e-mail, telefone/WhatsApp, nome do criador e do criatório, cidade, UF, logotipo, preferências e identificadores da conta. Credenciais são geridas pelo serviço de autenticação; o Avespet não precisa armazenar sua senha em texto aberto.</li>
                <li>Plantel e reprodução: identificação da ave, anilha, espécie, mutação, sexo, nascimento, fotografias, situação no plantel, histórico, posturas, ovos, nascimentos e observações de cuidados.</li>
                <li>Gestão e relacionamento: dados inseridos em cadastros de clientes e fornecedores, contatos, reservas, vendas, compras, despesas, pagamentos, agenda, mensagens e histórico de atendimento. Esses registros podem conter dados pessoais de terceiros cadastrados pelo criador.</li>
                <li>Anúncios e aves perdidas/encontradas: descrição e fotografias da ave, preço, características, localização aproximada, número de anilha, relatos, dados de contato do responsável e de quem comunica um possível avistamento ou achado. Alguns dados são operacionais e não devem ser exibidos na vitrine pública.</li>
                <li>Suporte e comunicação: tickets, mensagens, protocolos, notificações, preferências de e-mail e solicitações de campanha.</li>
                <li>Dados de IA: perguntas, mensagens anteriores recentes e contexto informado sobre espécie, fase, idade ou assunto da ave, quando a funcionalidade generativa é habilitada e o usuário autoriza o envio ao provedor.</li>
                <li>Dados técnicos: registros necessários à autenticação, segurança, funcionamento, prevenção de abuso, métricas de navegação e diagnóstico, conforme as configurações dos serviços utilizados.</li>
              </ul>
            </section>
            <section>
              <h2 className="text-lg font-bold">3. Para quais finalidades usamos os dados?</h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>Criar e proteger contas, autenticar usuários, administrar perfis, preferências e permissões.</li>
                <li>Disponibilizar o painel de criador, organizar plantel, reprodução, cuidados, agenda, clientes, fornecedores, reservas e informações financeiras inseridas pelo próprio usuário.</li>
                <li>Calcular e apresentar informações educativas de genética, sem substituir avaliação técnica ou veterinária.</li>
                <li>Receber, moderar, publicar e administrar anúncios, classificados, registros de aves perdidas e comunicações de aves encontradas.</li>
                <li>Intermediar contatos e solicitações, prestar suporte, enviar avisos operacionais e responder a pedidos de campanha.</li>
                <li>Processar pagamentos e administrar planos ou serviços quando efetivamente contratados e habilitados.</li>
                <li>Disponibilizar recursos de IA quando ativos, controlar elegibilidade e limites de uso e gerar respostas às perguntas enviadas.</li>
                <li>Manter a segurança, prevenir fraude e abuso, cumprir obrigações legais e regulatórias e exercer direitos em processos administrativos ou judiciais.</li>
              </ul>
            </section>
            <section>
              <h2 className="text-lg font-bold">4. O que fica público?</h2>
              <p>Quando um anúncio é aprovado, informações da ave e uma localização aproximada, como bairro e cidade, podem ser exibidas publicamente para ajudar na busca. Telefone, e-mail, endereço residencial completo e número da anilha não devem ser incluídos no conteúdo público do anúncio.</p>
              <p><strong>Atenção às fotografias:</strong> as imagens de aves enviadas para os anúncios são armazenadas em um espaço de arquivos configurado para acesso público por URL. Portanto, qualquer pessoa que tenha o endereço da imagem poderá visualizá-la ou compartilhá-la. Envie somente fotografias da ave; não envie documentos, rostos, placas, telas ou imagens que revelem informações pessoais.</p>
              <p>O anúncio passa por análise antes de ser publicado. A aprovação não garante localização ou recuperação da ave. A autorização e as informações apresentadas no formulário devem ser lidas antes do envio; dúvidas ou pedidos de retirada podem ser encaminhados ao canal de privacidade.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">5. Bases e condições do tratamento</h2>
              <p>Os dados necessários para criar a conta, receber e administrar o anúncio e responder a uma solicitação são tratados conforme a base legal aplicável a cada finalidade, que pode incluir execução de procedimentos solicitados pelo titular, cumprimento de obrigação legal ou regulatória e legítimo interesse, quando cabível e após avaliação. Dados ou imagens destinados à divulgação pública serão tratados observando a necessidade de transparência e a autorização específica quando exigida. Não usamos o aceite desta política como consentimento genérico para finalidades incompatíveis.</p>
              <p>Mensagens promocionais e marketing, quando oferecidos, devem ter escolha separada, opcional e revogável; não são condição para o cadastro gratuito nem para a análise do anúncio.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">6. Com quem os dados podem ser compartilhados?</h2>
              <p>Os dados podem ser processados por fornecedores de infraestrutura necessários ao funcionamento do Avespet, como hospedagem da aplicação, banco de dados, autenticação e armazenamento de arquivos, além de fornecedores de comunicação ou divulgação quando uma funcionalidade solicitada exigir esse uso. Esses fornecedores devem atuar conforme instruções e responsabilidades contratuais aplicáveis.</p>
              <p>Quando uma campanha paga for solicitada, informações necessárias à configuração e mensuração da divulgação poderão ser compartilhadas com plataformas de mídia, após apresentação das condições específicas da campanha. A solicitação de orçamento, por si só, não inicia campanha nem autoriza cobrança.</p>
              <p>As integrações identificadas no código incluem Supabase (autenticação, banco de dados e arquivos), Vercel (hospedagem e entrega da aplicação), Resend (envio de e-mails) e Google Gemini (somente quando a IA generativa estiver habilitada e o usuário autorizar o envio). A utilização efetiva, os papéis contratuais, suboperadores e regiões devem ser confirmados nos painéis e contratos de cada fornecedor antes da publicação definitiva desta política.</p>
              <p>Na IA generativa, a mensagem digitada, até seis interações recentes e o contexto informado sobre a ave podem ser enviados ao Google Gemini para gerar a resposta. O aviso exibido no próprio recurso informa que, no plano gratuito do provedor, mensagens e contexto recente podem ser usados pelo Google para melhorar seus produtos. Não envie nomes completos, contatos, senhas, documentos ou informações sensíveis. A funcionalidade exige declaração de que o usuário tem 18 anos ou mais e concordância específica; se não concordar, o assistente local continua disponível.</p>
              <p>Campanhas em plataformas de mídia podem envolver compartilhamento de dados estritamente necessários à execução e mensuração da campanha solicitada, conforme as condições apresentadas antes da contratação. A solicitação de orçamento, isoladamente, não autoriza publicação de dados pessoais nem inicia campanha ou cobrança.</p>
              <p>Esta página ainda não apresenta uma lista contratual completa de operadores, suboperadores, países de armazenamento ou prazos específicos de cada fornecedor. Esses dados devem ser confirmados e mantidos atualizados conforme contratos e configurações efetivamente utilizados.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">7. Armazenamento, segurança e retenção</h2>
              <p>Adotamos medidas técnicas e administrativas destinadas a proteger os dados contra acessos não autorizados e situações acidentais ou ilícitas, incluindo controles de acesso, autenticação, políticas de banco de dados e proteção de segredos no servidor. Nenhum sistema é completamente livre de riscos. A existência de uma medida técnica não elimina a necessidade de revisão, monitoramento e resposta a incidentes.</p>
              <p>Os dados são mantidos pelo tempo necessário às finalidades do serviço, à segurança, ao cumprimento de obrigações legais e ao exercício regular de direitos. Prazos concretos variam conforme a categoria, a finalidade e as obrigações aplicáveis; após o encerramento da finalidade, os dados poderão ser eliminados, anonimizados ou mantidos quando houver fundamento legal para conservação.</p>
              <p>O criador deve inserir apenas dados de clientes, fornecedores e outras pessoas que sejam necessários à gestão de sua atividade e deve possuir legitimidade para fazê-lo. O usuário deve evitar inserir dados sensíveis ou informações excessivas de terceiros em campos livres, mensagens ou recursos de IA.</p>
              <p>Rascunhos de cadastro podem permanecer temporariamente no navegador utilizado para permitir a conclusão do fluxo. Evite usar dispositivo compartilhado e encerre sua sessão ao terminar. Não armazenamos a senha da conta no rascunho do anúncio.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">8. Seus direitos</h2>
              <p>Nos termos da legislação aplicável, você pode solicitar confirmação da existência de tratamento, acesso, correção, anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade, portabilidade quando aplicável, informação sobre compartilhamentos, revisão de decisões automatizadas quando cabível, oposição e revogação de consentimento, observadas as condições legais.</p>
              <p>Para exercer seus direitos, escreva para <a className="font-semibold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a>, descrevendo sua solicitação. Poderemos pedir informações razoáveis para confirmar sua identidade e proteger sua conta.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">9. Crianças e adolescentes</h2>
              <p>O Avespet é direcionado a criadores e responsáveis por aves. A funcionalidade de IA generativa exige que a pessoa declare ter 18 anos ou mais antes de autorizar o envio de mensagens ao Google Gemini. Para as demais funcionalidades, a elegibilidade e eventual participação de crianças e adolescentes devem observar a legislação aplicável, a representação ou assistência cabível e o melhor interesse da criança ou adolescente. Se identificarmos tratamento inadequado, poderemos limitar o recurso e adotar medidas de proteção.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">10. Comunicações e preferências</h2>
              <p>Mensagens necessárias à conta, segurança, confirmação, recuperação de acesso, suporte e funcionamento do serviço podem ser enviadas como comunicações operacionais. Conteúdos promocionais, novidades e newsletter devem possuir escolha separada e opcional, quando disponibilizados, e o usuário poderá alterar suas preferências ou solicitar interrupção pelo canal de contato. O descadastro de marketing não impede o envio de avisos essenciais.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">11. Solicitações e exercício de direitos</h2>
              <p>Para solicitar acesso, correção, informação sobre compartilhamentos, eliminação, oposição ou outro direito previsto na LGPD, escreva para <a className="font-semibold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a>. Informe o e-mail da conta, descreva o pedido e, se possível, indique a funcionalidade relacionada. O Avespet poderá solicitar confirmação proporcional de identidade para evitar divulgação indevida. A resposta observará os prazos e condições da legislação aplicável; algumas informações poderão ser conservadas quando houver obrigação ou outra hipótese legal.</p>
            </section>
            <section>
              <h2 className="text-lg font-bold">12. Alterações nesta política</h2>
              <p>Esta política poderá ser atualizada para refletir mudanças no Avespet, em suas operações ou na legislação. A versão vigente será disponibilizada nesta página, com a data de atualização.</p>
            </section>
            <section className="rounded-xl p-4" style={{ background: TEMA_PUBLICO.verdeClaro }}>
              <h2 className="flex items-center gap-2 text-lg font-bold"><Mail size={18}/> Contato sobre privacidade</h2>
              <p>NEBULA CLW LTDA — CNPJ 67.073.285/0001-61</p>
              <p><a className="font-bold underline" href={`mailto:${EMAIL_PRIVACIDADE}`}>{EMAIL_PRIVACIDADE}</a></p>
              <p>Rua Celestino Marinelli, 10 — Parque São Domingos, São Paulo/SP — CEP 05126-120.</p>
            </section>
          </div>
        </CartaoPublico>
        <p className="mt-5 text-xs leading-5" style={{ color: TEMA_PUBLICO.texto }}>Documento informativo de privacidade. A publicação final deve ser acompanhada de revisão jurídica e da conferência das práticas, fornecedores, prazos de retenção e fluxos efetivamente ativos no Avespet.</p>
      </PaginaPublica>
    </main>
  );
}
