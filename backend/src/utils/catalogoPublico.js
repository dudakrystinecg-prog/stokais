import Catalog from '../models/Catalog.js';
import User from '../models/User.js';
import { temRecurso } from '../config/planos.js';

const lojaLegada = (dono) => {
  const exibirInstagramCatalogo = Boolean(dono.loja?.exibirInstagramCatalogo);
  return {
    nome: dono.loja?.nome || dono.nome,
    whatsapp: dono.loja?.whatsapp || '', telefone: dono.loja?.telefone || '',
    instagram: exibirInstagramCatalogo ? dono.loja?.instagram || '' : '',
    exibirInstagramCatalogo,
    descricao: dono.loja?.descricao || '', mensagemDestaque: dono.loja?.mensagemDestaque || '',
    estiloCapa: dono.loja?.estiloCapa || 'essencial', capaUrl: dono.loja?.capaUrl || '',
    corTema: dono.loja?.corTema || '#00D4FF', logoUrl: dono.loja?.logoUrl || '',
  };
};

export const resolverCatalogoPublico = async (slug) => {
  let catalogo = await Catalog.findOne({ slug, ativo: true }).lean();
  let dono = catalogo ? await User.findById(catalogo.dono).lean() : null;

  // Compatibilidade: lojas que ainda não abriram a nova gestão continuam no link antigo.
  if (!dono) {
    dono = await User.findOne({ slug, catalogoAtivo: true }).lean();
    if (!dono) return null;
    catalogo = null;
  }
  if (!temRecurso(dono, 'catalogo') || dono.catalogoAtivo === false) return null;

  const loja = lojaLegada(dono);
  if (catalogo && !catalogo.padrao) Object.assign(loja, {
    nome: catalogo.nome, descricao: catalogo.descricao, mensagemDestaque: catalogo.mensagemDestaque,
    estiloCapa: catalogo.estiloCapa, capaUrl: catalogo.capaUrl, corTema: catalogo.corTema,
  });

  const filtroProdutos = {
    dono: dono._id, visivelNoCatalogo: true, quantidadeEstoque: { $gt: 0 }, arquivado: { $ne: true },
  };
  if (catalogo?.modoProdutos === 'selecionados') filtroProdutos._id = { $in: catalogo.produtos || [] };

  return { dono, catalogo, loja, filtroProdutos };
};
