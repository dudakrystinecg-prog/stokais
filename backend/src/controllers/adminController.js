import User from '../models/User.js';
import Product from '../models/Product.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import AdminAudit from '../models/AdminAudit.js';
import { usuarioPublico } from '../utils/helpers.js';
import { ehNivelValido } from '../config/planos.js';
import { formatarCNPJ } from '../utils/documentos.js';

const registrarAuditoria = (req, acao, alvoUsuario, antes, depois) => AdminAudit.create({
  admin: req.user._id,
  alvoUsuario,
  acao,
  antes,
  depois,
  ip: req.ip || '',
  userAgent: String(req.get?.('user-agent') || '').slice(0, 300),
});

/** GET /api/admin/usuarios - lista todo mundo (somente admin). */
export const listarUsuarios = async (req, res, next) => {
  try {
    const usuarios = await User.find().sort('plano.numeroUsuario');
    res.json({ total: usuarios.length, usuarios: usuarios.map(usuarioPublico) });
  } catch (erro) {
    next(erro);
  }
};

/**
 * PUT /api/admin/usuarios/:id/plano
 * O admin define quem tem acesso gratuito permanente, estende testes, etc.
 * body: { tipo: 'vitalicio' | 'ativo' | 'teste' | 'expirado', diasExtras: 30 }
 */
