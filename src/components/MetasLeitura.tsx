import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Sparkles, Target, Trash2, X } from 'lucide-react';
import type { Livro } from '../types/livro';
import {
  adicionarTbr, atualizarConfigDesafio, criarDesafios, listarTbr, removerTbr, desvincularLivro, preencherCasa, listarMetasEDesafios, removerDesafio, removerMeta, salvarMeta, vincularLivro,
  type Desafio, type Meta, type TipoMeta,
} from '../services/metasSupabase';
import { CATALOGO, CORES_CAPA, PACOTE_INICIAL, avaliarDesafio, casasManuais, ehAutomatico, leiturasConcluidas, montarAlfabeto, montarBingo, novoDesafioDoModelo, sortearBingo } from '../services/desafiosCatalogo';
import Comemoracao from './Comemoracao';
import Retrospectiva from './Retrospectiva';
import { CartelaAlfabeto, CartelaBingo, CartelaCores, CartelaMundo } from './Cartelas';
import { LeiaSuaEstante } from './ExtrasMetas';
import ListaDoAno from './ListaDoAno';
import { buscarPaisWikidata, listarPaisesAutores, primeiroAutor, salvarPaisAutor, type PaisAutor } from '../services/autoresPais';

interface Props { livros: Livro[]; usuarioId: string | null }

const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Ano exibido ao abrir: em dezembro já se planeja o ano seguinte. */
function anoInicial() {
  const hoje = new Date();
  return hoje.getMonth() === 11 ? hoje.getFullYear() + 1 : hoje.getFullYear();
}

