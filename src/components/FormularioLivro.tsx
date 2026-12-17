import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { X, Save, Search, LoaderCircle, Camera } from 'lucide-react';
import LeitorIsbn, { leitorIsbnDisponivel } from './LeitorIsbn';
import MesclarLivro from './MesclarLivro';
import { buscarCapaPorIsbn, buscarLivrosInternet, classificarBusca, type LivroEncontrado } from '../services/buscaLivros';
import { encontrarDuplicatas, numeroDoVolume } from '../services/verificarDuplicatas';
import type { CamposBibliograficos, DadosLivro, Livro, FormatoLivro, StatusLivro } from '../types/livro';
import { ROTULOS_STATUS, formatosDoLivro } from '../types/livro';

interface Props {
  livro?: Livro | null;
  /** Livros já cadastrados, para reconhecer quando a sugestão escolhida já está na biblioteca. */
  livros?: Livro[];
  aoSalvar: (dados: DadosLivro, ignorarDuplicidade?: boolean) => void;
  /** Grava só os dados bibliográficos escolhidos na mesclagem. */
  aoMesclar?: (livroId: string, campos: CamposBibliograficos) => void;
  aoFechar: () => void;
  /** ISBN recebido do scanner remoto: a busca começa sozinha com ele. */
  isbnInicial?: string;
  /** Livro do scanner que já está cadastrado e não precisa de mudança: fecha e retira o ISBN da fila. */
  aoDispensarIsbn?: () => void;
}

type Correspondencia = { livro: Livro; motivo: string };

const somenteIsbn = (valor?: string) => (valor ?? '').replace(/[\s-]/g, '').toUpperCase();
const tituloNormalizado = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Livros da biblioteca que parecem ser a sugestão escolhida: mesmo ISBN, mesmo título
 * (o autor do catálogo pode trazer o tradutor junto) ou título e autor semelhantes.
 */
function procurarNaBiblioteca(item: LivroEncontrado, livros: Livro[]): Correspondencia[] {
  const encontrados = new Map<string, Correspondencia>();
  const isbn = somenteIsbn(item.isbn);
  const titulo = tituloNormalizado(item.titulo);
  for (const l of livros) {
    if (isbn && somenteIsbn(l.isbn) === isbn) encontrados.set(l.id, { livro: l, motivo: 'Mesmo ISBN' });
  }
  for (const l of livros) {
    if (!encontrados.has(l.id) && titulo && tituloNormalizado(l.titulo) === titulo) encontrados.set(l.id, { livro: l, motivo: 'Mesmo título' });
  }
  for (const d of encontrarDuplicatas({ titulo: item.titulo, autor: item.autor }, livros)) {
    const l = livros.find(x => x.id === d.livro.id);
    if (l && !encontrados.has(l.id)) encontrados.set(l.id, { livro: l, motivo: 'Título e autor semelhantes' });
  }
  return [...encontrados.values()];
}

function dadosIniciais(livro?: Livro | null, comExemplarFisico = false): DadosLivro {
  return {
    titulo: livro?.titulo ?? '',
    autor: livro?.autor ?? '',
    genero: livro?.genero ?? '',
    paginas: livro?.paginas ?? null,
    capa: livro?.capa ?? '',
    isbn: livro?.isbn ?? '',
    anoPublicacao: livro?.anoPublicacao ?? null,
    sinopse: livro?.sinopse ?? '',
    editora: livro?.editora ?? '',
    serieNome: livro?.serieNome ?? '',
    volume: livro?.volume ?? null,
    formato: livro?.formato ?? 'fisico',
    // Livro vindo do leitor de código de barras: quem escaneou tem o exemplar físico em mãos.
    formatos: livro ? formatosDoLivro(livro) : comExemplarFisico ? ['fisico'] : [],
    possui: livro ? formatosDoLivro(livro).length > 0 : comExemplarFisico,
    status: livro?.status ?? 'quero_ler',
    desejo: livro?.desejo ?? false,
    favorito: livro?.favorito ?? false,
    nota: livro?.nota ?? null,
    paginaAtual: livro?.paginaAtual ?? livro?.historico?.[0]?.paginaAtual ?? 0,
    dataInicio: livro?.dataInicio ?? livro?.historico?.[0]?.dataInicio ?? null,
    dataFim: livro?.dataFim ?? livro?.historico?.[0]?.dataFim ?? null,
  };
}

