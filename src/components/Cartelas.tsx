import { useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Shuffle, Trash2, X } from 'lucide-react';
import type { Livro } from '../types/livro';
import type { Desafio } from '../services/metasSupabase';
import MapaMundo from './MapaMundo';
import { CORES_CAPA, PAISES, casasManuais, leiturasConcluidas, montarAlfabeto, montarBingo } from '../services/desafiosCatalogo';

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
  return <form className="cartela-escolher" onSubmit={e => { e.preventDefault(); if (id) aoEscolher(id); }}>
    <span>{rotulo}</span>
    <select aria-label={rotulo} value={id} onChange={e => setId(e.target.value)} required autoFocus>
      <option value="">{`Escolha um livro lido em ${ano}…`}</option>
      {doAno.map(l => <option key={l.id} value={l.id}>{l.titulo} — {l.autor}</option>)}
    </select>
    {doAno.length === 0 && <small>Nenhum livro disponível: só valem livros concluídos em {ano}, e cada um em uma casa só.</small>}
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

export function CartelaCores({ desafio, livros, ano, ocupado, aoPreencher, aoLimpar, aoRemover }: Comum) {
  const [aberta, setAberta] = useState<string | null>(null);
  const casas = useMemo(() => casasManuais(desafio, livros, ano), [desafio, livros, ano]);
  const feitas = CORES_CAPA.filter(c => casas.some(x => x.chave === c.nome)).length;
  return <section className="cartela">
    <CabecalhoCartela titulo={desafio.titulo} ocupado={ocupado} aoRemover={aoRemover}
      resumo={feitas === CORES_CAPA.length ? 'Arco-íris completo! 🌈' : `${feitas} de ${CORES_CAPA.length} cores · escolha um livro lido no ano com a capa de cada cor`} />
    <ol className="cores-grade">{CORES_CAPA.map(({ nome, cor }) => {
      const casa = casas.find(c => c.chave === nome);
      return <li key={nome}><button type="button" className={'cor-casa' + (casa ? ' casa-feita' : '')} style={{ ['--cor' as string]: cor }}
        onClick={() => setAberta(aberta === nome ? null : nome)} aria-expanded={aberta === nome} aria-label={`${nome}: ${casa?.livro ? casa.livro.titulo : 'vazia'}`}>
        <span className="cor-amostra">{casa?.livro && <Miniatura livro={casa.livro} />}</span>
        <strong>{nome}</strong>
        {casa?.livro && <small>{casa.livro.titulo}</small>}
      </button></li>;
    })}</ol>
    {aberta && (() => {
      const casa = casas.find(c => c.chave === aberta);
      return <div className="cartela-painel">
        {casa?.vinculoId && <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => { aoLimpar(casa.vinculoId!); setAberta(null); }}><X size={14} /> Desmarcar</button>}
        <EscolherLivro livros={livros} ano={ano} emUso={new Set(casas.filter(c => c.chave !== aberta).map(c => c.livro!.id))} rotulo={`Livro de capa ${aberta.toLowerCase()}`}
          aoCancelar={() => setAberta(null)} aoEscolher={id => { aoPreencher(aberta, id); setAberta(null); }} />
      </div>;
    })()}
  </section>;
}

export function CartelaMundo({ desafio, livros, ano, ocupado, aoPreencher, aoLimpar, aoRemover }: Comum) {
  const [pais, setPais] = useState('');
  const [livroId, setLivroId] = useState('');
  const [aberto, setAberto] = useState(false);
  const casas = useMemo(() => casasManuais(desafio, livros, ano).sort((a, b) => a.chave.localeCompare(b.chave, 'pt-BR')), [desafio, livros, ano]);
  const emUso = new Set(casas.map(c => c.livro!.id));
  const doAno = useMemo(() => [...new Map(leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))).map(r => [r.livro.id, r.livro])).values()]
    .filter(l => !emUso.has(l.id)).sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')), [livros, ano, casas]);
  const nomePais = pais.trim().replace(/\s+/g, ' ');
  const repetido = casas.some(c => c.chave.toLocaleLowerCase('pt-BR') === nomePais.toLocaleLowerCase('pt-BR'));
  return <section className="cartela">
    <CabecalhoCartela titulo={desafio.titulo} ocupado={ocupado} aoRemover={aoRemover}
      resumo={`${casas.length} de ${desafio.alvo} países · um livro por país, de autor ou ambientado nele`}
      extra={!aberto && <button type="button" className="botao-secundario cartela-embaralhar" onClick={() => setAberto(true)}>+ País</button>} />
    <div className="meta-barra desafio-barra" role="progressbar" aria-valuemin={0} aria-valuemax={desafio.alvo} aria-valuenow={Math.min(casas.length, desafio.alvo)} aria-label={desafio.titulo}><span style={{ width: `${Math.min(100, 100 * casas.length / desafio.alvo)}%` }} /></div>
    <MapaMundo marcados={casas.map(c => ({ pais: c.chave, livro: c.livro!.titulo }))} />
    {casas.length > 0 && <ul className="mundo-lista">{casas.map(c => <li key={c.chave}>
      <span className="mundo-pais">{c.chave}</span><span className="mundo-livro">{c.livro!.titulo}</span>
      <button type="button" disabled={ocupado} onClick={() => aoLimpar(c.vinculoId!)} aria-label={`Tirar ${c.chave}`}><X size={13} /></button>
    </li>)}</ul>}
    {aberto && <form className="cartela-painel mundo-form" onSubmit={e => { e.preventDefault(); if (!nomePais || repetido || !livroId) return; aoPreencher(nomePais, livroId); setPais(''); setLivroId(''); setAberto(false); }}>
      <label><span>País</span><input list="paises-lista" maxLength={60} value={pais} onChange={e => setPais(e.target.value)} placeholder="Ex.: Japão" required autoFocus />
        <datalist id="paises-lista">{PAISES.map(p => <option key={p} value={p} />)}</datalist></label>
      {repetido && <small className="metas-aviso">Esse país já está na lista.</small>}
      <label><span>Livro lido em {ano}</span><select value={livroId} onChange={e => setLivroId(e.target.value)} required>
        <option value="">Escolha o livro…</option>{doAno.map(l => <option key={l.id} value={l.id}>{l.titulo} — {l.autor}</option>)}</select></label>
      {doAno.length === 0 && <small className="metas-aviso">Nenhum livro disponível: só valem livros concluídos em {ano}, e cada um em um país só.</small>}
      <div><button type="submit" className="botao-primario" disabled={ocupado || repetido}>Adicionar</button><button type="button" className="botao-secundario" onClick={() => setAberto(false)}>Cancelar</button></div>
    </form>}
  </section>;
}
