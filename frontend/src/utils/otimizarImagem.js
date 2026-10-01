export const LADO_MAXIMO_UPLOAD = 1800;
export const TAMANHO_MAXIMO_ORIGINAL = 30 * 1024 * 1024;
export const TAMANHO_ALVO_UPLOAD = 4.5 * 1024 * 1024;

export const calcularDimensoesReduzidas = (largura, altura, ladoMaximo = LADO_MAXIMO_UPLOAD) => {
  const w = Number(largura);
  const h = Number(altura);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    throw new Error('Não foi possível identificar as dimensões da imagem.');
  }
  const escala = Math.min(1, ladoMaximo / Math.max(w, h));
  return {
    largura: Math.max(1, Math.round(w * escala)),
    altura: Math.max(1, Math.round(h * escala)),
  };
};

const carregarImagem = async (arquivo) => {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    } catch {
      // Alguns Safari/iPhone abrem HEIC pelo elemento de imagem, mas não pelo createImageBitmap.
    }
  }

  const endereco = URL.createObjectURL(arquivo);
  try {
    const imagem = new Image();
    imagem.decoding = 'async';
    imagem.src = endereco;
    await new Promise((resolve, reject) => {
      imagem.onload = resolve;
      imagem.onerror = () => reject(new Error('O navegador não conseguiu abrir esta imagem.'));
    });
    return imagem;
  } finally {
    URL.revokeObjectURL(endereco);
  }
};

const gerarBlob = (canvas, tipo, qualidade) => new Promise((resolve) => {
  canvas.toBlob(resolve, tipo, qualidade);
});

/**
 * Reduz a foto no aparelho antes do upload. O servidor ainda faz o recorte
 * quadrado e a otimização final, mas deixa de receber uma imagem enorme.
 */
export const otimizarImagemParaUpload = async (arquivo) => {
  if (!(arquivo instanceof Blob)) throw new Error('Escolha uma imagem válida.');
  if (arquivo.size > TAMANHO_MAXIMO_ORIGINAL) {
    throw new Error('A foto original é muito grande. Escolha uma imagem de até 30 MB.');
  }

  let imagem;
  try {
    imagem = await carregarImagem(arquivo);
    const larguraOriginal = imagem.naturalWidth || imagem.width;
    const alturaOriginal = imagem.naturalHeight || imagem.height;
    const { largura, altura } = calcularDimensoesReduzidas(larguraOriginal, alturaOriginal);
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Não foi possível preparar a foto neste aparelho.');
    contexto.imageSmoothingEnabled = true;
    contexto.imageSmoothingQuality = 'high';
    contexto.drawImage(imagem, 0, 0, largura, altura);

    let blob = null;
    for (const qualidade of [0.9, 0.82, 0.74]) {
      blob = await gerarBlob(canvas, 'image/webp', qualidade);
      if (blob && blob.size <= TAMANHO_ALVO_UPLOAD) break;
    }
    if (!blob) throw new Error('Não foi possível otimizar esta foto.');
    if (blob.size > 5 * 1024 * 1024) {
      throw new Error('A foto continuou grande demais mesmo após a otimização.');
    }

    const nomeBase = (arquivo.name || 'foto').replace(/\.[^.]+$/, '').slice(0, 80) || 'foto';
    return {
      arquivo: new File([blob], `${nomeBase}.webp`, { type: 'image/webp', lastModified: Date.now() }),
      larguraOriginal,
      alturaOriginal,
      largura,
      altura,
      tamanhoOriginal: arquivo.size,
      tamanhoFinal: blob.size,
    };
  } catch (erro) {
    if (erro?.message?.includes('foto') || erro?.message?.includes('imagem')) throw erro;
    throw new Error('Não foi possível ler essa foto. Tente uma imagem JPG, PNG, WebP ou HEIC.');
  } finally {
    if (typeof imagem?.close === 'function') imagem.close();
  }
};

export const formatarTamanhoImagem = (bytes) => {
  const valor = Number(bytes) || 0;
  return valor >= 1024 * 1024
    ? `${(valor / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
    : `${Math.max(1, Math.round(valor / 1024))} KB`;
};
