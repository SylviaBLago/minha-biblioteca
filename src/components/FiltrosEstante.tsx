import { useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { ROTULOS_STATUS, type Livro, type StatusLivro } from '../types/livro';

export type Ordem = 'padrao' | 'titulo' | 'autor' | 'leitura' | 'nota' | 'recentes';

export interface Filtros {
  status: StatusLivro | '';
  genero: string;
  autor: string;
  serie: string;
  anoLeitura: string;
  notaMinima: string;
  ordem: Ordem;
}

export const FILTROS_VAZIOS: Filtros = { status: '', genero: '', autor: '', serie: '', anoLeitura: '', notaMinima: '', ordem: 'padrao' };

const ROTULOS_ORDEM: Record<Ordem, string> = {
  padrao: 'Padrão da página', titulo: 'Título (A–Z)', autor: 'Autor (A–Z)',
  leitura: 'Lidos mais recentemente', nota: 'Maior nota', recentes: 'Adicionados recentemente',
};

/** Datas de conclusão e notas de todas as leituras do livro. */
function leiturasConcluidas(livro: Livro) {
  const leituras = livro.historico?.length ? livro.historico : [{ status: livro.status, dataFim: livro.dataFim ?? null, nota: livro.nota }];
  return leituras.filter(l => l.status === 'concluido');
}
const ultimaLeitura = (l: Livro) => leiturasConcluidas(l).map(x => x.dataFim ?? '').sort().pop() ?? '';
const melhorNota = (l: Livro) => {
  const notas = (l.historico?.length ? l.historico.map(h => h.nota) : [l.nota]).filter((n): n is number => n !== null && Number.isFinite(n));
  return notas.length ? Math.max(...notas) : null;
};

export function quantosFiltros(f: Filtros) {
  return [f.status, f.genero, f.autor, f.serie, f.anoLeitura, f.notaMinima].filter(Boolean).length;
}

export function aplicarFiltros(livros: Livro[], f: Filtros): Livro[] {
  let lista = livros.filter(l =>
    (!f.status || l.status === f.status)
    && (!f.genero || (l.genero || 'Não informado') === f.genero)
    && (!f.autor || l.autor === f.autor)
    && (!f.serie || l.serieNome === f.serie)
    && (!f.anoLeitura || leiturasConcluidas(l).some(x => x.dataFim?.startsWith(f.anoLeitura)))
    && (!f.notaMinima || (melhorNota(l) ?? -1) >= Number(f.notaMinima)));
  const pt = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
  if (f.ordem === 'titulo') lista = [...lista].sort((a, b) => pt(a.titulo, b.titulo));
  if (f.ordem === 'autor') lista = [...lista].sort((a, b) => pt(a.autor, b.autor) || (a.volume ?? 0) - (b.volume ?? 0) || pt(a.titulo, b.titulo));
  if (f.ordem === 'leitura') lista = [...lista].sort((a, b) => ultimaLeitura(b).localeCompare(ultimaLeitura(a)) || pt(a.titulo, b.titulo));
  if (f.ordem === 'nota') lista = [...lista].sort((a, b) => (melhorNota(b) ?? -1) - (melhorNota(a) ?? -1) || pt(a.titulo, b.titulo));
  if (f.ordem === 'recentes') lista = [...lista].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  return lista;
}

interface Props {
  /** Livros da página atual, antes dos filtros (as opções saem deles). */
  livros: Livro[];
  filtros: Filtros;
  aoMudar: (filtros: Filtros) => void;
}

export default function FiltrosEstante({ livros, filtros, aoMudar }: Props) {
  const [aberto, setAberto] = useState(false);
  const opcoes = useMemo(() => {
    const unicos = (valores: string[]) => [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return {
      status: (Object.keys(ROTULOS_STATUS) as StatusLivro[]).filter(s => livros.some(l => l.status === s)),
      generos: unicos(livros.map(l => l.genero || 'Não informado')),
      autores: unicos(livros.map(l => l.autor)),
      series: unicos(livros.map(l => l.serieNome ?? '')),
      anos: unicos(livros.flatMap(l => leiturasConcluidas(l).map(x => x.dataFim?.slice(0, 4) ?? ''))).reverse(),
    };
  }, [livros]);
  const ativos = quantosFiltros(filtros);
  const mudar = <K extends keyof Filtros>(campo: K, valor: Filtros[K]) => aoMudar({ ...filtros, [campo]: valor });

  const etiquetas: { campo: keyof Filtros; texto: string }[] = [];
  if (filtros.status) etiquetas.push({ campo: 'status', texto: ROTULOS_STATUS[filtros.status] });
  if (filtros.genero) etiquetas.push({ campo: 'genero', texto: filtros.genero });
  if (filtros.autor) etiquetas.push({ campo: 'autor', texto: filtros.autor });
  if (filtros.serie) etiquetas.push({ campo: 'serie', texto: 'Série ' + filtros.serie });
  if (filtros.anoLeitura) etiquetas.push({ campo: 'anoLeitura', texto: 'Lidos em ' + filtros.anoLeitura });
  if (filtros.notaMinima) etiquetas.push({ campo: 'notaMinima', texto: 'Nota ' + filtros.notaMinima.replace('.', ',') + ' ou mais' });

  return (
    <div className="filtros-estante">
      <div className="filtros-barra">
        <button type="button" className={'botao-busca' + (ativos ? ' filtros-ativo' : '')} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          <SlidersHorizontal size={17} /> Filtros{ativos ? ` (${ativos})` : ''}
        </button>
        <label className="filtros-ordem"><span>Ordenar</span>
          <select value={filtros.ordem} onChange={e => mudar('ordem', e.target.value as Ordem)}>
            {(Object.keys(ROTULOS_ORDEM) as Ordem[]).map(o => <option key={o} value={o}>{ROTULOS_ORDEM[o]}</option>)}
          </select>
        </label>
        {etiquetas.map(e => <button key={e.campo} type="button" className="filtro-etiqueta" onClick={() => mudar(e.campo, '' as never)} aria-label={`Remover filtro ${e.texto}`}>{e.texto} <X size={13} /></button>)}
        {ativos > 0 && <button type="button" className="filtro-limpar" onClick={() => aoMudar({ ...FILTROS_VAZIOS, ordem: filtros.ordem })}>Limpar filtros</button>}
      </div>
      {aberto && <div className="filtros-painel">
        <label><span>Status</span><select value={filtros.status} onChange={e => mudar('status', e.target.value as StatusLivro | '')}>
          <option value="">Todos</option>{opcoes.status.map(s => <option key={s} value={s}>{ROTULOS_STATUS[s]}</option>)}</select></label>
        <label><span>Gênero</span><select value={filtros.genero} onChange={e => mudar('genero', e.target.value)}>
          <option value="">Todos</option>{opcoes.generos.map(g => <option key={g}>{g}</option>)}</select></label>
        <label><span>Autor</span><select value={filtros.autor} onChange={e => mudar('autor', e.target.value)}>
          <option value="">Todos</option>{opcoes.autores.map(a => <option key={a}>{a}</option>)}</select></label>
        <label><span>Série</span><select value={filtros.serie} onChange={e => mudar('serie', e.target.value)} disabled={!opcoes.series.length}>
          <option value="">Todas</option>{opcoes.series.map(s => <option key={s}>{s}</option>)}</select></label>
        <label><span>Lidos em</span><select value={filtros.anoLeitura} onChange={e => mudar('anoLeitura', e.target.value)} disabled={!opcoes.anos.length}>
          <option value="">Qualquer ano</option>{opcoes.anos.map(a => <option key={a}>{a}</option>)}</select></label>
        <label><span>Nota mínima</span><select value={filtros.notaMinima} onChange={e => mudar('notaMinima', e.target.value)}>
          <option value="">Qualquer nota</option>{['10', '9', '8', '7', '6', '5'].map(n => <option key={n} value={n}>{n} ou mais</option>)}</select></label>
      </div>}
    </div>
  );
}
