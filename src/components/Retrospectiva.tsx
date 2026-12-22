import { useEffect, useMemo } from 'react';
import { BookOpen, X } from 'lucide-react';
import { formatosDoLivro, ROTULOS_FORMATO, type Livro } from '../types/livro';
import { leiturasConcluidas } from '../services/desafiosCatalogo';
import { primeiroAutor, type PaisAutor } from '../services/autoresPais';

interface Props {
  livros: Livro[];
  ano: number;
  paisesAutores: Map<string, PaisAutor>;
  meta: { alvo: number } | undefined;
  desafios: { concluidos: number; total: number };
  aoFechar: () => void;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function Capa({ livro }: { livro: Livro }) {
  return livro.capa ? <img src={livro.capa} alt="" loading="lazy" /> : <span className="retro-sem-capa"><BookOpen size={18} aria-hidden="true" /></span>;
}

/** Resumo do ano de leituras, em formato de "cartaz" para ver e guardar (por captura de tela). */
export default function Retrospectiva({ livros, ano, paisesAutores, meta, desafios, aoFechar }: Props) {
  useEffect(() => {
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar(); };
    document.addEventListener('keydown', fechar);
    return () => document.removeEventListener('keydown', fechar);
  }, [aoFechar]);

  const r = useMemo(() => {
    const leituras = leiturasConcluidas(livros).filter(x => x.leitura.dataFim!.startsWith(String(ano)))
      .sort((a, b) => a.leitura.dataFim!.localeCompare(b.leitura.dataFim!));
    const contar = <T,>(itens: T[]) => { const m = new Map<T, number>(); for (const i of itens) m.set(i, (m.get(i) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
    const paginas = leituras.reduce((s, x) => s + (x.livro.paginas ?? 0), 0);
    const comNota = leituras.filter(x => x.leitura.nota !== null && Number.isFinite(x.leitura.nota));
    const favoritos = [...comNota].sort((a, b) => b.leitura.nota! - a.leitura.nota! || b.leitura.dataFim!.localeCompare(a.leitura.dataFim!));
    const comPaginas = leituras.filter(x => x.livro.paginas);
    const porMes = contar(leituras.map(x => Number(x.leitura.dataFim!.slice(5, 7)) - 1));
    const paises = contar(leituras.map(x => paisesAutores.get(primeiroAutor(x.livro.autor))?.pais).filter((p): p is string => !!p));
    const formatos = contar(leituras.flatMap(x => { const f = formatosDoLivro(x.livro); return f.length ? [f[0]] : ['sem' as const]; }));
    return {
      leituras, paginas,
      notaMedia: comNota.length ? comNota.reduce((s, x) => s + x.leitura.nota!, 0) / comNota.length : null,
      favorito: favoritos[0], notas10: comNota.filter(x => x.leitura.nota === 10).length,
      maisLongo: [...comPaginas].sort((a, b) => b.livro.paginas! - a.livro.paginas!)[0],
      maisCurto: [...comPaginas].sort((a, b) => a.livro.paginas! - b.livro.paginas!)[0],
      mes: porMes[0], generos: contar(leituras.map(x => x.livro.genero).filter(Boolean)).slice(0, 3),
      autor: contar(leituras.map(x => primeiroAutor(x.livro.autor)))[0], paises, formatos,
      primeiro: leituras[0], ultimo: leituras[leituras.length - 1],
    };
  }, [livros, ano, paisesAutores]);

  const emAndamento = ano === new Date().getFullYear();
  const total = r.leituras.length;

  return <div className="retro-fundo" onClick={aoFechar}>
    <article className="retro" role="dialog" aria-modal="true" aria-labelledby="retro-titulo" onClick={e => e.stopPropagation()}>
      <button type="button" className="retro-fechar" onClick={aoFechar} aria-label="Fechar retrospectiva"><X size={20} /></button>
      <header className="retro-cabecalho">
        <span className="subtitulo">MINHA BIBLIOTECA · RETROSPECTIVA</span>
        <h2 id="retro-titulo">Seu {ano} em livros</h2>
        {emAndamento && <p>Até agora — o ano ainda não acabou.</p>}
      </header>

      {total === 0 ? <p className="retro-vazio">Nenhuma leitura concluída com data em {ano} ainda.</p> : <>
        <section className="retro-numeros">
          <div><strong>{total}</strong><span>{total === 1 ? 'livro lido' : 'livros lidos'}</span>{meta && <small>meta: {meta.alvo} {total >= meta.alvo ? '✓' : ''}</small>}</div>
          <div><strong>{r.paginas >= 1000 ? numero(r.paginas / 1000) + ' mil' : r.paginas}</strong><span>páginas</span><small>≈ {Math.round(r.paginas / 365)} por dia</small></div>
          <div><strong>{r.notaMedia === null ? '—' : numero(r.notaMedia)}</strong><span>nota média</span>{r.notas10 > 0 && <small>{r.notas10} com nota 10</small>}</div>
          <div><strong>{r.paises.length}</strong><span>{r.paises.length === 1 ? 'país' : 'países'}</span><small>pelo autor</small></div>
        </section>

        <section className="retro-destaques">
          {r.favorito && <div className="retro-destaque retro-favorito"><Capa livro={r.favorito.livro} /><span><em>Favorito do ano</em><strong>{r.favorito.livro.titulo}</strong><small>{r.favorito.livro.autor} · nota {numero(r.favorito.leitura.nota!)}</small></span></div>}
          {r.maisLongo && <div className="retro-destaque"><Capa livro={r.maisLongo.livro} /><span><em>O mais longo</em><strong>{r.maisLongo.livro.titulo}</strong><small>{r.maisLongo.livro.paginas} páginas</small></span></div>}
          {r.maisCurto && r.maisCurto !== r.maisLongo && <div className="retro-destaque"><Capa livro={r.maisCurto.livro} /><span><em>O mais curto</em><strong>{r.maisCurto.livro.titulo}</strong><small>{r.maisCurto.livro.paginas} páginas</small></span></div>}
        </section>

        <section className="retro-fatos">
          {r.mes && <p><em>Mês mais lido</em><strong>{MESES[r.mes[0]]}</strong> · {r.mes[1]} {r.mes[1] === 1 ? 'livro' : 'livros'}</p>}
          {r.autor && r.autor[1] > 1 && <p><em>Autor mais lido</em><strong>{r.autor[0]}</strong> · {r.autor[1]} livros</p>}
          {r.generos.length > 0 && <p><em>Gêneros favoritos</em><strong>{r.generos.map(([g]) => g).join(', ')}</strong></p>}
          {r.formatos.length > 0 && <p><em>Como você leu</em><strong>{r.formatos.map(([f, n]) => `${n} ${f === 'sem' ? 'sem exemplar' : ROTULOS_FORMATO[f].toLowerCase()}`).join(' · ')}</strong></p>}
          {r.paises.length > 0 && <p><em>Viagem pelo mundo</em><strong>{r.paises.map(([p]) => p).join(', ')}</strong></p>}
          {desafios.total > 0 && <p><em>Desafios</em><strong>{desafios.concluidos} de {desafios.total} concluídos</strong></p>}
          {r.primeiro && r.ultimo && r.primeiro !== r.ultimo && <p><em>Do primeiro ao último</em><strong>{r.primeiro.livro.titulo}</strong> → <strong>{r.ultimo.livro.titulo}</strong></p>}
        </section>

        <section className="retro-mosaico" aria-label={`Capas dos ${total} livros lidos em ${ano}`}>
          {r.leituras.map(x => <span key={x.leitura.id} title={`${x.livro.titulo} — ${x.livro.autor}`}><Capa livro={x.livro} /></span>)}
        </section>
        <p className="retro-rodape">Para guardar, tire um print desta tela.</p>
      </>}
    </article>
  </div>;
}
