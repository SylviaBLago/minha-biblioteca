import { useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Shuffle, Trash2, X } from 'lucide-react';
import type { Livro } from '../types/livro';
import type { Desafio } from '../services/metasSupabase';
import { leiturasConcluidas, montarAlfabeto, montarBingo } from '../services/desafiosCatalogo';

interface Comum {
  desafio: Desafio;
  livros: Livro[];
  ano: number;
  ocupado: boolean;
  aoPreencher: (casa: string, livroId: string) => void;
  aoLimpar: (vinculoId: string) => void;
  aoRemover: () => void;
}

/** Seletor de livro: lidos no ano primeiro, depois toda a biblioteca. */
function EscolherLivro({ livros: todosOsLivros, ano, aoEscolher, aoCancelar, rotulo, emUso }: { livros: Livro[]; ano: number; rotulo: string; aoEscolher: (id: string) => void; aoCancelar: () => void; emUso: Set<string> }) {
  const [id, setId] = useState('');
  // Livros já escolhidos à mão em outra casa desta cartela não aparecem: cada livro vale uma casa só.
  const livros = useMemo(() => todosOsLivros.filter(l => !emUso.has(l.id)), [todosOsLivros, emUso]);
  const doAno = useMemo(() => [...new Map(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => [r.livro.id, r.livro])).values()]
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')), [livros, ano]);
  const todos = useMemo(() => [...livros].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')), [livros]);
  return <form className="cartela-escolher" onSubmit={e => { e.preventDefault(); if (id) aoEscolher(id); }}>
    <span>{rotulo}</span>
    <select aria-label={rotulo} value={id} onChange={e => setId(e.target.value)} required autoFocus>
      <option value="">Escolha o livro…</option>
      {doAno.length > 0 && <optgroup label={`Lidos em ${ano}`}>{doAno.map(l => <option key={l.id} value={l.id}>{l.titulo}</option>)}</optgroup>}
      <optgroup label="Toda a biblioteca">{todos.map(l => <option key={l.id} value={l.id}>{l.titulo} — {l.autor}</option>)}</optgroup>
    </select>
    <div><button type="submit" className="botao-primario">Usar</button><button type="button" className="botao-secundario" onClick={aoCancelar}>Cancelar</button></div>
  </form>;
}

function CabecalhoCartela({ titulo, resumo, ocupado, aoRemover, extra }: { titulo: string; resumo: string; ocupado: boolean; aoRemover: () => void; extra?: ReactNode }) {
  const [confirmando, setConfirmando] = useState(false);
  return <div className="cartela-cabecalho">
    <div><h5>{titulo}</h5><p>{resumo}</p></div>
    <div className="cartela-acoes">{extra}
      {confirmando
        ? <span className="desafio-remover-confirma">Remover a cartela? <button type="button" disabled={ocupado} onClick={aoRemover}>Sim</button><button type="button" onClick={() => setConfirmando(false)}>Não</button></span>
        : <button type="button" className="ficha-acao-suave" onClick={() => setConfirmando(true)} aria-label={`Remover ${titulo}`}><Trash2 size={15} /></button>}
    </div>
  </div>;
}

function Miniatura({ livro }: { livro: Livro }) {
  return livro.capa ? <img src={livro.capa} alt="" loading="lazy" /> : <BookOpen size={18} aria-hidden="true" />;
}

export function CartelaAlfabeto({ desafio, livros, ano, ocupado, aoPreencher, aoLimpar, aoRemover }: Comum) {
  const [aberta, setAberta] = useState<string | null>(null);
  const casas = useMemo(() => montarAlfabeto(desafio, livros, ano), [desafio, livros, ano]);
  const feitas = casas.filter(c => c.livro).length;
  const porAutor = desafio.valor === 'autor';
  return <section className="cartela">
    <CabecalhoCartela titulo={desafio.titulo} ocupado={ocupado} aoRemover={aoRemover}
      resumo={`${feitas} de 26 letras · ${porAutor ? 'pelo sobrenome do autor' : 'pela primeira letra do título, sem artigo'}`} />
    <div className="meta-barra desafio-barra" role="progressbar" aria-valuemin={0} aria-valuemax={26} aria-valuenow={feitas} aria-label={desafio.titulo}><span style={{ width: `${100 * feitas / 26}%` }} /></div>
    <ol className="alfabeto-grade">{casas.map(c => <li key={c.chave}>
      <button type="button" className={'alfabeto-casa' + (c.livro ? ' casa-feita' : '') + (c.manual ? ' casa-manual' : '')}
        onClick={() => setAberta(aberta === c.chave ? null : c.chave)} aria-expanded={aberta === c.chave}
        aria-label={`Letra ${c.chave}: ${c.livro ? c.livro.titulo : 'vazia'}`}>
        <strong>{c.chave}</strong>
        {c.livro ? <span className="casa-livro"><Miniatura livro={c.livro} /><small>{c.livro.titulo}</small></span> : <small className="casa-vazia">—</small>}
      </button>
    </li>)}</ol>
    {aberta && (() => {
      const casa = casas.find(c => c.chave === aberta)!;
      return <div className="cartela-painel">
        {casa.manual && casa.vinculoId && <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => { aoLimpar(casa.vinculoId!); setAberta(null); }}><X size={14} /> Voltar ao automático</button>}
        <EscolherLivro livros={livros} ano={ano} emUso={new Set(casas.filter(x => x.manual && x.chave !== aberta && x.livro).map(x => x.livro!.id))} rotulo={`Livro da letra ${aberta}`} aoCancelar={() => setAberta(null)} aoEscolher={id => { aoPreencher(aberta, id); setAberta(null); }} />
      </div>;
    })()}
  </section>;
}

