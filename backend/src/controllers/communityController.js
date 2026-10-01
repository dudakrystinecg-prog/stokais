import mongoose from 'mongoose';
import Community from '../models/Community.js';
import User from '../models/User.js';
import { textoSeguro } from '../utils/normalizacao.js';
import { linkWhatsappValido } from '../utils/links.js';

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
    const titulo = textoSeguro(req.body.titulo, 120);
    const link = String(req.body.link ?? '').trim();
    if (!titulo) return res.status(400).json({ erro: 'Informe o título do grupo.' });
    if (!linkWhatsappValido(link)) {
      return res.status(400).json({ erro: 'Informe um link de convite de grupo ou canal do WhatsApp válido.' });
    }
    // Whitelist explícita — nunca aceitar parceiro/demo do cliente.
    const grupo = await Community.create({
      parceiro: null,
      titulo,
      descricao: textoSeguro(req.body.descricao, 500),
      link,
      tipo: req.body.tipo, // enum validado pelo schema; default 'outro' quando ausente
      icone: textoSeguro(req.body.icone, 20) || undefined,
      ordem: Number.isFinite(Number(req.body.ordem)) ? Number(req.body.ordem) : undefined,
    });
    res.status(201).json({ grupo, mensagem: 'Grupo cadastrado!' });
  } catch (erro) {
    next(erro);
  }
};

/** PUT /api/comunidade/:id - somente admin (só grupos oficiais). */
export const atualizarGrupo = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    if (req.body.link !== undefined && !linkWhatsappValido(String(req.body.link).trim())) {
      return res.status(400).json({ erro: 'Link de grupo ou canal do WhatsApp inválido.' });
    }
    // Só os campos permitidos e enviados são atualizados (sem mass assignment).
    const campos = {};
    if (req.body.titulo !== undefined) {
      const titulo = textoSeguro(req.body.titulo, 120);
      if (!titulo) return res.status(400).json({ erro: 'Informe o título do grupo.' });
      campos.titulo = titulo;
    }
    if (req.body.descricao !== undefined) campos.descricao = textoSeguro(req.body.descricao, 500);
    if (req.body.link !== undefined) campos.link = String(req.body.link).trim();
    if (req.body.tipo !== undefined) campos.tipo = req.body.tipo;
    if (req.body.icone !== undefined) campos.icone = textoSeguro(req.body.icone, 20);
    if (req.body.ordem !== undefined) {
      const ordem = Number(req.body.ordem);
      if (!Number.isFinite(ordem)) return res.status(400).json({ erro: 'A ordem é inválida.' });
      campos.ordem = ordem;
    }
    if (req.body.ativo !== undefined) {
      if (typeof req.body.ativo !== 'boolean') return res.status(400).json({ erro: 'O status do grupo é inválido.' });
      campos.ativo = req.body.ativo;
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
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    const grupo = await Community.findOneAndDelete({ _id: req.params.id, parceiro: null });
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    res.json({ mensagem: 'Grupo removido.' });
  } catch (erro) {
    next(erro);
  }
};
