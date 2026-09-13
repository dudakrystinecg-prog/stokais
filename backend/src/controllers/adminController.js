import User from '../models/User.js';
import Product from '../models/Product.js';
import { usuarioPublico } from '../utils/helpers.js';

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

    if (diasExtras) {
      const agora = new Date();
      const base =
        usuario.plano.fimTeste && usuario.plano.fimTeste > agora ? usuario.plano.fimTeste : agora;
      usuario.plano.fimTeste = new Date(base.getTime() + Number(diasExtras) * 24 * 60 * 60 * 1000);
    }

    await usuario.save();
    res.json({ usuario: usuarioPublico(usuario), mensagem: 'Plano atualizado!' });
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
