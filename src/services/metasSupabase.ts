import { supabase } from './supabase';

export type TipoMeta = 'livros' | 'paginas';
export type FormatoDesafio = 'lista' | 'alfabeto' | 'bingo' | 'cores' | 'mundo';

export interface Meta { id: string; ano: number; tipo: TipoMeta; alvo: number }

export interface VinculoDesafio { id: string; livroId: string; casa: string | null }

export interface Desafio {
  id: string;
  ano: number;
  formato: FormatoDesafio;
  modelo: string | null;
  titulo: string;
  criterio: string;
  valor: string | null;
  alvo: number;
  config: Record<string, unknown>;
  vinculos: VinculoDesafio[];
}

export type NovoDesafio = Omit<Desafio, 'id' | 'vinculos'>;

function falhar(acao: string, erro: { message: string }): never {
  throw new Error(`Não foi possível ${acao}: ${erro.message}`);
}

export async function listarMetasEDesafios(usuarioId: string, ano: number): Promise<{ metas: Meta[]; desafios: Desafio[] }> {
  const [metas, desafios] = await Promise.all([
    supabase.from('metas_leitura').select('id, ano, tipo, alvo').eq('usuario_id', usuarioId).eq('ano', ano),
    supabase.from('desafios_leitura').select('id, ano, formato, modelo, titulo, criterio, valor, alvo, config, criado_em')
      .eq('usuario_id', usuarioId).eq('ano', ano).order('criado_em'),
  ]);
  if (metas.error) falhar('carregar as metas', metas.error);
  if (desafios.error) falhar('carregar os desafios', desafios.error);
  const ids = (desafios.data ?? []).map(d => d.id as string);
  const vinculos = ids.length
    ? await supabase.from('desafios_livros').select('id, desafio_id, livro_id, casa').eq('usuario_id', usuarioId).in('desafio_id', ids)
    : { data: [], error: null };
  if (vinculos.error) falhar('carregar os livros dos desafios', vinculos.error);
  return {
    metas: (metas.data ?? []).map(m => ({ id: m.id, ano: m.ano, tipo: m.tipo as TipoMeta, alvo: m.alvo })),
    desafios: (desafios.data ?? []).map(d => ({
      id: d.id, ano: d.ano, formato: d.formato as FormatoDesafio, modelo: d.modelo, titulo: d.titulo,
      criterio: d.criterio, valor: d.valor, alvo: d.alvo, config: (d.config ?? {}) as Record<string, unknown>,
      vinculos: (vinculos.data ?? []).filter(v => v.desafio_id === d.id).map(v => ({ id: v.id, livroId: v.livro_id, casa: v.casa })),
    })),
  };
}

export async function salvarMeta(usuarioId: string, ano: number, tipo: TipoMeta, alvo: number) {
  const { error } = await supabase.from('metas_leitura')
    .upsert({ usuario_id: usuarioId, ano, tipo, alvo }, { onConflict: 'usuario_id,ano,tipo' });
  if (error) falhar('salvar a meta', error);
}

export async function removerMeta(usuarioId: string, id: string) {
  const { error } = await supabase.from('metas_leitura').delete().eq('usuario_id', usuarioId).eq('id', id);
  if (error) falhar('remover a meta', error);
}

export async function criarDesafios(usuarioId: string, desafios: NovoDesafio[]) {
  if (!desafios.length) return;
  const { error } = await supabase.from('desafios_leitura').insert(desafios.map(d => ({
    usuario_id: usuarioId, ano: d.ano, formato: d.formato, modelo: d.modelo, titulo: d.titulo.trim(),
    criterio: d.criterio, valor: d.valor, alvo: d.alvo, config: d.config,
  })));
  if (error) falhar('criar os desafios', error);
}

export async function removerDesafio(usuarioId: string, id: string) {
  const { error } = await supabase.from('desafios_leitura').delete().eq('usuario_id', usuarioId).eq('id', id);
  if (error) falhar('remover o desafio', error);
}

export async function vincularLivro(usuarioId: string, desafioId: string, livroId: string, casa: string | null = null) {
  const { error } = await supabase.from('desafios_livros').insert({ usuario_id: usuarioId, desafio_id: desafioId, livro_id: livroId, casa });
  if (error) falhar('vincular o livro', error);
}

export async function desvincularLivro(usuarioId: string, vinculoId: string) {
  const { error } = await supabase.from('desafios_livros').delete().eq('usuario_id', usuarioId).eq('id', vinculoId);
  if (error) falhar('desvincular o livro', error);
}

export async function atualizarConfigDesafio(usuarioId: string, id: string, config: Record<string, unknown>) {
  const { error } = await supabase.from('desafios_leitura').update({ config }).eq('usuario_id', usuarioId).eq('id', id);
  if (error) falhar('atualizar o desafio', error);
}

/** Coloca o livro numa casa da cartela, substituindo o que estava nela. */
export async function preencherCasa(usuarioId: string, desafioId: string, casa: string, livroId: string) {
  const { error: erroRemover } = await supabase.from('desafios_livros').delete()
    .eq('usuario_id', usuarioId).eq('desafio_id', desafioId).eq('casa', casa);
  if (erroRemover) falhar('trocar o livro da casa', erroRemover);
  await vincularLivro(usuarioId, desafioId, livroId, casa);
}

/* ---------- Lista de leituras do ano (TBR anual) ---------- */

export async function listarTbr(usuarioId: string, ano: number): Promise<string[]> {
  const { data, error } = await supabase.from('tbr_anual').select('livro_id, criado_em').eq('usuario_id', usuarioId).eq('ano', ano).order('criado_em');
  if (error) falhar('carregar a lista do ano', error);
  return (data ?? []).map(r => r.livro_id as string);
}

export async function adicionarTbr(usuarioId: string, ano: number, livroId: string) {
  const { error } = await supabase.from('tbr_anual').insert({ usuario_id: usuarioId, ano, livro_id: livroId });
  if (error) falhar('adicionar o livro à lista', error);
}

export async function removerTbr(usuarioId: string, ano: number, livroId: string) {
  const { error } = await supabase.from('tbr_anual').delete().eq('usuario_id', usuarioId).eq('ano', ano).eq('livro_id', livroId);
  if (error) falhar('tirar o livro da lista', error);
}
