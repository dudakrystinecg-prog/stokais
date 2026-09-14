import Community from '../models/Community.js';
import User from '../models/User.js';

/**
 * COMUNIDADE em dois níveis (C2)
 * GET /api/comunidade
 * Devolve os grupos OFICIAIS (todos veem) e, se a pessoa foi indicada
 * por um Parceiro ativo, também os grupos DESSE Parceiro.
 */
export const listarGrupos = async (req, res, next) => {
  try {
    const oficiais = await Community.find({ parceiro: null, ativo: true }).sort('ordem titulo').lean();

    let doParceiro = null;
    if (req.user.indicadoPor) {
      const parceiro = await User.findById(req.user.indicadoPor).select('nome loja parceiro').lean();
      if (parceiro?.parceiro?.status === 'ativo') {
        const grupos = await Community.find({ parceiro: parceiro._id, ativo: true }).sort('ordem titulo').lean();
        if (grupos.length) {
          doParceiro = { nome: parceiro.loja?.nome || parceiro.nome, grupos };
        }
      }
    }

    res.json({ oficiais, doParceiro });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/comunidade - somente admin. Cria grupo OFICIAL (parceiro fica null). */
export const criarGrupo = async (req, res, next) => {
  try {
    const { titulo, descricao, link, tipo, icone, ordem } = req.body;
    const grupo = await Community.create({ titulo, descricao, link, tipo, icone, ordem, parceiro: null });
    res.status(201).json({ grupo, mensagem: 'Grupo cadastrado!' });
  } catch (erro) {
    next(erro);
  }
};

/** PUT /api/comunidade/:id - somente admin (só grupos oficiais). */
export const atualizarGrupo = async (req, res, next) => {
  try {
    // Só os campos enviados são atualizados (undefined é ignorado pelo Mongoose).
    const campos = {};
    for (const c of ['titulo', 'descricao', 'link', 'tipo', 'icone', 'ordem', 'ativo']) {
      if (req.body[c] !== undefined) campos[c] = req.body[c];
    }
    const grupo = await Community.findOneAndUpdate({ _id: req.params.id, parceiro: null }, campos, {
      new: true,
      runValidators: true,
    });
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    res.json({ grupo, mensagem: 'Grupo atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** DELETE /api/comunidade/:id - somente admin (só grupos oficiais). */
export const excluirGrupo = async (req, res, next) => {
  try {
    const grupo = await Community.findOneAndDelete({ _id: req.params.id, parceiro: null });
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    res.json({ mensagem: 'Grupo removido.' });
  } catch (erro) {
    next(erro);
  }
};
