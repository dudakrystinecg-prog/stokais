import User from '../models/User.js';
import Community from '../models/Community.js';
import { NIVEL_PARCEIRO } from '../config/planos.js';
import { REGULAMENTO_PARCEIRO } from '../config/regulamentoParceiro.js';
import { cnpjValido, soDigitos, formatarCNPJ } from '../utils/documentos.js';
import { textoSeguro } from '../utils/normalizacao.js';
import { linkWhatsappValido } from '../utils/links.js';

const MAX_GRUPOS = 3;

/** Resumo do Parceiro para o frontend, sem dados sensíveis demais. */
const parceiroPublico = (u) => ({
  status: u.parceiro?.status || 'nenhum',
  aptoReceber: !!u.parceiro?.aptoReceber,
  cnpj: u.parceiro?.cnpj ? formatarCNPJ(u.parceiro.cnpj) : '',
  regulamentoVersao: u.parceiro?.regulamentoVersao || '',
});

/**
 * GET /api/parceiro
 * Situação do usuário no programa + regulamento atual + grupos dele.
 */
export const meuParceiro = async (req, res, next) => {
  try {
    const u = req.user;
    const ehTopo = u.plano?.nivel === NIVEL_PARCEIRO;
    const ativo = u.parceiro?.status === 'ativo';

    const grupos = ativo ? await Community.find({ parceiro: u._id }).sort('ordem titulo').lean() : [];

    // Precisa (re)aceitar se nunca aceitou ou se o regulamento mudou de versão.
    const precisaAceitarRegulamento = u.parceiro?.regulamentoVersao !== REGULAMENTO_PARCEIRO.versao;

    res.json({
      parceiro: parceiroPublico(u),
      podeParticipar: ehTopo, // está no plano mais alto?
      nivelNecessario: NIVEL_PARCEIRO,
      regulamento: { versao: REGULAMENTO_PARCEIRO.versao, texto: REGULAMENTO_PARCEIRO.texto },
      precisaAceitarRegulamento,
      grupos,
      maxGrupos: MAX_GRUPOS,
      convite: `${(process.env.CLIENT_URL || '').replace(/\/+$/, '')}/entrar?novo=1&indicacao=${u.codigoIndicacao}`,
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * POST /api/parceiro/solicitar   body: { cnpj, aceite: true }
 * Pede para entrar no programa (ou re-aceita um regulamento novo).
 * Exige plano mais alto, CNPJ válido e aceite do regulamento.
 */
export const solicitarParceiro = async (req, res, next) => {
  try {
    const u = await User.findById(req.user._id);
    if (u.plano?.nivel !== NIVEL_PARCEIRO) {
      return res.status(403).json({ erro: 'O programa Parceiro é exclusivo do plano Profissional.' });
    }
    if (req.body.aceite !== true) {
      return res.status(400).json({ erro: 'É preciso aceitar o regulamento para participar.' });
    }
    const cnpj = soDigitos(req.body.cnpj);
    if (!cnpjValido(cnpj)) {
      return res.status(400).json({ erro: 'CNPJ inválido. Confira o número (MEI ou empresa).' });
    }

    u.parceiro.cnpj = cnpj;
    u.parceiro.regulamentoVersao = REGULAMENTO_PARCEIRO.versao;
    u.parceiro.regulamentoAceitoEm = new Date();
    u.parceiro.regulamentoIp = req.ip || '';

    // Se ainda não é ativo, entra na fila de aprovação. Se já é ativo, foi só re-aceite.
    if (u.parceiro.status !== 'ativo') {
      u.parceiro.status = 'pendente';
      u.parceiro.solicitadoEm = new Date();
    }

    await u.save();
    res.json({
      parceiro: parceiroPublico(u),
      mensagem:
        u.parceiro.status === 'ativo'
          ? 'Regulamento aceito.'
          : 'Solicitação enviada! Você receberá a aprovação em breve.',
    });
  } catch (erro) {
    next(erro);
  }
};

/* ---------------- Grupos do Parceiro (até 3) ---------------- */

const exigirParceiroAtivo = (u, res) => {
  if (u.parceiro?.status !== 'ativo') {
    res.status(403).json({ erro: 'Apenas Parceiros aprovados podem cadastrar grupos.' });
    return false;
  }
  return true;
};

/** POST /api/parceiro/grupos */
export const criarGrupoParceiro = async (req, res, next) => {
  try {
    if (!exigirParceiroAtivo(req.user, res)) return;

    const quantos = await Community.countDocuments({ parceiro: req.user._id });
    if (quantos >= MAX_GRUPOS) {
      return res.status(400).json({ erro: `Você já tem ${MAX_GRUPOS} grupos (o máximo).` });
    }
    const titulo = textoSeguro(req.body.titulo, 120);
    const link = String(req.body.link ?? '').trim();
    if (!titulo || !link) {
      return res.status(400).json({ erro: 'Informe título e link do grupo.' });
    }
    if (!linkWhatsappValido(link)) {
      return res.status(400).json({ erro: 'Informe um link de convite de grupo ou canal do WhatsApp válido.' });
    }

    const grupo = await Community.create({
      parceiro: req.user._id,
      titulo,
      descricao: textoSeguro(req.body.descricao, 500),
      link,
      tipo: req.body.tipo || 'outro',
      icone: textoSeguro(req.body.icone, 20) || '💬',
    });
    res.status(201).json({ grupo, mensagem: 'Grupo cadastrado!' });
  } catch (erro) {
    next(erro);
  }
};

/** PUT /api/parceiro/grupos/:id */
export const atualizarGrupoParceiro = async (req, res, next) => {
  try {
    if (!exigirParceiroAtivo(req.user, res)) return;
    if (req.body.link !== undefined && !linkWhatsappValido(String(req.body.link).trim())) {
      return res.status(400).json({ erro: 'Link de grupo ou canal do WhatsApp inválido.' });
    }
    const grupo = await Community.findOne({ _id: req.params.id, parceiro: req.user._id });
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });

    if (req.body.titulo !== undefined) {
      const titulo = textoSeguro(req.body.titulo, 120);
      if (!titulo) return res.status(400).json({ erro: 'Informe o título do grupo.' });
      grupo.titulo = titulo;
    }
    if (req.body.descricao !== undefined) grupo.descricao = textoSeguro(req.body.descricao, 500);
    if (req.body.link !== undefined) grupo.link = String(req.body.link).trim();
    if (req.body.tipo !== undefined) grupo.tipo = req.body.tipo;
    if (req.body.icone !== undefined) grupo.icone = textoSeguro(req.body.icone, 20);
    if (req.body.ativo !== undefined) {
      if (typeof req.body.ativo !== 'boolean') return res.status(400).json({ erro: 'O status do grupo é inválido.' });
      grupo.ativo = req.body.ativo;
    }
    await grupo.save();
    res.json({ grupo, mensagem: 'Grupo atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** DELETE /api/parceiro/grupos/:id */
export const excluirGrupoParceiro = async (req, res, next) => {
  try {
    if (!exigirParceiroAtivo(req.user, res)) return;
    const grupo = await Community.findOneAndDelete({ _id: req.params.id, parceiro: req.user._id });
    if (!grupo) return res.status(404).json({ erro: 'Grupo não encontrado.' });
    res.json({ mensagem: 'Grupo removido.' });
  } catch (erro) {
    next(erro);
  }
};