function CartaoMeta({ tipo, meta, feito, ano, aoSalvar, aoRemover, ocupado, calculada }: {
  tipo: TipoMeta; meta?: Meta; feito: number; ano: number; ocupado: boolean; calculada?: string;
  aoSalvar: (alvo: number) => void; aoRemover: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState('');
  const rotulo = tipo === 'livros' ? 'livros' : 'páginas';
  const formatar = (n: number) => tipo === 'paginas' && n >= 1000 ? numero(n / 1000) + ' mil' : numero(n);

  if (!meta || editando) {
    return <form className="meta-cartao meta-cartao-vazio" onSubmit={e => { e.preventDefault(); const n = Number(valor); if (Number.isInteger(n) && n > 0) { aoSalvar(n); setEditando(false); } }}>
      <h4>Meta de {rotulo}</h4>
      <p>{tipo === 'livros' ? `Quantos livros você quer ler em ${ano}?` : `Quantas páginas você quer ler em ${ano}? (opcional)`}</p>
      <div className="meta-formulario">
        <input type="number" min={1} step={1} inputMode="numeric" aria-label={`Meta de ${rotulo} para ${ano}`} value={valor}
          placeholder={tipo === 'livros' ? 'Ex.: 60' : 'Ex.: 20000'} onChange={e => setValor(e.target.value)} required />
        <button type="submit" className="botao-primario" disabled={ocupado}>Definir</button>
        {editando && <button type="button" className="botao-secundario" onClick={() => setEditando(false)}>Cancelar</button>}
      </div>
    </form>;
  }

  const agora = new Date();
  const inicio = new Date(ano, 0, 1).getTime(), fim = new Date(ano + 1, 0, 1).getTime();
  const fracao = Math.min(1, Math.max(0, (agora.getTime() - inicio) / (fim - inicio)));
  const esperado = Math.floor(meta.alvo * fracao);
  const pct = Math.min(100, Math.round(feito / meta.alvo * 100));
  const mesesRestantes = agora.getFullYear() === ano ? 12 - agora.getMonth() : agora.getFullYear() < ano ? 12 : 0;
  const falta = Math.max(0, meta.alvo - feito);
  let ritmo = '';
  if (feito >= meta.alvo) ritmo = 'Meta alcançada! 🎉';
  else if (agora.getFullYear() < ano) ritmo = `Começa em janeiro: cerca de ${formatar(Math.ceil(meta.alvo / 12))} ${rotulo} por mês.`;
  else if (agora.getFullYear() > ano) ritmo = `Faltaram ${formatar(falta)} ${rotulo}.`;
  else {
    const diferenca = feito - esperado;
    ritmo = diferenca >= 0
      ? `${diferenca ? `${formatar(diferenca)} à frente do ritmo` : 'No ritmo'} para ${MESES[agora.getMonth()]}.`
      : `${formatar(-diferenca)} atrás do ritmo para ${MESES[agora.getMonth()]}.`;
    if (mesesRestantes) ritmo += ` Faltam ${formatar(falta)}: cerca de ${formatar(Math.ceil(falta / mesesRestantes))} por mês.`;
  }

  return <div className={'meta-cartao' + (feito >= meta.alvo ? ' meta-completa' : '')}>
    <div className="meta-cabecalho"><h4>Meta de {rotulo}</h4>
      {!calculada && <div className="meta-acoes">
        <button type="button" className="ficha-acao-suave" onClick={() => { setValor(String(meta.alvo)); setEditando(true); }}>Alterar</button>
        <button type="button" className="ficha-acao-suave" onClick={aoRemover} aria-label={`Remover meta de ${rotulo}`}><Trash2 size={14} /></button>
      </div>}</div>
    <p className="meta-numeros"><strong>{formatar(feito)}</strong> de {formatar(meta.alvo)} {rotulo}</p>
    <div className="meta-barra" role="progressbar" aria-valuemin={0} aria-valuemax={meta.alvo} aria-valuenow={feito} aria-label={`Meta de ${rotulo}`}>
      <span style={{ width: `${pct}%` }} />
      {agora.getFullYear() === ano && <i style={{ left: `${Math.min(100, fracao * 100)}%` }} title={`Esperado hoje: ${formatar(esperado)}`} />}
    </div>
    <small>{pct}% · {ritmo}</small>
    {calculada && <small className="meta-calculada">{calculada}</small>}
  </div>;
}

export default function MetasLeitura({ livros, usuarioId }: Props) {
  const [ano, setAno] = useState(anoInicial);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [desafios, setDesafios] = useState<Desafio[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [catalogoAberto, setCatalogoAberto] = useState(false);
  const [personalizado, setPersonalizado] = useState({ titulo: '', alvo: '1' });
  const [vinculando, setVinculando] = useState<string | null>(null);
  const [livroEscolhido, setLivroEscolhido] = useState('');
  const [removendo, setRemovendo] = useState<string | null>(null);
  // Desafios recolhidos mostram só a barra geral; a escolha fica guardada neste navegador.
  const [desafiosAbertos, setDesafiosAbertos] = useState(() => { try { return localStorage.getItem('minha-biblioteca:desafios-abertos') === '1'; } catch { return false; } });
  const alternarDesafios = () => setDesafiosAbertos(v => { try { localStorage.setItem('minha-biblioteca:desafios-abertos', v ? '0' : '1'); } catch { /* armazenamento indisponível */ } return !v; });
  // Cartela exibida: id do desafio, ou 'nova' para a tela de criação.
  const [cartelaAtiva, setCartelaAtiva] = useState<string>('');
  const [paisesAutores, setPaisesAutores] = useState<Map<string, PaisAutor>>(new Map());
  const [tbr, setTbr] = useState<string[]>([]);
  const [festa, setFesta] = useState<string | null>(null);
  const encerrarFesta = useCallback(() => setFesta(null), []);
  const [retroAberta, setRetroAberta] = useState(false);
  const fecharRetro = useCallback(() => setRetroAberta(false), []);
  const [criando, setCriando] = useState<{ formato: string; valor: string | null } | null>(null);

  const carregar = useCallback(async () => {
    if (!usuarioId) return;
    try { const [r, paises, lista] = await Promise.all([listarMetasEDesafios(usuarioId, ano), listarPaisesAutores(usuarioId), listarTbr(usuarioId, ano)]); setMetas(r.metas); setDesafios(r.desafios); setPaisesAutores(paises); setTbr(lista); setErro(''); }
    catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
    finally { setCarregando(false); }
  }, [usuarioId, ano]);
  useEffect(() => { setCarregando(true); void carregar(); }, [carregar]);

  // Consulta o Wikidata para um autor novo e guarda o resultado (mesmo sem país, para não repetir a consulta).
  const consultarPais = useCallback(async (autor: string) => {
    if (!usuarioId) return;
    try {
      const pais = await buscarPaisWikidata(autor);
      await salvarPaisAutor(usuarioId, autor, pais, 'wikidata');
      setPaisesAutores(await listarPaisesAutores(usuarioId));
    } catch { /* Wikidata fora do ar: o autor fica para informar à mão */ }
  }, [usuarioId]);

  const executar = async (acao: () => Promise<void>) => {
    if (!usuarioId || ocupado) return;
    setOcupado(true);
    try { await acao(); await carregar(); }
    catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(false); }
  };

  const doAno = useMemo(() => leiturasConcluidas(livros).filter(r => r.leitura.dataFim!.startsWith(String(ano))), [livros, ano]);
  const feitos = { livros: doAno.length, paginas: doAno.reduce((s, r) => s + (r.livro.paginas ?? 0), 0) };
  const anos = useMemo(() => {
    const atual = new Date().getFullYear();
    return [...new Set([atual - 1, atual, atual + 1, ano])].sort((a, b) => b - a);
  }, [ano]);
  const avaliados = useMemo(() => desafios.filter(d => d.formato === 'lista').map(d => ({ d, r: avaliarDesafio(d, livros, ano) })), [desafios, livros, ano]);
  const concluidos = avaliados.filter(a => a.r.completo).length;
  const somaFeitos = avaliados.reduce((s, a) => s + a.r.feitos, 0), somaAlvos = avaliados.reduce((s, a) => s + a.r.alvo, 0);
  const cartelas = desafios.filter(d => d.formato !== 'lista');
  const nomeAba = (d: Desafio) => d.formato === 'alfabeto' ? `Alfabeto (${d.valor === 'autor' ? 'autores' : 'títulos'})` : d.formato === 'bingo' ? 'Bingo' : d.formato === 'cores' ? 'Cores' : 'Volta ao mundo';
  // Abre a cartela recém-criada; sem escolha válida, mostra a primeira (ou a criação, se não houver nenhuma).
  useEffect(() => {
    if (criando) {
      const nova = cartelas.find(d => d.formato === criando.formato && (criando.valor === null || d.valor === criando.valor));
      if (nova) { setCartelaAtiva(nova.id); setCriando(null); return; }
    }
    if (cartelaAtiva !== 'nova' && !cartelas.some(d => d.id === cartelaAtiva)) setCartelaAtiva(cartelas[0]?.id ?? 'nova');
  }, [cartelas, cartelaAtiva, criando]);
  const criarCartela = (novo: Parameters<typeof criarDesafios>[1][number]) => {
    setCriando({ formato: novo.formato, valor: novo.formato === 'alfabeto' ? novo.valor : null });
    void executar(() => criarDesafios(usuarioId!, [novo]));
  };
  const modelosUsados = new Set(desafios.map(d => d.modelo));
  const lidosDoAno = useMemo(() => [...new Map(doAno.map(x => [x.livro.id, x.livro])).values()].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')), [doAno]);
  // Meta de páginas calculada: meta de livros × média de páginas das suas leituras concluídas.
  const mediaPaginas = useMemo(() => {
    const paginas = leiturasConcluidas(livros).map(r => r.livro.paginas).filter((p): p is number => !!p && p > 0);
    return paginas.length ? paginas.reduce((a, b) => a + b, 0) / paginas.length : 300;
  }, [livros]);
  const metaLivros = metas.find(m => m.tipo === 'livros');
  const metaPaginas: Meta | undefined = metaLivros && { id: 'calculada', ano, tipo: 'paginas', alvo: Math.max(100, Math.round(metaLivros.alvo * mediaPaginas / 100) * 100) };

  // Conquistas do ano: chave estável de cada coisa completa, com a frase da comemoração.
  const conquistas = useMemo(() => {
    const lista: [string, string][] = [];
    if (metaLivros && feitos.livros >= metaLivros.alvo) lista.push(['meta-livros', `Meta de ${ano} alcançada: ${metaLivros.alvo} livros! 🎉`]);
    for (const { d, r } of avaliados) if (r.completo) lista.push(['desafio:' + d.id, `Desafio concluído: ${d.titulo} 🎉`]);
    for (const d of desafios) {
      if (d.formato === 'alfabeto' && montarAlfabeto(d, livros, ano).every(c => c.livro)) lista.push(['alfabeto:' + d.id, 'Alfabeto completo, de A a Z! 🔤']);
      if (d.formato === 'bingo') {
        const b = montarBingo(d, livros, ano);
        b.linhas.forEach((_, i) => lista.push([`bingo:${d.id}:${i + 1}`, i === 0 ? 'Bingo! Primeira linha completa 🎉' : `Bingo! ${i + 1} linhas completas 🎉`]));
        if (b.cartelaCheia) lista.push(['bingo-cheio:' + d.id, 'Cartela de bingo cheia! 🏆']);
      }
      if (d.formato === 'cores' && CORES_CAPA.every(c => casasManuais(d, livros, ano).some(x => x.chave === c.nome))) lista.push(['cores:' + d.id, 'Arco-íris de capas completo! 🌈']);
      if (d.formato === 'mundo') {
        const paises = new Set(doAno.map(r => paisesAutores.get(primeiroAutor(r.livro.autor))?.pais).filter(Boolean));
        if (paises.size >= d.alvo) lista.push(['mundo:' + d.id, `Volta ao mundo: ${paises.size} países! 🌍`]);
      }
    }
    if (tbr.length && tbr.every(id => doAno.some(r => r.livro.id === id))) lista.push(['tbr', `Lista de ${ano} completa! 📚`]);
    return lista;
  }, [metaLivros, feitos.livros, avaliados, desafios, livros, ano, doAno, paisesAutores, tbr]);

  // Comemora uma vez cada conquista nova; as que já existiam na primeira visita do ano entram sem festa.
  useEffect(() => {
    if (!usuarioId || carregando) return;
    const chave = `minha-biblioteca:comemorados:${usuarioId}:${ano}`;
    let vistos: string[] | null = null;
    try { const salvo = localStorage.getItem(chave); vistos = salvo ? JSON.parse(salvo) : null; } catch { return; }
    const novas = vistos ? conquistas.filter(([id]) => !vistos!.includes(id)) : [];
    try { localStorage.setItem(chave, JSON.stringify([...new Set([...(vistos ?? []), ...conquistas.map(([id]) => id)])])); } catch { /* sem armazenamento: sem festa */ }
    if (novas.length) setFesta(novas.length === 1 ? novas[0][1] : `${novas[novas.length - 1][1]} (e mais ${novas.length - 1})`);
  }, [conquistas, usuarioId, ano, carregando]);

  if (!usuarioId) return <div className="estatisticas-vazio">As metas e os desafios ficam guardados na sua conta. Entre com a sua conta para usá-los.</div>;

  return <div className="metas-pagina">
    {festa && <Comemoracao mensagem={festa} aoTerminar={encerrarFesta} />}
    {retroAberta && <Retrospectiva livros={livros} ano={ano} paisesAutores={paisesAutores} meta={metaLivros}
      desafios={{ concluidos, total: avaliados.length }} aoFechar={fecharRetro} />}
    <div className="metas-topo">
      <div><span className="subtitulo">METAS E DESAFIOS</span><h3>Seu {ano} de leituras</h3></div>
      <div className="metas-topo-acoes">
        <button type="button" className="botao-secundario retro-abrir" onClick={() => setRetroAberta(true)}><Sparkles size={16} /> Retrospectiva de {ano}</button>
      <label className="metas-ano"><span>Ano</span>
        <select value={ano} onChange={e => setAno(Number(e.target.value))}>{anos.map(a => <option key={a} value={a}>{a}</option>)}</select></label>
      </div>
    </div>
    {erro && <p className="metas-erro" role="alert">{erro}</p>}
    {carregando ? <p className="estatisticas-vazio">Carregando suas metas…</p> : <>
      <section className="metas-grade" aria-label="Metas do ano">
        <CartaoMeta tipo="livros" ano={ano} ocupado={ocupado} meta={metaLivros} feito={feitos.livros}
          aoSalvar={alvo => void executar(() => salvarMeta(usuarioId, ano, 'livros', alvo))}
          aoRemover={() => { if (metaLivros) void executar(() => removerMeta(usuarioId, metaLivros.id)); }} />
        {metaPaginas
          ? <CartaoMeta tipo="paginas" ano={ano} ocupado={ocupado} meta={metaPaginas} feito={feitos.paginas}
            calculada={`Calculada: ${metaLivros!.alvo} livros × média de ${Math.round(mediaPaginas)} páginas das suas leituras.`}
            aoSalvar={() => undefined} aoRemover={() => undefined} />
          : <div className="meta-cartao meta-cartao-vazio"><h4>Meta de páginas</h4><p>É calculada sozinha a partir da meta de livros e da média de páginas das suas leituras. Defina a meta de livros para vê-la.</p></div>}
      </section>

      <ListaDoAno livros={livros} ano={ano} ids={tbr} ocupado={ocupado}
        aoAdicionar={livroId => void executar(() => adicionarTbr(usuarioId, ano, livroId))}
        aoAdicionarVarios={livroIds => void executar(async () => { for (const livroId of livroIds) await adicionarTbr(usuarioId, ano, livroId); })}
        aoRemover={livroId => void executar(() => removerTbr(usuarioId, ano, livroId))} />

      <section className="desafios-secao" aria-labelledby="titulo-desafios">
        <div className="desafios-cabecalho">
          <div><h4 id="titulo-desafios">Desafios</h4>{avaliados.length > 0 && <p>{concluidos} de {avaliados.length} concluídos</p>}</div>
          {avaliados.length > 0 && <div className="desafios-botoes">
            {desafiosAbertos && <button type="button" className="botao-secundario" aria-expanded={catalogoAberto} onClick={() => setCatalogoAberto(v => !v)}><Plus size={16} /> Adicionar desafio</button>}
            <button type="button" className="botao-secundario desafios-alternar" aria-expanded={desafiosAbertos} aria-controls="lista-desafios" onClick={alternarDesafios}>
              {desafiosAbertos ? 'Ocultar' : 'Mostrar desafios'} <ChevronDown size={16} className={desafiosAbertos ? 'girado' : ''} /></button>
          </div>}
        </div>
        {avaliados.length > 0 && <button type="button" className="desafios-geral" onClick={alternarDesafios} aria-label={`Progresso geral dos desafios: ${Math.round(100 * somaFeitos / Math.max(1, somaAlvos))}%. ${desafiosAbertos ? 'Ocultar' : 'Mostrar'} desafios`}>
          <span className="meta-barra" aria-hidden="true"><span style={{ width: `${100 * somaFeitos / Math.max(1, somaAlvos)}%` }} /></span>
          <small>{Math.round(100 * somaFeitos / Math.max(1, somaAlvos))}% do caminho · {somaFeitos} de {somaAlvos} passos</small>
        </button>}

        {avaliados.length === 0 && <div className="painel-vazio desafios-vazio">
          <div><p><strong>Comece com um pacote de 12 desafios</strong></p><p>Uma mistura de desafios que o app confere sozinho e outros que você marca. Dá para tirar ou trocar depois.</p></div>
          <div className="desafios-vazio-acoes">
            <button type="button" className="botao-primario" disabled={ocupado} onClick={() => void executar(() => criarDesafios(usuarioId,
              CATALOGO.filter(m => PACOTE_INICIAL.includes(m.modelo)).map(m => novoDesafioDoModelo(m, ano))))}><Target size={16} /> Usar o pacote</button>
            <button type="button" className="botao-secundario" onClick={() => setCatalogoAberto(true)}>Escolher um por um</button>
          </div>
        </div>}

        {(desafiosAbertos || avaliados.length === 0) && catalogoAberto && <div className="desafios-catalogo">
          <p className="desafios-catalogo-titulo">Catálogo <button type="button" className="ficha-acao-suave" onClick={() => setCatalogoAberto(false)} aria-label="Fechar catálogo"><X size={15} /></button></p>
          <ul>{CATALOGO.filter(m => !modelosUsados.has(m.modelo)).map(m => <li key={m.modelo}>
            <span>{m.titulo}<small>{m.criterio === 'manual' ? 'Você marca' : 'Automático'}</small></span>
            <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => void executar(() => criarDesafios(usuarioId, [novoDesafioDoModelo(m, ano)]))}>Adicionar</button>
          </li>)}</ul>
          <form className="desafio-personalizado" onSubmit={e => { e.preventDefault(); const alvo = Number(personalizado.alvo);
            if (!personalizado.titulo.trim() || !Number.isInteger(alvo) || alvo < 1) return;
            void executar(async () => { await criarDesafios(usuarioId, [{ ano, formato: 'lista', modelo: null, titulo: personalizado.titulo, criterio: 'manual', valor: null, alvo, config: {} }]); setPersonalizado({ titulo: '', alvo: '1' }); }); }}>
            <label><span>Criar o meu</span><input maxLength={160} value={personalizado.titulo} placeholder="Ex.: Ler um livro de um autor baiano" onChange={e => setPersonalizado(p => ({ ...p, titulo: e.target.value }))} /></label>
            <label><span>Quantos livros</span><input type="number" min={1} max={1000} value={personalizado.alvo} onChange={e => setPersonalizado(p => ({ ...p, alvo: e.target.value }))} /></label>
            <button type="submit" className="botao-secundario" disabled={ocupado}>Criar</button>
          </form>
        </div>}

        {desafiosAbertos && <div className="desafios-grade" id="lista-desafios">{avaliados.map(({ d, r }) => <article key={d.id} className={'desafio-cartao' + (r.completo ? ' desafio-completo' : '')}>
          <div className="desafio-topo">
            <span className="desafio-selo">{r.completo ? <><Check size={13} /> Concluído</> : ehAutomatico(d) ? 'Automático' : 'Você marca'}</span>
            {removendo === d.id
              ? <span className="desafio-remover-confirma">Remover? <button type="button" onClick={() => void executar(async () => { await removerDesafio(usuarioId, d.id); setRemovendo(null); })}>Sim</button><button type="button" onClick={() => setRemovendo(null)}>Não</button></span>
              : <button type="button" className="ficha-acao-suave" onClick={() => setRemovendo(d.id)} aria-label={`Remover desafio ${d.titulo}`}><Trash2 size={14} /></button>}
          </div>
          <h5>{d.titulo}</h5>
          <div className="meta-barra desafio-barra" role="progressbar" aria-valuemin={0} aria-valuemax={r.alvo} aria-valuenow={r.feitos} aria-label={d.titulo}><span style={{ width: `${100 * r.feitos / r.alvo}%` }} /></div>
          <small className="desafio-contagem">{r.feitos} de {r.alvo}{r.detalhe ? ` · ${r.detalhe}` : ''}</small>
          {r.livros.length > 0 && d.criterio !== 'generos_distintos' && d.criterio !== 'meses' && <ul className="desafio-livros">{r.livros.slice(0, 5).map(l => {
            const vinculo = d.vinculos.find(v => v.livroId === l.id);
            return <li key={l.id}><span>{l.titulo}</span>{vinculo && <button type="button" onClick={() => void executar(() => desvincularLivro(usuarioId, vinculo.id))} aria-label={`Tirar ${l.titulo} do desafio`}><X size={12} /></button>}</li>;
          })}{r.livros.length > 5 && <li className="desafio-mais">+{r.livros.length - 5}</li>}</ul>}
          {!ehAutomatico(d) && (vinculando === d.id
            ? <form className="desafio-vincular" onSubmit={e => { e.preventDefault(); if (!livroEscolhido) return; void executar(async () => { await vincularLivro(usuarioId, d.id, livroEscolhido); setVinculando(null); setLivroEscolhido(''); }); }}>
              <select aria-label="Livro que cumpre o desafio" value={livroEscolhido} onChange={e => setLivroEscolhido(e.target.value)} required>
                <option value="">{`Escolha um livro lido em ${ano}…`}</option>
                {lidosDoAno.filter(l => !d.vinculos.some(v => v.livroId === l.id)).map(l => <option key={l.id} value={l.id}>{l.titulo} — {l.autor}</option>)}
              </select>
              {lidosDoAno.length === 0 && <small className="desafio-contagem">Só valem livros concluídos em {ano}. Quando terminar um, ele aparece aqui.</small>}
              <button type="submit" className="botao-primario" disabled={ocupado}>Vincular</button>
              <button type="button" className="botao-secundario" onClick={() => setVinculando(null)}>Cancelar</button>
            </form>
            : !r.completo && <button type="button" className="botao-secundario desafio-vincular-botao" onClick={() => { setVinculando(d.id); setLivroEscolhido(''); }}><Plus size={14} /> Vincular livro</button>)}
        </article>)}</div>}
      </section>

      <section className="desafios-secao" aria-labelledby="titulo-cartelas">
        <div className="desafios-cabecalho">
          <div><h4 id="titulo-cartelas">Cartelas</h4><p>Cada casa recebe um livro lido no ano, e cada livro vale uma casa só.</p></div>
        </div>
        <div className="cartelas-abas" role="tablist" aria-label="Cartelas">
          {cartelas.map(d => <button key={d.id} type="button" role="tab" aria-selected={cartelaAtiva === d.id} className={'cartela-aba' + (cartelaAtiva === d.id ? ' ativa' : '')} onClick={() => setCartelaAtiva(d.id)}>{nomeAba(d)}</button>)}
          <button type="button" role="tab" aria-selected={cartelaAtiva === 'nova'} className={'cartela-aba cartela-aba-nova' + (cartelaAtiva === 'nova' ? ' ativa' : '')} onClick={() => setCartelaAtiva('nova')}><Plus size={14} /> Nova cartela</button>
        </div>
        {cartelaAtiva === 'nova' && <div className="cartelas-criar" role="tabpanel">
          {(['titulo', 'autor'] as const).filter(base => !desafios.some(d => d.formato === 'alfabeto' && d.valor === base)).map(base =>
            <button key={base} type="button" className="botao-secundario" disabled={ocupado} onClick={() => criarCartela({
              ano, formato: 'alfabeto', modelo: 'alfabeto-' + base, titulo: base === 'titulo' ? 'Alfabeto literário — títulos' : 'Alfabeto literário — autores',
              criterio: 'alfabeto', valor: base, alvo: 26, config: {} })}><Plus size={14} /> Alfabeto por {base === 'titulo' ? 'título' : 'autor'}</button>)}
          {!desafios.some(d => d.formato === 'bingo') && <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => criarCartela({
            ano, formato: 'bingo', modelo: 'bingo', titulo: `Bingo literário ${ano}`, criterio: 'bingo', valor: null, alvo: 25, config: { temas: sortearBingo() } })}><Plus size={14} /> Bingo literário</button>}
          {!desafios.some(d => d.formato === 'cores') && <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => criarCartela({
            ano, formato: 'cores', modelo: 'cores', titulo: 'Arco-íris de capas', criterio: 'cores', valor: null, alvo: 10, config: {} })}><Plus size={14} /> Cores</button>}
          {!desafios.some(d => d.formato === 'mundo') && <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => criarCartela({
            ano, formato: 'mundo', modelo: 'mundo', titulo: 'Volta ao mundo', criterio: 'mundo', valor: null, alvo: 10, config: {} })}><Plus size={14} /> Volta ao mundo</button>}
          {cartelas.length === 5 && <p>Você já criou todas as cartelas deste ano.</p>}
        </div>}
        {cartelas.filter(d => d.id === cartelaAtiva).map(d => {
          const comum = { desafio: d, livros, ano, ocupado,
            aoPreencher: (casa: string, livroId: string) => void executar(() => preencherCasa(usuarioId, d.id, casa, livroId)),
            aoLimpar: (vinculoId: string) => void executar(() => desvincularLivro(usuarioId, vinculoId)),
            aoRemover: () => void executar(() => removerDesafio(usuarioId, d.id)) };
          if (d.formato === 'cores') return <CartelaCores key={d.id} {...comum} />;
          if (d.formato === 'mundo') return <CartelaMundo key={d.id} desafio={d} livros={livros} ano={ano} ocupado={ocupado} aoRemover={comum.aoRemover}
            paisesAutores={paisesAutores} aoConsultar={consultarPais}
            aoDefinirPais={(autor, pais) => void executar(() => salvarPaisAutor(usuarioId, autor, pais, 'manual'))} />;
          return d.formato === 'alfabeto'
            ? <CartelaAlfabeto key={d.id} {...comum} />
            : <CartelaBingo key={d.id} {...comum} aoEmbaralhar={() => void executar(() => atualizarConfigDesafio(usuarioId, d.id, { ...d.config, temas: sortearBingo() }))} />;
        })}
      </section>

      <section className="extras-grade" aria-label="Para escolher e acompanhar">
        <LeiaSuaEstante livros={livros} />
      </section>
    </>}
  </div>;
}