export default function FormularioLivro({ livro, livros = [], aoSalvar, aoMesclar, aoFechar, isbnInicial, aoDispensarIsbn }: Props) {
  const [dados, setDados] = useState<DadosLivro>(() => dadosIniciais(livro, !livro && !!isbnInicial));
  const [paginaTexto, setPaginaTexto] = useState(() => String(dadosIniciais(livro).paginaAtual ?? 0));
  const [termoCatalogo, setTermoCatalogo] = useState(isbnInicial ?? '');
  // Vindo do scanner remoto: se a busca achar um único livro, ele é selecionado sozinho.
  const selecionarSozinho = useRef(!!isbnInicial);
  const [resultados, setResultados] = useState<LivroEncontrado[]>([]);
  const [consultando, setConsultando] = useState(false);
  const [erroConsulta, setErroConsulta] = useState('');
  const [mostrarResultados, setMostrarResultados] = useState(false);
  const [avisoIsbn, setAvisoIsbn] = useState('');
  const [sugestaoGenero, setSugestaoGenero] = useState('');
  const [podeEscanear] = useState(leitorIsbnDisponivel);
  const [lendoIsbn, setLendoIsbn] = useState(false);
  // Estável entre renderizações, para a câmera não reiniciar enquanto o leitor está aberto.
  const receberIsbnLido = useCallback((isbn: string) => {
    setLendoIsbn(false);
    setTermoCatalogo(isbn);
    // Escaneou o código de barras: marca "Livro físico", a menos que um formato já tenha sido escolhido.
    setDados(atual => ((atual.formatos ?? []).length > 0 ? atual
      : { ...atual, formatos: ['fisico'], possui: true, formato: 'fisico', desejo: false }));
  }, []);
  const variasLeituras = (livro?.historico?.length ?? 0) > 1;
  // Séries já usadas, sugeridas no campo "Série" para manter o nome sempre igual.
  const seriesExistentes = [...new Set(livros.map(l => (l.serieNome ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // Sugestão escolhida que parece já estar na biblioteca, aguardando a decisão da usuária.
  const [jaCadastrado, setJaCadastrado] = useState<{ item: LivroEncontrado; correspondencias: Correspondencia[] } | null>(null);
  const [mesclando, setMesclando] = useState<{ existente: Livro; item: LivroEncontrado } | null>(null);
  // "Cadastrar como novo" já confirmado: o aviso de duplicidade não precisa aparecer de novo ao salvar.
  const [novoConfirmado, setNovoConfirmado] = useState(false);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') aoFechar();
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aoFechar]);

  useEffect(() => {
    const termo = termoCatalogo.trim();
    setAvisoIsbn('');
    if (termo.length < 3 || classificarBusca(termo) === 'isbn_invalido') {
      setResultados([]);
      setConsultando(false);
      setMostrarResultados(false);
      setErroConsulta('');
      if (termo.length >= 3) {
        const digitos = termo.replace(/[\s-]/g, '').length;
        setAvisoIsbn(`Um ISBN tem 10 ou 13 dígitos; este número tem ${digitos}. Confira o número digitado.`);
      }
      return;
    }
    const controle = new AbortController();
    const tempo = window.setTimeout(async () => {
      setConsultando(true);
      setErroConsulta('');
      try {
        const encontrados = await buscarLivrosInternet(termo, controle.signal);
        if (!controle.signal.aborted) {
          setResultados(encontrados);
          setMostrarResultados(true);
          // ISBN que nenhum catálogo conhece: o número vai para o formulário, para não se perder.
          if (encontrados.length === 0 && classificarBusca(termo) === 'isbn') {
            const isbn = termo.replace(/[\s-]/g, '').toUpperCase();
            setDados(atual => (atual.isbn ? atual : { ...atual, isbn }));
          }
        }
      } catch (erro) {
        if (!controle.signal.aborted) setErroConsulta(erro instanceof Error ? erro.message : 'Erro ao buscar livros.');
      } finally {
        if (!controle.signal.aborted) setConsultando(false);
      }
    }, 450);
    return () => { window.clearTimeout(tempo); controle.abort(); };
  }, [termoCatalogo]);

  useEffect(() => {
    if (!selecionarSozinho.current || consultando) return;
    if (erroConsulta) { selecionarSozinho.current = false; return; }
    if (!mostrarResultados) return;
    selecionarSozinho.current = false;
    if (resultados.length === 1) selecionarResultado(resultados[0]);
  }, [resultados, consultando, mostrarResultados, erroConsulta]);

  function selecionarResultado(resultado: LivroEncontrado) {
    setMostrarResultados(false);
    setTermoCatalogo('');
    setResultados([]);
    const correspondencias = !livro && aoMesclar ? procurarNaBiblioteca(resultado, livros) : [];
    if (correspondencias.length > 0) {
      setJaCadastrado({ item: resultado, correspondencias });
      return;
    }
    preencherComCatalogo(resultado);
  }

  function preencherComCatalogo(resultado: LivroEncontrado) {
    const ano = /^\d{4}/.test(resultado.ano) ? Number(resultado.ano.slice(0, 4)) : null;
    setDados(atual => ({
      ...atual, titulo: resultado.titulo,
      autor: resultado.autor || atual.autor,
      paginas: resultado.paginas ?? atual.paginas,
      capa: resultado.capa || atual.capa,
      isbn: resultado.isbn || atual.isbn,
      anoPublicacao: ano ?? atual.anoPublicacao,
      sinopse: resultado.sinopse || atual.sinopse,
      editora: resultado.editora || atual.editora,
      // Volume escrito no título do catálogo ("volume 3", "vol. 3"), se ainda não informado.
      volume: atual.volume ?? numeroDoVolume(resultado.titulo),
    }));
    // O gênero dos catálogos vem em inglês ou sem padrão: fica só como sugestão.
    setSugestaoGenero(resultado.genero.trim());
    // Sem capa no catálogo: tenta a capa da mesma edição pelo ISBN, sem substituir uma capa já informada.
    if (!resultado.capa && resultado.isbn) {
      void buscarCapaPorIsbn(resultado.isbn).then(capa => {
        if (capa) setDados(atual => (atual.capa || atual.isbn !== resultado.isbn ? atual : { ...atual, capa }));
      });
    }
  }

  function cadastrarComoNovo() {
    if (!jaCadastrado) return;
    preencherComCatalogo(jaCadastrado.item);
    setNovoConfirmado(true);
    setJaCadastrado(null);
  }

  function atualizar<K extends keyof DadosLivro>(campo: K, valor: DadosLivro[K]) {
    setDados((atual) => ({ ...atual, [campo]: valor }));
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!dados.titulo.trim() || !dados.autor.trim()) return;
    if (dados.dataInicio && dados.dataFim && dados.status === 'concluido' && dados.dataFim < dados.dataInicio) {
      window.alert('A data de conclusão não pode ser anterior à data de início.');
      return;
    }
    aoSalvar({ ...dados, paginaAtual: Number(paginaTexto || 0), desejo: (dados.formatos ?? []).length === 0 && dados.desejo, titulo: dados.titulo.trim(), autor: dados.autor.trim(), genero: dados.genero.trim(), capa: dados.capa.trim(), isbn: (dados.isbn ?? '').trim(), sinopse: (dados.sinopse ?? '').trim(), editora: (dados.editora ?? '').trim(), serieNome: (dados.serieNome ?? '').replace(/\s+/g, ' ').trim() }, novoConfirmado);
  }

  return (
    <div className="modal-fundo" onMouseDown={(evento) => {
      // Aberta pelo scanner remoto, a janela aparece sem a usuária estar olhando para o notebook:
      // um clique no fundo (por exemplo, para ativar a janela do navegador) não deve fechá-la.
      if (evento.target === evento.currentTarget && !isbnInicial) aoFechar();
    }}>
      <section className="modal-livro" role="dialog" aria-modal="true" aria-labelledby="titulo-modal">
        <header className="modal-cabecalho">
          <div><span className="subtitulo">SUA COLEÇÃO</span><h2 id="titulo-modal">{livro ? 'Editar livro' : 'Adicionar livro'}</h2></div>
          <button type="button" className="botao-icone" onClick={aoFechar} aria-label="Fechar cadastro"><X size={21} /></button>
        </header>
        {mesclando && aoMesclar ? <MesclarLivro existente={mesclando.existente} catalogo={mesclando.item}
            aoVoltar={() => setMesclando(null)} aoConfirmar={campos => aoMesclar(mesclando.existente.id, campos)}
            aoConcluirSemAlteracoes={isbnInicial ? aoDispensarIsbn : aoFechar} /> :
        <form className="formulario-livro" onSubmit={enviar}>
          {!livro && <section className="busca-catalogo" aria-label="Buscar livro na internet">
            <div className="campo-livro">
              <label htmlFor="busca-catalogo-entrada"><Search size={15} /> Buscar por título ou ISBN</label>
              <input id="busca-catalogo-entrada" type="search" autoComplete="off" autoFocus value={termoCatalogo}
                onChange={e => { selecionarSozinho.current = false; setTermoCatalogo(e.target.value); }} placeholder="Ex.: Matéria Escura ou 978..." />
              {podeEscanear && !lendoIsbn && <button type="button" className="leitor-isbn-abrir" onClick={() => setLendoIsbn(true)}><Camera size={15} /> Escanear código de barras</button>}
              <small>Selecione uma sugestão para preencher os dados. Você poderá revisar antes de salvar.</small>
            </div>
            {lendoIsbn && <LeitorIsbn aoLer={receberIsbnLido} aoFechar={() => setLendoIsbn(false)} />}
            {jaCadastrado && <div className="ja-cadastrado" role="alert">
              <strong>Este livro parece já estar na sua biblioteca</strong>
              {jaCadastrado.correspondencias.map(({ livro: existente, motivo }) => (
                <div className="ja-cadastrado-item" key={existente.id}>
                  {existente.capa ? <img src={existente.capa} alt="" loading="lazy" /> : <span className="busca-catalogo-sem-capa">📚</span>}
                  <span><strong>{existente.titulo}</strong><small>{existente.autor} · {motivo}</small></span>
                  <button type="button" className="botao-primario" onClick={() => { setMesclando({ existente, item: jaCadastrado.item }); setJaCadastrado(null); }}>Atualizar este cadastro</button>
                </div>
              ))}
              <div className="ja-cadastrado-acoes">
                {isbnInicial && aoDispensarIsbn && <button type="button" className="botao-secundario" onClick={aoDispensarIsbn}>Já está cadastrado, nada a fazer</button>}
                <button type="button" className="botao-secundario" onClick={cadastrarComoNovo}>Cadastrar como novo (outra edição)</button>
                <button type="button" className="botao-secundario" onClick={() => setJaCadastrado(null)}>Cancelar</button>
              </div>
            </div>}
            {avisoIsbn && <p className="busca-catalogo-estado" role="status">{avisoIsbn}</p>}
            {consultando && <p className="busca-catalogo-estado" role="status"><LoaderCircle size={15} /> Buscando livros...</p>}
            {erroConsulta && <p className="busca-catalogo-estado" role="alert">{erroConsulta} O cadastro manual continua disponível.</p>}
            {mostrarResultados && !consultando && !erroConsulta && <div className="busca-catalogo-resultados" aria-label="Sugestões de livros">
              {resultados.length === 0 ? <p className="busca-catalogo-estado">{classificarBusca(termoCatalogo) === 'isbn'
                  ? 'Nenhum catálogo conhece este ISBN. O número já foi colocado no campo ISBN: busque pelo título ou preencha os dados manualmente.'
                  : 'Nenhum resultado encontrado. Preencha os dados manualmente.'}</p>
                : resultados.slice(0, 5).map(item => <button key={item.id} type="button" className="busca-catalogo-item" onClick={() => selecionarResultado(item)}>
                    {item.capa ? <img src={item.capa} alt="" loading="lazy" /> : <span className="busca-catalogo-sem-capa">📚</span>}
                    <span><strong>{item.titulo}</strong><small>{item.autor || 'Autor não informado'}{item.editora ? ' · ' + item.editora : ''}{item.ano ? ' · ' + item.ano.slice(0,4) : ''}{item.isbn ? ' · ISBN ' + item.isbn : ''}</small></span>
                  </button>)}
            </div>}
          </section>}
          <div className="campo-livro"><label htmlFor="livro-titulo">Título *</label><input id="livro-titulo" required autoFocus={!!livro} maxLength={200} value={dados.titulo} onChange={(e) => atualizar('titulo', e.target.value)} placeholder="Ex.: Matéria Escura" /></div>
          <div className="campo-livro"><label htmlFor="livro-autor">Autor(a) *</label><input id="livro-autor" required maxLength={160} value={dados.autor} onChange={(e) => atualizar('autor', e.target.value)} placeholder="Ex.: Blake Crouch" /></div>
          <div className="formulario-grade">
            <div className="campo-livro"><label htmlFor="livro-serie">Série</label><input id="livro-serie" list="series-existentes" maxLength={160} value={dados.serieNome ?? ''} onChange={(e) => atualizar('serieNome', e.target.value)} placeholder="Ex.: Crepúsculo" />
              <datalist id="series-existentes">{seriesExistentes.map(nome => <option key={nome} value={nome} />)}</datalist></div>
            <div className="campo-livro"><label htmlFor="livro-volume">Volume</label><input id="livro-volume" type="number" min="0.1" step="0.5" inputMode="decimal" value={dados.volume ?? ''} onChange={(e) => atualizar('volume', e.target.value === '' ? null : Number(e.target.value))} placeholder="Ex.: 2" /></div>
          </div>
          <div className="campo-livro"><label htmlFor="livro-editora">Editora</label><input id="livro-editora" maxLength={160} value={dados.editora ?? ''} onChange={(e) => atualizar('editora', e.target.value)} placeholder="Ex.: Companhia das Letras" /></div>
          <div className="formulario-grade">
            <div className="campo-livro"><label htmlFor="livro-isbn">ISBN</label><input id="livro-isbn" maxLength={20} inputMode="numeric" value={dados.isbn ?? ''} onChange={(e) => atualizar('isbn', e.target.value)} placeholder="Ex.: 9788535914849" /></div>
            <div className="campo-livro"><label htmlFor="livro-ano">Ano de publicação</label><input id="livro-ano" type="number" min="1" max="2100" value={dados.anoPublicacao ?? ''} onChange={(e) => atualizar('anoPublicacao', e.target.value === '' ? null : Number(e.target.value))} /></div>
          </div>
          <div className="formulario-grade">
            <div className="campo-livro"><label htmlFor="livro-genero">Gênero</label><input id="livro-genero" maxLength={100} value={dados.genero} onChange={(e) => atualizar('genero', e.target.value)} placeholder="Ficção científica" />{sugestaoGenero && sugestaoGenero !== dados.genero && <small className="sugestao-genero">Sugestão do catálogo: “{sugestaoGenero}” <button type="button" onClick={() => atualizar('genero', sugestaoGenero)}>Usar</button></small>}</div>
            <div className="campo-livro"><label htmlFor="livro-paginas">Páginas</label><input id="livro-paginas" type="number" min="1" max="100000" value={dados.paginas ?? ''} onChange={(e) => atualizar('paginas', e.target.value === '' ? null : Number(e.target.value))} /></div>
            <div className="campo-livro" role="group" aria-labelledby="rotulo-exemplares"><span id="rotulo-exemplares" className="rotulo-grupo">Exemplares que possuo</span>
              <div className="formulario-opcoes formulario-posse">
                {(['fisico', 'ebook'] as FormatoLivro[]).map(formato => {
                  const marcado = (dados.formatos ?? []).includes(formato);
                  return <label key={formato}><input type="checkbox" checked={marcado}
                    onChange={e => {
                      const formatos = e.target.checked
                        ? [...new Set([...(dados.formatos ?? []), formato])]
                        : (dados.formatos ?? []).filter(f => f !== formato);
                      setDados(atual => ({ ...atual, formatos, possui: formatos.length > 0, formato: formatos[0] ?? 'fisico', desejo: formatos.length > 0 ? false : atual.desejo }));
                    }} />
                    {formato === 'fisico' ? 'Livro físico' : 'Ebook'}
                  </label>;
                })}
              </div>
            </div>
            {!variasLeituras && <div className="campo-livro"><label htmlFor="livro-status">Status de leitura</label><select id="livro-status" value={dados.status} onChange={(e) => atualizar('status', e.target.value as StatusLivro)}>{(Object.entries(ROTULOS_STATUS) as [StatusLivro, string][]).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}</select></div>}
          </div>
          {!variasLeituras && (dados.status === 'lendo' || dados.status === 'concluido') && (
            <fieldset className="secao-informacoes-leitura">
              <legend>Informações da leitura</legend>
              <div className="formulario-grade">
                <div className="campo-livro"><label htmlFor="leitura-inicio">Data de início</label><input id="leitura-inicio" type="date" value={dados.dataInicio ?? ''} onChange={e => atualizar('dataInicio', e.target.value || null)} /></div>
                {dados.status === 'concluido' && <div className="campo-livro"><label htmlFor="leitura-fim">Data de conclusão</label><input id="leitura-fim" type="date" value={dados.dataFim ?? ''} onChange={e => atualizar('dataFim', e.target.value || null)} /></div>}
                {dados.status === 'lendo' && <div className="campo-livro"><label htmlFor="leitura-pagina">Página atual</label><input id="leitura-pagina" type="number" min="0" max={dados.paginas ?? undefined} value={paginaTexto} onChange={e => setPaginaTexto(e.target.value)} /></div>}
              </div>
              <small>Preencha as datas conforme sua leitura. Nenhuma data é definida automaticamente.</small>
            </fieldset>
          )}
          <p className="observacao-exemplares">Deixe as duas opções desmarcadas se ainda não possui o livro. Ao marcar um exemplar, o livro sai automaticamente da lista de desejos.</p>
          <div className="campo-livro"><label htmlFor="livro-capa">Endereço da capa (URL)</label><input id="livro-capa" type="url" value={dados.capa} onChange={(e) => atualizar('capa', e.target.value)} placeholder="https://..." /><small>Opcional. Por enquanto, use o endereço de uma imagem disponível na internet.</small></div>
          <div className="campo-livro"><label htmlFor="livro-sinopse">Sinopse</label><textarea id="livro-sinopse" rows={4} maxLength={5000} value={dados.sinopse ?? ''} onChange={(e) => atualizar('sinopse', e.target.value)} placeholder="Opcional." /></div>
          <div className="formulario-grade">
            {!variasLeituras && <div className="campo-livro"><label htmlFor="livro-nota">Nota pessoal (0 a 10)</label><input id="livro-nota" type="number" min="0" max="10" step="0.5" value={dados.nota ?? ''} onChange={(e) => atualizar('nota', e.target.value === '' ? null : Number(e.target.value))} /></div>}
            <div className="formulario-opcoes"><label><input type="checkbox" checked={dados.desejo && (dados.formatos ?? []).length === 0} disabled={(dados.formatos ?? []).length > 0} onChange={(e) => atualizar('desejo', e.target.checked)} /> Na lista de desejos</label>{!variasLeituras && <label><input type="checkbox" checked={dados.favorito} onChange={(e) => atualizar('favorito', e.target.checked)} /> Livro favorito</label>}</div>
          </div>
          {variasLeituras && <p className="observacao-exemplares">Para alterar status, datas, progresso ou nota, utilize “Editar esta leitura” na ficha do livro.</p>}
          <div className="modal-acoes"><button type="button" className="botao-secundario" onClick={aoFechar}>Cancelar</button><button type="submit" className="botao-primario"><Save size={17} /> {livro ? 'Salvar alterações' : 'Salvar livro'}</button></div>
        </form>}
      </section>
    </div>
  );
}
