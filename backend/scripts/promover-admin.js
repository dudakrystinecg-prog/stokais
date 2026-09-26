import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/models/User.js';

const email = String(process.argv[2] || process.env.ADMIN_EMAIL || '').trim().toLowerCase();

if (!email || !email.includes('@')) {
  console.error('Uso: npm run promover-admin -- seu@email.com');
  process.exit(1);
}
if (!process.env.MONGO_URI) {
  console.error('MONGO_URI nao configurada.');
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGO_URI);
  const usuario = await User.findOneAndUpdate({ email }, { $set: { isAdmin: true } }, { new: true });
  if (!usuario) {
    console.error(`Conta nao encontrada: ${email}. Cadastre a conta antes de promove-la.`);
    process.exitCode = 1;
  } else {
    console.log(`Administrador promovido com sucesso: ${usuario.email}`);
  }
} catch (erro) {
  console.error('Nao foi possivel promover o administrador:', erro.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
