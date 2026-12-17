import { useMemo } from 'react';
import { Layers } from 'lucide-react';
import type { Livro } from '../types/livro';

/*
 * Visão de séries: agrupa os livros pelo nome da série, em ordem de volume, e aponta
 * os números de volume que faltam entre o primeiro e o último que a usuária tem.
 */

type Serie = { nome: string; livros: Livro[]; faltando: number[]; semVolume: number };

export function formatarVolume(volume: number): string {
  return volume.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function montarSeries(livros: Livro[]): Serie[] {
  const grupos = new Map<string, Livro[]>();
  for (const livro of livros) {
    const nome = (livro.serieNome ?? '').trim();
    if (nome) grupos.set(nome, [...(grupos.get(nome) ?? []), livro]);
  }
  return [...grupos.entries()].map(([nome, doGrupo]) => {
    const ordenados = [...doGrupo].sort((a, b) =>
      (a.volume ?? Number.POSITIVE_INFINITY) - (b.volume ?? Number.POSITIVE_INFINITY) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
    const inteiros = new Set(ordenados.map(l => l.volume).filter((v): v is number => v != null && Number.isInteger(v)));
    const maior = Math.max(0, ...inteiros);
    const faltando = Array.from({ length: maior }, (_, i) => i + 1).filter(n => !inteiros.has(n));
    return { nome, livros: ordenados, faltando, semVolume: ordenados.filter(l => l.volume == null).length };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

interface Props {
  livros: Livro[];
  aoAbrir: (livro: Livro) => void;
}

export default function SeriesLiterarias({ livros, aoAbrir }: Props) {
  const series = useMemo(() => montarSeries(livros), [livros]);

  if (series.length === 0) {
    return <section className="secao-estante"><div className="estado-vazio">
      <div className="estado-vazio-icone">📚</div>
      <h3>Nenhuma série vinculada ainda</h3>
      <p>Para ligar um livro a uma série, abra <strong>Editar livro</strong> e preencha os campos <strong>Série</strong> e <strong>Volume</strong>.</p>
    </div></section>;
  }

  return (
    <section className="secao-estante series-literarias">
      <div className="secao-titulo"><div><span className="subtitulo">SUA COLEÇÃO</span><h3>{series.length} {series.length === 1 ? 'série' : 'séries'}</h3></div></div>
      <div className="series-grade">
        {series.map(serie => (
          <article className="serie-cartao" key={serie.nome}>
            <header>
              <Layers size={18} aria-hidden="true" />
              <h4>{serie.nome}</h4>
              <span className="serie-contagem">{serie.livros.length} {serie.livros.length === 1 ? 'livro' : 'livros'}</span>
            </header>
            <ol>
              {serie.livros.map(livro => (
                <li key={livro.id}>
                  <button type="button" onClick={() => aoAbrir(livro)} title="Ver ficha completa">
                    <span className="serie-volume">{livro.volume != null ? 'Vol. ' + formatarVolume(livro.volume) : '—'}</span>
                    <span className="serie-titulo">{livro.titulo}</span>
                  </button>
                </li>
              ))}
            </ol>
            {serie.faltando.length > 0 && <p className="serie-faltando">
              {serie.faltando.length === 1 ? 'Falta o volume ' : 'Faltam os volumes '}{serie.faltando.join(', ')}
            </p>}
            {serie.semVolume > 0 && <p className="serie-aviso">
              {serie.semVolume === 1 ? '1 livro sem número de volume' : serie.semVolume + ' livros sem número de volume'}
            </p>}
          </article>
        ))}
      </div>
    </section>
  );
}
