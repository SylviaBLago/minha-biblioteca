import { supabase } from './supabase';
import { codigoDoPais, PAISES_ISO } from './paises';

export interface PaisAutor { pais: string | null; fonte: 'wikidata' | 'manual' }

/** Primeiro autor do campo "autor" (antes de vírgula ou "&"), usado como chave do país. */
export function primeiroAutor(autor: string): string {
  return autor.split(',')[0].split(' & ')[0].trim();
}

export async function listarPaisesAutores(usuarioId: string): Promise<Map<string, PaisAutor>> {
  const { data, error } = await supabase.from('autores_pais').select('autor, pais, fonte').eq('usuario_id', usuarioId);
  if (error) throw new Error('Não foi possível carregar os países dos autores: ' + error.message);
  return new Map((data ?? []).map(r => [r.autor as string, { pais: r.pais as string | null, fonte: r.fonte as PaisAutor['fonte'] }]));
}

/** Grava o país do autor. Uma consulta automática nunca substitui uma correção manual. */
export async function salvarPaisAutor(usuarioId: string, autor: string, pais: string | null, fonte: PaisAutor['fonte']) {
  if (fonte === 'wikidata') {
    const { error } = await supabase.from('autores_pais').upsert({ usuario_id: usuarioId, autor, pais, fonte }, { onConflict: 'usuario_id,autor', ignoreDuplicates: true });
    if (error) throw new Error('Não foi possível guardar o país do autor: ' + error.message);
    return;
  }
  const { error } = await supabase.from('autores_pais')
    .upsert({ usuario_id: usuarioId, autor, pais, fonte, atualizado_em: new Date().toISOString() }, { onConflict: 'usuario_id,autor' });
  if (error) throw new Error('Não foi possível guardar o país do autor: ' + error.message);
}

/** Nomes antigos ou oficiais do Wikidata que correspondem a um país atual da lista. */
const HISTORICOS: Record<string, string> = {
  'reino unido da gra-bretanha e irlanda': 'Reino Unido', 'reino da gra-bretanha': 'Reino Unido', 'reino da inglaterra': 'Reino Unido', 'reino da escocia': 'Reino Unido',
  'imperio russo': 'Rússia', 'uniao sovietica': 'Rússia', 'republica socialista federativa sovietica russa': 'Rússia', 'czarado da russia': 'Rússia',
  'alemanha nazista': 'Alemanha', 'republica de weimar': 'Alemanha', 'imperio alemao': 'Alemanha', 'alemanha ocidental': 'Alemanha', 'alemanha oriental': 'Alemanha', 'reino da prussia': 'Alemanha',
  'imperio do brasil': 'Brasil', 'reino unido de portugal, brasil e algarves': 'Brasil', 'reino de portugal': 'Portugal', 'reino de franca': 'França',
  'reino de italia': 'Itália', 'reino da italia': 'Itália', 'imperio austro-hungaro': 'Áustria', 'imperio do japao': 'Japão', 'tchecoslovaquia': 'República Tcheca',
  'estados unidos da america': 'Estados Unidos', 'reino dos paises baixos': 'Holanda', 'paises baixos': 'Holanda', 'republica popular da china': 'China',
};
const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const NOME_POR_CODIGO = new Map(Object.entries(PAISES_ISO).map(([nome, codigo]) => [codigo, nome]));

function paisAtual(rotulo: string): string | null {
  const historico = HISTORICOS[normalizar(rotulo)];
  if (historico) return historico;
  const codigo = codigoDoPais(rotulo);
  return codigo === null ? null : NOME_POR_CODIGO.get(codigo) ?? null;
}

const OCUPACOES_ESCRITA = new Set(['Q36180', 'Q6625963', 'Q49757', 'Q1930187', 'Q28389', 'Q482980', 'Q4853732', 'Q11774202', 'Q191633', 'Q715301', 'Q18844224', 'Q12144794', 'Q15949613', 'Q214917', 'Q333634', 'Q4263842', 'Q201788']);

async function wikidata(parametros: Record<string, string>) {
  const resposta = await fetch('https://www.wikidata.org/w/api.php?origin=*&format=json&' + new URLSearchParams(parametros));
  const dados = await resposta.json();
  if (dados.error) throw new Error(dados.error.info ?? 'Wikidata indisponível');
  return dados;
}

/** Procura o autor no Wikidata (pessoa, de preferência escritora) e devolve o país atual da nacionalidade. */
export async function buscarPaisWikidata(autor: string): Promise<string | null> {
  const busca = autor.replace(/\./g, '. ').replace(/\s+/g, ' ').trim();
  const ids = new Set<string>();
  for (const idioma of ['pt', 'en']) {
    const r = await wikidata({ action: 'wbsearchentities', search: busca, language: idioma, uselang: idioma, type: 'item', limit: '7' });
    for (const item of r.search ?? []) ids.add(item.id);
  }
  if (!ids.size) return null;
  const { entities } = await wikidata({ action: 'wbgetentities', ids: [...ids].slice(0, 10).join('|'), props: 'claims|sitelinks' });
  type Afirmacao = { rank?: string; mainsnak: { datavalue?: { value?: { id?: string } } } };
  const valor = (a: Afirmacao) => a.mainsnak.datavalue?.value?.id;
  const candidatos = Object.values(entities as Record<string, { claims?: Record<string, Afirmacao[]>; sitelinks?: object }>)
    .filter(e => (e.claims?.P31 ?? []).some(a => valor(a) === 'Q5'))
    .map(e => ({
      escritor: (e.claims?.P106 ?? []).some(a => OCUPACOES_ESCRITA.has(valor(a) ?? '')),
      relevancia: Object.keys(e.sitelinks ?? {}).length,
      paises: (e.claims?.P27 ?? []).filter(a => a.rank !== 'deprecated').map(valor).filter((v): v is string => !!v),
    }))
    .sort((a, b) => Number(b.escritor) - Number(a.escritor) || b.relevancia - a.relevancia);
  const paises = candidatos[0]?.paises ?? [];
  if (!paises.length) return null;
  const { entities: rotulos } = await wikidata({ action: 'wbgetentities', ids: paises.join('|'), props: 'labels', languages: 'pt-br|pt|en' });
  for (const id of paises) {
    const r = (rotulos as Record<string, { labels?: Record<string, { value: string }> }>)[id]?.labels;
    const nome = r?.['pt-br']?.value ?? r?.pt?.value ?? r?.en?.value;
    const atual = nome ? paisAtual(nome) : null;
    if (atual) return atual;
  }
  return null;
}