export const alterarPlano = async (req, res, next) => {
  try {
    const { tipo, nivel, diasExtras, pagoAte, fimTeste } = req.body;
    const usuario = await User.findById(req.params.id);
    if (!usuario) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    const antes = usuario.plano.toObject();

    const tiposPermitidos = ['gratuito', 'teste', 'ativo', 'vitalicio', 'expirado'];
    if (tipo !== undefined && !tiposPermitidos.includes(tipo)) {
      return res.status(400).json({ erro: 'Tipo de acesso inválido.' });
    }
    if (nivel !== undefined && !ehNivelValido(nivel)) {
      return res.status(400).json({ erro: 'Nível de plano inválido.' });
    }

    const lerData = (valor, rotulo) => {
      if (!valor) return null;
      const data = new Date(valor);
      if (Number.isNaN(data.getTime())) {
        const erro = new Error(`${rotulo} inválida.`);
        erro.status = 400;
        throw erro;
      }
      return data;
    };

    if (tipo !== undefined) usuario.plano.tipo = tipo;
    if (nivel !== undefined) usuario.plano.nivel = nivel;

    if (usuario.plano.tipo === 'vitalicio') {
      usuario.plano.fimTeste = undefined;
      usuario.plano.pagoAte = undefined;
    } else if (usuario.plano.tipo === 'gratuito') {
      usuario.plano.nivel = 'gratis';
      usuario.plano.fimTeste = undefined;
      usuario.plano.pagoAte = undefined;
    } else if (usuario.plano.tipo === 'teste') {
      usuario.plano.pagoAte = undefined;
      usuario.plano.fimTeste = lerData(fimTeste, 'Data final do teste')
        || usuario.plano.fimTeste
        || new Date(Date.now() + 15 * 86400000);
    } else if (usuario.plano.tipo === 'ativo') {
      usuario.plano.fimTeste = undefined;
      usuario.plano.pagoAte = lerData(pagoAte, 'Data de vencimento')
        || usuario.plano.pagoAte
        || new Date(Date.now() + 30 * 86400000);
    } else if (usuario.plano.tipo === 'expirado') {
      usuario.plano.fimTeste = undefined;
      if (pagoAte !== undefined) usuario.plano.pagoAte = lerData(pagoAte, 'Data de vencimento') || undefined;
    }

    if (diasExtras !== undefined && diasExtras !== '') {
      const dias = Number(diasExtras);
      if (!Number.isSafeInteger(dias) || dias < 1 || dias > 3650) {
        return res.status(400).json({ erro: 'Informe entre 1 e 3650 dias extras.' });
      }
      const agora = new Date();
      const base =
        usuario.plano.pagoAte && usuario.plano.pagoAte > agora ? usuario.plano.pagoAte : agora;
      if (usuario.plano.tipo !== 'vitalicio') {
        usuario.plano.tipo = 'ativo';
        usuario.plano.fimTeste = undefined;
        usuario.plano.pagoAte = new Date(base.getTime() + dias * 24 * 60 * 60 * 1000);
      }
    }

    await usuario.save();
    await registrarAuditoria(req, 'plano_alterado', usuario._id, antes, usuario.plano.toObject());
    res.json({ usuario: usuarioPublico(usuario), mensagem: 'Plano atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/admin/parceiros - solicitações e parceiros ativos. */
export const listarParceiros = async (req, res, next) => {
  try {
    const usuarios = await User.find({ 'parceiro.status': { $in: ['pendente', 'ativo', 'recusado'] } })
      .sort({ 'parceiro.solicitadoEm': -1 })
      .lean();

    res.json({
      total: usuarios.length,
      parceiros: usuarios.map((u) => ({
        id: u._id,
        nome: u.nome,
        loja: u.loja?.nome || '',
        email: u.email,
        nivel: u.plano?.nivel || 'essencial',
        status: u.parceiro?.status || 'nenhum',
        aptoReceber: !!u.parceiro?.aptoReceber,
        cnpj: u.parceiro?.cnpj ? formatarCNPJ(u.parceiro.cnpj) : '',
        regulamentoVersao: u.parceiro?.regulamentoVersao || '',
        solicitadoEm: u.parceiro?.solicitadoEm || null,
      })),
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * PUT /api/admin/parceiros/:id
 * body: { status?: 'ativo'|'recusado'|'pendente', aptoReceber?: bool }
 */
export const atualizarParceiro = async (req, res, next) => {
  try {
    const usuario = await User.findById(req.params.id);
    if (!usuario) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    const antes = {
      status: usuario.parceiro.status,
      aptoReceber: usuario.parceiro.aptoReceber,
    };

    const { status, aptoReceber } = req.body;
    if (status && ['ativo', 'recusado', 'pendente', 'nenhum'].includes(status)) {
      usuario.parceiro.status = status;
      if (status === 'ativo' && !usuario.parceiro.aprovadoEm) usuario.parceiro.aprovadoEm = new Date();
    }
    if (typeof aptoReceber === 'boolean') usuario.parceiro.aptoReceber = aptoReceber;

    await usuario.save();
    await registrarAuditoria(req, 'parceiro_alterado', usuario._id, antes, {
      status: usuario.parceiro.status,
      aptoReceber: usuario.parceiro.aptoReceber,
    });
    res.json({ mensagem: 'Parceiro atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/admin/resumo - visao geral do negócio. */
export const resumoGeral = async (req, res, next) => {
  try {
    const [totalUsuarios, totalProdutos] = await Promise.all([
      User.countDocuments(),
      Product.countDocuments(),
    ]);

    const porPlano = await User.aggregate([
      { $group: { _id: '$plano.tipo', quantidade: { $sum: 1 } } },
    ]);

    res.json({
      totalUsuarios,
      totalProdutos,
      vagasPioneirasRestantes: Math.max(
        0,
        Number(process.env.LIMITE_USUARIOS_PIONEIROS || 100) - totalUsuarios
      ),
      porPlano,
    });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/admin/pagamentos - últimos pagamentos, sem dados sensíveis do checkout. */
export const listarPagamentos = async (req, res, next) => {
  try {
    const pagamentos = await SubscriptionPayment.find()
      .sort('-createdAt')
      .limit(100)
      .populate('usuario', 'nome email loja.nome')
      .lean();
    res.json({
      pagamentos: pagamentos.map((p) => ({
        id: p._id,
        plano: p.plano,
        periodo: p.periodo,
        meses: p.meses,
        valor: p.valor,
        status: p.status,
        criadoEm: p.createdAt,
        aprovadoEm: p.aprovadoEm || null,
        acessoAte: p.acessoAte || null,
        usuario: p.usuario ? { nome: p.usuario.nome, email: p.usuario.email, loja: p.usuario.loja?.nome || '' } : null,
      })),
    });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/admin/auditoria - alterações sensíveis realizadas no painel. */
export const listarAuditoria = async (req, res, next) => {
  try {
    const registros = await AdminAudit.find()
      .sort('-createdAt')
      .limit(100)
      .populate('admin', 'nome email')
      .populate('alvoUsuario', 'nome email')
      .lean();
    res.json({ registros: registros.map((item) => ({
      id: item._id,
      acao: item.acao,
      antes: item.antes,
      depois: item.depois,
      ip: item.ip,
      criadoEm: item.createdAt,
      admin: item.admin ? { nome: item.admin.nome, email: item.admin.email } : null,
      alvo: item.alvoUsuario ? { nome: item.alvoUsuario.nome, email: item.alvoUsuario.email } : null,
    })) });
  } catch (erro) {
    next(erro);
  }
};
