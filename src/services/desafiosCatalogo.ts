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
    case 'em_serie': return resultado(unicos(doAno.filter(r => !!r.livro.serieNome)));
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
      // Só contam livros lidos no ano do desafio.
      const lidosNoAno = new Set(doAno.map(r => r.livro.id));
      const vinculados = d.vinculos.filter(v => lidosNoAno.has(v.livroId)).map(v => livros.find(l => l.id === v.livroId)).filter((l): l is Livro => !!l);
      return resultado(vinculados);
    }
  }
}

/* ---------- Cartelas: alfabeto e bingo ---------- */

export const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const ARTIGOS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'the', 'an', 'el', 'la', 'le', 'les', 'lo']);

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Letra do livro no desafio do alfabeto: primeira letra do título sem artigo, ou do sobrenome do autor. */
export function letraDoLivro(livro: Livro, base: 'titulo' | 'autor'): string | null {
  const texto = semAcento(base === 'autor' ? (livro.autor.split(/[,&]| e /)[0] ?? '') : livro.titulo).toLowerCase();
  const palavras = texto.split(/[^a-z0-9]+/).filter(Boolean);
  const palavra = base === 'autor' ? palavras[palavras.length - 1] : (palavras.length > 1 && ARTIGOS.has(palavras[0]) ? palavras[1] : palavras[0]);
  const letra = palavra?.match(/[a-z]/)?.[0];
  return letra ? letra.toUpperCase() : null;
}

export interface Casa { chave: string; livro: Livro | null; manual: boolean; vinculoId?: string }

/** Monta as 26 letras: livros vinculados à mão primeiro, depois as leituras do ano em ordem de conclusão. */
export function montarAlfabeto(d: Desafio, livros: Livro[], ano: number): Casa[] {
  const base = d.valor === 'autor' ? 'autor' : 'titulo';
  const casas = new Map<string, Casa>();
  const usados = new Set<string>();
  const lidosNoAno = new Set(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => r.livro.id));
  for (const v of d.vinculos) {
    const livro = lidosNoAno.has(v.livroId) ? livros.find(l => l.id === v.livroId) : undefined;
    if (v.casa && livro) { casas.set(v.casa, { chave: v.casa, livro, manual: true, vinculoId: v.id }); usados.add(livro.id); }
  }
  const doAno = leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano)))
    .sort((a, b) => a.leitura.dataFim!.localeCompare(b.leitura.dataFim!));
  for (const { livro } of doAno) {
    const letra = letraDoLivro(livro, base);
    if (letra && !casas.has(letra) && !usados.has(livro.id)) { casas.set(letra, { chave: letra, livro, manual: false }); usados.add(livro.id); }
  }
  return LETRAS.map(l => casas.get(l) ?? { chave: l, livro: null, manual: false });
}

export interface TemaBingo { texto: string; criterio?: string; valor?: string }

export const TEMAS_BINGO: TemaBingo[] = [
  { texto: 'Um clássico', criterio: 'genero', valor: 'Clássicos' },
  { texto: 'Mais de 500 páginas', criterio: 'paginas_min', valor: '500' },
  { texto: 'Menos de 150 páginas', criterio: 'paginas_max', valor: '150' },
  { texto: 'Um audiobook', criterio: 'formato', valor: 'audiobook' },
  { texto: 'Um ebook', criterio: 'formato', valor: 'ebook' },
  { texto: 'Fantasia', criterio: 'genero', valor: 'Fantasia' },
  { texto: 'Terror', criterio: 'genero', valor: 'Terror' },
  { texto: 'Policial ou mistério', criterio: 'genero', valor: 'Policial e mistério' },
  { texto: 'Ficção científica', criterio: 'genero', valor: 'Ficção científica' },
  { texto: 'Um romance', criterio: 'genero', valor: 'Romântico' },
  { texto: 'Não ficção', criterio: 'genero', valor: 'Não ficção' },
  { texto: 'Biografia ou memórias', criterio: 'genero', valor: 'Biografia e memórias' },
  { texto: 'HQ ou mangá', criterio: 'genero', valor: 'HQ e mangá' },
  { texto: 'Distopia', criterio: 'genero', valor: 'Distopia' },
  { texto: 'Uma releitura', criterio: 'releitura' },
  { texto: 'Autor novo para você', criterio: 'autor_novo' },
  { texto: 'Estava na estante havia tempo', criterio: 'estante_antiga' },
  { texto: 'Lançamento do ano', criterio: 'publicado_no_ano' },
  { texto: 'Um volume de série', criterio: 'em_serie' },
  { texto: 'Autor brasileiro' },
  { texto: 'Se passa em outro país' },
  { texto: 'Capa azul' },
  { texto: 'Título com nome de pessoa' },
  { texto: 'Virou filme ou série' },
  { texto: 'Indicação de alguém' },
  { texto: 'Escrito por uma mulher' },
  { texto: 'Escrito antes de 1900' },
  { texto: 'Poesia ou contos' },
  { texto: 'Tem um mapa' },
  { texto: 'Te fez chorar' },
  { texto: 'Lido em poucos dias' },
  { texto: 'Foi um presente' },
  { texto: 'Narrado em primeira pessoa' },
  { texto: 'Estava na lista de desejos' },
  { texto: 'Animal na capa' },
];

export const CENTRO_BINGO = 12;

/** Sorteia 24 temas, com o centro livre. */
export function sortearBingo(): string[] {
  const temas = [...TEMAS_BINGO].map(t => t.texto);
  for (let i = temas.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [temas[i], temas[j]] = [temas[j], temas[i]]; }
  const escolhidos = temas.slice(0, 24);
  escolhidos.splice(CENTRO_BINGO, 0, 'Livre');
  return escolhidos;
}

