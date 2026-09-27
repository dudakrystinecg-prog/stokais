import User from '../models/User.js';
import Product from '../models/Product.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { usuarioPublico } from '../utils/helpers.js';
import { ehNivelValido } from '../config/planos.js';
import { formatarCNPJ } from '../utils/documentos.js';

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
    const { tipo, diasExtras, pagoAte } = req.body;
    const usuario = await User.findById(req.params.id);
    if (!usuario) return res.status(404).json({ erro: 'Usuário não encontrado.' });

    if (tipo) usuario.plano.tipo = tipo;
    if (pagoAte) usuario.plano.pagoAte = new Date(pagoAte);
    // Nível do plano (essencial/profissional) — libera o programa Parceiro.
    if (req.body.nivel && ehNivelValido(req.body.nivel)) usuario.plano.nivel = req.body.nivel;

    if (diasExtras) {
      const agora = new Date();
      const base =
        usuario.plano.pagoAte && usuario.plano.pagoAte > agora ? usuario.plano.pagoAte : agora;
      if (usuario.plano.tipo !== 'vitalicio') {
        usuario.plano.tipo = 'ativo';
        usuario.plano.pagoAte = new Date(base.getTime() + Number(diasExtras) * 24 * 60 * 60 * 1000);
      }
    }

    await usuario.save();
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

    const { status, aptoReceber } = req.body;
    if (status && ['ativo', 'recusado', 'pendente', 'nenhum'].includes(status)) {
      usuario.parceiro.status = status;
      if (status === 'ativo' && !usuario.parceiro.aprovadoEm) usuario.parceiro.aprovadoEm = new Date();
    }
    if (typeof aptoReceber === 'boolean') usuario.parceiro.aptoReceber = aptoReceber;

    await usuario.save();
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
