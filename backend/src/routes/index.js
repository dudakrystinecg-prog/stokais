import express from 'express';

import { protegido, somenteAdmin, assinaturaAtiva, requerRecurso } from '../middleware/auth.js';
import { uploadProduto, uploadGaleria, uploadFotosProduto, uploadCapaCatalogo } from '../middleware/upload.js';
import { bloquearEntradasPerigosas } from '../middleware/segurancaEntrada.js';

import * as auth from '../controllers/authController.js';
import * as produtos from '../controllers/productController.js';
import * as produtosLote from '../controllers/productBatchController.js';
import * as stats from '../controllers/statsController.js';
import * as vendas from '../controllers/salesController.js';
import * as vendasCarrinho from '../controllers/cartSalesController.js';
import * as publico from '../controllers/publicController.js';
import * as galeria from '../controllers/galleryController.js';
import * as comunidade from '../controllers/communityController.js';
import * as admin from '../controllers/adminController.js';
import * as clientes from '../controllers/clientController.js';
import * as gastos from '../controllers/expenseController.js';
import * as parceiro from '../controllers/partnerController.js';
import * as inicio from '../controllers/homeController.js';
import * as financeiro from '../controllers/financeController.js';
import * as pedidos from '../controllers/orderController.js';
import * as cadastros from '../controllers/registryController.js';
import * as compras from '../controllers/purchaseController.js';
import * as pagamentos from '../controllers/paymentController.js';
import * as tutoriais from '../controllers/tutorialController.js';
import * as caixa from '../controllers/cashFlowController.js';
import * as catalogos from '../controllers/catalogController.js';
import * as servicos from '../controllers/serviceController.js';
import {
  limiteLogin, limiteCadastro, limiteTrocaSenha, limiteContadores, limiteCheckout, limite2FA,
} from '../middleware/limites.js';

const router = express.Router();

/* ============================================================
   ROTAS PÚBLICAS - qualquer pessoa acessa, sem login
   ============================================================ */
router.post('/auth/cadastrar', limiteCadastro, auth.cadastrar);
router.post('/auth/login', limiteLogin, auth.login);
router.post('/auth/2fa/login', limite2FA, auth.confirmarLogin2FA);
router.post('/auth/logout', auth.logout);
router.post('/pagamentos/webhook', pagamentos.receberWebhook);
router.get('/publico/cadastro', publico.situacaoDoCadastro);
router.get('/publico/catalogo/:slug', publico.catalogoPublico);
router.get('/publico/catalogo/:slug/meta', publico.metaTagsCatalogo);
router.get('/publico/catalogo/:slug/og.jpg', publico.imagemPreviaCatalogo);
router.post('/publico/catalogo/:slug/visita', limiteContadores, publico.registrarVisita);
router.post('/publico/catalogo/:slug/pedido', limiteContadores, publico.registrarPedido);
router.get('/publico/orcamentos/:token', limiteContadores, servicos.verOrcamentoPublico);
router.post('/publico/orcamentos/:token/resposta', limiteContadores, servicos.responderOrcamentoPublico);

/* ============================================================
   ROTAS PRIVADAS - precisam de login (o "protegido" e o porteiro)
   ============================================================ */
router.get('/auth/eu', protegido, auth.meusDados);
router.put('/auth/perfil', protegido, auth.atualizarPerfil);
router.post('/auth/perfil/capa', protegido, uploadCapaCatalogo.single('capa'), bloquearEntradasPerigosas, auth.atualizarCapaCatalogo);
router.delete('/auth/perfil/capa', protegido, auth.removerCapaCatalogo);
router.put('/auth/senha', protegido, limiteTrocaSenha, auth.trocarSenha);
router.post('/auth/2fa/preparar', protegido, somenteAdmin, limite2FA, auth.preparar2FA);
router.post('/auth/2fa/ativar', protegido, somenteAdmin, limite2FA, auth.ativar2FA);
router.post('/auth/2fa/desativar', protegido, somenteAdmin, limite2FA, auth.desativar2FA);
router.post('/pagamentos/checkout', protegido, limiteCheckout, pagamentos.criarCheckout);
router.get('/pagamentos/meus', protegido, pagamentos.meusPagamentos);

