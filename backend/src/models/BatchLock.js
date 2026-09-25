import mongoose from 'mongoose';

const batchLockSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  versao: { type: Number, default: 0 },
}, { timestamps: true });

export default mongoose.model('BatchLock', batchLockSchema);
