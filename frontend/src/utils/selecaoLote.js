/**
 * Estado de seleção múltipla (edição em massa) como Set imutável de ids.
 * Funções puras, testáveis — a página só guarda o Set no estado do React.
 */

export const alternar = (selecao, id) => {
  const novo = new Set(selecao);
  if (novo.has(id)) novo.delete(id);
  else novo.add(id);
  return novo;
};

export const selecionarTodos = (selecao, ids) => new Set([...selecao, ...ids]);

export const limpar = () => new Set();

/** Remove da seleção os ids já processados com sucesso. */
export const removerConcluidos = (selecao, idsConcluidos = []) => {
  const novo = new Set(selecao);
  idsConcluidos.forEach((id) => novo.delete(id));
  return novo;
};

/** Todos os ids visíveis (filtrados) estão selecionados? */
export const todosSelecionados = (selecao, ids = []) => ids.length > 0 && ids.every((id) => selecao.has(id));

/** Só os ids que ainda existem na lista visível continuam selecionados. */
export const manterVisiveis = (selecao, idsVisiveis = []) => {
  const visiveis = new Set(idsVisiveis);
  return new Set([...selecao].filter((id) => visiveis.has(id)));
};
