import { useEffect, useMemo, useState } from 'react';
import { listarMetasEDesafios } from '../services/metasSupabase';
import { BookOpen, Layers, PenLine } from 'lucide-react';
import { formatosDoLivro, type HistoricoLeitura, type Livro } from '../types/livro';
import { formatarVolume } from './SeriesLiterarias';

interface Props {
  livros: Livro[];
  /** Abre o diário da leitura em andamento. */
  aoRegistrar: (livro: Livro, leituraId: string) => void;
  /** Abre a ficha do livro. */
  aoAbrir: (livro: Livro) => void;
  /** Leva para a página de descobrir a próxima leitura. */
  aoEscolherLeitura: () => void;
  /** Conta logada (null no modo local, que não tem metas). */
  usuarioId: string | null;
  aoVerMetas: () => void;
}

/** Leituras do livro: o histórico, ou a leitura única guardada no próprio livro. */
function leiturasDe(livro: Livro): HistoricoLeitura[] {
  if (livro.historico?.length) return livro.historico;
  return [{
    id: livro.id, status: livro.status, paginaAtual: livro.paginaAtual ?? 0,
    dataInicio: livro.dataInicio ?? null, dataFim: livro.dataFim ?? null,
    nota: livro.nota, favorito: false, resenha: '', criadoEm: '',
  }];
}

const formatoNumero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function dataCurta(data: string) {
  const [, mes, dia] = data.slice(0, 10).split('-');
  return `${dia}/${mes}`;
}

function Capa({ livro, className }: { livro: Livro; className: string }) {
  return <div className={className}>{livro.capa ? <img src={livro.capa} alt="" loading="lazy" /> : <BookOpen size={22} aria-hidden="true" />}</div>;
}