// --- Produtos (o upload.single('foto') recebe a imagem enviada) ---
router.get('/produtos', protegido, assinaturaAtiva, produtos.listarProdutos);
router.post('/produtos', protegido, assinaturaAtiva, uploadProduto.single('foto'), bloquearEntradasPerigosas, produtos.criarProduto);
router.post('/produtos/importar/validar', protegido, assinaturaAtiva, requerRecurso('importacao'), produtosLote.validarImportacao);
router.post('/produtos/importar', protegido, assinaturaAtiva, requerRecurso('importacao'), produtosLote.importarProdutos);
router.put('/produtos/lote', protegido, assinaturaAtiva, produtosLote.atualizarProdutosEmLote);
router.get('/produtos/resumo', protegido, assinaturaAtiva, produtos.resumoProdutos);
router.get('/produtos/:id', protegido, assinaturaAtiva, produtos.buscarProduto);
router.get('/produtos/:id/detalhes', protegido, assinaturaAtiva, produtos.detalhesProduto);
router.put('/produtos/:id', protegido, assinaturaAtiva, uploadProduto.single('foto'), bloquearEntradasPerigosas, produtos.atualizarProduto);
router.post('/produtos/:id/fotos', protegido, assinaturaAtiva, uploadFotosProduto.array('fotos', 4), bloquearEntradasPerigosas, produtos.adicionarFotosProduto);
router.delete('/produtos/:id/fotos/:fotoId', protegido, assinaturaAtiva, produtos.removerFotoProduto);
router.delete('/produtos/:id', protegido, assinaturaAtiva, produtos.excluirProduto);
router.put('/produtos/:id/arquivar', protegido, assinaturaAtiva, produtos.arquivarProduto);
router.post('/produtos/:id/vender', protegido, assinaturaAtiva, vendasCarrinho.registrarVendaCarrinho);
router.post('/produtos/:id/repor', protegido, assinaturaAtiva, produtos.reporEstoque);
router.post('/produtos/:id/movimentar', protegido, assinaturaAtiva, produtos.movimentarEstoque);

// --- Clientes ---
router.get('/clientes', protegido, assinaturaAtiva, clientes.listarClientes);
router.post('/clientes', protegido, assinaturaAtiva, requerRecurso('organizacao'), clientes.criarCliente);
router.get('/clientes/:id', protegido, assinaturaAtiva, clientes.buscarCliente);
router.put('/clientes/:id', protegido, assinaturaAtiva, requerRecurso('organizacao'), clientes.atualizarCliente);
router.delete('/clientes/:id', protegido, assinaturaAtiva, requerRecurso('organizacao'), clientes.excluirCliente);

// --- Cadastros auxiliares: categorias, fornecedores, canais e pagamentos ---
router.get('/cadastros', protegido, assinaturaAtiva, cadastros.listarCadastros);
router.post('/cadastros/:tipo', protegido, assinaturaAtiva, cadastros.criarCadastro);
router.put('/cadastros/:tipo/:id', protegido, assinaturaAtiva, cadastros.atualizarCadastro);
router.delete('/cadastros/:tipo/:id', protegido, assinaturaAtiva, cadastros.excluirCadastro);

// --- Pedidos do catálogo ---
router.get('/pedidos', protegido, assinaturaAtiva, requerRecurso('catalogo'), pedidos.listarPedidos);
router.put('/pedidos/:id/status', protegido, assinaturaAtiva, requerRecurso('catalogo'), pedidos.atualizarStatusPedido);
router.delete('/pedidos/:id', protegido, assinaturaAtiva, requerRecurso('catalogo'), pedidos.excluirPedido);

