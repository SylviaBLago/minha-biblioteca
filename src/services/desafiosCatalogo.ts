import { formatosDoLivro, type HistoricoLeitura, type Livro } from '../types/livro';
import type { Desafio, NovoDesafio } from './metasSupabase';

/** Desafio pronto do catálogo. `criterio` diz como o app confere sozinho; 'manual' é vinculado pela pessoa. */
export interface ModeloDesafio { modelo: string; titulo: string; criterio: string; valor?: string; alvo: number; dica?: string }

export const CATALOGO: ModeloDesafio[] = [
  { modelo: 'classico', titulo: 'Ler um clássico', criterio: 'genero', valor: 'Clássicos', alvo: 1 },
  { modelo: 'generos-5', titulo: 'Ler livros de 5 gêneros diferentes', criterio: 'generos_distintos', alvo: 5 },
  { modelo: 'longo', titulo: 'Ler um livro com mais de 500 páginas', criterio: 'paginas_min', valor: '500', alvo: 1 },
  { modelo: 'curto', titulo: 'Ler um livro com menos de 150 páginas', criterio: 'paginas_max', valor: '150', alvo: 1 },
  { modelo: 'audiobook', titulo: 'Ouvir um audiobook', criterio: 'formato', valor: 'audiobook', alvo: 1 },
  { modelo: 'estante-5', titulo: 'Ler 5 livros que já estavam na estante', criterio: 'estante_antiga', alvo: 5, dica: 'Livros que você já tinha antes do ano começar.' },
  { modelo: 'serie', titulo: 'Concluir uma série', criterio: 'serie_completa', alvo: 1, dica: 'Conta quando todos os volumes cadastrados da série estão lidos.' },
  { modelo: 'todo-mes', titulo: 'Ler pelo menos um livro em cada mês', criterio: 'meses', alvo: 12 },
  { modelo: 'lancamento', titulo: 'Ler um lançamento do ano', criterio: 'publicado_no_ano', alvo: 1, dica: 'Usa o ano da edição cadastrada.' },
  { modelo: 'nao-ficcao', titulo: 'Ler um livro de não ficção', criterio: 'genero', valor: 'Não ficção', alvo: 1 },
  { modelo: 'autor-novo', titulo: 'Ler 3 autores que você nunca leu', criterio: 'autor_novo', alvo: 3 },
  { modelo: 'releitura', titulo: 'Reler um livro', criterio: 'releitura', alvo: 1 },
  { modelo: 'brasileiro', titulo: 'Ler um autor brasileiro', criterio: 'manual', alvo: 1 },
  { modelo: 'nordeste', titulo: 'Ler um livro que se passa na Bahia ou no Nordeste', criterio: 'manual', alvo: 1 },
  { modelo: 'poesia', titulo: 'Ler um livro de poesia', criterio: 'manual', alvo: 1 },
  { modelo: 'adaptacao', titulo: 'Ler um livro que virou filme ou série', criterio: 'manual', alvo: 1 },
  { modelo: 'indicacao', titulo: 'Ler um livro indicado por alguém', criterio: 'manual', alvo: 1 },
  { modelo: 'pais-novo', titulo: 'Ler um autor de um país que você nunca leu', criterio: 'manual', alvo: 1 },
  { modelo: 'estreia', titulo: 'Ler o livro de estreia de um autor', criterio: 'manual', alvo: 1 },
  { modelo: 'capa', titulo: 'Ler um livro escolhido só pela capa', criterio: 'manual', alvo: 1 },
  { modelo: 'antigo', titulo: 'Ler um livro escrito antes de 1900', criterio: 'manual', alvo: 1 },
  { modelo: 'autora', titulo: 'Ler 3 livros escritos por mulheres', criterio: 'manual', alvo: 3 },
];

/** Pacote sugerido na primeira visita ao ano. */
export const PACOTE_INICIAL = ['classico', 'generos-5', 'longo', 'curto', 'audiobook', 'estante-5', 'serie', 'todo-mes', 'nao-ficcao', 'autor-novo', 'brasileiro', 'adaptacao'];

export function novoDesafioDoModelo(m: ModeloDesafio, ano: number): NovoDesafio {
  return { ano, formato: 'lista', modelo: m.modelo, titulo: m.titulo, criterio: m.criterio, valor: m.valor ?? null, alvo: m.alvo, config: {} };
}

export const ehAutomatico = (d: Pick<Desafio, 'criterio'>) => d.criterio !== 'manual';