export default function PainelInicial({ livros, aoRegistrar, aoAbrir, aoEscolherLeitura, usuarioId, aoVerMetas }: Props) {
  const ano = String(new Date().getFullYear());
  const [metaLivros, setMetaLivros] = useState<number | null>(null);
  useEffect(() => {
    if (!usuarioId) return;
    let ativo = true;
    listarMetasEDesafios(usuarioId, Number(ano))
      .then(r => { if (ativo) setMetaLivros(r.metas.find(m => m.tipo === 'livros')?.alvo ?? null); })
      .catch(() => { /* sem meta: o painel segue sem a barra */ });
    return () => { ativo = false; };
  }, [usuarioId, ano]);

  const painel = useMemo(() => {
    const registros = livros.flatMap(livro => leiturasDe(livro).map(leitura => ({ livro, leitura })));

    const lendo = registros
      .filter(({ leitura }) => leitura.status === 'lendo')
      .sort((a, b) => a.livro.titulo.localeCompare(b.livro.titulo, 'pt-BR'));

    const concluidas = registros
      .filter(({ leitura }) => leitura.status === 'concluido' && leitura.dataFim)
      .sort((a, b) => (b.leitura.dataFim ?? '').localeCompare(a.leitura.dataFim ?? ''));

    const doAno = concluidas.filter(({ leitura }) => leitura.dataFim!.startsWith(ano));
    const notas = doAno.map(({ leitura }) => leitura.nota).filter((n): n is number => n !== null && Number.isFinite(n));

    // Próximo volume que você já tem de cada série que começou a ler.
    const proximos: { livro: Livro; lido: number }[] = [];
    const porSerie = new Map<string, Livro[]>();
    for (const livro of livros) if (livro.serieNome) porSerie.set(livro.serieNome, [...(porSerie.get(livro.serieNome) ?? []), livro]);
    for (const volumes of porSerie.values()) {
      const lidos = volumes.filter(l => l.status === 'concluido' && l.volume != null).map(l => l.volume!);
      if (!lidos.length) continue;
      const ultimo = Math.max(...lidos);
      const proximo = volumes
        .filter(l => l.volume != null && l.volume > ultimo && l.status !== 'concluido' && l.status !== 'lendo' && formatosDoLivro(l).length > 0)
        .sort((a, b) => a.volume! - b.volume!)[0];
      if (proximo) proximos.push({ livro: proximo, lido: ultimo });
    }
    proximos.sort((a, b) => a.livro.serieNome!.localeCompare(b.livro.serieNome!, 'pt-BR'));

    return {
      lendo,
      recentes: concluidas.slice(0, 5),
      lidosNoAno: doAno.length,
      lidosNoMes: doAno.filter(({ leitura }) => leitura.dataFim!.slice(5, 7) === String(new Date().getMonth() + 1).padStart(2, '0')).length,
      paginasNoAno: doAno.reduce((soma, { livro }) => soma + (livro.paginas ?? 0), 0),
      notaMedia: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null,
      naEstante: livros.filter(l => formatosDoLivro(l).length > 0).length,
      proximos: proximos.slice(0, 3),
    };
  }, [livros, ano]);

  const paginas = painel.paginasNoAno >= 1000
    ? formatoNumero.format(painel.paginasNoAno / 1000) + ' mil'
    : String(painel.paginasNoAno);

  return (
    <div className="painel-inicial">
      <section className="painel-bloco" aria-labelledby="painel-lendo">
        <h3 id="painel-lendo" className="painel-titulo">Lendo agora</h3>
        {painel.lendo.length === 0
          ? <div className="painel-vazio"><p>Nenhuma leitura em andamento.</p><button type="button" className="botao-secundario" onClick={aoEscolherLeitura}>Escolher a próxima leitura →</button></div>
          : <div className="painel-lendo">{painel.lendo.map(({ livro, leitura }) => {
            const total = livro.paginas ?? 0;
            const pct = total > 0 ? Math.min(100, Math.round(leitura.paginaAtual / total * 100)) : 0;
            return <article key={leitura.id} className="painel-lendo-cartao">
              <button type="button" className="painel-capa-botao" onClick={() => aoAbrir(livro)} aria-label={`Ver ficha de ${livro.titulo}`}><Capa livro={livro} className="painel-capa" /></button>
              <div className="painel-lendo-info">
                <h4 title={livro.titulo}>{livro.titulo}</h4>
                <p>{livro.autor}</p>
                <div className="painel-progresso" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Progresso de ${livro.titulo}`}><span style={{ width: `${pct}%` }} /></div>
                <small>pág. {leitura.paginaAtual}{total ? ` de ${total} · ${pct}%` : ''}</small>
                <button type="button" className="botao-secundario painel-registrar" onClick={() => aoRegistrar(livro, leitura.id)}><PenLine size={15} /> Registrar leitura</button>
              </div>
            </article>;
          })}</div>}
      </section>

      <section className="painel-bloco" aria-labelledby="painel-ano">
        <h3 id="painel-ano" className="painel-titulo">Seu {ano} em números</h3>
        <div className="indicadores painel-indicadores">
          <div className="indicador"><span>Lidos em {ano}</span><strong>{painel.lidosNoAno}</strong><small>{painel.lidosNoAno === 1 ? 'livro concluído' : 'livros concluídos'}</small></div>
          <div className="indicador"><span>Páginas lidas</span><strong>{paginas}</strong><small>nos livros concluídos</small></div>
          <div className="indicador"><span>Nota média</span><strong>{painel.notaMedia === null ? '—' : formatoNumero.format(painel.notaMedia)}</strong><small>das leituras do ano</small></div>
          <div className="indicador"><span>Na estante</span><strong>{painel.naEstante}</strong><small>livros que você possui</small></div>
        </div>
        {metaLivros !== null && (() => {
          // Meta do mês: o que falta para a meta do ano, dividido pelos meses que restam (contando este).
          const mes = new Date().getMonth();
          const antesDoMes = painel.lidosNoAno - painel.lidosNoMes;
          const alvoMes = Math.max(0, Math.ceil((metaLivros - antesDoMes) / (12 - mes)));
          const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long' });
          return <button type="button" className="painel-meta" onClick={aoVerMetas}>
            <span className="painel-meta-linha"><span>Meta de {ano}: <strong>{painel.lidosNoAno} de {metaLivros} livros</strong></span>
              <span className="meta-barra" aria-hidden="true"><span style={{ width: `${Math.min(100, 100 * painel.lidosNoAno / metaLivros)}%` }} /></span></span>
            <span className="painel-meta-linha"><span><span className="painel-meta-mes">{nomeMes}</span>: <strong>{alvoMes === 0 ? `${painel.lidosNoMes} livros · meta do ano já garantida 🎉` : `${painel.lidosNoMes} de ${alvoMes} ${alvoMes === 1 ? 'livro' : 'livros'}`}</strong>
              {alvoMes > 0 && painel.lidosNoMes >= alvoMes ? ' ✓' : ''}</span>
              {alvoMes > 0 && <span className="meta-barra meta-barra-mes" aria-hidden="true"><span style={{ width: `${Math.min(100, 100 * painel.lidosNoMes / alvoMes)}%` }} /></span>}</span>
          </button>;
        })()}
      </section>

      <div className="painel-linha">
        <section className="painel-bloco" aria-labelledby="painel-recentes">
          <h3 id="painel-recentes" className="painel-titulo">Lidos recentemente</h3>
          {painel.recentes.length === 0
            ? <p className="painel-vazio-texto">Suas leituras concluídas aparecem aqui.</p>
            : <ol className="painel-recentes">{painel.recentes.map(({ livro, leitura }) => <li key={leitura.id}>
              <button type="button" onClick={() => aoAbrir(livro)} title={livro.titulo}>
                <Capa livro={livro} className="painel-capa painel-capa-recente" />
                <span className="painel-recente-titulo">{livro.titulo}</span>
                <small>{leitura.nota !== null ? `${formatoNumero.format(leitura.nota)} · ` : ''}{dataCurta(leitura.dataFim!)}</small>
              </button>
            </li>)}</ol>}
        </section>

        {painel.proximos.length > 0 && <section className="painel-bloco" aria-labelledby="painel-series">
          <h3 id="painel-series" className="painel-titulo">Continue a série</h3>
          <ul className="painel-series">{painel.proximos.map(({ livro, lido }) => <li key={livro.id}>
            <button type="button" onClick={() => aoAbrir(livro)}>
              <Layers size={17} aria-hidden="true" />
              <span><strong>{livro.serieNome} · vol. {formatarVolume(livro.volume!)}</strong><small>{livro.titulo} · você leu o vol. {formatarVolume(lido)}</small></span>
            </button>
          </li>)}</ul>
        </section>}
      </div>
    </div>
  );
}
