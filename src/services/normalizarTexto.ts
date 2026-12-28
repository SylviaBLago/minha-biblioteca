/** Arruma títulos e autores que os catálogos devolvem fora do padrão (TUDO EM CAIXA ALTA, "SOBRENOME, NOME"). */

const MINUSCULAS = new Set(['a', 'o', 'as', 'os', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'uns', 'umas',
  'por', 'para', 'pra', 'com', 'sem', 'sob', 'sobre', 'ao', 'aos', 'à', 'às', 'pelo', 'pela', 'pelos', 'pelas', 'ou', 'que', 'se',
  'of', 'the', 'and', 'in', 'on', 'to', 'for', 'y', 'del', 'la', 'el', 'los', 'las', 'von', 'van', 'der', 'du', 'des', 'le', 'di']);
const ROMANOS = /^(?=[MDCLXVI]+$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

/** Texto "gritado": quase todas as letras maiúsculas (e pelo menos 4 letras). */
export function emCaixaAlta(texto: string): boolean {
  const letras = texto.match(/\p{L}/gu) ?? [];
  if (letras.length < 4) return false;
  return letras.filter(l => l === l.toLocaleUpperCase('pt-BR') && l !== l.toLocaleLowerCase('pt-BR')).length / letras.length > 0.85;
}

/** Converte uma palavra para "Inicial maiúscula", respeitando hífens, apóstrofos, siglas com ponto e algarismos romanos. */
function capitalizarPalavra(palavra: string, primeira: boolean, manterMinusculas: boolean): string {
  const minuscula = palavra.toLocaleLowerCase('pt-BR');
  if (/^(\p{L}\.)+\p{L}?\.?$/u.test(palavra)) return palavra.toLocaleUpperCase('pt-BR'); // J.R.R., C.S.
  if (ROMANOS.test(palavra.replace(/[^A-Z]/g, '')) && /^[MDCLXVI]+[.,:;!?)]*$/.test(palavra) && palavra.length > 1) return palavra; // II, XIX
  if (/\d/.test(palavra)) return palavra; // 1Q84, 6H27: deixa como veio
  if (!primeira && manterMinusculas && MINUSCULAS.has(minuscula.replace(/[^\p{L}]/gu, ''))) return minuscula;
  return minuscula.replace(/(^|[-'’(“"])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toLocaleUpperCase('pt-BR'));
}

function capitalizarFrase(texto: string, manterMinusculas = true): string {
  let primeira = true;
  return texto.split(/(\s+)/).map(parte => {
    if (/^\s+$/.test(parte) || !parte) return parte;
    const r = capitalizarPalavra(parte, primeira, manterMinusculas);
    // Depois de dois-pontos ou travessão, a próxima palavra volta a começar maiúscula.
    primeira = /[:—–-]$/.test(parte);
    return r;
  }).join('');
}

/** Título: só mexe quando veio todo em caixa alta. */
export function normalizarTitulo(titulo: string): string {
  const limpo = (titulo ?? '').replace(/\s+/g, ' ').trim();
  return emCaixaAlta(limpo) ? capitalizarFrase(limpo) : limpo;
}

/** Um autor: inverte "SOBRENOME, NOME" para "Nome Sobrenome" e tira a caixa alta. */
export function normalizarAutorUnico(autor: string): string {
  let nome = (autor ?? '').replace(/\s+/g, ' ').trim();
  const invertido = nome.match(/^([^,]+),\s*([^,]+)$/);
  if (invertido) nome = `${invertido[2].trim()} ${invertido[1].trim()}`;
  return emCaixaAlta(nome) ? capitalizarFrase(nome) : nome;
}

/** Lista de autores do catálogo, já arrumados e separados por vírgula (o padrão do app). */
export function normalizarAutores(autores: string[] | undefined): string {
  return (autores ?? []).map(normalizarAutorUnico).filter(Boolean).join(', ');
}