export interface LeituraConcluida { livro: Livro; leitura: Pick<HistoricoLeitura, 'id' | 'dataFim' | 'nota'> }

/** Todas as leituras concluídas da biblioteca, com data. */
export function leiturasConcluidas(livros: Livro[]): LeituraConcluida[] {
  return livros.flatMap(livro => (livro.historico?.length
    ? livro.historico
    : [{ id: livro.id, status: livro.status, dataFim: livro.dataFim ?? null, nota: livro.nota } as HistoricoLeitura])
    .filter(l => l.status === 'concluido' && l.dataFim)
    .map(leitura => ({ livro, leitura })));
}

export interface Resultado { feitos: number; alvo: number; completo: boolean; livros: Livro[]; detalhe?: string }

/** Confere o desafio com as leituras do ano (automáticos) ou com os livros vinculados (manuais). */
export function avaliarDesafio(d: Desafio, livros: Livro[], ano: number): Resultado {
  const todas = leiturasConcluidas(livros);
  const doAno = todas.filter(r => r.leitura.dataFim!.startsWith(String(ano)));
  const unicos = (lista: LeituraConcluida[]) => [...new Map(lista.map(r => [r.livro.id, r.livro])).values()];
  const resultado = (feitosLivros: Livro[], feitos = feitosLivros.length, detalhe?: string): Resultado =>
    ({ feitos: Math.min(feitos, d.alvo), alvo: d.alvo, completo: feitos >= d.alvo, livros: feitosLivros, detalhe });
  const numero = Number(d.valor);

  switch (d.criterio) {
    case 'genero': return resultado(unicos(doAno.filter(r => r.livro.genero === d.valor)));
    case 'generos_distintos': {
      const porGenero = new Map<string, Livro>();
      for (const r of doAno) if (r.livro.genero && !porGenero.has(r.livro.genero)) porGenero.set(r.livro.genero, r.livro);
      return resultado([...porGenero.values()], porGenero.size, [...porGenero.keys()].join(', '));
    }
    case 'paginas_min': return resultado(unicos(doAno.filter(r => (r.livro.paginas ?? 0) > numero)));
    case 'paginas_max': return resultado(unicos(doAno.filter(r => r.livro.paginas != null && r.livro.paginas < numero)));
    case 'formato': return resultado(unicos(doAno.filter(r => formatosDoLivro(r.livro).includes(d.valor as never))));
    case 'estante_antiga': return resultado(unicos(doAno.filter(r => formatosDoLivro(r.livro).length > 0 && r.livro.criadoEm && r.livro.criadoEm < `${ano}-01-01`)));
    case 'meses': {
      const meses = new Set(doAno.map(r => r.leitura.dataFim!.slice(5, 7)));
      return resultado(unicos(doAno), meses.size, meses.size ? `${meses.size} de 12 meses` : undefined);
    }
    case 'publicado_no_ano': return resultado(unicos(doAno.filter(r => r.livro.anoPublicacao === ano)));
    case 'autor_novo': {
      const antes = new Set(todas.filter(r => r.leitura.dataFim! < `${ano}-01-01`).map(r => r.livro.autor));
      const novos = new Map<string, Livro>();
      for (const r of [...doAno].sort((a, b) => a.leitura.dataFim!.localeCompare(b.leitura.dataFim!)))
        if (!antes.has(r.livro.autor) && !novos.has(r.livro.autor)) novos.set(r.livro.autor, r.livro);
      return resultado([...novos.values()]);
    }
    case 'releitura': return resultado(unicos(doAno.filter(r => todas.filter(t => t.livro.id === r.livro.id).length > 1)));
    case 'serie_completa': {
      const porSerie = new Map<string, Livro[]>();
      for (const l of livros) if (l.serieNome) porSerie.set(l.serieNome, [...(porSerie.get(l.serieNome) ?? []), l]);
      const lidos = new Set(todas.map(r => r.livro.id));
      const doAnoIds = new Set(doAno.map(r => r.livro.id));
      const series = [...porSerie].filter(([, vols]) => vols.length > 1 && vols.every(v => lidos.has(v.id)) && vols.some(v => doAnoIds.has(v.id)));
      return resultado(series.map(([, vols]) => [...vols].sort((x, y) => (y.volume ?? 0) - (x.volume ?? 0))[0]), series.length, series.map(([n]) => n).join(', '));
    }
    default: {
      const vinculados = d.vinculos.map(v => livros.find(l => l.id === v.livroId)).filter((l): l is Livro => !!l);
      return resultado(vinculados);
    }
  }
}
