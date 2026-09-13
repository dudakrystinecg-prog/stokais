import mongoose from 'mongoose';
import dns from 'dns';

/**
 * Algumas redes tem um DNS que recusa a consulta especial (SRV) que o
 * MongoDB Atlas usa. Quando isso acontece, o erro e "querySrv ECONNREFUSED".
 * Esta função detecta o problema e troca para um DNS público automaticamente.
 */
const garantirDns = async (uri) => {
  if (!uri.startsWith('mongodb+srv://')) return; // so o Atlas usa SRV

  const hostname = new URL(uri).hostname;
  const alvo = `_mongodb._tcp.${hostname}`;
  const alternativas = [
    ['8.8.8.8', '8.8.4.4'], // Google
    ['1.1.1.1', '1.0.0.1'], // Cloudflare
  ];

  try {
    await dns.promises.resolveSrv(alvo);
    return; // o DNS padrão funciona, não mexe em nada
  } catch {
    /* segue para as alternativas */
  }

  for (const servidores of alternativas) {
    try {
      dns.setServers(servidores);
      await dns.promises.resolveSrv(alvo);
      console.log(`ℹ️  DNS padrão indisponível. Usando ${servidores[0]}.`);
      return;
    } catch {
      /* tenta o próximo */
    }
  }
  // Se nenhum funcionar, deixa o erro original aparecer no connect abaixo.
};

/** Conecta na "despensa" (banco de dados). */
export const conectarBanco = async () => {
  try {
    await garantirDns(process.env.MONGO_URI || '');
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`✅ MongoDB conectado: ${conn.connection.host}`);
    console.log(`   Banco: ${conn.connection.name}`);
  } catch (erro) {
    console.error('❌ Erro ao conectar no MongoDB:', erro.message);
    console.error('   Rode "npm run testar-banco" para um diagnóstico detalhado.');
    process.exit(1);
  }
};