export interface CasaBingo { indice: number; tema: string; automatico: boolean; livro: Livro | null; manual: boolean; vinculoId?: string; livre: boolean }

export function montarBingo(d: Desafio, livros: Livro[], ano: number): { casas: CasaBingo[]; linhas: number[][]; cartelaCheia: boolean } {
  const temas = Array.isArray(d.config.temas) ? (d.config.temas as string[]) : [];
  const lidosNoAno = new Set(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => r.livro.id));
  const casas = temas.map((tema, indice): CasaBingo => {
    const livre = indice === CENTRO_BINGO;
    const vinculo = d.vinculos.find(v => v.casa === String(indice));
    const manual = vinculo && lidosNoAno.has(vinculo.livroId) ? livros.find(l => l.id === vinculo.livroId) ?? null : null;
    const modelo = TEMAS_BINGO.find(t => t.texto === tema);
    return { indice, tema, automatico: !!modelo?.criterio, livro: manual, manual: !!manual, vinculoId: vinculo?.id, livre };
  });

  // Cada livro vale uma casa só: os escolhidos à mão ficam fixos, e os automáticos são distribuídos
  // de forma a marcar o maior número possível de casas (emparelhamento por caminhos aumentantes).
  const usadosManual = new Set(casas.filter(c => c.manual && c.livro).map(c => c.livro!.id));
  const candidatos = new Map<number, Livro[]>();
  for (const c of casas) {
    if (c.livre || c.manual || !c.automatico) continue;
    const modelo = TEMAS_BINGO.find(t => t.texto === c.tema)!;
    const r = avaliarDesafio({ ...d, criterio: modelo.criterio!, valor: modelo.valor ?? null, alvo: 1, vinculos: [] }, livros, ano);
    candidatos.set(c.indice, r.livros.filter(l => !usadosManual.has(l.id)));
  }
  const casaDoLivro = new Map<string, number>();
  const tentar = (indice: number, visitados: Set<string>): boolean => {
    for (const livro of candidatos.get(indice) ?? []) {
      if (visitados.has(livro.id)) continue;
      visitados.add(livro.id);
      const ocupante = casaDoLivro.get(livro.id);
      if (ocupante === undefined || tentar(ocupante, visitados)) { casaDoLivro.set(livro.id, indice); return true; }
    }
    return false;
  };
  for (const indice of candidatos.keys()) tentar(indice, new Set());
  for (const [livroId, indice] of casaDoLivro) casas[indice].livro = livros.find(l => l.id === livroId) ?? null;
  const marcada = (i: number) => !!casas[i]?.livre || !!casas[i]?.livro;
  const linhas: number[][] = [];
  for (let k = 0; k < 5; k++) {
    linhas.push([0, 1, 2, 3, 4].map(c => k * 5 + c));
    linhas.push([0, 1, 2, 3, 4].map(r => r * 5 + k));
  }
  linhas.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return { casas, linhas: linhas.filter(l => l.every(marcada)), cartelaCheia: casas.length === 25 && casas.every((_, i) => marcada(i)) };
}

/* ---------- Cartelas: cores e volta ao mundo ---------- */

export const CORES_CAPA: { nome: string; cor: string }[] = [
  { nome: 'Vermelho', cor: '#b94a3f' }, { nome: 'Laranja', cor: '#d98a3a' }, { nome: 'Amarelo', cor: '#e2c14a' },
  { nome: 'Verde', cor: '#6f9a5d' }, { nome: 'Azul', cor: '#4a72a8' }, { nome: 'Roxo', cor: '#7d5a9e' },
  { nome: 'Rosa', cor: '#d98aa6' }, { nome: 'Preto', cor: '#2e2a27' }, { nome: 'Branco', cor: '#f6f2ea' }, { nome: 'Marrom', cor: '#7a5638' },
];

export const PAISES = ['Brasil', 'Portugal', 'Angola', 'Moçambique', 'Cabo Verde', 'Argentina', 'Chile', 'Colômbia', 'México', 'Peru', 'Uruguai', 'Cuba',
  'Estados Unidos', 'Canadá', 'Reino Unido', 'Irlanda', 'França', 'Espanha', 'Itália', 'Alemanha', 'Áustria', 'Suíça', 'Bélgica', 'Holanda',
  'Suécia', 'Noruega', 'Dinamarca', 'Finlândia', 'Islândia', 'Polônia', 'Rússia', 'Ucrânia', 'Grécia', 'Turquia', 'República Tcheca', 'Hungria',
  'Israel', 'Líbano', 'Irã', 'Egito', 'Marrocos', 'Nigéria', 'Gana', 'Quênia', 'África do Sul', 'Etiópia', 'Índia', 'Paquistão', 'China',
  'Japão', 'Coreia do Sul', 'Vietnã', 'Tailândia', 'Indonésia', 'Filipinas', 'Austrália', 'Nova Zelândia'];

/** Casas vinculadas à mão (cores e países), só com livros lidos no ano. */
export function casasManuais(d: Desafio, livros: Livro[], ano: number): Casa[] {
  const lidosNoAno = new Set(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => r.livro.id));
  return d.vinculos.filter(v => v.casa && lidosNoAno.has(v.livroId))
    .map(v => ({ chave: v.casa!, livro: livros.find(l => l.id === v.livroId) ?? null, manual: true, vinculoId: v.id }))
    .filter(c => c.livro);
}
