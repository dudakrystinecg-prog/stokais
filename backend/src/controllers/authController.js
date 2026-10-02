import User from '../models/User.js';
import AdminAudit from '../models/AdminAudit.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { salvarImagem, apagarImagem } from '../utils/armazenamento.js';
import {
  gerarToken, gerarCodigo, criarSlug, usuarioPublico,
  definirCookieSessao, limparCookieSessao, gerarDesafio2FA,
} from '../utils/helpers.js';
import {
  gerarSegredo2FA, validarCodigoTotp, uriTotp,
  gerarCodigosRecuperacao, normalizarCodigoRecuperacao,
  criptografarSegredo2FA, descriptografarSegredo2FA,
} from '../utils/doisFatores.js';
import { aplicarMarcosIndicacao } from '../utils/recompensas.js';
import { situacaoCadastro, conviteValido } from '../config/cadastro.js';
import { podeEnviarImagens, temRecurso } from '../config/planos.js';
import { textoSeguro } from '../utils/normalizacao.js';
import { urlHttpValida } from '../utils/links.js';
import { TERMOS_VERSAO, PRIVACIDADE_VERSAO } from '../config/legal.js';

/**
 * CADASTRO (funcionalidade 1)
 * POST /api/auth/cadastrar
 */
export const cadastrar = async (req, res, next) => {
  try {
    const { nome, email, senha, nomeLoja, whatsapp, codigoIndicacao, codigoConvite, aceiteLegal } = req.body;

    // TRAVA DE CADASTRO: conferida antes de qualquer outra coisa (ver config/cadastro.js).
    const situacao = situacaoCadastro();
    if (situacao === 'fechado') {
      return res.status(403).json({ erro: 'Os cadastros estão fechados no momento.', codigo: 'CADASTRO_FECHADO' });
    }
    if (situacao === 'convite' && !conviteValido(codigoConvite)) {
      return res.status(403).json({
        erro: 'Código de convite inválido. Confira com quem te convidou.',
        codigo: 'CONVITE_INVALIDO',
      });
    }

    if (typeof nome !== 'string' || typeof email !== 'string' || typeof senha !== 'string'
      || !nome.trim() || !email.trim() || !senha) {
      return res.status(400).json({ erro: 'Preencha nome, e-mail e senha.' });
    }
    if ([nomeLoja, whatsapp, codigoIndicacao, codigoConvite].some((valor) => valor !== undefined && typeof valor !== 'string')) {
      return res.status(400).json({ erro: 'Os dados do cadastro estão em formato inválido.' });
    }
    if (senha.length < 8 || senha.length > 128) {
      return res.status(400).json({ erro: 'A senha precisa ter entre 8 e 128 caracteres.' });
    }
    if (aceiteLegal !== true) {
      return res.status(400).json({ erro: 'Leia e aceite os Termos de Uso e a Política de Privacidade para criar sua conta.' });
    }

    const nomeSeguro = textoSeguro(nome, 120);
    const nomeLojaSeguro = textoSeguro(nomeLoja || nome, 120);
    const whatsappSeguro = textoSeguro(whatsapp, 30);
    const emailNormalizado = email.trim().toLowerCase().slice(0, 254);
    if (!nomeSeguro || !nomeLojaSeguro) return res.status(400).json({ erro: 'Informe um nome válido.' });
    if (!/^\S+@\S+\.\S+$/.test(emailNormalizado)) {
      return res.status(400).json({ erro: 'Informe um e-mail válido.' });
    }

    const jaExiste = await User.findOne({ email: emailNormalizado });
    if (jaExiste) {
      return res.status(400).json({ erro: 'Esse e-mail já está cadastrado.' });
    }

    // Qual o número desta pessoa na fila? (para a regra dos 100 primeiros)
    const totalUsuarios = await User.countDocuments();
    const numeroUsuario = totalUsuarios + 1;
    const diasTeste = Number(process.env.TRIAL_DIAS_PADRAO || 15);

    const fimTeste = new Date();
    fimTeste.setDate(fimTeste.getDate() + diasTeste);

    // Quem indicou esta pessoa?
    let quemIndicou = null;
    if (codigoIndicacao) {
      quemIndicou = await User.findOne({ codigoIndicacao: codigoIndicacao.trim().toLowerCase() });
    }

    // Monta um endereço único para o catálogo público.
    const base = criarSlug(nomeLojaSeguro || nomeSeguro) || 'loja';
    let slug = base;
    while (await User.findOne({ slug })) slug = `${base}-${gerarCodigo().slice(0, 4)}`;

    const usuario = await User.create({
      nome: nomeSeguro,
      email: emailNormalizado,
      senha,
      slug,
      codigoIndicacao: gerarCodigo(),
      indicadoPor: quemIndicou?._id || null,
      loja: { nome: nomeLojaSeguro, whatsapp: whatsappSeguro },
      // Administradores são promovidos somente pelo comando seguro no terminal.
      isAdmin: false,
      plano: { tipo: 'teste', inicioTeste: new Date(), fimTeste, diasConcedidos: diasTeste, numeroUsuario },
      aceiteLegal: {
        termosVersao: TERMOS_VERSAO,
        privacidadeVersao: PRIVACIDADE_VERSAO,
        aceitoEm: new Date(),
        ip: String(req.ip || '').slice(0, 100),
      },
    });

    // Recompensa de indicação (Nível 1): marcos de 3 / 5 / 10 indicados.
    // Ver os valores em config/programaIndicacao.js.
    if (quemIndicou) {
      quemIndicou.totalIndicacoes += 1;
      aplicarMarcosIndicacao(quemIndicou);
      await quemIndicou.save();
    }

    definirCookieSessao(res, gerarToken(usuario));
    res.status(201).json({
      usuario: usuarioPublico(usuario),
      mensagem: `Conta criada! Você tem ${diasTeste} dias de teste grátis.`,
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * LOGIN
 * POST /api/auth/login
 */
export const login = async (req, res, next) => {
  try {
    const { email, senha } = req.body;
    if (typeof email !== 'string' || typeof senha !== 'string' || !email.trim() || !senha) {
      return res.status(400).json({ erro: 'Informe e-mail e senha.' });
    }
    if (senha.length > 128) return res.status(400).json({ erro: 'E-mail ou senha incorretos.' });

    // "+senha" porque no modelo ela vem escondida por padrão.
    const usuario = await User.findOne({ email: email.trim().toLowerCase() }).select('+senha +versaoSessao');
    if (!usuario || !(await usuario.conferirSenha(senha))) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }

    if (usuario.doisFatores?.ativo) {
      return res.json({ requer2FA: true, desafio: gerarDesafio2FA(usuario) });
    }

    definirCookieSessao(res, gerarToken(usuario));
    res.json({ usuario: usuarioPublico(usuario) });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/auth/eu - devolve os dados de quem esta logado. */
export const meusDados = async (req, res) => {
  res.json({ usuario: usuarioPublico(req.user) });
};

/** POST /api/auth/logout - apaga a sessão deste navegador, mesmo se ela já expirou. */
export const logout = (req, res) => {
  limparCookieSessao(res);
  res.json({ mensagem: 'Sessão encerrada.' });
};

const usuarioCom2FA = (id) => User.findById(id)
  .select('+senha +versaoSessao +doisFatores.segredo +doisFatores.segredoPendente +doisFatores.codigosRecuperacao');

const conferirCodigo2FA = async (usuario, codigo) => {
  const segredo = descriptografarSegredo2FA(usuario.doisFatores.segredo);
  if (validarCodigoTotp(segredo, codigo)) return { valido: true, recuperacao: false };
  const normalizado = normalizarCodigoRecuperacao(codigo);
  if (!normalizado) return { valido: false, recuperacao: false };
  const hashes = usuario.doisFatores.codigosRecuperacao || [];
  for (let indice = 0; indice < hashes.length; indice += 1) {
    if (await bcrypt.compare(normalizado, hashes[indice])) return { valido: true, recuperacao: true, indice };
  }
  return { valido: false, recuperacao: false };
};

/** POST /api/auth/2fa/login - segunda etapa depois de e-mail e senha. */
export const confirmarLogin2FA = async (req, res, next) => {
  try {
    let dados;
    try {
      dados = jwt.verify(String(req.body.desafio || ''), process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({ erro: 'A verificação expirou. Entre com sua senha novamente.' });
    }
    if (dados.tipo !== 'login_2fa') return res.status(401).json({ erro: 'Verificação inválida.' });
    const usuario = await usuarioCom2FA(dados.id);
    if (!usuario || !usuario.doisFatores.ativo
      || Number(dados.versaoSessao || 0) !== Number(usuario.versaoSessao || 0)) {
      return res.status(401).json({ erro: 'Verificação inválida ou expirada.' });
    }
    const resultado = await conferirCodigo2FA(usuario, req.body.codigo);
    if (!resultado.valido) return res.status(401).json({ erro: 'Código inválido. Confira no aplicativo autenticador.' });
    if (resultado.recuperacao) {
      usuario.doisFatores.codigosRecuperacao.splice(resultado.indice, 1);
      await usuario.save();
      await AdminAudit.create({
        admin: usuario._id, alvoUsuario: usuario._id, acao: 'codigo_recuperacao_usado',
        ip: req.ip || '', userAgent: String(req.get('user-agent') || '').slice(0, 300),
      });
    }
    definirCookieSessao(res, gerarToken(usuario));
    res.json({ usuario: usuarioPublico(usuario) });
  } catch (erro) { next(erro); }
};

/** POST /api/auth/2fa/preparar - gera segredo, mas só ativa depois de confirmar um código. */
export const preparar2FA = async (req, res, next) => {
  try {
    const usuario = await usuarioCom2FA(req.user._id);
    if (!usuario || !(await usuario.conferirSenha(String(req.body.senhaAtual || '')))) {
      return res.status(401).json({ erro: 'Senha atual incorreta.' });
    }
    if (usuario.doisFatores.ativo) return res.status(409).json({ erro: 'A autenticação em duas etapas já está ativa.' });
    const segredo = gerarSegredo2FA();
    usuario.doisFatores.segredoPendente = criptografarSegredo2FA(segredo);
    await usuario.save();
    const uri = uriTotp({ segredo, email: usuario.email });
    const qrCode = await QRCode.toDataURL(uri, { width: 260, margin: 1, errorCorrectionLevel: 'M' });
    res.json({ segredo, qrCode });
  } catch (erro) { next(erro); }
};

/** POST /api/auth/2fa/ativar - confirma o QR e entrega códigos de recuperação uma única vez. */
export const ativar2FA = async (req, res, next) => {
  try {
    const usuario = await usuarioCom2FA(req.user._id);
    const segredoProtegido = usuario?.doisFatores?.segredoPendente;
    if (!segredoProtegido) return res.status(400).json({ erro: 'Inicie novamente a configuração em duas etapas.' });
    const segredo = descriptografarSegredo2FA(segredoProtegido);
    if (!validarCodigoTotp(segredo, req.body.codigo)) {
      return res.status(401).json({ erro: 'Código inválido. Confira o horário do celular e tente novamente.' });
    }
    const codigos = gerarCodigosRecuperacao();
    usuario.doisFatores.ativo = true;
    usuario.doisFatores.segredo = segredoProtegido;
    usuario.doisFatores.segredoPendente = '';
    usuario.doisFatores.codigosRecuperacao = await Promise.all(
      codigos.map((codigo) => bcrypt.hash(normalizarCodigoRecuperacao(codigo), 10))
    );
    usuario.doisFatores.ativadoEm = new Date();
    usuario.versaoSessao = Number(usuario.versaoSessao || 0) + 1;
    await usuario.save();
    await AdminAudit.create({
      admin: usuario._id, alvoUsuario: usuario._id, acao: '2fa_ativado',
      ip: req.ip || '', userAgent: String(req.get('user-agent') || '').slice(0, 300),
    });
    definirCookieSessao(res, gerarToken(usuario));
    res.json({ usuario: usuarioPublico(usuario), codigosRecuperacao: codigos });
  } catch (erro) { next(erro); }
};

/** POST /api/auth/2fa/desativar - exige senha e código atual. */
export const desativar2FA = async (req, res, next) => {
  try {
    const usuario = await usuarioCom2FA(req.user._id);
    if (!usuario?.doisFatores?.ativo) return res.status(400).json({ erro: 'A autenticação em duas etapas não está ativa.' });
    if (!(await usuario.conferirSenha(String(req.body.senhaAtual || '')))) {
      return res.status(401).json({ erro: 'Senha atual incorreta.' });
    }
    const resultado = await conferirCodigo2FA(usuario, req.body.codigo);
    if (!resultado.valido) return res.status(401).json({ erro: 'Código de verificação inválido.' });
    usuario.doisFatores.ativo = false;
    usuario.doisFatores.segredo = '';
    usuario.doisFatores.segredoPendente = '';
    usuario.doisFatores.codigosRecuperacao = [];
    usuario.doisFatores.ativadoEm = undefined;
    usuario.versaoSessao = Number(usuario.versaoSessao || 0) + 1;
    await usuario.save();
    await AdminAudit.create({
      admin: usuario._id, alvoUsuario: usuario._id, acao: '2fa_desativado',
      ip: req.ip || '', userAgent: String(req.get('user-agent') || '').slice(0, 300),
    });
    definirCookieSessao(res, gerarToken(usuario));
    res.json({ usuario: usuarioPublico(usuario), mensagem: 'Autenticação em duas etapas desativada.' });
  } catch (erro) { next(erro); }
};

/** PUT /api/auth/perfil - atualiza o perfil da loja (funcionalidade 6). */
export const atualizarPerfil = async (req, res, next) => {
  try {
    const { nome, loja, catalogoAtivo } = req.body;
    const usuario = req.user;

    if (nome !== undefined) {
      const nomeSeguro = textoSeguro(nome, 100);
      if (!nomeSeguro) return res.status(400).json({ erro: 'Informe um nome válido.' });
      usuario.nome = nomeSeguro;
    }
    if (catalogoAtivo !== undefined && typeof catalogoAtivo !== 'boolean') {
      return res.status(400).json({ erro: 'Status do catálogo inválido.' });
    }
    if (typeof catalogoAtivo === 'boolean') usuario.catalogoAtivo = catalogoAtivo;

    // Preferências (Bloco A, item 5): meta de lucro e dias para "produto parado".
    if (req.body.metaLucroMensal !== undefined) {
      const meta = Number(String(req.body.metaLucroMensal).replace(',', '.'));
      usuario.metaLucroMensal = Number.isFinite(meta) && meta > 0 ? meta : 0;
    }
    if (req.body.diasProdutoParado !== undefined) {
      const dias = parseInt(req.body.diasProdutoParado, 10);
      if (Number.isFinite(dias)) usuario.diasProdutoParado = Math.min(365, Math.max(1, dias));
    }

    if (loja !== undefined && (!loja || typeof loja !== 'object' || Array.isArray(loja))) {
      return res.status(400).json({ erro: 'Dados da loja em formato inválido.' });
    }
    if (loja) {
      // A cor vai parar no estilo da página pública: so aceita #RRGGBB, nada mais.
      if (loja.corTema !== undefined) {
        let cor = String(loja.corTema).trim();
        if (/^#?[0-9a-f]{3}$/i.test(cor)) {
          cor = `#${cor.replace('#', '').split('').map((c) => c + c).join('')}`;
        }
        if (!/^#[0-9a-f]{6}$/i.test(cor)) {
          return res.status(400).json({ erro: 'Cor inválida. Use o formato #RRGGBB, por exemplo #00D4FF.' });
        }
        loja.corTema = cor.toUpperCase();
      }

      if (loja.estiloCapa !== undefined && !['essencial', 'ofertas', 'novidades'].includes(loja.estiloCapa)) {
        return res.status(400).json({ erro: 'Estilo de capa inválido.' });
      }
      const permitidos = ['nome', 'whatsapp', 'telefone', 'instagram', 'descricao', 'mensagemDestaque', 'estiloCapa', 'corTema', 'logoUrl'];
      const limites = { nome: 120, whatsapp: 30, telefone: 30, instagram: 80, descricao: 1000, mensagemDestaque: 120, estiloCapa: 30, corTema: 7, logoUrl: 2048 };
      if (permitidos.some((campo) => loja[campo] !== undefined && typeof loja[campo] !== 'string')) {
        return res.status(400).json({ erro: 'Os textos da loja estão em formato inválido.' });
      }
      permitidos.forEach((campo) => {
        if (loja[campo] !== undefined) usuario.loja[campo] = textoSeguro(loja[campo], limites[campo]);
      });
      if (usuario.loja.logoUrl && !urlHttpValida(usuario.loja.logoUrl)) {
        return res.status(400).json({ erro: 'O endereço do logo precisa começar com https:// ou http://.' });
      }
    }

    await usuario.save();
    res.json({ usuario: usuarioPublico(usuario), mensagem: 'Perfil atualizado com sucesso!' });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/auth/perfil/capa - capa opcional do catálogo público. */
export const atualizarCapaCatalogo = async (req, res, next) => {
  let novaCapa;
  try {
    if (!req.file) return res.status(400).json({ erro: 'Escolha uma imagem para a capa.' });
    if (!podeEnviarImagens(req.user) || !temRecurso(req.user, 'catalogo')) return res.status(403).json({ erro: 'A capa do catálogo está disponível a partir do plano Essencial.' });
    novaCapa = await salvarImagem(req.file.buffer, 'capas');
    const usuario = await User.findById(req.user._id).select('+loja.capaId');
    const capaAnterior = { id: usuario.loja.capaId, url: usuario.loja.capaUrl };
    usuario.loja.capaUrl = novaCapa.url;
    usuario.loja.capaId = novaCapa.id;
    await usuario.save();
    await apagarImagem(capaAnterior);
    res.json({ usuario: usuarioPublico(usuario), mensagem: 'Capa atualizada!' });
  } catch (erro) {
    if (novaCapa) await apagarImagem(novaCapa);
    next(erro);
  }
};

/** DELETE /api/auth/perfil/capa - volta aos estilos prontos. */
export const removerCapaCatalogo = async (req, res, next) => {
  try {
    const usuario = await User.findById(req.user._id).select('+loja.capaId');
    const capa = { id: usuario.loja.capaId, url: usuario.loja.capaUrl };
    usuario.loja.capaUrl = '';
    usuario.loja.capaId = '';
    await usuario.save();
    await apagarImagem(capa);
    res.json({ usuario: usuarioPublico(usuario), mensagem: 'Capa removida.' });
  } catch (erro) { next(erro); }
};

/** PUT /api/auth/senha - troca a senha. */
export const trocarSenha = async (req, res, next) => {
  try {
    const { senhaAtual, senhaNova } = req.body;
    if (typeof senhaNova !== 'string' || senhaNova.length < 8 || senhaNova.length > 128) {
      return res.status(400).json({ erro: 'A nova senha precisa ter entre 8 e 128 caracteres.' });
    }

    const usuario = await User.findById(req.user._id).select('+senha +versaoSessao');
    if (!(await usuario.conferirSenha(senhaAtual || ''))) {
      return res.status(401).json({ erro: 'A senha atual está incorreta.' });
    }

    usuario.senha = senhaNova;
    usuario.versaoSessao = Number(usuario.versaoSessao || 0) + 1;
    await usuario.save();
    definirCookieSessao(res, gerarToken(usuario));
    res.json({ mensagem: 'Senha alterada com sucesso!' });
  } catch (erro) {
    next(erro);
  }
};
