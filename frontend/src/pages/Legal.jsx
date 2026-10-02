import { Link } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import '../styles/legal.css';

const VIGENCIA = '2 de outubro de 2026';
const EMAIL = 'Stokaisapp@gmail.com';

function CabecalhoLegal({ titulo, resumo }) {
  return <>
    <header className="legal-topo">
      <Link to="/" aria-label="Voltar para o Stokais"><Logo /></Link>
      <Link className="btn btn-secundario btn-pequeno" to="/entrar">Entrar</Link>
    </header>
    <div className="legal-titulo">
      <span>DOCUMENTOS LEGAIS · VERSÃO 1.0</span>
      <h1>{titulo}</h1>
      <p>{resumo}</p>
      <small>Vigente desde {VIGENCIA}</small>
    </div>
  </>;
}

function NavegacaoLegal() {
  return <nav className="legal-navegacao" aria-label="Documentos legais">
    <Link to="/termos">Termos de Uso</Link>
    <Link to="/privacidade">Privacidade</Link>
    <Link to="/uso-aceitavel">Uso Aceitável</Link>
    <Link to="/planos-e-reembolso">Planos e reembolso</Link>
  </nav>;
}

function RodapeLegal() {
  return <footer className="legal-rodape">
    <span>© {new Date().getFullYear()} Stokais</span>
    <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
    <Link to="/">Voltar ao início</Link>
  </footer>;
}

function PaginaLegal({ titulo, resumo, children }) {
  return <div className="legal-pagina">
    <CabecalhoLegal titulo={titulo} resumo={resumo} />
    <NavegacaoLegal />
    <article className="legal-conteudo">{children}</article>
    <RodapeLegal />
  </div>;
}

