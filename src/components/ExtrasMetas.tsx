import { useEffect, useMemo, useState } from 'react';
import { listarTbr } from '../services/metasSupabase';
import { BookOpen, Dices } from 'lucide-react';
import { formatosDoLivro, type Livro } from '../types/livro';

type Tamanho = '' | 'curto' | 'medio' | 'longo';
const TAMANHOS: Record<Exclude<Tamanho, ''>, [string, (p: number) => boolean]> = {
  curto: ['Curto (até 250 páginas)', p => p <= 250],
  medio: ['Médio (251 a 450)', p => p > 250 && p <= 450],
  longo: ['Longo (mais de 450)', p => p > 450],
};

/** Sorteia a próxima leitura entre os livros que você tem e ainda quer ler. */
export function PoteLeituras({ livros, aoAbrir, usuarioId }: { livros: Livro[]; aoAbrir: (livro: Livro) => void; usuarioId: string | null }) {
  // Lista do ano em curso (em dezembro, a do ano seguinte, que é a que está sendo planejada).
  const hoje = new Date();
  const anoLista = hoje.getMonth() === 11 ? hoje.getFullYear() + 1 : hoje.getFullYear();
  const [lista, setLista] = useState<string[]>([]);
  const [soLista, setSoLista] = useState(false);
  useEffect(() => {
    if (!usuarioId) return;
    let ativo = true;
    listarTbr(usuarioId, anoLista).then(ids => { if (ativo) setLista(ids); }).catch(() => { /* sem lista: o pote usa a estante toda */ });
    return () => { ativo = false; };
  }, [usuarioId, anoLista]);
  const [genero, setGenero] = useState('');
  const [tamanho, setTamanho] = useState<Tamanho>('');
  const [sorteado, setSorteado] = useState<Livro | null>(null);
  const pote = useMemo(() => livros.filter(l => l.status === 'quero_ler' && formatosDoLivro(l).length > 0), [livros]);
  const generos = useMemo(() => [...new Set(pote.map(l => l.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [pote]);
  const elegiveis = pote.filter(l => (!soLista || lista.includes(l.id)) && (!genero || l.genero === genero) && (!tamanho || (l.paginas != null && TAMANHOS[tamanho][1](l.paginas))));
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
    {lista.length > 0 && <label className="pote-so-lista"><input type="checkbox" checked={soLista} onChange={e => { setSoLista(e.target.checked); setSorteado(null); }} /> Sortear só da minha lista de {anoLista}</label>}
    <button type="button" className="botao-primario extra-sortear" onClick={sortear} disabled={!elegiveis.length}><Dices size={17} /> {sorteado ? 'Sortear outro' : 'Sortear'}</button>
    {!elegiveis.length && <small>Nenhum livro com esses filtros.</small>}
    <div aria-live="polite">{sorteado && <button type="button" className="pote-resultado" onClick={() => aoAbrir(sorteado)}>
      <span className="painel-capa">{sorteado.capa ? <img src={sorteado.capa} alt="" /> : <BookOpen size={22} aria-hidden="true" />}</span>
      <span><strong>{sorteado.titulo}</strong><small>{sorteado.autor}{sorteado.paginas ? ` · ${sorteado.paginas} páginas` : ''}</small><em>Ver ficha →</em></span>
    </button>}</div>
  </section>;
}

const CORES_LOMBADA = ['#738a70', '#8a5a2b', '#b98b2a', '#354f3d', '#a4573f', '#5d7a8c', '#7d5a6e', '#9a8a4a', '#4f6f5c', '#b5714c'];

/** Número estável a partir do id, para cada lombada ter sempre a mesma cor e largura. */
function semente(texto: string) {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0;
  return h;
}

/** Quanto da biblioteca física já foi lido, em qualquer época: vale toda leitura concluída, com ou sem data. */
export function LeiaSuaEstante({ livros }: { livros: Livro[] }) {
  const dados = useMemo(() => {
    const fisicos = livros.filter(l => formatosDoLivro(l).includes('fisico'))
      .sort((a, b) => (a.genero || '~').localeCompare(b.genero || '~', 'pt-BR') || a.autor.localeCompare(b.autor, 'pt-BR') || (a.volume ?? 0) - (b.volume ?? 0));
    const leituras = (l: Livro) => l.historico?.length ? l.historico : [{ status: l.status, dataFim: l.dataFim ?? null }];
    const concluido = (l: Livro) => leituras(l).some(h => h.status === 'concluido');
    // Primeira data de conclusão de cada livro (para a evolução ano a ano).
    const primeiraData = (l: Livro) => leituras(l).filter(h => h.status === 'concluido' && h.dataFim).map(h => h.dataFim!).sort()[0];
    const lidos = fisicos.filter(concluido);
    const anos = [...new Set(lidos.map(primeiraData).filter(Boolean).map(d => Number(d!.slice(0, 4))))].sort();
    const evolucao = anos.map(ano => ({ rotulo: String(ano), lidos: fisicos.filter(l => { const d = primeiraData(l); return !!d && Number(d.slice(0, 4)) <= ano; }).length }));
    evolucao.push({ rotulo: 'Hoje', lidos: lidos.length });
    return { fisicos, lidosIds: new Set(lidos.map(l => l.id)), total: fisicos.length, lidos: lidos.length, evolucao, semData: lidos.filter(l => !primeiraData(l)).length };
  }, [livros]);
  const pct = dados.total ? Math.round(dados.lidos / dados.total * 100) : 0;
  const [destaque, setDestaque] = useState<Livro | null>(null);

  return <section className="extra-cartao extra-estante" aria-labelledby="titulo-estante">
    <div className="estante-topo">
      <div><h4 id="titulo-estante">Leia sua estante</h4>
        <p>Quanto da sua biblioteca física você já leu, em qualquer época. Não muda com o ano escolhido.</p></div>
      <p className="meta-numeros"><strong>{pct}%</strong> {dados.lidos} de {dados.total}</p>
    </div>

    <div className="estante-desenho" role="img" aria-label={`Estante com ${dados.total} livros físicos, ${dados.lidos} lidos`} onMouseLeave={() => setDestaque(null)}>
      {dados.fisicos.map(l => {
        const n = semente(l.id), lido = dados.lidosIds.has(l.id);
        const altura = 44 + Math.min(26, Math.round((l.paginas ?? 300) / 40));
        const largura = 8 + Math.min(8, Math.round((l.paginas ?? 300) / 120));
        return <span key={l.id} className="lombada-vaga"><span className={'lombada' + (lido ? ' lida' : '')} title={`${l.titulo} — ${l.autor}${lido ? ' · lido' : ''}`}
          style={{ height: altura, width: largura, background: lido ? CORES_LOMBADA[n % CORES_LOMBADA.length] : undefined }}
          onMouseEnter={() => setDestaque(l)} /></span>;
      })}
    </div>
    <small className="estante-legenda" aria-live="polite">{destaque
      ? <><strong>{destaque.titulo}</strong> · {destaque.autor} · {dados.lidosIds.has(destaque.id) ? 'lido' : 'ainda não lido'}</>
      : <>Lombadas coloridas são os livros lidos; as claras, os que faltam ({dados.total - dados.lidos}). Organizada por gênero e autor.</>}</small>

    {dados.evolucao.length > 1 && <div className="estante-evolucao">
      <h5>Evolução</h5>
      <div className="estatisticas-colunas estante-colunas" role="img" aria-label={'Parte da estante lida ao fim de cada ano: ' + dados.evolucao.map(e => `${e.rotulo} ${Math.round(e.lidos / Math.max(1, dados.total) * 100)}%`).join(', ')}>
        {dados.evolucao.map(e => { const v = Math.round(e.lidos / Math.max(1, dados.total) * 100); return <div className="estatisticas-coluna" key={e.rotulo}>
          <small>{v}%</small>
          <div className="estatisticas-coluna-trilho"><div style={{ height: `${v}%` }} /></div>
          <span>{e.rotulo}</span>
        </div>; })}
      </div>
      <small>Parte da estante atual que já estava lida ao fim de cada ano.{dados.semData ? ` ${dados.semData} ${dados.semData === 1 ? 'livro lido sem data só entra' : 'livros lidos sem data só entram'} em “Hoje”.` : ''}</small>
    </div>}
  </section>;
}
