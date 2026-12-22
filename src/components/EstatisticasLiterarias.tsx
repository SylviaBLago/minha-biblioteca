import { useMemo, useState } from 'react';
import type { Livro, HistoricoLeitura } from '../types/livro';
import { formatosDoLivro } from '../types/livro';

type FiltroFormato = '' | 'fisico' | 'ebook' | 'audiobook' | 'nenhum';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const FAIXAS_NOTA = [
  { rotulo: '10', min: 10, max: 10 },
  { rotulo: '9 a 9,5', min: 9, max: 9.99 },
  { rotulo: '8 a 8,5', min: 8, max: 8.99 },
  { rotulo: '7 a 7,5', min: 7, max: 7.99 },
  { rotulo: '6 a 6,5', min: 6, max: 6.99 },
  { rotulo: '5 ou menos', min: 0, max: 5.99 },
];
const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function combinaFormato(livro: Livro, formato: FiltroFormato) {
  if (!formato) return true;
  const formatos = formatosDoLivro(livro);
  return formato === 'nenhum' ? formatos.length === 0 : formatos.includes(formato);
}

/** Barras horizontais com rótulo e valor. */
function Barras({ itens, formatar = String }: { itens: [string, number][]; formatar?: (n: number) => string }) {
  const max = Math.max(1, ...itens.map(([, v]) => v));
  return <div className="estatisticas-barras">{itens.map(([nome, valor]) => <div className="estatisticas-barra" key={nome}>
    <div className="estatisticas-barra-label"><span>{nome}</span><strong>{formatar(valor)}</strong></div>
    <div className="estatisticas-trilho"><div style={{ width: `${100 * valor / max}%` }} /></div>
  </div>)}</div>;
}

/** Colunas verticais, uma por período (meses ou anos). */
function Colunas({ itens, formatar = String, rotulo }: { itens: [string, number][]; formatar?: (n: number) => string; rotulo: string }) {
  const max = Math.max(1, ...itens.map(([, v]) => v));
  return <div className="estatisticas-colunas" role="img" aria-label={rotulo + ': ' + itens.map(([n, v]) => `${n} ${formatar(v)}`).join(', ')}>
    {itens.map(([nome, valor]) => <div className="estatisticas-coluna" key={nome}>
      <small>{valor ? formatar(valor) : ''}</small>
      <div className="estatisticas-coluna-trilho"><div style={{ height: `${100 * valor / max}%` }} /></div>
      <span>{nome}</span>
    </div>)}
  </div>;
}