export function TermosUso() {
  return <PaginaLegal titulo="Termos de Uso" resumo="As regras para criar uma conta e usar o Stokais com segurança e transparência.">
    <section><h2>1. Aceitação e responsável</h2><p>Ao criar uma conta ou usar o Stokais, você concorda com estes Termos, com a Política de Privacidade, a Política de Uso Aceitável, a Política de Planos e Reembolso e o Acordo de Tratamento de Dados abaixo. Se não concordar, não use o serviço.</p><p>O Stokais, disponível em <strong>stokais.com.br</strong>, é oferecido por <strong>Eduarda Krystine de Carvalho Guimarães</strong>, domiciliada em Niterói/RJ. Contato: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></section>
    <section><h2>2. O que é o Stokais</h2><p>O Stokais é uma ferramenta de gestão para pequenos negócios, com recursos de produtos, estoque, vendas, clientes, financeiro, catálogos, pedidos e documentos de controle.</p><ul><li>Recibos, relatórios e documentos gerados não são documentos fiscais e não substituem nota fiscal.</li><li>Lucro, margem e demais indicadores são estimativas baseadas nos dados cadastrados e não substituem orientação contábil, fiscal, jurídica ou financeira.</li><li>O Stokais não intermedeia as vendas do lojista. Pagamento, entrega, troca, garantia e atendimento são combinados diretamente entre lojista e cliente final.</li><li>O Stokais não é vendedor nem garantidor dos produtos anunciados nos catálogos.</li></ul></section>
    <section><h2>3. Cadastro e segurança da conta</h2><ol><li>Você deve ter pelo menos 18 anos e capacidade para contratar. Se agir por uma empresa, declara possuir autorização.</li><li>Os dados informados devem ser verdadeiros e atualizados.</li><li>Você deve proteger sua senha e avisar imediatamente sobre uso indevido.</li><li>A conta não pode ser vendida, cedida ou compartilhada de modo que comprometa sua segurança.</li><li>O endereço público do catálogo não pode imitar terceiros ou induzir consumidores a erro.</li></ol></section>
    <section><h2>4. Responsabilidades do lojista</h2><p>O lojista é responsável pela legalidade e veracidade de produtos, fotos, textos, marcas, preços e estoques; pelas obrigações fiscais e consumeristas do próprio negócio; pelos pagamentos, entregas, trocas e garantias; e pela base legal dos dados de clientes inseridos no sistema.</p><p>É recomendável manter cópias das informações importantes usando as ferramentas de exportação disponíveis.</p></section>
    <section><h2>5. Planos, teste e pagamento</h2><p>Novas contas recebem 15 dias de teste, sem cartão. Os planos, preços e limites vigentes são exibidos no app. O pagamento é único por período, processado pelo Mercado Pago, sem renovação automática. Leia a <Link to="/planos-e-reembolso">Política de Planos e Reembolso</Link>.</p></section>
    <section><h2>6. Conteúdo e propriedade intelectual</h2><p>A marca, o código, o layout e as funcionalidades do Stokais pertencem à responsável pelo serviço. É proibido copiar, revender, fazer engenharia reversa, contornar limites ou criar serviço derivado.</p><p>O conteúdo cadastrado continua pertencendo ao lojista. Ele concede ao Stokais licença não exclusiva e limitada à vigência da conta para armazenar, processar, otimizar e exibir esse conteúdo somente para prestar o serviço.</p></section>
    <section><h2>7. Disponibilidade e terceiros</h2><p>Buscamos manter o serviço disponível e seguro, mas podem ocorrer manutenções, atualizações e falhas de internet ou de fornecedores como Render, MongoDB Atlas, ImageKit, Mercado Pago e WhatsApp. Recursos de câmera, código de barras e instalação como aplicativo dependem do navegador e do aparelho.</p></section>
    <section><h2>8. Responsabilidade</h2><p>Na extensão permitida pela lei, o Stokais não responde por decisões tomadas com base em dados incorretos cadastrados pelo lojista, conflitos entre lojista e cliente, conteúdo de terceiros ou falhas externas. Nada nestes Termos exclui direitos ou responsabilidades que a legislação brasileira não permita limitar.</p></section>
    <section><h2>9. Suspensão e encerramento</h2><p>Podemos remover conteúdo, suspender catálogo ou encerrar conta em caso de violação destes documentos, fraude, ordem de autoridade ou risco ao serviço e a terceiros. Sempre que possível e não houver urgência, haverá aviso e oportunidade de correção. O titular pode pedir o encerramento pelo e-mail de contato; recomendamos exportar os dados antes.</p></section>
    <section><h2>10. Comunicações e alterações</h2><p>Podemos enviar avisos necessários sobre conta, pagamento, segurança e mudanças no serviço. Marketing dependerá de autorização separada. Mudanças relevantes nestes Termos serão informadas e poderão exigir novo aceite.</p></section>
    <section><h2>11. Lei e foro</h2><p>Aplicam-se as leis brasileiras. Fica eleito o foro de Niterói/RJ, preservado o direito do consumidor de usar o foro de seu domicílio. Antes de uma medida judicial, entre em contato pelo e-mail <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></section>
    <section><h2>12. Acordo de Tratamento de Dados</h2><p>Nos dados que o lojista cadastra sobre seus clientes, o <strong>lojista é o Controlador</strong> e o <strong>Stokais é o Operador</strong>. O Stokais tratará esses dados somente para armazenar, organizar, exibir, exportar e gerar relatórios conforme o uso do app.</p><h3>Obrigações do lojista</h3><ul><li>Ter base legal para tratar os dados e cadastrar somente o necessário.</li><li>Evitar dados pessoais sensíveis nos campos de observações.</li><li>Informar seus clientes e atender pedidos de acesso, correção e exclusão.</li><li>Não usar dados para spam, exposição de devedores ou cobrança abusiva.</li></ul><h3>Obrigações do Stokais</h3><ul><li>Tratar dados somente para prestar o serviço.</li><li>Manter isolamento entre contas e medidas de segurança adequadas.</li><li>Usar os fornecedores indicados na Política de Privacidade.</li><li>Comunicar incidentes relevantes e auxiliar no atendimento de titulares.</li><li>Excluir ou anonimizar os dados ao fim da conta, observadas obrigações legais.</li></ul></section>
  </PaginaLegal>;
}

