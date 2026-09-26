import GalleryImage from '../models/GalleryImage.js';
import { regexDeBusca } from '../utils/helpers.js';
import { salvarImagem, apagarImagem } from '../utils/armazenamento.js';
import { podeEnviarImagens } from '../config/planos.js';

/**
 * GALERIA COMPARTILHADA (funcionalidade 8)
 * GET /api/galeria
 */
export const listarGaleria = async (req, res, next) => {
  try {
    const { categoria, busca } = req.query;
    const filtro = { aprovado: true };
    if (categoria && categoria !== 'todas') filtro.categoria = categoria;
    if (busca) {
      const padrao = regexDeBusca(busca);
      filtro.$or = [
        { titulo: padrao },
        { legenda: padrao },
        { tags: padrao },
      ];
    }

    const itens = await GalleryImage.find(filtro).sort('-createdAt').limit(200);
    const categorias = await GalleryImage.distinct('categoria', { aprovado: true });

    res.json({ total: itens.length, itens, categorias });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/galeria - qualquer usuário logado pode contribuir. */
export const criarItemGaleria = async (req, res, next) => {
  let imagem = null;
  try {
    const { titulo, legenda, categoria, tags } = req.body;
    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ erro: 'Informe um título.' });
    }

    if (!podeEnviarImagens(req.user)) return res.status(403).json({ erro: 'O plano Grátis não inclui envio de imagens.' });
    imagem = req.file ? await salvarImagem(req.file.buffer, 'galeria') : null;

    const item = await GalleryImage.create({
      titulo: titulo.trim(),
      legenda: legenda || '',
      categoria: (categoria && categoria.trim()) || 'Geral',
      tags: tags
        ? String(tags)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
      imagemUrl: imagem?.url || '',
      imagemId: imagem?.id || '',
      enviadoPor: req.user._id,
    });

    item.imagemId = undefined;
    res.status(201).json({ item, mensagem: 'Imagem adicionada à galeria!' });
  } catch (erro) {
    if (imagem) await apagarImagem(imagem); // não deixa imagem órfã se o cadastro falhou
    next(erro);
  }
};

/** POST /api/galeria/:id/copiar - conta quantas vezes a legenda foi copiada. */
export const contarCopia = async (req, res, next) => {
  try {
    await GalleryImage.findByIdAndUpdate(req.params.id, { $inc: { copias: 1 } });
    res.json({ mensagem: 'Legenda copiada!' });
  } catch (erro) {
    next(erro);
  }
};

/** DELETE /api/galeria/:id - o autor ou o admin podem apagar. */
export const excluirItemGaleria = async (req, res, next) => {
  try {
    const item = await GalleryImage.findById(req.params.id).select('+imagemId');
    if (!item) return res.status(404).json({ erro: 'Item não encontrado.' });

    const ehDono = String(item.enviadoPor) === String(req.user._id);
    if (!ehDono && !req.user.isAdmin) {
      return res.status(403).json({ erro: 'Você só pode excluir itens que você enviou.' });
    }

    await item.deleteOne();
    await apagarImagem({ id: item.imagemId, url: item.imagemUrl }); // antes, a foto ficava esquecida no disco
    res.json({ mensagem: 'Item removido da galeria.' });
  } catch (erro) {
    next(erro);
  }
};
