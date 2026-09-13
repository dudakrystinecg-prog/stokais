import GalleryImage from '../models/GalleryImage.js';
import { regexDeBusca } from '../utils/helpers.js';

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
  try {
    const { titulo, legenda, categoria, tags } = req.body;
    if (!titulo || !titulo.trim()) {
      return res.status(400).json({ erro: 'Informe um titulo.' });
    }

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
      imagemUrl: req.file ? `/uploads/galeria/${req.file.filename}` : '',
      enviadoPor: req.user._id,
    });

    res.status(201).json({ item, mensagem: 'Imagem adicionada a galeria!' });
  } catch (erro) {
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
    const item = await GalleryImage.findById(req.params.id);
    if (!item) return res.status(404).json({ erro: 'Item não encontrado.' });

    const ehDono = String(item.enviadoPor) === String(req.user._id);
    if (!ehDono && !req.user.isAdmin) {
      return res.status(403).json({ erro: 'Você só pode excluir itens que você enviou.' });
    }

    await item.deleteOne();
    res.json({ mensagem: 'Item removido da galeria.' });
  } catch (erro) {
    next(erro);
  }
};