export function PoliticaPrivacidade() {
  return <PaginaLegal titulo="Política de Privacidade" resumo="Como o Stokais coleta, utiliza, protege e elimina dados pessoais.">
    <section><h2>1. Controladora e contato</h2><p>A controladora dos dados do lojista é <strong>Eduarda Krystine de Carvalho Guimarães</strong>, domiciliada em Niterói/RJ. O canal para privacidade e exercício de direitos é <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></section>
    <section><h2>2. Papéis na LGPD</h2><ul><li>Para dados da conta, plano, pagamento, segurança e uso do aplicativo, o Stokais atua como Controlador.</li><li>Para dados que o lojista cadastra sobre clientes, o lojista é o Controlador e o Stokais atua como Operador.</li><li>Nos pedidos de catálogo, o lojista recebe os dados para atender o cliente; o Stokais registra o pedido e métricas necessárias ao serviço.</li></ul></section>
    <section><h2>3. Dados tratados</h2><ul><li>Nome, e-mail, senha protegida por hash, WhatsApp, loja e catálogo.</li><li>Plano, teste, pagamentos, datas, valores e identificadores do Mercado Pago — nunca dados completos de cartão.</li><li>Produtos, fotos, estoque, vendas, clientes, pedidos, serviços e lançamentos financeiros cadastrados.</li><li>Data de criação, IP, sessão, navegador e registros de segurança.</li><li>Código de indicação, vínculo de parceiro, CNPJ e aceite do regulamento, quando aplicável.</li><li>Nome, contato, documento, observações e histórico de clientes que o lojista decidir cadastrar.</li></ul></section>
    <section><h2>4. Finalidades e bases legais</h2><p>Os dados são usados para criar e manter a conta, executar o contrato, processar pagamentos, entregar funcionalidades, prestar suporte, prevenir fraude, proteger o serviço, cumprir obrigações legais e exercer direitos. Comunicações promocionais dependerão de consentimento, que poderá ser retirado.</p><p>O Stokais não vende dados pessoais e não usa dados dos clientes do lojista para publicidade própria.</p></section>
    <section><h2>5. Fornecedores e transferência internacional</h2><p>Usamos MongoDB Atlas (banco de dados), Render (hospedagem), ImageKit (imagens), Mercado Pago (pagamento) e WhatsApp/Meta (comunicação iniciada pelo usuário). Esses fornecedores podem tratar dados nos <strong>Estados Unidos</strong> e em outras regiões previstas em suas infraestruturas, com as salvaguardas contratuais e legais aplicáveis.</p></section>
    <section><h2>6. Cookies e armazenamento local</h2><p>A sessão é mantida em cookie necessário, protegido e inacessível ao JavaScript. O navegador também pode guardar preferências e o carrinho do catálogo. Não usamos cookies publicitários de terceiros atualmente. Se isso mudar, esta Política será atualizada e o consentimento será solicitado quando necessário.</p></section>
    <section><h2>7. Segurança</h2><p>Adotamos senha com hash, cookies seguros, autenticação em duas etapas para administradores, isolamento por lojista, validação no servidor, bloqueio contra injeção, limitação de tentativas, registros administrativos e cabeçalhos de segurança. Nenhum sistema é absolutamente imune; incidentes relevantes serão tratados e comunicados conforme a legislação.</p></section>
    <section><h2>8. Retenção e exclusão</h2><ul><li>Enquanto a conta existir, conservamos os dados necessários à prestação do serviço.</li><li>Após pedido de encerramento, dados da operação serão excluídos ou anonimizados em até <strong>90 dias</strong>, salvo obrigação legal ou necessidade de defesa de direitos.</li><li>Registros de pagamento serão mantidos pelos prazos fiscais e civis aplicáveis.</li><li>Registros de acesso poderão ser conservados pelo prazo legal.</li><li>Cópias técnicas residuais poderão permanecer até sua substituição regular, com acesso restrito.</li></ul></section>
    <section><h2>9. Seus direitos</h2><p>Você pode solicitar confirmação, acesso, correção, informação sobre compartilhamento, portabilidade quando aplicável, anonimização, bloqueio, exclusão, oposição e revogação de consentimento. Escreva para <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Poderemos confirmar sua identidade antes de atender.</p><p>Se você é cliente de uma loja que usa o Stokais, procure primeiro essa loja, que é a controladora dos seus dados comerciais.</p></section>
    <section><h2>10. Menores e atualizações</h2><p>O serviço não é destinado à criação de contas por menores de 18 anos. Esta Política poderá ser atualizada; mudanças relevantes serão informadas no app e poderão exigir novo aceite.</p></section>
  </PaginaLegal>;
}

