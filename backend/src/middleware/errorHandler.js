/** Traduz erros técnicos em mensagens que a pessoa entende. */
export const tratarErros = (err, req, res, next) => {
  console.error('⚠️ ', err.message);

  if (err.name === 'ValidationError') {
    const mensagens = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ erro: mensagens.join(' ') });
  }
  if (err.code === 11000) {
    if (err.keyPattern?.sku) return res.status(400).json({ erro: 'Este SKU já está sendo usado em outro produto.' });
    if (err.keyPattern?.codigoBarras) return res.status(400).json({ erro: 'Este código de barras já está sendo usado.' });
    const campo = Object.keys(err.keyPattern || {})[0] || 'campo';
    return res.status(400).json({ erro: `Esse ${campo} já está em uso.` });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ erro: 'Identificador inválido.' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ erro: 'A imagem é muito grande. Envie um arquivo de até 5 MB.' });
  }

  // Erros previstos (com status, ex.: 400) têm mensagem feita para a pessoa.
  // Erros inesperados podem conter detalhes técnicos: em produção, nunca vão para a tela.
  const status = err.status || err.statusCode || 500;
  const esconder = status >= 500 && process.env.NODE_ENV === 'production';
  res.status(status).json({
    erro: esconder ? 'Algo deu errado do nosso lado. Tente de novo em instantes.' : err.message || 'Erro interno no servidor.',
    ...(err.codigo ? { codigo: err.codigo } : {}),
  });
};

export const naoEncontrado = (req, res) => {
  res.status(404).json({ erro: `Rota não encontrada: ${req.originalUrl}` });
};
