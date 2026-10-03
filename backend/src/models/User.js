import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

/**
 * FICHA DO USUÁRIO
 * Cada pessoa que se cadastra vira um documento com este formato.
 */
const userSchema = new mongoose.Schema(
  {
    nome: { type: String, required: [true, 'O nome é obrigatório'], trim: true, maxlength: 120 },
    email: {
      type: String,
      required: [true, 'O e-mail é obrigatório'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    // A senha NUNCA e guardada em texto puro - so o "embaralhado" (hash).
    senha: { type: String, required: true, minlength: 8, maxlength: 128, select: false },

    // ---------- PERFIL DA LOJA (funcionalidade 6) ----------
    loja: {
      nome: { type: String, default: '', maxlength: 120 },
      whatsapp: { type: String, default: '', maxlength: 30 },
      telefone: { type: String, default: '', maxlength: 30 },
      instagram: { type: String, default: '', maxlength: 80 },
      exibirInstagramCatalogo: { type: Boolean, default: false },
      descricao: { type: String, default: '', maxlength: 1000 },
      mensagemDestaque: { type: String, default: '', maxlength: 120 },
      estiloCapa: {
        type: String,
        enum: ['essencial', 'ofertas', 'novidades'],
        default: 'essencial',
      },
      capaUrl: { type: String, default: '', maxlength: 2048 },
      capaId: { type: String, default: '', select: false },
      // Cor de destaque do catálogo público e do PDF (as telas internas não mudam).
      corTema: {
        type: String,
        default: '#00D4FF',
        match: [/^#[0-9A-Fa-f]{6}$/, 'Cor inválida. Use o formato #RRGGBB.'],
      },
      logoUrl: { type: String, default: '', maxlength: 2048 },
    },

    // Endereço único do catálogo público: /catalogo/<slug>
    slug: { type: String, unique: true, index: true },
    catalogoAtivo: { type: Boolean, default: true },

    // ---------- PREFERÊNCIAS (Bloco A, item 5) ----------
    metaLucroMensal: { type: Number, default: 0, min: 0 }, // 0 = sem meta definida
    diasProdutoParado: { type: Number, default: 30, min: 1, max: 365 },

    // ---------- MODELO DE NEGÓCIO (funcionalidade futura) ----------
    plano: {
      tipo: {
        type: String,
        enum: ['gratuito', 'teste', 'ativo', 'vitalicio', 'expirado'],
        default: 'teste',
      },
      // Qual plano (nível). O mais alto libera o programa Parceiro. Ver config/planos.js.
      nivel: { type: String, default: 'essencial' },
      inicioTeste: { type: Date, default: Date.now },
      fimTeste: { type: Date },
      diasConcedidos: { type: Number, default: 30 },
      pagoAte: { type: Date },
      numeroUsuario: { type: Number }, // 1, 2, 3... para saber quem são os 100 primeiros
    },

    // ---------- PROGRAMA PARCEIRO (Nível 2 — C2) ----------
    parceiro: {
      status: { type: String, enum: ['nenhum', 'pendente', 'ativo', 'recusado'], default: 'nenhum' },
      aptoReceber: { type: Boolean, default: false }, // o admin libera antes de qualquer pagamento
      cnpj: { type: String, default: '' },
      regulamentoVersao: { type: String, default: '' },
      regulamentoAceitoEm: { type: Date },
      regulamentoIp: { type: String, default: '' },
      solicitadoEm: { type: Date },
      aprovadoEm: { type: Date },
    },

    // ---------- INDICAÇÕES ----------
    codigoIndicacao: { type: String, unique: true, index: true },
    indicadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    totalIndicacoes: { type: Number, default: 0 },
    diasBonus: { type: Number, default: 0 },
    // Marcos (3/5/10) já concedidos, para não repetir. E créditos de upgrade
    // de plano ganhos por indicação, aplicados quando os planos entrarem.
    marcosResgatados: { type: [Number], default: [] },
    bonusUpgradeMeses: { type: Number, default: 0 },

    isAdmin: { type: Boolean, default: false },

    // Incrementado ao trocar a senha para invalidar todos os tokens anteriores.
    versaoSessao: { type: Number, default: 0, min: 0, select: false },

    doisFatores: {
      ativo: { type: Boolean, default: false },
      segredo: { type: String, default: '', select: false },
      segredoPendente: { type: String, default: '', select: false },
      codigosRecuperacao: { type: [String], default: [], select: false },
      ativadoEm: { type: Date },
    },

    // Prova do aceite dado no cadastro. Contas anteriores continuam validas;
    // novos aceites usam as versoes definidas em config/legal.js.
    aceiteLegal: {
      termosVersao: { type: String, default: '' },
      privacidadeVersao: { type: String, default: '' },
      aceitoEm: { type: Date },
      ip: { type: String, default: '', maxlength: 100 },
    },

    // Preferência do financeiro: considerar lançamentos manuais marcados como
    // "impactaLucro" no resultado (lucro). Padrão desligado para não mudar números.
    incluirLancamentosManuaisNoLucro: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Antes de salvar: embaralha a senha se ela mudou.
userSchema.pre('save', async function (next) {
  if (!this.isModified('senha')) return next();
  this.senha = await bcrypt.hash(this.senha, 10);
  next();
});

// Compara a senha digitada no login com a embaralhada.
userSchema.methods.conferirSenha = function (senhaDigitada) {
  return bcrypt.compare(senhaDigitada, this.senha);
};

// Diz se a pessoa ainda pode usar o sistema.
userSchema.methods.temAcesso = function () {
  const hoje = new Date();
  if (this.plano.tipo === 'gratuito') return true;
  if (this.plano.tipo === 'vitalicio') return true;
  if (this.plano.tipo === 'ativo' && this.plano.pagoAte && this.plano.pagoAte > hoje) return true;
  if (this.plano.tipo === 'teste' && this.plano.fimTeste && this.plano.fimTeste > hoje) return true;
  return false;
};

export default mongoose.model('User', userSchema);