// --- Serviços, orçamentos e ordens de serviço ---
router.get('/servicos', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.listarServicos);
router.post('/servicos', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.criarServico);
router.put('/servicos/:id', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.atualizarServico);
router.delete('/servicos/:id', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.excluirServico);
router.get('/orcamentos', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.listarOrcamentos);
router.post('/orcamentos', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.criarOrcamento);
router.put('/orcamentos/:id', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.atualizarOrcamento);
router.put('/orcamentos/:id/status', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.atualizarStatusOrcamento);
router.post('/orcamentos/:id/link', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.criarLinkOrcamento);
router.delete('/orcamentos/:id/link', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.revogarLinkOrcamento);
router.post('/orcamentos/:id/ordem-servico', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.criarOrdemDoOrcamento);
router.delete('/orcamentos/:id', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.excluirOrcamento);
router.get('/ordens-servico', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.listarOrdens);
router.put('/ordens-servico/:id', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.atualizarOrdem);
router.put('/ordens-servico/:id/status', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.atualizarStatusOrdem);
router.post('/ordens-servico/:id/converter-venda', protegido, assinaturaAtiva, requerRecurso('servicos'), servicos.converterOrdemEmVenda);

// --- Gastos operacionais ---
router.get('/gastos', protegido, assinaturaAtiva, requerRecurso('organizacao'), gastos.listarGastos);
router.post('/gastos', protegido, assinaturaAtiva, requerRecurso('organizacao'), gastos.criarGasto);
router.put('/gastos/:id', protegido, assinaturaAtiva, requerRecurso('organizacao'), gastos.atualizarGasto);
router.delete('/gastos/:id', protegido, assinaturaAtiva, requerRecurso('organizacao'), gastos.excluirGasto);

// --- Compras de estoque e contas a pagar ---
router.get('/compras', protegido, assinaturaAtiva, compras.listarCompras);
router.post('/compras', protegido, assinaturaAtiva, compras.criarCompra);
router.post('/compras/:id/pagamentos', protegido, assinaturaAtiva, compras.registrarPagamentoCompra);
router.delete('/compras/:id', protegido, assinaturaAtiva, compras.cancelarCompra);

// --- Dashboard ---
router.get('/inicio', protegido, assinaturaAtiva, inicio.resumoInicio);
router.get('/financeiro', protegido, assinaturaAtiva, requerRecurso('analises'), financeiro.resumoFinanceiro);
router.patch('/financeiro/preferencias', protegido, assinaturaAtiva, requerRecurso('analises'), caixa.atualizarPreferencias);
router.get('/financeiro/extrato', protegido, assinaturaAtiva, requerRecurso('analises'), caixa.extratoConsolidado);
router.get('/financeiro/lancamentos', protegido, assinaturaAtiva, requerRecurso('analises'), caixa.listarLancamentos);
router.post('/financeiro/lancamentos', protegido, assinaturaAtiva, requerRecurso('analises'), caixa.criarLancamento);
router.put('/financeiro/lancamentos/:id', protegido, assinaturaAtiva, requerRecurso('analises'), caixa.atualizarLancamento);
router.delete('/financeiro/lancamentos/:id', protegido, assinaturaAtiva, requerRecurso('analises'), caixa.excluirLancamento);
router.get('/estatisticas', protegido, assinaturaAtiva, stats.estatisticas);
router.get('/catalogo/estatisticas', protegido, assinaturaAtiva, stats.estatisticasCatalogo);
router.get('/catalogos', protegido, assinaturaAtiva, requerRecurso('catalogo'), catalogos.listarCatalogos);
router.post('/catalogos', protegido, assinaturaAtiva, requerRecurso('catalogo'), catalogos.criarCatalogo);
router.put('/catalogos/:id', protegido, assinaturaAtiva, requerRecurso('catalogo'), catalogos.atualizarCatalogo);
router.delete('/catalogos/:id', protegido, assinaturaAtiva, requerRecurso('catalogo'), catalogos.excluirCatalogo);
router.post('/catalogos/:id/capa', protegido, assinaturaAtiva, requerRecurso('catalogo'), uploadCapaCatalogo.single('capa'), bloquearEntradasPerigosas, catalogos.atualizarCapa);
router.delete('/catalogos/:id/capa', protegido, assinaturaAtiva, requerRecurso('catalogo'), catalogos.removerCapa);

