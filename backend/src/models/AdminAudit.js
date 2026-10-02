import mongoose from 'mongoose';

const adminAuditSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    alvoUsuario: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    acao: {
      type: String,
      required: true,
      enum: ['plano_alterado', 'parceiro_alterado', '2fa_ativado', '2fa_desativado', 'codigo_recuperacao_usado'],
    },
    antes: { type: mongoose.Schema.Types.Mixed, default: {} },
    depois: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: '', maxlength: 100 },
    userAgent: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true }
);

adminAuditSchema.index({ createdAt: -1 });

export default mongoose.model('AdminAudit', adminAuditSchema);