export function CartelaBingo({ desafio, livros, ano, ocupado, aoPreencher, aoLimpar, aoRemover, aoEmbaralhar }: Comum & { aoEmbaralhar: () => void }) {
  const [aberta, setAberta] = useState<number | null>(null);
  const { casas, linhas, cartelaCheia } = useMemo(() => montarBingo(desafio, livros, ano), [desafio, livros, ano]);
  const emLinha = new Set(linhas.flat());
  const marcadas = casas.filter(c => c.livre || c.livro).length;
  const resumo = cartelaCheia ? 'Cartela cheia! 🎉'
    : `${marcadas} de 25 casas · ${linhas.length ? `${linhas.length} ${linhas.length === 1 ? 'bingo' : 'bingos'}` : 'nenhum bingo ainda'}`;
  return <section className={'cartela' + (cartelaCheia ? ' cartela-cheia' : '')}>
    <CabecalhoCartela titulo={desafio.titulo} resumo={resumo} ocupado={ocupado} aoRemover={aoRemover}
      extra={desafio.vinculos.length === 0 && <button type="button" className="botao-secundario cartela-embaralhar" disabled={ocupado} onClick={aoEmbaralhar}><Shuffle size={14} /> Sortear outros temas</button>} />
    <ol className="bingo-grade">{casas.map(c => <li key={c.indice}>
      <button type="button" disabled={c.livre}
        className={'bingo-casa' + (c.livre ? ' casa-livre' : '') + (c.livro ? ' casa-feita' : '') + (emLinha.has(c.indice) ? ' casa-linha' : '')}
        onClick={() => setAberta(aberta === c.indice ? null : c.indice)} aria-expanded={aberta === c.indice}
        aria-label={`${c.tema}${c.livro ? ': ' + c.livro.titulo : ''}`}>
        <span className="bingo-tema">{c.livre ? '★ Livre' : c.tema}</span>
        {c.livro && <small>{c.livro.titulo}</small>}
        {!c.livre && !c.livro && <i>{c.automatico ? 'automático' : 'você marca'}</i>}
      </button>
    </li>)}</ol>
    {aberta !== null && (() => {
      const casa = casas[aberta];
      return <div className="cartela-painel">
        <p className="cartela-painel-tema">{casa.tema}{casa.automatico && !casa.manual ? ' · o app marca sozinho, mas você pode escolher outro livro' : ''}</p>
        {casa.manual && casa.vinculoId && <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => { aoLimpar(casa.vinculoId!); setAberta(null); }}><X size={14} /> {casa.automatico ? 'Voltar ao automático' : 'Desmarcar'}</button>}
        <EscolherLivro livros={livros} ano={ano} emUso={new Set(casas.filter(x => x.manual && x.indice !== aberta && x.livro).map(x => x.livro!.id))} rotulo="Livro desta casa" aoCancelar={() => setAberta(null)} aoEscolher={id => { aoPreencher(String(aberta), id); setAberta(null); }} />
      </div>;
    })()}
  </section>;
}
