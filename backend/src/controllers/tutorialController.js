import mongoose from 'mongoose';
import Tutorial, { CATEGORIAS_TUTORIAL } from '../models/Tutorial.js';
import { regexDeBusca } from '../utils/helpers.js';
import { textoSeguro } from '../utils/normalizacao.js';
import { urlHttpValida } from '../utils/links.js';

const erro400 = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

/**
 * Valida e normaliza os campos do tutorial (whitelist — nada de mass assignment).
 * `parcial` = true no PUT: só valida os campos enviados.
 */
const montarDados = (body, { parcial = false } = {}) => {
  const dados = {};

  const exigirTexto = (campo, limite, rotulo) => {
    if (body[campo] === undefined) {
      if (parcial) return;
      throw erro400(`Informe ${rotulo}.`);
    }
    const valor = campo === 'conteudo' ? String(body[campo] ?? '').trim() : textoSeguro(body[campo], limite);
    if (!valor) throw erro400(`Informe ${rotulo}.`);
    dados[campo] = valor;
  };

  exigirTexto('titulo', 160, 'o título');
  exigirTexto('resumo', 400, 'o resumo');
  exigirTexto('conteudo', undefined, 'o conteúdo');

  if (body.categoria !== undefined) {
    if (!CATEGORIAS_TUTORIAL.includes(body.categoria)) throw erro400('Categoria inválida.');
    dados.categoria = body.categoria;
  } else if (!parcial) {
    throw erro400('Informe a categoria.');
  }

  if (body.tempoLeitura !== undefined) {
    const n = Number(body.tempoLeitura);
    if (!Number.isInteger(n) || n < 1) throw erro400('O tempo de leitura deve ser um número inteiro de minutos maior que zero.');
    dados.tempoLeitura = n;
  } else if (!parcial) {
    throw erro400('Informe o tempo de leitura.');
  }

  if (body.videoUrl !== undefined) {
    const u = textoSeguro(body.videoUrl, 500);
    if (u && !urlHttpValida(u)) throw erro400('O link do vídeo é inválido.');
    dados.videoUrl = u;
  }
  if (body.imagemUrl !== undefined) {
    const u = textoSeguro(body.imagemUrl, 500);
    if (u && !urlHttpValida(u)) throw erro400('O link da imagem é inválido.');
    dados.imagemUrl = u;
  }
  if (body.publicado !== undefined) {
    if (typeof body.publicado !== 'boolean') throw erro400('O status de publicação é inválido.');
    dados.publicado = body.publicado;
  }
  if (body.destaque !== undefined) {
    if (typeof body.destaque !== 'boolean') throw erro400('O destaque é inválido.');
    dados.destaque = body.destaque;
  }
  if (body.ordem !== undefined) {
    const n = Number(body.ordem);
    if (!Number.isFinite(n)) throw erro400('A ordem é inválida.');
    dados.ordem = n;
  }
  return dados;
};

/**
 * GET /api/tutoriais
 * Usuário comum vê só publicados; admin pode usar ?todos=true para ver rascunhos.
 * Filtros: ?busca= e ?categoria=. Ordena por destaque, ordem e data.
 */
export const listarTutoriais = async (req, res, next) => {
  try {
    const ehAdmin = Boolean(req.user?.isAdmin);
    const filtro = {};
    if (!(ehAdmin && req.query.todos === 'true')) filtro.publicado = true;
    if (req.query.categoria) {
      if (!CATEGORIAS_TUTORIAL.includes(req.query.categoria)) return res.status(400).json({ erro: 'Categoria inválida.' });
      filtro.categoria = req.query.categoria;
    }
    if (req.query.busca) {
      const rx = regexDeBusca(req.query.busca);
      filtro.$or = [{ titulo: rx }, { resumo: rx }, { conteudo: rx }];
    }
    const tutoriais = await Tutorial.find(filtro).sort({ destaque: -1, ordem: 1, createdAt: -1 }).lean();
    res.json({ tutoriais });
  } catch (erro) { next(erro); }
};

/** GET /api/tutoriais/:id — comum só acessa publicado. */
export const buscarTutorial = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    const tutorial = await Tutorial.findById(req.params.id).lean();
    if (!tutorial) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    if (!tutorial.publicado && !req.user?.isAdmin) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    res.json({ tutorial });
  } catch (erro) { next(erro); }
};

/** POST /api/tutoriais — somente admin. */
export const criarTutorial = async (req, res, next) => {
  try {
    const dados = montarDados(req.body, { parcial: false });
    const tutorial = await Tutorial.create(dados);
    res.status(201).json({ tutorial, mensagem: 'Tutorial criado!' });
  } catch (erro) { next(erro); }
};

/** PUT /api/tutoriais/:id — somente admin. */
export const atualizarTutorial = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    const dados = montarDados(req.body, { parcial: true });
    const tutorial = await Tutorial.findByIdAndUpdate(req.params.id, dados, { new: true, runValidators: true });
    if (!tutorial) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    res.json({ tutorial, mensagem: 'Tutorial atualizado!' });
  } catch (erro) { next(erro); }
};

/** DELETE /api/tutoriais/:id — somente admin. */
export const excluirTutorial = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    const tutorial = await Tutorial.findByIdAndDelete(req.params.id);
    if (!tutorial) return res.status(404).json({ erro: 'Tutorial não encontrado.' });
    res.json({ mensagem: 'Tutorial removido.' });
  } catch (erro) { next(erro); }
};
