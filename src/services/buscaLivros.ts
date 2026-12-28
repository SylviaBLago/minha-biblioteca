import { normalizarAutores, normalizarTitulo } from './normalizarTexto';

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
  // Sem chave própria, o Google responde 429 (a cota compartilhada sem chave é zero).
  const chave = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY?.trim();
  if (chave) url.searchParams.set('key', chave);
  const resposta = await fetch(url.toString(), { signal });
  if (!resposta.ok) throw new Error('Google Books: HTTP ' + resposta.status);
  const json = await resposta.json() as { items?: VolumeGoogle[] };
  return (json.items ?? []).flatMap((item): LivroEncontrado[] => {
    const v = item.volumeInfo;
    if (!v?.title || !item.id) return [];
    const ids = v.industryIdentifiers ?? [];
    return [{
      id: 'google:' + item.id, titulo: normalizarTitulo(v.title), autor: normalizarAutores(v.authors),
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

type RespostaBrasilApi = {
  isbn?: string; title?: string; subtitle?: string | null; authors?: string[] | null;
  publisher?: string | null; synopsis?: string | null; year?: number | null;
  page_count?: number | null; cover_url?: string | null;
};

/** ISBN registrado no Brasil: prefixo 978-85 ou 978-65 (ou 85/65 no ISBN-10). */
function eIsbnBrasileiro(isbn: string): boolean {
  return isbn.length === 13 ? /^978(?:85|65)/.test(isbn) : /^(?:85|65)/.test(isbn);
}

/**
 * BrasilAPI: consulta catálogos brasileiros (como o da CBL, que registra os ISBNs do país).
 * Costuma ter lançamentos nacionais antes dos catálogos internacionais; responde 404
 * quando não conhece o ISBN. A lista de autores pode incluir tradutores.
 */
async function consultarBrasilApi(isbn: string, signal?: AbortSignal): Promise<LivroEncontrado[]> {
  const resposta = await fetch('https://brasilapi.com.br/api/isbn/v1/' + encodeURIComponent(isbn), { signal });
  if (resposta.status === 404) return [];
  if (!resposta.ok) throw new Error('BrasilAPI: HTTP ' + resposta.status);
  const l = await resposta.json() as RespostaBrasilApi;
  if (!l.title) return [];
  // Alguns registros da CBL trazem só o título no lugar da sinopse; esses são descartados.
  const sinopse = limparSinopse(l.synopsis ?? undefined);
  const sinopseUtil = sinopse.length >= 40 && palavras(sinopse).join(' ') !== palavras(l.title).join(' ');
  return [{
    id: 'brasilapi:' + (l.isbn ?? isbn),
    titulo: normalizarTitulo(l.subtitle ? l.title + ': ' + l.subtitle : l.title),
    autor: normalizarAutores(l.authors ?? undefined),
    paginas: typeof l.page_count === 'number' && l.page_count > 0 ? l.page_count : null,
    // Os assuntos da CBL são classificações amplas ("Outras literaturas"); não servem como gênero.
    genero: '',
    capa: (l.cover_url ?? '').replace(/^http:\/\//, 'https://'),
    isbn: l.isbn ?? isbn,
    editora: l.publisher ?? '',
    ano: l.year ? String(l.year) : '',
    sinopse: sinopseUtil ? sinopse : '',
    emPortugues: true,
  }];
}

/**
 * Busca de ISBN brasileiro: BrasilAPI e Google em paralelo. Os dados bibliográficos
 * vêm da BrasilAPI (editora e ano da edição brasileira); capa, páginas e sugestão de
 * gênero ausentes nela são completados com o resultado do Google para o mesmo ISBN.
 * Devolve lista vazia quando nenhum dos dois conhece o ISBN.
 */
async function consultarIsbnBrasileiro(isbn: string, signal?: AbortSignal): Promise<LivroEncontrado[]> {
  const [brasil, google] = await Promise.allSettled([consultarBrasilApi(isbn, signal), consultarGoogle(isbn, true, signal)]);
  if (signal?.aborted) throw new DOMException('Busca cancelada', 'AbortError');
  if (brasil.status === 'rejected') console.warn('BrasilAPI indisponível:', brasil.reason);
  if (google.status === 'rejected') console.warn('Busca Google Books indisponível:', google.reason);
  const doBrasil = brasil.status === 'fulfilled' ? brasil.value[0] : undefined;
  const doGoogle = google.status === 'fulfilled' ? google.value : [];
  if (doBrasil) {
    const g = doGoogle[0];
    return [{
      ...doBrasil,
      capa: doBrasil.capa || g?.capa || '',
      paginas: doBrasil.paginas ?? g?.paginas ?? null,
      genero: g?.genero ?? '',
      sinopse: doBrasil.sinopse || g?.sinopse || '',
    }];
  }
  return doGoogle;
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
      id: 'openlibrary:' + item.key, titulo: normalizarTitulo(item.title), autor: normalizarAutores(item.author_name),
      paginas: item.number_of_pages_median && item.number_of_pages_median > 0 ? item.number_of_pages_median : null,
      genero: item.subject?.[0] ?? '',
      capa: item.cover_i ? 'https://covers.openlibrary.org/b/id/' + item.cover_i + '-M.jpg' : '',
      // Numa busca por título, a Open Library agrupa várias edições: o primeiro ISBN
      // da lista pode ser de outra edição, por isso só é aproveitado na busca por ISBN.
      isbn: porIsbn ? busca : '',
      editora: item.publisher?.[0] ?? '', ano: item.first_publish_year?.toString() ?? '',
      sinopse: '',
      // A Open Library informa os idiomas de todas as edições da obra, então esse dado
      // não identifica a edição em português; a ordenação usa o título (ver ordenarResultados).
      emPortugues: false,
    }];
  });
}

/** Minúsculas, sem acentos e sem pontuação, para comparar títulos. */
function palavras(texto: string): string[] {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
}

/** Proporção das palavras digitadas que aparecem no título (0 a 1). */
function semelhancaTitulo(busca: string, titulo: string): number {
  const termos = palavras(busca);
  if (termos.length === 0) return 0;
  const doTitulo = new Set(palavras(titulo));
  return termos.filter(t => doTitulo.has(t)).length / termos.length;
}

/**
 * Ordena as sugestões: primeiro pela semelhança entre o título e o texto digitado,
 * depois por edição em português; empates mantêm a ordem de relevância do catálogo.
 * Na busca por ISBN, a semelhança é zero para todos e vale só o critério de idioma.
 */
function ordenarResultados(resultados: LivroEncontrado[], busca: string, porIsbn: boolean): LivroEncontrado[] {
  return resultados
    .map((r, posicao) => ({ r, posicao, nota: porIsbn ? 0 : semelhancaTitulo(busca, r.titulo) }))
    .sort((a, b) => (b.nota - a.nota) || (Number(b.r.emPortugues) - Number(a.r.emPortugues)) || (a.posicao - b.posicao))
    .map(x => x.r);
}

export async function buscarLivrosInternet(termo: string, signal?: AbortSignal): Promise<LivroEncontrado[]> {
  const busca = termo.trim();
  if (busca.length < 3) return [];
  const tipo = classificarBusca(busca);
  if (tipo === 'isbn_invalido') return [];
  const porIsbn = tipo === 'isbn';
  const consulta = porIsbn ? busca.replace(/[\s-]/g, '').toUpperCase() : busca;

  // ISBN brasileiro: BrasilAPI (catálogo nacional) com Google em paralelo; se nenhum
  // dos dois conhecer o número, segue para a Open Library.
  if (porIsbn && eIsbnBrasileiro(consulta)) {
    const resultados = await consultarIsbnBrasileiro(consulta, signal);
    if (resultados.length > 0) return ordenarResultados(resultados, consulta, porIsbn);
  } else {
    // Falhas de rede, bloqueios de origem ou limites do Google não impedem a busca alternativa.
    try {
      const resultados = await consultarGoogle(consulta, porIsbn, signal);
      if (resultados.length > 0) return ordenarResultados(resultados, consulta, porIsbn);
    } catch (erro) {
      if (signal?.aborted) throw erro;
      console.warn('Busca Google Books indisponível; tentando Open Library:', erro);
    }
  }
  try {
    return ordenarResultados(await consultarOpenLibrary(consulta, porIsbn, signal), consulta, porIsbn);
  } catch (erro) {
    if (signal?.aborted) throw erro;
    console.error('Falha também na busca Open Library:', erro);
    throw new Error('Os catálogos estão indisponíveis. Confira sua conexão e tente novamente.');
  }
}

/**
 * Procura a capa de uma edição pelo ISBN no acervo de capas da Open Library.
 * Com default=false, o serviço responde 404 quando não há capa; a imagem é carregada
 * antes de ser usada, para que só endereços que realmente exibem uma capa sejam devolvidos.
 */
export function buscarCapaPorIsbn(isbn: string, limiteMs = 6000): Promise<string> {
  const numero = isbn.replace(/[\s-]/g, '').toUpperCase();
  if (classificarBusca(numero) !== 'isbn') return Promise.resolve('');
  const url = 'https://covers.openlibrary.org/b/isbn/' + numero + '-M.jpg?default=false';
  return new Promise(resolve => {
    const imagem = new Image();
    const tempo = window.setTimeout(() => { imagem.src = ''; resolve(''); }, limiteMs);
    imagem.onload = () => { window.clearTimeout(tempo); resolve(imagem.naturalWidth > 1 ? url : ''); };
    imagem.onerror = () => { window.clearTimeout(tempo); resolve(''); };
    imagem.src = url;
  });
}
