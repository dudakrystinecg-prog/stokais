import 'dotenv/config';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import User from '../src/models/User.js';
import Catalog from '../src/models/Catalog.js';
import { temRecurso } from '../src/config/planos.js';

/**
 * Cria o catálogo principal de contas antigas sem remover os campos legados.
 * A função é exportada para permitir testes sem abrir uma segunda conexão.
 */
export const migrarCatalogos = async ({ aplicar = false, logger = console, UserModel = User, CatalogModel = Catalog } = {}) => {
  const resumo = { usuariosAnalisados: 0, seriamCriados: 0, catalogosCriados: 0, ignorados: 0, erros: 0 };
  const usuarios = await UserModel.find().select('+loja.capaId').lean();

  for (const usuario of usuarios) {
    resumo.usuariosAnalisados += 1;
    try {
      if (!temRecurso(usuario, 'catalogo')) { resumo.ignorados += 1; continue; }
      if (await CatalogModel.exists({ dono: usuario._id, padrao: true })) { resumo.ignorados += 1; continue; }
      if (!usuario.slug) {
        resumo.erros += 1;
        logger.error(`Usuário ${usuario._id} ignorado: não possui slug.`);
        continue;
      }
      const conflito = await CatalogModel.exists({ slug: usuario.slug });
      if (conflito) {
        resumo.erros += 1;
        logger.error(`Usuário ${usuario._id} ignorado: o slug "${usuario.slug}" já pertence a outro catálogo.`);
        continue;
      }

      resumo.seriamCriados += 1;
      if (!aplicar) continue;
      await CatalogModel.create({
        dono: usuario._id,
        nome: usuario.loja?.nome || usuario.nome,
        slug: usuario.slug,
        descricao: usuario.loja?.descricao || '',
        mensagemDestaque: usuario.loja?.mensagemDestaque || '',
        estiloCapa: usuario.loja?.estiloCapa || 'essencial',
        capaUrl: usuario.loja?.capaUrl || '',
        capaId: usuario.loja?.capaId || '',
        corTema: usuario.loja?.corTema || '#00D4FF',
        ativo: usuario.catalogoAtivo !== false,
        padrao: true,
        modoProdutos: 'todos',
      });
      resumo.catalogosCriados += 1;
    } catch (erro) {
      resumo.erros += 1;
      logger.error(`Falha ao migrar usuário ${usuario._id}: ${erro.message}`);
    }
  }

  logger.log(aplicar ? 'Migração concluída.' : 'Simulação concluída; nenhum dado foi alterado.');
  logger.log(JSON.stringify(resumo, null, 2));
  return resumo;
};

const executadoDiretamente = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (executadoDiretamente) {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI não configurada.');
    process.exitCode = 1;
  } else {
    try {
      await mongoose.connect(process.env.MONGO_URI);
      await migrarCatalogos({ aplicar: process.argv.includes('--apply') });
    } catch (erro) {
      console.error('Não foi possível migrar os catálogos:', erro.message);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  }
}
