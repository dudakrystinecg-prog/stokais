import Community from '../models/Community.js';

/**
 * COMUNIDADE (funcionalidade 7)
 * GET /api/comunidade - lista os grupos de WhatsApp ativos.
 */
export const listarGrupos = async (req, res, next) => {
  try {
    const grupos = await Community.find({ ativo: true }).sort('ordem titulo');
    res.json({ total: grupos.length, grupos });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/comunidade - somente admin. */
export const criarGrupo = async (req, res, next) => {
  try {
    const grupo = await Community.create(req.body);
    res.status(201).json({ grupo, mensagem: 'Grupo cadastrado!' });
  } catch (erro) {
    next(erro);
  }
};

/** PUT /api/comunidade/:id - somente admin. */
export const atualizarGrupo = async (req, res, next) => {
  try {
    const grupo = await Community.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    res.json({ grupo, mensagem: 'Grupo atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** DELETE /api/comunidade/:id - somente admin. */
export const excluirGrupo = async (req, res, next) => {
  try {
    const grupo = await Community.findByIdAndDelete(req.params.id);
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    res.json({ mensagem: 'Grupo removido.' });
  } catch (erro) {
    next(erro);
  }
};
