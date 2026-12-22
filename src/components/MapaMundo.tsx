import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { BookOpen } from 'lucide-react';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { codigoDoPais } from '../services/paises';

export interface LivroNoMapa { id: string; titulo: string; autor: string; capa: string }
interface Marcado { pais: string; livros: LivroNoMapa[] }
type Paises = FeatureCollection<Geometry, { name?: string }>;

const LARGURA = 960, ALTURA = 500;

/** Carrega o contorno dos países e as funções do mapa só quando o mapa aparece. */
async function carregarMapa() {
  const [atlas, topojson, d3] = await Promise.all([
    import('world-atlas/countries-110m.json'),
    import('topojson-client'),
    import('d3-geo'),
  ]);
  const topologia = (atlas.default ?? atlas) as unknown as Topology<{ countries: GeometryCollection<{ name?: string }> }>;
  const paises = topojson.feature(topologia, topologia.objects.countries) as Paises;
  const projecao = d3.geoNaturalEarth1().fitSize([LARGURA, ALTURA], { type: 'Sphere' });
  const caminho = d3.geoPath(projecao);
  return {
    esfera: caminho({ type: 'Sphere' }) ?? '',
    paises: paises.features
      .filter(f => f.id !== '010') // Antártida ocupa espaço sem ajudar na leitura
      .map((f: Feature<Geometry, { name?: string }>) => ({ id: Number(f.id), d: caminho(f) ?? '' }))
      .filter(p => p.d),
  };
}

export default function MapaMundo({ marcados, aoCorrigir }: { marcados: Marcado[]; aoCorrigir?: (autor: string, pais: string) => void }) {
  const [mapa, setMapa] = useState<Awaited<ReturnType<typeof carregarMapa>> | null>(null);
  const [erro, setErro] = useState(false);
  // Cartão com as capas: segue o mouse (hover) ou fica preso ao clicar/tocar no país (fixo).
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [fixo, setFixo] = useState<{ id: number; x: number; y: number } | null>(null);
  const figuraRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let ativo = true;
    carregarMapa().then(m => { if (ativo) setMapa(m); }).catch(() => { if (ativo) setErro(true); });
    return () => { ativo = false; };
  }, []);

  const porCodigo = useMemo(() => {
    const mapaCodigos = new Map<number, Marcado>();
    for (const m of marcados) {
      const codigo = codigoDoPais(m.pais);
      if (codigo !== null) mapaCodigos.set(codigo, m);
    }
    return mapaCodigos;
  }, [marcados]);
  const visiveis = useMemo(() => new Set(mapa?.paises.map(p => p.id) ?? []), [mapa]);
  const foraDoMapa = mapa ? marcados.filter(m => { const c = codigoDoPais(m.pais); return c === null || !visiveis.has(c); }) : [];

  if (erro) return <p className="mapa-aviso">Não foi possível carregar o mapa agora. Tente abrir a aba de novo mais tarde.</p>;
  if (!mapa) return <div className="mapa-carregando" aria-hidden="true">Carregando o mapa…</div>;

  const posicao = (e: MouseEvent) => {
    const r = figuraRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 };
  };
  const ativo = fixo ?? hover;
  const pais = ativo ? porCodigo.get(ativo.id) : undefined;
  const autores = pais ? [...new Set(pais.livros.map(l => l.autor))] : [];

  return <figure className="mapa-mundo" ref={figuraRef} onMouseLeave={() => setHover(null)}>
    <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label={`Mapa-múndi com ${porCodigo.size} ${porCodigo.size === 1 ? 'país marcado' : 'países marcados'}: ${marcados.map(m => m.pais).join(', ')}`}
      onClick={() => setFixo(null)}>
      <path d={mapa.esfera} className="mapa-oceano" />
      {mapa.paises.map((p, indice) => {
        const marcado = porCodigo.has(p.id);
        return <path key={indice} d={p.d}
          className={'mapa-pais' + (marcado ? ' marcado' : '') + (ativo?.id === p.id ? ' selecionado' : '')}
          onMouseMove={marcado ? e => setHover({ id: p.id, ...posicao(e) }) : undefined}
          onMouseEnter={marcado ? undefined : () => setHover(null)}
          onClick={marcado ? e => { e.stopPropagation(); setFixo(fixo?.id === p.id ? null : { id: p.id, ...posicao(e) }); } : undefined} />;
      })}
    </svg>
    {pais && ativo && <div className={'mapa-cartao' + (fixo ? ' fixo' : '')} role="dialog" aria-label={pais.pais}
      style={{ left: `${ativo.x}%`, top: `${ativo.y}%`, transform: `translate(${ativo.x > 60 ? 'calc(-100% - 14px)' : '14px'}, ${ativo.y > 55 ? 'calc(-100% - 10px)' : '10px'})` }}>
      <div className="mapa-cartao-topo"><strong>{pais.pais}</strong><small>{pais.livros.length} {pais.livros.length === 1 ? 'livro' : 'livros'}</small></div>
      <ul className="mapa-cartao-capas">{pais.livros.slice(0, 6).map(l => <li key={l.id} title={`${l.titulo} — ${l.autor}`}>
        {l.capa ? <img src={l.capa} alt="" /> : <span className="mapa-cartao-sem-capa"><BookOpen size={16} aria-hidden="true" /></span>}
        <small>{l.titulo}</small>
      </li>)}</ul>
      {fixo && aoCorrigir ? autores.map(autor => <button key={autor} type="button" className="ficha-acao-suave" onClick={e => { e.stopPropagation(); aoCorrigir(autor, pais.pais); setFixo(null); }}>País errado? Corrigir {autor}</button>)
        : <em>{aoCorrigir ? 'Clique para corrigir o país' : ''}</em>}
    </div>}
    <figcaption>
      <span>Passe o mouse num país pintado para ver as capas. Clique para fixar o cartão.</span>
      {foraDoMapa.length > 0 && <small>Não aparecem no mapa: {foraDoMapa.map(m => `${m.pais} (${m.livros.map(l => l.titulo).join(', ')})`).join('; ')}.</small>}
    </figcaption>
  </figure>;
}