export function UsoAceitavel() {
  return <PaginaLegal titulo="Política de Uso Aceitável" resumo="O que não pode ser anunciado ou realizado usando o Stokais.">
    <section><h2>1. Produtos e conteúdos proibidos</h2><p>É proibido anunciar produtos falsificados, piratas, ilegais, contrabandeados, controlados sem autorização, drogas, armas, medicamentos irregulares, conteúdo sexual explícito, discriminatório, violento ou que envolva menores inadequadamente.</p><p>Também são proibidos uso não autorizado de marcas e imagens, ofertas enganosas, produtos inexistentes, golpes, pirâmides ou promessas falsas de ganho.</p></section>
    <section><h2>2. Condutas proibidas</h2><ul><li>Fraude, lavagem de dinheiro, falsidade de identidade ou qualquer atividade ilegal.</li><li>Acessar contas, dados ou áreas administrativas sem autorização.</li><li>Usar robôs, scripts ou automações para extrair dados, sobrecarregar o serviço ou contornar planos.</li><li>Enviar código malicioso, explorar vulnerabilidades ou prejudicar a disponibilidade.</li><li>Usar dados de clientes para spam, cobrança vexatória ou exposição pública.</li><li>Abusar do teste, das indicações ou do Programa Parceiro.</li></ul></section>
    <section><h2>3. Comunidade e providências</h2><p>Grupos externos são regidos também pelas regras da plataforma correspondente e ficam sob responsabilidade de seus administradores. O Stokais poderá remover conteúdo, desativar catálogo, suspender conta e comunicar autoridades conforme a gravidade.</p><p>Denúncias e comunicações de segurança: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p></section>
  </PaginaLegal>;
}

export function PlanosReembolso() {
  return <PaginaLegal titulo="Planos, pagamento e reembolso" resumo="Preços, períodos, vencimento e direito de arrependimento.">
    <section><h2>1. Teste e plano gratuito</h2><p>Novas contas recebem <strong>15 dias de teste grátis</strong>, sem cartão. O teste é concedido uma vez por pessoa ou negócio. O plano Grátis permite até 5 produtos e fotos, com recursos básicos.</p></section>
    <section><h2>2. Planos vigentes</h2><div className="legal-tabela"><table><thead><tr><th>Plano</th><th>Mensal</th><th>Trimestral</th><th>Limite principal</th></tr></thead><tbody><tr><td>Grátis</td><td>R$ 0</td><td>—</td><td>5 produtos</td></tr><tr><td>Essencial</td><td>R$ 13,90</td><td>—</td><td>100 produtos e 1 catálogo</td></tr><tr><td>Profissional</td><td>R$ 29,90</td><td>R$ 75,90</td><td>500 produtos e 2 catálogos</td></tr><tr><td>Plus</td><td>R$ 49,90</td><td>R$ 127,00</td><td>1.500 produtos e 4 catálogos</td></tr></tbody></table></div><p>Os recursos detalhados e eventuais promoções são os exibidos no app no momento da compra. Uma alteração futura não reduz um período já pago.</p></section>
    <section><h2>3. Pagamento e liberação</h2><p>O pagamento é processado pelo Mercado Pago por Pix, cartão ou outro meio disponibilizado no checkout. O Stokais não armazena dados completos de cartão. O acesso é liberado após a confirmação do Mercado Pago.</p><p>Cada pagamento cobre 1 ou 3 meses, conforme a opção escolhida. <strong>Não existe renovação automática:</strong> ao final, a pessoa precisa realizar um novo pagamento.</p></section>
    <section><h2>4. Vencimento</h2><p>Quando o período pago ou de teste termina, os recursos pagos são bloqueados e o catálogo pode ser desativado até a renovação. Os dados não são apagados pelo simples vencimento e permanecem disponíveis conforme as regras de retenção; limitações do plano vigente podem impedir novas operações.</p></section>
    <section><h2>5. Arrependimento em 7 dias</h2><p>Quando aplicável o Código de Defesa do Consumidor, a compra feita online pode ser cancelada em até 7 dias corridos do pagamento, com reembolso integral. Solicite pelo e-mail <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. O estorno será processado pelo Mercado Pago e o prazo de crédito depende do meio utilizado.</p></section>
    <section><h2>6. Após os 7 dias</h2><p>Após esse prazo, o plano continua ativo até o fim do período comprado e não há reembolso proporcional, ressalvadas hipóteses obrigatórias por lei ou indisponibilidade relevante causada pelo Stokais, que será analisada individualmente.</p></section>
  </PaginaLegal>;
}
