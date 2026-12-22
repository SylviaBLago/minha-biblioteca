/** Países em português com o código numérico ISO 3166-1, usado pelo mapa (world-atlas). */
export const PAISES_ISO: Record<string, number> = {
  'Brasil': 76, 'Portugal': 620, 'Angola': 24, 'Moçambique': 508, 'Cabo Verde': 132, 'Guiné-Bissau': 624, 'São Tomé e Príncipe': 678, 'Timor-Leste': 626,
  'Argentina': 32, 'Chile': 152, 'Colômbia': 170, 'México': 484, 'Peru': 604, 'Uruguai': 858, 'Cuba': 192, 'Venezuela': 862, 'Bolívia': 68,
  'Paraguai': 600, 'Equador': 218, 'Haiti': 332, 'Jamaica': 388, 'República Dominicana': 214, 'Guatemala': 320, 'Honduras': 340, 'Nicarágua': 558,
  'Costa Rica': 188, 'Panamá': 591, 'El Salvador': 222, 'Porto Rico': 630, 'Estados Unidos': 840, 'Canadá': 124, 'Groenlândia': 304,
  'Reino Unido': 826, 'Irlanda': 372, 'França': 250, 'Espanha': 724, 'Itália': 380, 'Alemanha': 276, 'Áustria': 40, 'Suíça': 756, 'Bélgica': 56,
  'Holanda': 528, 'Luxemburgo': 442, 'Suécia': 752, 'Noruega': 578, 'Dinamarca': 208, 'Finlândia': 246, 'Islândia': 352, 'Polônia': 616,
  'Rússia': 643, 'Ucrânia': 804, 'Grécia': 300, 'Turquia': 792, 'República Tcheca': 203, 'Hungria': 348, 'Romênia': 642, 'Bulgária': 100,
  'Sérvia': 688, 'Croácia': 191, 'Eslováquia': 703, 'Eslovênia': 705, 'Bósnia e Herzegovina': 70, 'Albânia': 8, 'Macedônia do Norte': 807,
  'Montenegro': 499, 'Lituânia': 440, 'Letônia': 428, 'Estônia': 233, 'Belarus': 112, 'Moldávia': 498, 'Malta': 470, 'Chipre': 196,
  'Geórgia': 268, 'Armênia': 51, 'Azerbaijão': 31, 'Cazaquistão': 398, 'Uzbequistão': 860, 'Afeganistão': 4, 'Irã': 364, 'Iraque': 368,
  'Síria': 760, 'Jordânia': 400, 'Líbano': 422, 'Israel': 376, 'Palestina': 275, 'Arábia Saudita': 682, 'Iêmen': 887, 'Omã': 512,
  'Emirados Árabes Unidos': 784, 'Catar': 634, 'Kuwait': 414, 'Egito': 818, 'Marrocos': 504, 'Argélia': 12, 'Tunísia': 788, 'Líbia': 434,
  'Sudão': 729, 'Sudão do Sul': 728, 'Etiópia': 231, 'Eritreia': 232, 'Somália': 706, 'Quênia': 404, 'Tanzânia': 834, 'Uganda': 800, 'Ruanda': 646,
  'Burundi': 108, 'Nigéria': 566, 'Gana': 288, 'Senegal': 686, 'Mali': 466, 'Níger': 562, 'Chade': 148, 'Burkina Faso': 854, 'Costa do Marfim': 384,
  'Camarões': 120, 'Gabão': 266, 'Congo': 178, 'República Democrática do Congo': 180, 'Zimbábue': 716, 'Zâmbia': 894, 'Malawi': 454,
  'Botsuana': 72, 'Namíbia': 516, 'África do Sul': 710, 'Madagascar': 450, 'Guiné': 324, 'Serra Leoa': 694, 'Libéria': 430, 'Índia': 356,
  'Paquistão': 586, 'Bangladesh': 50, 'Sri Lanka': 144, 'Nepal': 524, 'Mianmar': 104, 'China': 156, 'Mongólia': 496, 'Coreia do Sul': 410,
  'Coreia do Norte': 408, 'Japão': 392, 'Taiwan': 158, 'Vietnã': 704, 'Tailândia': 764, 'Camboja': 116, 'Laos': 418, 'Malásia': 458,
  'Singapura': 702, 'Indonésia': 360, 'Filipinas': 608, 'Papua-Nova Guiné': 598, 'Austrália': 36, 'Nova Zelândia': 554,
};

export const PAISES = Object.keys(PAISES_ISO).sort((a, b) => a.localeCompare(b, 'pt-BR'));

const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const APELIDOS: Record<string, string> = {
  'eua': 'Estados Unidos', 'estados unidos da america': 'Estados Unidos', 'inglaterra': 'Reino Unido', 'escocia': 'Reino Unido',
  'pais de gales': 'Reino Unido', 'irlanda do norte': 'Reino Unido', 'paises baixos': 'Holanda', 'tchequia': 'República Tcheca',
  'coreia': 'Coreia do Sul', 'bielorrussia': 'Belarus', 'birmania': 'Mianmar', 'ira': 'Irã', 'russia': 'Rússia',
};
const porNome = new Map(Object.keys(PAISES_ISO).map(n => [normalizar(n), n]));

/** Código ISO do país digitado (aceita sem acento e alguns nomes alternativos). */
export function codigoDoPais(nome: string): number | null {
  const n = normalizar(nome);
  const oficial = porNome.get(n) ?? APELIDOS[n];
  return oficial ? PAISES_ISO[oficial] ?? null : null;
}
