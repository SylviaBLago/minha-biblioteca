export type FormatoLivro = 'fisico' | 'ebook' | 'audiobook';

export const FORMATOS: FormatoLivro[] = ['fisico', 'ebook', 'audiobook'];
export const ROTULOS_FORMATO: Record<FormatoLivro, string> = { fisico: 'Físico', ebook: 'Ebook', audiobook: 'Audiobook' };
export const ehFormato = (valor: unknown): valor is FormatoLivro => FORMATOS.includes(valor as FormatoLivro);
export type StatusLivro = 'quero_ler' | 'lendo' | 'concluido' | 'pausado' | 'abandonado';

export interface AtualizacaoProgresso { id: string; pagina: number; criadoEm: string; texto?: string; contemSpoiler?: boolean; }

export interface HistoricoLeitura {
  id: string;
  status: StatusLivro;
  paginaAtual: number;
  dataInicio: string | null;
  dataFim: string | null;
  nota: number | null;
  favorito: boolean;
  resenha: string;
  atualizacoes?: AtualizacaoProgresso[];
  criadoEm: string;
}

export interface Livro {
  id: string;
  titulo: string;
  autor: string;
  genero: string;
  paginas: number | null;
  capa: string;
  /** Dados bibliográficos opcionais; ausentes nos backups antigos. */
  isbn?: string;
  anoPublicacao?: number | null;
  sinopse?: string;
  editora?: string;
  /** Série à qual o livro pertence (nome) e o número do volume nela. */
  serieNome?: string;
  volume?: number | null;
  formato: FormatoLivro;
  /** Lista dos formatos que a pessoa possui; ausente nos backups antigos. */
  formatos?: FormatoLivro[];
  /** Ausente nos backups antigos (considera-se que possui o formato antigo). */
  possui?: boolean;
  status: StatusLivro;
  desejo: boolean;
  favorito: boolean;
  nota: number | null;
  criadoEm: string;
  historico?: HistoricoLeitura[];
  paginaAtual?: number;
  dataInicio?: string | null;
  dataFim?: string | null;
}

export type DadosLivro = Omit<Livro, 'id' | 'criadoEm'>;

/** Dados bibliográficos do livro, sem leitura, exemplares ou avaliação (usados na mesclagem). */
export type CamposBibliograficos = Pick<Livro, 'titulo' | 'autor' | 'genero' | 'paginas' | 'capa' | 'isbn' | 'anoPublicacao' | 'sinopse' | 'editora'>;

export const ROTULOS_STATUS: Record<StatusLivro, string> = {
  quero_ler: 'Quero ler',
  lendo: 'Lendo',
  concluido: 'Concluído',
  pausado: 'Pausado',
  abandonado: 'Abandonado',
};

export function formatosDoLivro(livro: Pick<Livro, 'formato' | 'formatos' | 'possui'>): FormatoLivro[] {
  if (livro.formatos) return livro.formatos;
  return livro.possui === false ? [] : [livro.formato];
}