// --- Balanço mensal / histórico de vendas ---
router.get('/vendas/balanco', protegido, assinaturaAtiva, vendas.balancoMensal);
router.get('/vendas/relatorio', protegido, assinaturaAtiva, requerRecurso('analises'), vendas.relatorioMensal);
router.get('/vendas/evolucao', protegido, assinaturaAtiva, requerRecurso('analises'), vendas.evolucaoMensal);
router.get('/vendas/meses', protegido, assinaturaAtiva, vendas.mesesComVendas);
router.post('/vendas', protegido, assinaturaAtiva, vendasCarrinho.registrarVendaCarrinho);
router.post('/vendas/:id/pagamentos/:parteId/receber', protegido, assinaturaAtiva, vendas.registrarRecebimento);
router.delete('/vendas/:id', protegido, assinaturaAtiva, vendas.excluirVenda);

// --- Galeria compartilhada ---
router.get('/galeria', protegido, galeria.listarGaleria);
router.post('/galeria', protegido, uploadGaleria.single('imagem'), bloquearEntradasPerigosas, galeria.criarItemGaleria);
router.post('/galeria/:id/copiar', protegido, galeria.contarCopia);
router.delete('/galeria/:id', protegido, galeria.excluirItemGaleria);

// --- Tutoriais (leitura autenticada; escrita só admin) ---
router.get('/tutoriais', protegido, tutoriais.listarTutoriais);
router.get('/tutoriais/:id', protegido, tutoriais.buscarTutorial);
router.post('/tutoriais', protegido, somenteAdmin, tutoriais.criarTutorial);
router.put('/tutoriais/:id', protegido, somenteAdmin, tutoriais.atualizarTutorial);
router.delete('/tutoriais/:id', protegido, somenteAdmin, tutoriais.excluirTutorial);

// --- Comunidade (grupos oficiais + do parceiro que indicou) ---
router.get('/comunidade', protegido, comunidade.listarGrupos);
router.post('/comunidade', protegido, somenteAdmin, comunidade.criarGrupo);
router.put('/comunidade/:id', protegido, somenteAdmin, comunidade.atualizarGrupo);
router.delete('/comunidade/:id', protegido, somenteAdmin, comunidade.excluirGrupo);

// --- Programa Parceiro (Nível 2) ---
router.get('/parceiro', protegido, assinaturaAtiva, requerRecurso('parceiro'), parceiro.meuParceiro);
router.post('/parceiro/solicitar', protegido, assinaturaAtiva, requerRecurso('parceiro'), parceiro.solicitarParceiro);
router.post('/parceiro/grupos', protegido, assinaturaAtiva, requerRecurso('parceiro'), parceiro.criarGrupoParceiro);
router.put('/parceiro/grupos/:id', protegido, assinaturaAtiva, requerRecurso('parceiro'), parceiro.atualizarGrupoParceiro);
router.delete('/parceiro/grupos/:id', protegido, assinaturaAtiva, requerRecurso('parceiro'), parceiro.excluirGrupoParceiro);

/* ============================================================
   ROTAS DE ADMINISTRADOR
   ============================================================ */
router.get('/admin/usuarios', protegido, somenteAdmin, admin.listarUsuarios);
router.put('/admin/usuarios/:id/plano', protegido, somenteAdmin, admin.alterarPlano);
router.get('/admin/parceiros', protegido, somenteAdmin, admin.listarParceiros);
router.put('/admin/parceiros/:id', protegido, somenteAdmin, admin.atualizarParceiro);
router.get('/admin/resumo', protegido, somenteAdmin, admin.resumoGeral);
router.get('/admin/pagamentos', protegido, somenteAdmin, admin.listarPagamentos);
router.get('/admin/auditoria', protegido, somenteAdmin, admin.listarAuditoria);

export default router;
