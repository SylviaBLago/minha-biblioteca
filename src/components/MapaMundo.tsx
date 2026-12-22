import { useEffect, useMemo, useState } from 'react';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { codigoDoPais } from '../services/paises';

interface Marcado { pais: string; livro: string }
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

export default function MapaMundo({ marcados, aoSelecionar }: { marcados: Marcado[]; aoSelecionar?: (pais: string | null) => void }) {
  const [mapa, setMapa] = useState<Awaited<ReturnType<typeof carregarMapa>> | null>(null);
  const [erro, setErro] = useState(false);
  const [selecionado, setSelecionado] = useState<number | null>(null);

  useEffect(() => {
    let ativo = true;
    carregarMapa().then(m => { if (ativo) setMapa(m); }).catch(() => { if (ativo) setErro(true); });
    return () => { ativo = false; };
  }, []);

  const porCodigo = useMemo(() => {
    const mapaCodigos = new Map<number, Marcado[]>();
    for (const m of marcados) {
      const codigo = codigoDoPais(m.pais);
      if (codigo !== null) mapaCodigos.set(codigo, [...(mapaCodigos.get(codigo) ?? []), m]);
    }
    return mapaCodigos;
  }, [marcados]);
  const visiveis = useMemo(() => new Set(mapa?.paises.map(p => p.id) ?? []), [mapa]);
  const foraDoMapa = mapa ? marcados.filter(m => { const c = codigoDoPais(m.pais); return c === null || !visiveis.has(c); }) : [];

  if (erro) return <p className="mapa-aviso">Não foi possível carregar o mapa agora. A lista de países abaixo continua valendo.</p>;
  if (!mapa) return <div className="mapa-carregando" aria-hidden="true">Carregando o mapa…</div>;

  const info = selecionado !== null ? porCodigo.get(selecionado) : undefined;
  return <figure className="mapa-mundo">
    <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label={`Mapa-múndi com ${porCodigo.size} ${porCodigo.size === 1 ? 'país marcado' : 'países marcados'}`}>
      <path d={mapa.esfera} className="mapa-oceano" />
      {mapa.paises.map((p, indice) => {
        const marcadosAqui = porCodigo.get(p.id);
        return <path key={indice} d={p.d}
          className={'mapa-pais' + (marcadosAqui ? ' marcado' : '') + (selecionado === p.id ? ' selecionado' : '')}
          onClick={() => { const novo = marcadosAqui && selecionado !== p.id ? p.id : null; setSelecionado(novo); aoSelecionar?.(novo !== null && marcadosAqui ? marcadosAqui[0].pais : null); }}>
          {marcadosAqui && <title>{marcadosAqui.map(m => `${m.pais}: ${m.livro}`).join('\n')}</title>}
        </path>;
      })}
    </svg>
    <figcaption aria-live="polite">
      {aoSelecionar ? <span>Toque num país pintado para ver os livros.</span>
        : info ? info.map(m => <span key={m.pais}><strong>{m.pais}</strong> · {m.livro}</span>)
        : <span>Toque num país pintado para ver o livro.</span>}
      {foraDoMapa.length > 0 && <small>Não aparecem no mapa: {foraDoMapa.map(m => m.pais).join(', ')} (países pequenos ou nome não reconhecido).</small>}
    </figcaption>
  </figure>;
}
