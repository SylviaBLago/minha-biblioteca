import { useMemo, useState } from 'react';
import { BookOpen, Check, Dices, Plus, Search, X } from 'lucide-react';
import { formatosDoLivro, type Livro } from '../types/livro';
import { leiturasConcluidas } from '../services/desafiosCatalogo';

interface Props {
  livros: Livro[];
  ano: number;
  ids: string[];
  ocupado: boolean;
  aoAdicionar: (livroId: string) => void;
  /** Adiciona vários livros de uma vez (sorteio). */
  aoAdicionarVarios: (livroIds: string[]) => void;
  aoRemover: (livroId: string) => void;
}

const jaLido = (l: Livro) => l.status === 'concluido' || (l.historico ?? []).some(h => h.status === 'concluido');

/** TBR anual: livros escolhidos da estante para ler no ano, com o progresso. */
export default function ListaDoAno({ livros, ano, ids, ocupado, aoAdicionar, aoAdicionarVarios, aoRemover }: Props) {
  const [quantidade, setQuantidade] = useState('12');
  const [generoSorteio, setGeneroSorteio] = useState('');
  const [adicionando, setAdicionando] = useState(false);
  const [busca, setBusca] = useState('');
  const lidosNoAno = useMemo(() => new Set(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => r.livro.id)), [livros, ano]);
  const lista = useMemo(() => ids.map(id => livros.find(l => l.id === id)).filter((l): l is Livro => !!l), [ids, livros]);
  const feitos = lista.filter(l => lidosNoAno.has(l.id)).length;
  const candidatos = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    return livros.filter(l => formatosDoLivro(l).length > 0 && !jaLido(l) && !ids.includes(l.id)
      && (!termo || `${l.titulo} ${l.autor}`.toLocaleLowerCase('pt-BR').includes(termo)))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  }, [livros, ids, busca]);

  // Livros que podem entrar na lista (sem o filtro da busca), para o sorteio.
  const disponiveis = useMemo(() => livros.filter(l => formatosDoLivro(l).length > 0 && !jaLido(l) && !ids.includes(l.id)), [livros, ids]);
  const generos = useMemo(() => [...new Set(disponiveis.map(l => l.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [disponiveis]);
  const sortear = () => {
    const pool = disponiveis.filter(l => !generoSorteio || l.genero === generoSorteio);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const n = Math.max(1, Math.min(Number(quantidade) || 1, pool.length));
    aoAdicionarVarios(pool.slice(0, n).map(l => l.id));
  };

  return <section className="desafios-secao" aria-labelledby="titulo-lista-ano">
    <div className="desafios-cabecalho">
      <div><h4 id="titulo-lista-ano">Minha lista de {ano}</h4>
        <p>{lista.length ? `${feitos} de ${lista.length} livros da lista lidos em ${ano}` : 'Escolha na sua estante os livros que quer ler neste ano.'}</p></div>
      <button type="button" className="botao-secundario desafios-alternar" aria-expanded={adicionando} onClick={() => { setAdicionando(v => !v); setBusca(''); }}>
        {adicionando ? <><X size={15} /> Fechar</> : <><Plus size={15} /> Escolher livros</>}</button>
    </div>
    {lista.length > 0 && <span className="meta-barra" role="progressbar" aria-valuemin={0} aria-valuemax={lista.length} aria-valuenow={feitos} aria-label={`Minha lista de ${ano}`}><span style={{ width: `${100 * feitos / lista.length}%` }} /></span>}

    {adicionando && <div className="lista-ano-escolher">
      <form className="lista-ano-sortear" onSubmit={e => { e.preventDefault(); sortear(); }}>
        <span><Dices size={16} aria-hidden="true" /> Sortear da estante</span>
        <label><span className="sr-only">Quantos livros</span><input type="number" min={1} max={100} value={quantidade} onChange={e => setQuantidade(e.target.value)} aria-label="Quantos livros sortear" /></label>
        <span>livros de</span>
        <select value={generoSorteio} onChange={e => setGeneroSorteio(e.target.value)} aria-label="Gênero dos livros sorteados">
          <option value="">qualquer gênero</option>{generos.map(g => <option key={g}>{g}</option>)}</select>
        <button type="submit" className="botao-primario" disabled={ocupado || !disponiveis.length}>Sortear e adicionar</button>
      </form>
      <small className="lista-ano-ou">ou escolha um por um:</small>
      <label className="lista-ano-busca"><Search size={15} aria-hidden="true" /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por título ou autor" aria-label="Buscar livro para a lista" autoFocus /></label>
      <small>{candidatos.length} {candidatos.length === 1 ? 'livro' : 'livros'} que você tem e ainda não leu</small>
      <ul>{candidatos.slice(0, 40).map(l => <li key={l.id}>
        <button type="button" disabled={ocupado} onClick={() => aoAdicionar(l.id)}>
          <Plus size={14} aria-hidden="true" /><span><strong>{l.titulo}</strong><small>{l.autor}</small></span>
        </button></li>)}</ul>
      {candidatos.length > 40 && <small>Mostrando 40. Use a busca para achar outros.</small>}
    </div>}

    {lista.length > 0 && <ol className="lista-ano-capas">{lista.map(l => {
      const lido = lidosNoAno.has(l.id);
      return <li key={l.id} className={lido ? 'lido' : ''} title={`${l.titulo} — ${l.autor}${lido ? ' · lido' : ''}`}>
        <span className="lista-ano-capa">{l.capa ? <img src={l.capa} alt="" loading="lazy" /> : <BookOpen size={20} aria-hidden="true" />}
          {lido && <span className="lista-ano-selo"><Check size={14} /></span>}</span>
        <small>{l.titulo}</small>
        <button type="button" className="lista-ano-tirar" disabled={ocupado} onClick={() => aoRemover(l.id)} aria-label={`Tirar ${l.titulo} da lista`}><X size={12} /></button>
      </li>;
    })}</ol>}
  </section>;
}
