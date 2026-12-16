import { supabase } from './supabase';

/*
 * Scanner remoto: o celular grava cada ISBN lido em public.isbns_escaneados e o
 * notebook, logado na mesma conta, é avisado pelo Supabase Realtime. A tabela guarda
 * apenas pendências: cada registro é apagado quando é aberto ou descartado.
 * O RLS da tabela garante que cada conta só vê e recebe os próprios envios.
 */

export interface IsbnEscaneado {
  id: string;
  isbn: string;
  criadoEm: string;
}

/** Quantos ids cada lista guarda no navegador; os mais antigos são descartados. */
const LIMITE_IDS_GUARDADOS = 300;

/**
 * Conjunto de ids guardado no navegador (localStorage), para sobreviver ao recarregamento
 * da página. Se o navegador não permitir guardar, funciona só enquanto a página estiver aberta.
 */
function conjuntoGuardado(chave: string) {
  let ids: string[] = [];
  try {
    const salvo = JSON.parse(localStorage.getItem(chave) ?? '[]');
    if (Array.isArray(salvo)) ids = salvo.filter((id): id is string => typeof id === 'string');
  } catch { /* Sem acesso ao armazenamento: segue só em memória. */ }
  const conjunto = new Set(ids);
  const guardar = () => {
    try { localStorage.setItem(chave, JSON.stringify([...conjunto].slice(-LIMITE_IDS_GUARDADOS))); } catch { /* idem */ }
  };
  return {
    tem: (id: string) => conjunto.has(id),
    incluir: (id: string) => { conjunto.add(id); guardar(); },
    retirar: (id: string) => { conjunto.delete(id); guardar(); },
  };
}

/**
 * Ids enviados por este aparelho. O próprio celular também recebe o aviso do Realtime
 * e lê a fila ao recarregar; com esta lista, a janela de cadastro só abre sozinha nos
 * outros aparelhos. O id é gerado antes do envio, porque o aviso pode chegar antes da
 * resposta da gravação.
 */
const enviadosNesteAparelho = conjuntoGuardado('minha-biblioteca:isbns-enviados');

/** Ids que já abriram sozinhos neste aparelho: se o cadastro for cancelado, ficam só no painel da fila. */
const abertosNesteAparelho = conjuntoGuardado('minha-biblioteca:isbns-abertos');

export function foiEnviadoNesteAparelho(id: string): boolean {
  return enviadosNesteAparelho.tem(id);
}

export function jaAbriuNesteAparelho(id: string): boolean {
  return abertosNesteAparelho.tem(id);
}

export function marcarAbertoNesteAparelho(id: string): void {
  abertosNesteAparelho.incluir(id);
}

export async function enviarIsbnEscaneado(isbn: string): Promise<void> {
  const id = crypto.randomUUID();
  enviadosNesteAparelho.incluir(id);
  const { error } = await supabase.from('isbns_escaneados').insert({ id, isbn });
  if (error) {
    enviadosNesteAparelho.retirar(id);
    throw new Error('Não foi possível enviar o ISBN: ' + error.message);
  }
}

export async function listarIsbnsEscaneados(usuarioId: string): Promise<IsbnEscaneado[]> {
  const { data, error } = await supabase.from('isbns_escaneados')
    .select('id, isbn, criado_em').eq('usuario_id', usuarioId).order('criado_em', { ascending: true });
  if (error) throw new Error('Não foi possível carregar os livros escaneados: ' + error.message);
  return (data ?? []).map(r => ({ id: String(r.id), isbn: String(r.isbn), criadoEm: String(r.criado_em) }));
}

export async function removerIsbnEscaneado(id: string): Promise<void> {
  const { error } = await supabase.from('isbns_escaneados').delete().eq('id', id);
  if (error) throw new Error('Não foi possível retirar o ISBN da fila: ' + error.message);
}

/**
 * Avisa quando um novo ISBN entra na fila desta conta. Remoções feitas em outro
 * aparelho não chegam pelo Realtime (eventos de exclusão não podem ser filtrados);
 * por isso a fila também é recarregada quando a página volta a ficar visível.
 * Devolve a função que encerra a escuta.
 */
export function escutarIsbnsEscaneados(usuarioId: string, aoReceber: () => void): () => void {
  const canal = supabase
    .channel('isbns-escaneados-' + usuarioId)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'isbns_escaneados', filter: 'usuario_id=eq.' + usuarioId },
      () => aoReceber())
    .subscribe();
  return () => { void supabase.removeChannel(canal); };
}
