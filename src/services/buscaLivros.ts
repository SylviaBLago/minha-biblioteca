export interface LivroEncontrado {
  id: string;
  titulo: string;
  autor: string;
  paginas: number | null;
  /** Categoria informada pelo catálogo; é apenas sugerida, nunca preenchida automaticamente. */
  genero: string;
  capa: string;
  isbn: string;
  editora: string;
  ano: string;
  sinopse: string;
  /** Indica se o catálogo registra a edição como escrita em português. */
  emPortugues: boolean;
}

type VolumeGoogle = {
  id?: string;
  volumeInfo?: {
    title?: string; authors?: string[]; pageCount?: number;
    categories?: string[]; imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
    publisher?: string; publishedDate?: string;
    description?: string; language?: string;
  };
};

type DocumentoOpenLibrary = {
  key?: string; title?: string; author_name?: string[]; cover_i?: number;
  number_of_pages_median?: number; subject?: string[]; isbn?: string[];
  publisher?: string[]; first_publish_year?: number; language?: string[];
};

/** Quantas sugestões são pedidas a cada catálogo antes da reordenação por idioma. */
const RESULTADOS_POR_CONSULTA = 20;

/** Remove marcações HTML que alguns catálogos incluem na descrição. */
function limparSinopse(texto: string | undefined): string {
  if (!texto) return '';
  return texto.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .trim().slice(0, 5000);
}

/**
 * Classifica o texto digitado:
 * - 'isbn': 10 ou 13 dígitos (hífens e espaços são ignorados; o ISBN-10 pode terminar em X);
 * - 'isbn_invalido': parece um número de ISBN (só dígitos, 9 ou mais), mas não tem 10 nem 13 dígitos;
 * - 'texto': qualquer outra busca, inclusive títulos numéricos curtos como "1984".
 */
export function classificarBusca(termo: string): 'isbn' | 'isbn_invalido' | 'texto' {
  const compacto = termo.trim().replace(/[\s-]/g, '');
  if (/^(?:\d{13}|\d{9}[\dXx])$/.test(compacto)) return 'isbn';
  if (/^\d{9,}$/.test(compacto)) return 'isbn_invalido';
  return 'texto';
}

async function consultarGoogle(busca: string, porIsbn: boolean, signal?: AbortSignal): Promise<LivroEncontrado[]> {
  const url = new URL('https://www.googleapis.com/books/v1/volumes');
  url.searchParams.set('q', porIsbn ? 'isbn:' + busca : busca);
  url.searchParams.set('maxResults', String(RESULTADOS_POR_CONSULTA));
  url.searchParams.set('printType', 'books');
  const resposta = await fetch(url.toString(), { signal });
  if (!resposta.ok) throw new Error('Google Books: HTTP ' + resposta.status);
  const json = await resposta.json() as { items?: VolumeGoogle[] };
  return (json.items ?? []).flatMap((item): LivroEncontrado[] => {
    const v = item.volumeInfo;
    if (!v?.title || !item.id) return [];
    const ids = v.industryIdentifiers ?? [];
    return [{
      id: 'google:' + item.id, titulo: v.title, autor: (v.authors ?? []).join(', '),
      paginas: typeof v.pageCount === 'number' && v.pageCount > 0 ? v.pageCount : null,
      genero: v.categories?.[0] ?? '',
      capa: (v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? '').replace(/^http:\/\//, 'https://'),
      isbn: ids.find(x => x.type === 'ISBN_13')?.identifier ?? ids.find(x => x.type === 'ISBN_10')?.identifier ?? '',
      editora: v.publisher ?? '', ano: v.publishedDate ?? '',
      sinopse: limparSinopse(v.description),
      emPortugues: (v.language ?? '').toLowerCase().startsWith('pt'),
    }];
  });
}

async function consultarOpenLibrary(busca: string, porIsbn: boolean, signal?: AbortSignal): Promise<LivroEncontrado[]> {
  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set(porIsbn ? 'isbn' : 'q', busca);
  url.searchParams.set('limit', String(RESULTADOS_POR_CONSULTA));
  url.searchParams.set('fields', 'key,title,author_name,cover_i,number_of_pages_median,subject,isbn,publisher,first_publish_year,language');
  const resposta = await fetch(url.toString(), { signal });
  if (!resposta.ok) throw new Error('Open Library: HTTP ' + resposta.status);
  const json = await resposta.json() as { docs?: DocumentoOpenLibrary[] };
  return (json.docs ?? []).flatMap((item): LivroEncontrado[] => {
    if (!item.title || !item.key) return [];
    return [{
      id: 'openlibrary:' + item.key, titulo: item.title, autor: (item.author_name ?? []).join(', '),
      paginas: item.number_of_pages_median && item.number_of_pages_median > 0 ? item.number_of_pages_median : null,
      genero: item.subject?.[0] ?? '',
      capa: item.cover_i ? 'https://covers.openlibrary.org/b/id/' + item.cover_i + '-M.jpg' : '',
      // Numa busca por título, a Open Library agrupa várias edições: o primeiro ISBN
      // da lista pode ser de outra edição, por isso só é aproveitado na busca por ISBN.
      isbn: porIsbn ? busca : '',
      editora: item.publisher?.[0] ?? '', ano: item.first_publish_year?.toString() ?? '',
      sinopse: '',
      emPortugues: (item.language ?? []).includes('por'),
    }];
  });
}

/** Edições em português primeiro; dentro de cada grupo, mantém a ordem de relevância do catálogo. */
function priorizarPortugues(resultados: LivroEncontrado[]): LivroEncontrado[] {
  return [...resultados.filter(r => r.emPortugues), ...resultados.filter(r => !r.emPortugues)];
}

export async function buscarLivrosInternet(termo: string, signal?: AbortSignal): Promise<LivroEncontrado[]> {
  const busca = termo.trim();
  if (busca.length < 3) return [];
  const tipo = classificarBusca(busca);
  if (tipo === 'isbn_invalido') return [];
  const porIsbn = tipo === 'isbn';
  const consulta = porIsbn ? busca.replace(/[\s-]/g, '').toUpperCase() : busca;

  // Falhas de rede, bloqueios de origem ou limites do Google não impedem a busca alternativa.
  try {
    const resultados = await consultarGoogle(consulta, porIsbn, signal);
    if (resultados.length > 0) return priorizarPortugues(resultados);
  } catch (erro) {
    if (signal?.aborted) throw erro;
    console.warn('Busca Google Books indisponível; tentando Open Library:', erro);
  }
  try {
    return priorizarPortugues(await consultarOpenLibrary(consulta, porIsbn, signal));
  } catch (erro) {
    if (signal?.aborted) throw erro;
    console.error('Falha também na busca Open Library:', erro);
    throw new Error('Os catálogos estão indisponíveis. Confira sua conexão e tente novamente.');
  }
}