export default function EstatisticasLiterarias({ livros }: { livros: Livro[] }) {
  const [ano, setAno] = useState('');
  const [formato, setFormato] = useState<FiltroFormato>('');

  const todosRegistros = useMemo(() => livros.flatMap(l => (l.historico?.length
    ? l.historico
    : [{ id: l.id, status: l.status, nota: l.nota, dataFim: l.dataFim ?? null } as HistoricoLeitura]
  ).map(leitura => ({ livro: l, leitura }))).filter(({ leitura }) => leitura.status !== 'quero_ler'), [livros]);

  const anosDisponiveis = useMemo(() => [...new Set(todosRegistros
    .filter(({ leitura }) => leitura.status === 'concluido' && /^\d{4}/.test(leitura.dataFim ?? ''))
    .map(({ leitura }) => leitura.dataFim!.slice(0, 4)))].sort().reverse(), [todosRegistros]);

  const resumo = useMemo(() => {
    const colecao = livros.filter(l => formatosDoLivro(l).length > 0 && combinaFormato(l, formato));
    const registros = todosRegistros.filter(({ livro }) => combinaFormato(livro, formato));
    const concluidas = registros.filter(({ leitura }) => leitura.status === 'concluido' && (!ano || leitura.dataFim?.startsWith(ano)));
    const notas = concluidas.map(({ leitura }) => leitura.nota).filter((nota): nota is number => nota !== null && Number.isFinite(nota));

    const generos = new Map<string, number>();
    for (const { livro } of concluidas) {
      const genero = livro.genero.trim() || 'Não informado';
      generos.set(genero, (generos.get(genero) ?? 0) + 1);
    }

    // Por período: meses do ano escolhido, ou anos quando nenhum ano é escolhido.
    const periodos = new Map<string, { leituras: number; paginas: number }>();
    if (ano) MESES.forEach(m => periodos.set(m, { leituras: 0, paginas: 0 }));
    for (const { livro, leitura } of concluidas) {
      const data = leitura.dataFim ?? '';
      if (!/^\d{4}-\d{2}/.test(data)) continue;
      const chave = ano ? MESES[Number(data.slice(5, 7)) - 1] : data.slice(0, 4);
      const atual = periodos.get(chave) ?? { leituras: 0, paginas: 0 };
      periodos.set(chave, { leituras: atual.leituras + 1, paginas: atual.paginas + (livro.paginas ?? 0) });
    }
    const porPeriodo = ano ? [...periodos] : [...periodos].sort((a, b) => a[0].localeCompare(b[0]));

    return {
      livros: colecao.length,
      concluidas: concluidas.length,
      unicos: new Set(concluidas.map(({ livro }) => livro.id)).size,
      semData: concluidas.filter(({ leitura }) => !leitura.dataFim).length,
      paginas: concluidas.reduce((soma, { livro }) => soma + (livro.paginas ?? 0), 0),
      andamento: registros.filter(({ leitura }) => leitura.status === 'lendo').length,
      avaliadas: notas.length,
      notaMedia: notas.length ? numero(notas.reduce((a, b) => a + b, 0) / notas.length) : '—',
      generos: [...generos].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).slice(0, 7),
      leiturasPorPeriodo: porPeriodo.map(([p, v]) => [p, v.leituras] as [string, number]),
      paginasPorPeriodo: porPeriodo.map(([p, v]) => [p, v.paginas] as [string, number]),
      notas: FAIXAS_NOTA.map(f => [f.rotulo, notas.filter(n => n >= f.min && n <= f.max).length] as [string, number]),
    };
  }, [livros, todosRegistros, ano, formato]);

  const periodo = ano ? 'mês' : 'ano';
  const paginasTexto = (n: number) => n >= 1000 ? numero(n / 1000) + ' mil' : String(n);
  const recorte = [ano && `lidos em ${ano}`, formato === 'fisico' ? 'livros físicos' : formato === 'ebook' ? 'ebooks' : formato === 'audiobook' ? 'audiobooks' : formato === 'nenhum' ? 'livros sem exemplar' : ''].filter(Boolean).join(' · ');

  return <div className="estatisticas-painel">
    <div className="estatisticas-intro"><span className="subtitulo">SUA VIDA ENTRE LIVROS</span><h3>Suas histórias em números</h3><p>Um retrato das leituras registradas na sua biblioteca{recorte ? ` — ${recorte}` : ''}.</p></div>

    <div className="estatisticas-filtros">
      <label><span>Ano da leitura</span><select value={ano} onChange={e => setAno(e.target.value)}>
        <option value="">Todos os anos</option>{anosDisponiveis.map(a => <option key={a}>{a}</option>)}</select></label>
      <label><span>Formato</span><select value={formato} onChange={e => setFormato(e.target.value as FiltroFormato)}>
        <option value="">Todos</option><option value="fisico">Físico</option><option value="ebook">Ebook</option><option value="audiobook">Audiobook</option><option value="nenhum">Sem exemplar</option></select></label>
      {(ano || formato) && <button type="button" className="filtro-limpar" onClick={() => { setAno(''); setFormato(''); }}>Limpar filtros</button>}
    </div>

    <section className="estatisticas-resumo" aria-label="Indicadores de leitura">
      <div className="estatistica-card"><span>Leituras concluídas</span><strong>{resumo.concluidas}</strong><small>{resumo.unicos} {resumo.unicos === 1 ? 'título diferente' : 'títulos diferentes'} · inclui releituras</small></div>
      <div className="estatistica-card"><span>Páginas lidas</span><strong>{paginasTexto(resumo.paginas)}</strong><small>Soma das páginas dos livros concluídos</small></div>
      <div className="estatistica-card"><span>Nota média</span><strong>{resumo.notaMedia}</strong><small>{resumo.avaliadas} {resumo.avaliadas === 1 ? 'avaliação' : 'avaliações'} · escala de 0 a 10</small></div>
      {(!ano || ano === String(new Date().getFullYear())) && <div className="estatistica-card"><span>Lendo atualmente</span><strong>{resumo.andamento}</strong><small>Leituras em andamento</small></div>}
      <div className="estatistica-card"><span>Livros na estante</span><strong>{resumo.livros}</strong><small>Títulos que você possui</small></div>
    </section>

    <div className="estatisticas-secoes">
      <section className="estatisticas-bloco"><h4>Leituras por {periodo}</h4><p>{ano ? `Mês de conclusão das leituras de ${ano}.` : 'Ano de conclusão informado em cada leitura.'}</p>
        {resumo.leiturasPorPeriodo.some(([, v]) => v) ? <Colunas itens={resumo.leiturasPorPeriodo} rotulo={`Leituras por ${periodo}`} /> : <div className="estatisticas-vazio">Registre uma data de término para acompanhar suas leituras ao longo do tempo.</div>}
      </section>
      <section className="estatisticas-bloco"><h4>Páginas lidas por {periodo}</h4><p>Soma das páginas dos livros concluídos em cada {periodo}.</p>
        {resumo.paginasPorPeriodo.some(([, v]) => v) ? <Colunas itens={resumo.paginasPorPeriodo} formatar={paginasTexto} rotulo={`Páginas lidas por ${periodo}`} /> : <div className="estatisticas-vazio">As páginas aparecem aqui quando houver leituras concluídas com data.</div>}
      </section>
      <section className="estatisticas-bloco"><h4>Gêneros mais lidos</h4><p>Contagem de leituras concluídas por gênero, incluindo releituras.</p>
        {resumo.generos.length ? <Barras itens={resumo.generos} /> : <div className="estatisticas-vazio">Os gêneros aparecerão aqui quando você concluir suas primeiras leituras.</div>}
      </section>
      <section className="estatisticas-bloco"><h4>Distribuição das notas</h4><p>Quantas leituras concluídas receberam cada nota.</p>
        {resumo.avaliadas ? <Barras itens={resumo.notas} /> : <div className="estatisticas-vazio">As notas aparecem aqui quando você avaliar suas leituras.</div>}
      </section>
    </div>
    <p className="estatisticas-nota">Os indicadores são calculados a partir dos seus registros. Com um ano escolhido, entram só as leituras concluídas naquele ano; leituras sem data de término não entram nos gráficos por período{resumo.semData ? ` (${resumo.semData} sem data)` : ''}.</p>
  </div>;
}
