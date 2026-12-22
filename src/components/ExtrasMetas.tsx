import { useMemo, useState } from 'react';
import { BookOpen, Dices } from 'lucide-react';
import { formatosDoLivro, type Livro } from '../types/livro';
import { leiturasConcluidas } from '../services/desafiosCatalogo';

type Tamanho = '' | 'curto' | 'medio' | 'longo';
const TAMANHOS: Record<Exclude<Tamanho, ''>, [string, (p: number) => boolean]> = {
  curto: ['Curto (até 250 páginas)', p => p <= 250],
  medio: ['Médio (251 a 450)', p => p > 250 && p <= 450],
  longo: ['Longo (mais de 450)', p => p > 450],
};

/** Sorteia a próxima leitura entre os livros que você tem e ainda quer ler. */
export function PoteLeituras({ livros, aoAbrir }: { livros: Livro[]; aoAbrir: (livro: Livro) => void }) {
  const [genero, setGenero] = useState('');
  const [tamanho, setTamanho] = useState<Tamanho>('');
  const [sorteado, setSorteado] = useState<Livro | null>(null);
  const pote = useMemo(() => livros.filter(l => l.status === 'quero_ler' && formatosDoLivro(l).length > 0), [livros]);
  const generos = useMemo(() => [...new Set(pote.map(l => l.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [pote]);
  const elegiveis = pote.filter(l => (!genero || l.genero === genero) && (!tamanho || (l.paginas != null && TAMANHOS[tamanho][1](l.paginas))));
  const sortear = () => {
    const opcoes = elegiveis.length > 1 && sorteado ? elegiveis.filter(l => l.id !== sorteado.id) : elegiveis;
    setSorteado(opcoes.length ? opcoes[Math.floor(Math.random() * opcoes.length)] : null);
  };
  return <section className="extra-cartao" aria-labelledby="titulo-pote">
    <h4 id="titulo-pote">Pote de leituras</h4>
    <p>Sorteia sua próxima leitura entre os {pote.length} livros que você tem e ainda quer ler.</p>
    <div className="extra-filtros">
      <label><span>Gênero</span><select value={genero} onChange={e => setGenero(e.target.value)}><option value="">Qualquer</option>{generos.map(g => <option key={g}>{g}</option>)}</select></label>
      <label><span>Tamanho</span><select value={tamanho} onChange={e => setTamanho(e.target.value as Tamanho)}><option value="">Qualquer</option>
        {(Object.keys(TAMANHOS) as Exclude<Tamanho, ''>[]).map(t => <option key={t} value={t}>{TAMANHOS[t][0]}</option>)}</select></label>
    </div>
    <button type="button" className="botao-primario extra-sortear" onClick={sortear} disabled={!elegiveis.length}><Dices size={17} /> {sorteado ? 'Sortear outro' : 'Sortear'}</button>
    {!elegiveis.length && <small>Nenhum livro com esses filtros.</small>}
    <div aria-live="polite">{sorteado && <button type="button" className="pote-resultado" onClick={() => aoAbrir(sorteado)}>
      <span className="painel-capa">{sorteado.capa ? <img src={sorteado.capa} alt="" /> : <BookOpen size={22} aria-hidden="true" />}</span>
      <span><strong>{sorteado.titulo}</strong><small>{sorteado.autor}{sorteado.paginas ? ` · ${sorteado.paginas} páginas` : ''}</small><em>Ver ficha →</em></span>
    </button>}</div>
  </section>;
}

/** Quanto da biblioteca física já foi lido, e quanto você avançou no ano. */
export function LeiaSuaEstante({ livros, ano }: { livros: Livro[]; ano: number }) {
  const dados = useMemo(() => {
    const fisicos = livros.filter(l => formatosDoLivro(l).includes('fisico'));
    const lidos = new Set(leiturasConcluidas(livros).map(r => r.livro.id));
    const doAno = new Set(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => r.livro.id));
    const lidosFisicos = fisicos.filter(l => lidos.has(l.id)).length;
    return { total: fisicos.length, lidos: lidosFisicos, noAno: fisicos.filter(l => doAno.has(l.id)).length };
  }, [livros, ano]);
  const pct = dados.total ? Math.round(dados.lidos / dados.total * 100) : 0;
  return <section className="extra-cartao" aria-labelledby="titulo-estante">
    <h4 id="titulo-estante">Leia sua estante</h4>
    <p>Quanto da sua biblioteca física você já leu.</p>
    <p className="meta-numeros"><strong>{pct}%</strong> lidos</p>
    <span className="meta-barra" role="progressbar" aria-valuemin={0} aria-valuemax={dados.total} aria-valuenow={dados.lidos} aria-label="Livros físicos lidos"><span style={{ width: `${pct}%` }} /></span>
    <small>{dados.lidos} de {dados.total} livros físicos já lidos · {dados.noAno} {dados.noAno === 1 ? 'lido' : 'lidos'} em {ano} · faltam {dados.total - dados.lidos}</small>
  </section>;
}
