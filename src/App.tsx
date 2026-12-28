import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BookOpen, LibraryBig, Heart, BookMarked, ChartNoAxesColumn, Sparkles, Plus, Search, LogOut, Download, Pencil, Trash2, Smartphone, Layers, Headphones, Target } from 'lucide-react';
import Login from './components/Login';
import RecuperarSenha from './components/RecuperarSenha';
import FormularioLivro from './components/FormularioLivro';
import FormularioLeitura, { type DadosLeitura } from './components/FormularioLeitura';
import EstatisticasLiterarias from './components/EstatisticasLiterarias';
import AvisoDuplicidade from './components/AvisoDuplicidade';
import ScannerRemoto from './components/ScannerRemoto';
import SeriesLiterarias, { formatarVolume } from './components/SeriesLiterarias';
import PainelInicial from './components/PainelInicial';
import MetasLeitura from './components/MetasLeitura';
import ConclusaoLeitura from './components/ConclusaoLeitura';
import Comemoracao from './components/Comemoracao';
import { PoteLeituras } from './components/ExtrasMetas';
import FiltrosEstante, { FILTROS_VAZIOS, aplicarFiltros, quantosFiltros, type Filtros } from './components/FiltrosEstante';
import { leitorIsbnDisponivel } from './components/LeitorIsbn';
import { escutarIsbnsEscaneados, foiEnviadoNesteAparelho, jaAbriuNesteAparelho, listarIsbnsEscaneados, marcarAbertoNesteAparelho, removerIsbnEscaneado, type IsbnEscaneado } from './services/scannerRemoto';
import { supabase } from './services/supabase';
import { carregarLivros, exportarLivros, novoLivro, salvarLivros } from './services/livrosLocais';
import { cadastrarLivroSupabase, listarLivrosSupabase, CadastroParcialError, editarLivroSupabase, atualizarDadosLivroSupabase, excluirLivroSupabase, salvarLeituraSupabase, atualizarProgressoSupabase, registrarDiarioSupabase, editarAnotacaoSupabase, excluirAnotacaoSupabase, salvarCitacaoSupabase, interpretarCitacao, PREFIXO_CITACAO, editarCitacaoSupabase, excluirCitacaoSupabase } from './services/livrosSupabase';
import { buscarDuplicatasSupabase, encontrarDuplicatas } from './services/verificarDuplicatas';
import type { CamposBibliograficos, DadosLivro, Livro, HistoricoLeitura } from './types/livro';
import { ROTULOS_FORMATO, ROTULOS_STATUS, formatosDoLivro } from './types/livro';

type Pagina = 'inicio' | 'fisicos' | 'ebooks' | 'audiobooks' | 'desejos' | 'series' | 'diario' | 'estatisticas' | 'metas' | 'descobrir';

export default function App() {
  const [pagina, setPagina] = useState<Pagina>('inicio');
  const [sessao, setSessao] = useState<Session | null>(null);
  const [verificando, setVerificando] = useState(true);
  const [recuperandoSenha, setRecuperandoSenha] = useState(false);
  const [modoLocal, setModoLocal] = useState(() => sessionStorage.getItem('biblioteca_modo_local') === 'true');
  const [livros, setLivros] = useState<Livro[]>([]);
  const [carregandoLivros, setCarregandoLivros] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [avisoDialogo, setAvisoDialogo] = useState<{mensagem:string; titulo:string; aoConfirmar?:()=>void}|null>(null);
  const avisar = (mensagem: string) => setAvisoDialogo({ titulo: 'Atenção', mensagem });
  const confirmar = (titulo: string, mensagem: string, aoConfirmar: () => void) => setAvisoDialogo({ titulo, mensagem, aoConfirmar });
  const salvandoRef = useRef(false);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Livro | null>(null);
  const [detalhes, setDetalhes] = useState<Livro | null>(null);
  const [progresso, setProgresso] = useState<{ livro: Livro; leitura: HistoricoLeitura } | null>(null);
  const [paginaProgresso, setPaginaProgresso] = useState('');
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  // Cada página começa sem filtros, para não esconder livros sem aviso.
  useEffect(() => { setFiltros(FILTROS_VAZIOS); }, [pagina]);
  const [diarioSelecionado, setDiarioSelecionado] = useState<{ livroId: string; leituraId: string } | null>(null);
  // Ao abrir outra leitura, o campo volta a mostrar a página (é o valor que vem preenchido).
  useEffect(() => { setDiarioUnidade('pagina'); }, [diarioSelecionado?.leituraId]);
  const [diarioPagina, setDiarioPagina] = useState('');
  // O progresso pode ser informado em páginas ou em porcentagem (útil quando a edição lida tem outra paginação).
  const [diarioUnidade, setDiarioUnidade] = useState<'pagina' | 'porcento'>('pagina');
  const [diarioTexto, setDiarioTexto] = useState('');
  const [diarioSpoiler, setDiarioSpoiler] = useState(false);
  // Scanner remoto: tela de leitura no celular e fila de ISBNs recebidos na conta.
  const [podeEscanear] = useState(leitorIsbnDisponivel);
  const [scannerAberto, setScannerAberto] = useState(false);
  const [filaIsbns, setFilaIsbns] = useState<IsbnEscaneado[]>([]);
  const [isbnInicial, setIsbnInicial] = useState<string | undefined>();
  // ISBN da fila que está sendo cadastrado agora: só sai da fila quando o livro é salvo ou mesclado.
  const isbnEmCadastroRef = useRef<IsbnEscaneado | null>(null);
  const [citacaoTrecho, setCitacaoTrecho] = useState('');
  const [citacaoComentario, setCitacaoComentario] = useState('');
  const [citacaoPagina, setCitacaoPagina] = useState('');
  const [formCitacaoAberto, setFormCitacaoAberto] = useState(false);
  const [citacaoEditando, setCitacaoEditando] = useState<{id:string;leituraId:string;pagina:string;trecho:string;comentario:string}|null>(null);
  const [anotacaoEditando, setAnotacaoEditando] = useState<{ id: string; leituraId: string; texto: string; spoiler: boolean } | null>(null);
  const [leituraEmEdicao, setLeituraEmEdicao] = useState<{ livro: Livro; leitura: HistoricoLeitura | null } | null>(null);
  const [aviso, setAviso] = useState<import('./services/verificarDuplicatas').Duplicata[]>([]);
  const [pendente, setPendente] = useState<DadosLivro | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [termoBusca, setTermoBusca] = useState('');
  const [erroArmazenamento, setErroArmazenamento] = useState('');

  useEffect(() => {
    let ativo = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!ativo) return;
      if (error) { console.error('Erro ao verificar sessão:', error); setSessao(null); }
      else setSessao(data.session);
      setVerificando(false);
    }).catch(error => {
      console.error('Erro de autenticação:', error);
      if (ativo) { setSessao(null); setVerificando(false); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, novaSessao) => {
      if (!ativo) return;
      if (evento === 'PASSWORD_RECOVERY') setRecuperandoSenha(true);
      setSessao(novaSessao);
      setVerificando(false);
    });
    return () => { ativo = false; subscription.unsubscribe(); };
  }, []);

  const usuarioId = sessao?.user.id;
  useEffect(() => {
    let ativo = true;
    setLivros([]);
    setErroArmazenamento('');
    if (modoLocal) {
      setLivros(carregarLivros());
      setCarregandoLivros(false);
    } else if (usuarioId) {
      setCarregandoLivros(true);
      listarLivrosSupabase(usuarioId).then(resultado => {
        if (ativo) setLivros(resultado);
      }).catch(erro => {
        console.error('Erro ao carregar estante:', erro);
        if (ativo) setErroArmazenamento('Não foi possível carregar a estante do Supabase. Nenhum dado foi apagado. ' + String(erro.message ?? erro));
      }).finally(() => { if (ativo) setCarregandoLivros(false); });
    } else {
      setCarregandoLivros(false);
    }
    return () => { ativo = false; };
  }, [modoLocal, usuarioId]);

  function entrarModoLocal() {
    sessionStorage.setItem('biblioteca_modo_local', 'true');
    setModoLocal(true);
    setPagina('inicio');
  }

  async function sair() {
    if (modoLocal) {
      sessionStorage.removeItem('biblioteca_modo_local');
      setModoLocal(false);
      setPagina('inicio');
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) avisar('Não foi possível encerrar a sessão. Tente novamente.');
  }

  function persistirLocal(proximos: Livro[]): boolean {
    try {
      salvarLivros(proximos);
      setLivros(proximos);
      setErroArmazenamento('');
      return true;
    } catch (erro) {
      console.error('Erro ao salvar livros no navegador:', erro);
      setErroArmazenamento('Não foi possível salvar os livros neste navegador.');
      return false;
    }
  }

  async function salvarCadastro(dados: DadosLivro, confirmado = false) {
    if (salvandoRef.current) return;
    salvandoRef.current = true;
    setSalvando(true);
    setErroArmazenamento('');
    try {
      if (modoLocal) {
        if (!editando) {
          const duplicatas = encontrarDuplicatas(dados, livros);
          if (duplicatas.length && !confirmado) { setAviso(duplicatas); setPendente(dados); return; }
        }
        const proximos = editando
          ? livros.map(livro => livro.id === editando.id ? { ...livro, ...dados } : livro)
          : [novoLivro(dados), ...livros];
        if (persistirLocal(proximos)) { setModalAberto(false); setEditando(null); }
        return;
      }
      if (!usuarioId) return;
      if (editando) {
        await editarLivroSupabase(editando.id, usuarioId, dados);
        const atualizados = await listarLivrosSupabase(usuarioId);
        setLivros(atualizados);
        concluirIsbnEmCadastro();
        setModalAberto(false);
        setEditando(null);
        return;
      }
      // Consulta atualizada antes de inserir; não depende só da estante em memória.
      const duplicatas = await buscarDuplicatasSupabase(dados, usuarioId);
      if (duplicatas.length && !confirmado) { setAviso(duplicatas); setPendente(dados); return; }
      await cadastrarLivroSupabase(dados, usuarioId);
      const atualizados = await listarLivrosSupabase(usuarioId);
      setLivros(atualizados);
      concluirIsbnEmCadastro();
      setModalAberto(false);
      setEditando(null);
      setAviso([]);
      setPendente(null);
    } catch (erro) {
      console.error('Erro ao cadastrar livro:', erro);
      setErroArmazenamento(erro instanceof CadastroParcialError
        ? erro.message
        : `Não foi possível concluir o cadastro ou atualizar a estante: ${String(erro instanceof Error ? erro.message : erro)}. Confira a estante antes de repetir.`);
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  // Fila do scanner remoto: carrega as pendências e escuta novos envios da conta pelo Realtime.
  useEffect(() => {
    if (!usuarioId || modoLocal) { setFilaIsbns([]); return; }
    let ativo = true;
    const recarregar = () => {
      listarIsbnsEscaneados(usuarioId)
        .then(lista => { if (ativo) setFilaIsbns(lista); })
        .catch(erro => console.warn('Fila do scanner indisponível:', erro));
    };
    recarregar();
    const pararEscuta = escutarIsbnsEscaneados(usuarioId, recarregar);
    const aoVoltarParaPagina = () => { if (document.visibilityState === 'visible') recarregar(); };
    document.addEventListener('visibilitychange', aoVoltarParaPagina);
    return () => { ativo = false; pararEscuta(); document.removeEventListener('visibilitychange', aoVoltarParaPagina); };
  }, [usuarioId, modoLocal]);

  // Janela fechada: limpa o ISBN que ela usava. Se não foi salvo, ele continua no painel da fila.
  // Precisa vir ANTES do efeito seguinte: quando a janela fecha após salvar, os dois rodam juntos,
  // e a limpeza não pode apagar o ISBN do próximo livro que o efeito seguinte acabou de abrir.
  useEffect(() => { if (!modalAberto) { setIsbnInicial(undefined); isbnEmCadastroRef.current = null; } }, [modalAberto]);

  // Abre sozinho o próximo livro enviado por outro aparelho, quando nada estiver aberto na tela.
  useEffect(() => {
    if (modalAberto || scannerAberto || detalhes || progresso || aviso.length > 0 || avisoDialogo || salvando) return;
    // Não abre sozinho o que este aparelho enviou nem o que já abriu aqui antes (inclusive antes de recarregar).
    const proximo = filaIsbns.find(item => !foiEnviadoNesteAparelho(item.id) && !jaAbriuNesteAparelho(item.id));
    if (proximo) {
      marcarAbertoNesteAparelho(proximo.id);
      abrirIsbnEscaneado(proximo);
    }
  }, [filaIsbns, modalAberto, scannerAberto, detalhes, progresso, aviso, avisoDialogo, salvando]);

  // O ISBN do scanner vale só para a janela que ele abriu.

  /** Retira um ISBN da fila (na tela e no banco). Falhas só são registradas: a fila é recarregada depois. */
  function retirarDaFila(item: IsbnEscaneado) {
    setFilaIsbns(fila => fila.filter(x => x.id !== item.id));
    void removerIsbnEscaneado(item.id).catch(erro => console.warn('Falha ao retirar ISBN da fila:', erro));
  }

  function abrirIsbnEscaneado(item: IsbnEscaneado) {
    isbnEmCadastroRef.current = item;
    setEditando(null);
    setIsbnInicial(item.isbn);
    setModalAberto(true);
  }

  /** Livro vindo do scanner salvo ou mesclado: agora sim o ISBN sai da fila. */
  function concluirIsbnEmCadastro() {
    const item = isbnEmCadastroRef.current;
    isbnEmCadastroRef.current = null;
    if (item) retirarDaFila(item);
  }

  /** Livro do scanner que já estava cadastrado sem nada a atualizar: fecha a janela e retira o ISBN da fila. */
  function dispensarIsbnEmCadastro() {
    concluirIsbnEmCadastro();
    setModalAberto(false);
    setEditando(null);
  }

  /** Mesclagem com o catálogo: atualiza só os dados bibliográficos do livro escolhido. */
  async function mesclarCadastro(livroId: string, campos: CamposBibliograficos) {
    if (salvandoRef.current) return;
    salvandoRef.current = true;
    setSalvando(true);
    setErroArmazenamento('');
    try {
      if (modoLocal) {
        const proximos = livros.map(livro => livro.id === livroId ? { ...livro, ...campos } : livro);
        if (persistirLocal(proximos)) { setModalAberto(false); setEditando(null); }
        return;
      }
      if (!usuarioId) return;
      await atualizarDadosLivroSupabase(livroId, usuarioId, campos);
      setLivros(await listarLivrosSupabase(usuarioId));
      concluirIsbnEmCadastro();
      setModalAberto(false);
      setEditando(null);
    } catch (erro) {
      console.error('Erro ao mesclar cadastro:', erro);
      avisar('Não foi possível salvar a mesclagem. Nenhuma informação foi perdida: ' + String(erro instanceof Error ? erro.message : erro));
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  // Ao chegar à última página, a leitura vira um cartão de conclusão (data, nota e favorito).
  const [conclusao, setConclusao] = useState<{ livroId: string; leituraId: string } | null>(null);
  const [festaLeitura, setFestaLeitura] = useState<string | null>(null);
  const encerrarFestaLeitura = useCallback(() => setFestaLeitura(null), []);
  function oferecerConclusao(livro: Livro, leituraId: string, pagina: number) {
    if (livro.paginas && pagina >= livro.paginas) setConclusao({ livroId: livro.id, leituraId });
  }
  async function confirmarConclusao(extra: { dataFim: string; nota: number | null; favorito: boolean }) {
    const livro = livros.find(l => l.id === conclusao?.livroId);
    const leitura = livro?.historico?.find(h => h.id === conclusao?.leituraId);
    if (!livro || !leitura) { setConclusao(null); return; }
    const ok = await salvarLeitura({ status: 'concluido', paginaAtual: livro.paginas ?? leitura.paginaAtual, dataInicio: leitura.dataInicio ?? null,
      dataFim: extra.dataFim, nota: extra.nota, favorito: extra.favorito }, { livro, leitura });
    if (ok) { setConclusao(null); setFestaLeitura(`Leitura concluída: ${livro.titulo} 📖`); }
  }

  async function salvarLeitura(dados: DadosLeitura, alvo = leituraEmEdicao): Promise<boolean> {
    if (!alvo || salvandoRef.current) return false;
    salvandoRef.current = true;
    setSalvando(true);
    setErroArmazenamento('');
    try {
      const { livro, leitura } = alvo;
      if (modoLocal) {
        const id = leitura?.id ?? crypto.randomUUID();
        const registro: HistoricoLeitura = {
          id, ...dados, resenha: leitura?.resenha ?? '',
          criadoEm: leitura?.criadoEm ?? new Date().toISOString(),
        };
        const historico = leitura
          ? (livro.historico ?? []).map(v => v.id === id ? registro : v)
          : [registro, ...(livro.historico ?? [])];
        if (!persistirLocal(livros.map(v => v.id === livro.id ? {
          ...v, historico, status: registro.status, nota: registro.nota,
          favorito: registro.favorito, paginaAtual: registro.paginaAtual,
          dataInicio: registro.dataInicio, dataFim: registro.dataFim,
        } : v))) return false;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await salvarLeituraSupabase(livro.id, usuarioId, dados, leitura?.id);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      if (alvo === leituraEmEdicao) setLeituraEmEdicao(null);
      return true;
    } catch (erro) {
      setErroArmazenamento('Não foi possível salvar a leitura: ' + (erro instanceof Error ? erro.message : String(erro)));
      return false;
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  async function salvarProgresso() {
    if (!progresso || salvandoRef.current) return;
    const pagina = Number(paginaProgresso);
    if (paginaProgresso.trim() === '' || !Number.isSafeInteger(pagina) || pagina < progresso.leitura.paginaAtual || (progresso.livro.paginas !== null && pagina > progresso.livro.paginas)) {
      avisar('Informe uma página válida, entre a página atual e o total do livro.');
      return;
    }
    if (pagina === progresso.leitura.paginaAtual) { setProgresso(null); return; }
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        const atualizados = livros.map(l => l.id === progresso.livro.id ? {
          ...l,
          paginaAtual: pagina,
          historico: (l.historico ?? []).map(v => v.id === progresso.leitura.id ? { ...v, paginaAtual: pagina } : v),
        } : l);
        if (!persistirLocal(atualizados)) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await atualizarProgressoSupabase(progresso.livro.id, progresso.leitura.id, usuarioId, pagina);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      oferecerConclusao(progresso.livro, progresso.leitura.id, pagina);
      setProgresso(null);
    } catch (erro) {
      setErroArmazenamento('Não foi possível atualizar o progresso: ' + (erro instanceof Error ? erro.message : String(erro)));
    } finally { salvandoRef.current = false; setSalvando(false); }
  }

  async function salvarEntradaDiario() {
    if (!diarioSelecionado || salvandoRef.current) return;
    const livro = livros.find(v => v.id === diarioSelecionado.livroId);
    const leitura = livro?.historico?.find(v => v.id === diarioSelecionado.leituraId);
    if (!livro || !leitura) return;
    const valorInformado = Number(diarioPagina.replace(',', '.'));
    const emPorcentagem = diarioUnidade === 'porcento' && !!livro.paginas;
    if (emPorcentagem && (diarioPagina.trim() === '' || !Number.isFinite(valorInformado) || valorInformado < 0 || valorInformado > 100)) {
      avisar('Informe uma porcentagem entre 0 e 100.'); return;
    }
    const pagina = emPorcentagem ? Math.round(valorInformado / 100 * livro.paginas!) : valorInformado;
    if (emPorcentagem && pagina < leitura.paginaAtual) {
      avisar(`Essa porcentagem fica antes do progresso atual (${Math.round(leitura.paginaAtual / livro.paginas! * 100)}%).`); return;
    }
    if (!Number.isSafeInteger(pagina) || diarioPagina.trim() === '' || pagina < leitura.paginaAtual || (livro.paginas !== null && pagina > livro.paginas)) {
      avisar('Informe uma página válida, igual ou posterior à atual.'); return;
    }
    if (!diarioTexto.trim() && pagina === leitura.paginaAtual) {
      avisar('Escreva uma impressão ou atualize a página.'); return;
    }
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        const registro = { id: crypto.randomUUID(), pagina, criadoEm: new Date().toISOString(), texto: diarioTexto.trim() || 'Atualização de progresso', contemSpoiler: diarioSpoiler };
        if (!persistirLocal(livros.map(v => v.id === livro.id ? {
          ...v, paginaAtual: pagina, historico: (v.historico ?? []).map(h => h.id === leitura.id ? { ...h, paginaAtual: pagina, atualizacoes: [registro, ...(h.atualizacoes ?? [])] } : h),
        } : v))) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await registrarDiarioSupabase(usuarioId, livro.id, leitura.id, pagina, diarioTexto, diarioSpoiler);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      setDiarioTexto(''); setDiarioSpoiler(false); setDiarioPagina(emPorcentagem ? diarioPagina : String(pagina));
      oferecerConclusao(livro, leitura.id, pagina);
    } catch (erro) { setErroArmazenamento('Não foi possível registrar o diário: ' + (erro instanceof Error ? erro.message : String(erro))); }
    finally { salvandoRef.current = false; setSalvando(false); }
  }

  async function salvarEdicaoAnotacao() {
    if (!anotacaoEditando || salvandoRef.current || !diarioSelecionado) return;
    if (!anotacaoEditando.texto.trim()) { avisar('A anotação não pode ficar vazia.'); return; }
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        if (!persistirLocal(livros.map(l => l.id !== diarioSelecionado.livroId ? l : {
          ...l, historico: (l.historico ?? []).map(leitura => leitura.id !== anotacaoEditando.leituraId ? leitura : {
            ...leitura, atualizacoes: (leitura.atualizacoes ?? []).map(reg => reg.id === anotacaoEditando.id ? {
              ...reg, texto: anotacaoEditando.texto.trim(), contemSpoiler: anotacaoEditando.spoiler,
            } : reg),
          }),
        }))) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await editarAnotacaoSupabase(usuarioId, anotacaoEditando.leituraId, anotacaoEditando.id, anotacaoEditando.texto, anotacaoEditando.spoiler);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      setAnotacaoEditando(null);
    } catch (erro) {
      setErroArmazenamento('Não foi possível editar a anotação: ' + (erro instanceof Error ? erro.message : String(erro)));
    } finally { salvandoRef.current = false; setSalvando(false); }
  }

  async function excluirEntradaDiario(leituraId: string, registroId: string) {
    if (!diarioSelecionado || salvandoRef.current) return;
    
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        if (!persistirLocal(livros.map(l => l.id !== diarioSelecionado.livroId ? l : {
          ...l, historico: (l.historico ?? []).map(leitura => leitura.id !== leituraId ? leitura : {
            ...leitura, atualizacoes: (leitura.atualizacoes ?? []).filter(registro => registro.id !== registroId),
          }),
        }))) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await excluirAnotacaoSupabase(usuarioId, leituraId, registroId);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      if (anotacaoEditando?.id === registroId) setAnotacaoEditando(null);
    } catch (erro) {
      setErroArmazenamento('Não foi possível excluir a anotação: ' + (erro instanceof Error ? erro.message : String(erro)));
    } finally { salvandoRef.current = false; setSalvando(false); }
  }

  async function guardarCitacao() {
    if (!diarioSelecionado || salvandoRef.current) return;
    const livro = livros.find(l => l.id === diarioSelecionado.livroId);
    const leitura = livro?.historico?.find(l => l.id === diarioSelecionado.leituraId);
    const pagina = Number(citacaoPagina);
    if (!livro || !leitura || !citacaoTrecho.trim() || citacaoPagina.trim() === '' || !Number.isSafeInteger(pagina) || pagina < 0 || (livro.paginas !== null && pagina > livro.paginas)) {
      avisar('Informe o trecho e uma página válida.'); return;
    }
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        const registro = { id: crypto.randomUUID(), pagina, criadoEm: new Date().toISOString(), texto: PREFIXO_CITACAO + JSON.stringify({ trecho: citacaoTrecho.trim(), comentario: citacaoComentario.trim() }), contemSpoiler: false };
        if (!persistirLocal(livros.map(l => l.id === livro.id ? { ...l, historico: (l.historico ?? []).map(h => h.id === leitura.id ? { ...h, atualizacoes: [registro, ...(h.atualizacoes ?? [])] } : h) } : l))) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await salvarCitacaoSupabase(usuarioId, livro.id, leitura.id, pagina, citacaoTrecho, citacaoComentario);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      setCitacaoTrecho(''); setCitacaoComentario(''); setCitacaoPagina(''); setFormCitacaoAberto(false);
    } catch (erro) { setErroArmazenamento('Não foi possível salvar a citação: ' + (erro instanceof Error ? erro.message : String(erro))); }
    finally { salvandoRef.current = false; setSalvando(false); }
  }

  async function salvarEdicaoCitacao() {
    if (!citacaoEditando || !diarioSelecionado || salvandoRef.current) return;
    const livro = livros.find(l => l.id === diarioSelecionado.livroId);
    const pagina = Number(citacaoEditando.pagina);
    if (!livro || !citacaoEditando.trecho.trim() || !citacaoEditando.pagina.trim() || !Number.isSafeInteger(pagina) || pagina < 0 || (livro.paginas !== null && pagina > livro.paginas)) {
      avisar('Informe o trecho e uma página válida.'); return;
    }
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        if (!persistirLocal(livros.map(l => l.id !== livro.id ? l : { ...l, historico: (l.historico ?? []).map(h => h.id !== citacaoEditando.leituraId ? h : {
          ...h, atualizacoes: (h.atualizacoes ?? []).map(reg => reg.id === citacaoEditando.id && interpretarCitacao(reg.texto ?? '') ? {
            ...reg, pagina, texto: PREFIXO_CITACAO + JSON.stringify({ trecho: citacaoEditando.trecho.trim(), comentario: citacaoEditando.comentario.trim() }),
          } : reg),
        }) }))) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await editarCitacaoSupabase(usuarioId, citacaoEditando.leituraId, citacaoEditando.id, pagina, citacaoEditando.trecho, citacaoEditando.comentario);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      setCitacaoEditando(null);
    } catch (erro) { setErroArmazenamento('Não foi possível editar a citação: ' + (erro instanceof Error ? erro.message : String(erro))); }
    finally { salvandoRef.current = false; setSalvando(false); }
  }

  async function excluirCitacao(leituraId: string, registroId: string) {
    if (!diarioSelecionado || salvandoRef.current) return;
    
    salvandoRef.current = true; setSalvando(true); setErroArmazenamento('');
    try {
      if (modoLocal) {
        if (!persistirLocal(livros.map(l => l.id !== diarioSelecionado.livroId ? l : { ...l, historico: (l.historico ?? []).map(h => h.id !== leituraId ? h : {
          ...h, atualizacoes: (h.atualizacoes ?? []).filter(reg => reg.id !== registroId || !interpretarCitacao(reg.texto ?? '')),
        }) }))) return;
      } else {
        if (!usuarioId) throw new Error('Sessão não encontrada.');
        await excluirCitacaoSupabase(usuarioId, leituraId, registroId);
        setLivros(await listarLivrosSupabase(usuarioId));
      }
      if (citacaoEditando?.id === registroId) setCitacaoEditando(null);
    } catch (erro) { setErroArmazenamento('Não foi possível excluir a citação: ' + (erro instanceof Error ? erro.message : String(erro))); }
    finally { salvandoRef.current = false; setSalvando(false); }
  }

  /** Pede confirmação, explicando o que será apagado junto, e exclui o livro. */
  function excluirLivro(livro: Livro) {
    const leituras = livro.historico?.length ?? 0;
    const junto = leituras > 0
      ? ` Também serão apagadas ${leituras === 1 ? 'a leitura registrada' : `as ${leituras} leituras registradas`}, com avaliações, anotações e citações do diário.`
      : '';
    confirmar('Excluir livro?', `“${livro.titulo}” será removido da sua biblioteca.${junto} Não é possível desfazer.`, () => { void confirmarExclusaoLivro(livro); });
  }

  async function confirmarExclusaoLivro(livro: Livro) {
    if (modoLocal) { persistirLocal(livros.filter(item => item.id !== livro.id)); return; }
    if (!usuarioId || salvandoRef.current) return;
    salvandoRef.current = true;
    setSalvando(true);
    try {
      await excluirLivroSupabase(usuarioId, livro.id);
      setLivros(await listarLivrosSupabase(usuarioId));
    } catch (erro) {
      console.error('Erro ao excluir livro:', erro);
      avisar('Não foi possível excluir o livro. Nada foi apagado: ' + (erro instanceof Error ? erro.message : String(erro)));
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  const menu = [
    { id: 'inicio', nome: 'Início', icone: BookOpen },
    { id: 'fisicos', nome: 'Biblioteca física', icone: LibraryBig },
    { id: 'ebooks', nome: 'Ebooks', icone: BookMarked },
    { id: 'audiobooks', nome: 'Audiobooks', icone: Headphones },
    { id: 'desejos', nome: 'Lista de desejos', icone: Heart },
    { id: 'series', nome: 'Séries', icone: Layers },
    { id: 'diario', nome: 'Diário de leitura', icone: BookOpen },
    { id: 'estatisticas', nome: 'Estatísticas', icone: ChartNoAxesColumn },
    { id: 'metas', nome: 'Metas e desafios', icone: Target },
    { id: 'descobrir', nome: 'Descobrir', icone: Sparkles },
  ] as const;
  const titulos: Record<Pagina, string> = {
    inicio: 'Seu cantinho literário', fisicos: 'Biblioteca física', ebooks: 'Biblioteca digital', audiobooks: 'Audiobooks',
    desejos: 'Lista de desejos', series: 'Séries', diario: 'Diário de leitura', estatisticas: 'Estatísticas literárias', metas: 'Metas e desafios',
    descobrir: 'Descubra sua próxima leitura',
  };
  // Saudação da página inicial, com o primeiro nome da conta quando houver.
  const metadados = sessao?.user?.user_metadata as Record<string, unknown> | undefined;
  const nomeConta = String(metadados?.nome ?? metadados?.full_name ?? metadados?.name ?? '').trim().split(/\s+/)[0];
  const hora = new Date().getHours();
  const saudacao = (hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite') + (nomeConta ? `, ${nomeConta}` : '');
  const livrosDaPagina = useMemo(() => {
    let selecionados = livros;
    if (pagina === 'fisicos') selecionados = livros.filter(l => formatosDoLivro(l).includes('fisico'));
    if (pagina === 'ebooks') selecionados = livros.filter(l => formatosDoLivro(l).includes('ebook'));
    if (pagina === 'audiobooks') selecionados = livros.filter(l => formatosDoLivro(l).includes('audiobook'));
    if (pagina === 'desejos') selecionados = livros.filter(l => l.desejo);
    if (pagina === 'inicio') selecionados = livros.filter(l => formatosDoLivro(l).length > 0);
    if (pagina === 'diario') selecionados = livros.filter(l => ['lendo', 'concluido', 'pausado', 'abandonado'].includes(l.status));
    if (pagina === 'descobrir') selecionados = livros.filter(l => l.status === 'quero_ler');
    if (pagina === 'estatisticas') selecionados = livros.filter(l => l.status === 'concluido');
    const busca = termoBusca.trim().toLocaleLowerCase('pt-BR');
    if (busca) selecionados = selecionados.filter(l => `${l.titulo} ${l.autor} ${l.genero} ${l.serieNome ?? ''}`.toLocaleLowerCase('pt-BR').includes(busca));
    if (pagina === 'diario') {
      // No diário, as leituras em andamento vêm primeiro; as concluídas, da mais recente para a mais antiga.
      const prioridade: Record<string, number> = { lendo: 0, pausado: 1, concluido: 2, abandonado: 3 };
      selecionados = [...selecionados].sort((a, b) =>
        (prioridade[a.status] ?? 9) - (prioridade[b.status] ?? 9)
        || (b.dataFim ?? '').localeCompare(a.dataFim ?? '')
        || a.titulo.localeCompare(b.titulo, 'pt-BR'));
    }
    return selecionados;
  }, [livros, pagina, termoBusca]);
  const livrosExibidos = useMemo(() => aplicarFiltros(livrosDaPagina, filtros), [livrosDaPagina, filtros]);
  const filtrando = !!termoBusca.trim() || quantosFiltros(filtros) > 0;

  if (verificando && !modoLocal) return <div className="tela-carregamento"><p>📚 Abrindo sua biblioteca...</p></div>;
  if (recuperandoSenha && !modoLocal) return <RecuperarSenha aoConcluir={() => { setRecuperandoSenha(false); setSessao(null); }} />;
  if (!sessao && !modoLocal) return <Login aoEntrarLocal={entrarModoLocal} />;

  return (
    <div className="aplicativo">
      <aside className="barra-lateral">
        <div className="marca"><span className="marca-icone">📚</span><div><h1>Minha Biblioteca</h1><p>Um universo de histórias</p></div></div>
        <nav className="menu">{menu.map(item => { const Icone = item.icone; return <button key={item.id} className={`menu-item ${pagina === item.id ? 'ativo' : ''}`} onClick={() => { setPagina(item.id); setBuscando(false); setTermoBusca(''); }}><Icone size={19} /><span>{item.nome}</span></button>; })}</nav>
        <div className="rodape-menu"><button className="botao-sair" onClick={sair} aria-label={modoLocal ? 'Sair do modo local' : 'Sair da biblioteca'}><LogOut size={18} /><span className="sair-completo">{modoLocal ? 'Sair do modo local' : 'Sair da biblioteca'}</span><span className="sair-curto">Sair</span></button><p>🍂 Um livro de cada vez.</p></div>
      </aside>
      <main className="conteudo">
        <header className="cabecalho">
          <div><span className="subtitulo">{modoLocal ? 'MINHA BIBLIOTECA · MODO LOCAL' : 'MINHA BIBLIOTECA'}</span><h2>{pagina === 'inicio' ? saudacao : titulos[pagina]}</h2></div>
          <div className="cabecalho-acoes">{!modoLocal && podeEscanear && <button className="botao-secundario" onClick={() => setScannerAberto(true)} title="Escanear livros no celular e cadastrar no notebook"><Smartphone size={17} /> Scanner para o notebook</button>}<button className="botao-secundario" onClick={() => exportarLivros(livros)} title="Exportar cópia de segurança da estante exibida"><Download size={17} /> Exportar backup</button><button className="botao-primario" disabled={carregandoLivros || salvando || !!erroArmazenamento && !modoLocal} onClick={() => { setEditando(null); setModalAberto(true); }}><Plus size={18} /> Adicionar livro</button></div>
        </header>
        {erroArmazenamento && <p className="aviso-armazenamento" role="alert">{erroArmazenamento}</p>}
        {filaIsbns.length > 0 && <section className="fila-scanner" aria-live="polite">
          <strong><Smartphone size={16} /> {filaIsbns.length === 1 ? '1 livro escaneado no celular' : filaIsbns.length + ' livros escaneados no celular'} aguardando cadastro</strong>
          <ul>{filaIsbns.map(item => <li key={item.id}>
            <span>ISBN {item.isbn}{modalAberto && isbnInicial === item.isbn ? ' · em cadastro agora' : ''}</span>
            <button type="button" className="botao-primario" disabled={modalAberto || salvando} onClick={() => abrirIsbnEscaneado(item)}>Cadastrar</button>
            <button type="button" className="botao-secundario" onClick={() => retirarDaFila(item)}>Descartar</button>
          </li>)}</ul>
        </section>}
        {modoLocal && <p className="aviso-local">Seus livros estão armazenados somente neste navegador. Exporte um backup regularmente.</p>}
        {carregandoLivros && <p role="status">Carregando livros da sua conta...</p>}
        {pagina === 'inicio' && !carregandoLivros && <PainelInicial livros={livros} usuarioId={modoLocal ? null : usuarioId ?? null} aoVerMetas={() => setPagina('metas')}
          aoRegistrar={(livro, leituraId) => { const leitura = livro.historico?.find(h => h.id === leituraId); setDiarioSelecionado({ livroId: livro.id, leituraId }); setDiarioPagina(String(leitura?.paginaAtual ?? livro.paginaAtual ?? 0)); setPagina('diario'); }}
          aoAbrir={setDetalhes} aoEscolherLeitura={() => setPagina('descobrir')} />}
        {pagina === 'estatisticas' && <EstatisticasLiterarias livros={livros} />}
        {pagina === 'descobrir' && !carregandoLivros && <div className="descobrir-pote"><PoteLeituras livros={livros} aoAbrir={setDetalhes} usuarioId={modoLocal ? null : usuarioId ?? null} /></div>}
        {pagina === 'metas' && <MetasLeitura livros={livros} usuarioId={modoLocal ? null : usuarioId ?? null} />}
        {pagina === 'series' && <SeriesLiterarias livros={livros} aoAbrir={setDetalhes} />}
        {pagina === 'diario' && diarioSelecionado && (() => {
          const livro = livros.find(v => v.id === diarioSelecionado.livroId);
          const leitura = livro?.historico?.find(v => v.id === diarioSelecionado.leituraId);
          if (!livro || !leitura) return <p>Esta leitura não está mais disponível.</p>;
          return <section className="diario-pagina">
            <button type="button" className="botao-secundario" onClick={() => setDiarioSelecionado(null)}>← Voltar às leituras</button>
            <div className="diario-cabecalho"><span className="subtitulo">MEU DIÁRIO DE LEITURA</span><h3>{livro.titulo}</h3><p>{ROTULOS_STATUS[leitura.status]} · {leitura.paginaAtual}{livro.paginas ? ` de ${livro.paginas}` : ''} páginas{livro.paginas ? ` · ${Math.round(leitura.paginaAtual / livro.paginas * 100)}%` : ''}</p></div>
            {leitura.status === 'lendo' && <form className="diario-formulario" onSubmit={e => { e.preventDefault(); void salvarEntradaDiario(); }}>
              <h4>Novo registro</h4>
              {(() => {
                const total = livro.paginas;
                const emPct = diarioUnidade === 'porcento' && !!total;
                const valor = Number(diarioPagina.replace(',', '.'));
                const trocar = (unidade: 'pagina' | 'porcento') => {
                  if (unidade === diarioUnidade || !total) return;
                  // Converte o valor já digitado para a outra unidade.
                  if (diarioPagina.trim() !== '' && Number.isFinite(valor)) setDiarioPagina(unidade === 'porcento' ? String(Math.round(valor / total * 1000) / 10) : String(Math.round(valor / 100 * total)));
                  setDiarioUnidade(unidade);
                };
                const equivalente = diarioPagina.trim() !== '' && Number.isFinite(valor) && total
                  ? (emPct ? `≈ página ${Math.round(valor / 100 * total)} de ${total}` : `≈ ${Math.round(valor / total * 100)}% do livro`) : '';
                return <div className="campo-livro">
                  <div className="diario-unidade-linha"><label htmlFor="diario-pagina">{emPct ? 'Progresso (%)' : 'Página atual'}</label>
                    <div className="diario-unidade" role="group" aria-label="Unidade do progresso">
                      <button type="button" aria-pressed={!emPct} onClick={() => trocar('pagina')}>Páginas</button>
                      <button type="button" aria-pressed={emPct} disabled={!total} title={total ? undefined : 'Cadastre o número de páginas do livro para usar porcentagem'} onClick={() => trocar('porcento')}>%</button>
                    </div></div>
                  {emPct
                    ? <input id="diario-pagina" type="number" min={0} max={100} step="0.1" inputMode="decimal" value={diarioPagina} onChange={e => setDiarioPagina(e.target.value)} required />
                    : <input id="diario-pagina" type="number" min={leitura.paginaAtual} max={total ?? undefined} value={diarioPagina} onChange={e => setDiarioPagina(e.target.value)} required />}
                  {equivalente && <small className="diario-equivalente">{equivalente}</small>}
                </div>;
              })()}
              <div className="campo-livro"><label htmlFor="diario-texto">Impressões da leitura</label><textarea id="diario-texto" rows={4} maxLength={10000} value={diarioTexto} onChange={e => setDiarioTexto(e.target.value)} placeholder="O que você está achando? Que detalhe chamou sua atenção?"/></div>
              <label className="diario-checkbox"><input type="checkbox" checked={diarioSpoiler} onChange={e => setDiarioSpoiler(e.target.checked)}/> Contém spoilers</label>
              <button type="submit" className="botao-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar registro'}</button>
            </form>}
            <section className="citacoes-secao">
              <div className="citacoes-cabecalho"><h4>Citações favoritas</h4><button type="button" className="botao-secundario" aria-expanded={formCitacaoAberto} onClick={() => setFormCitacaoAberto(v => !v)}>{formCitacaoAberto ? 'Cancelar citação' : '+ Adicionar citação'}</button></div>
              {formCitacaoAberto && <form className="diario-formulario" onSubmit={e => { e.preventDefault(); void guardarCitacao(); }}>
                <div className="campo-livro"><label htmlFor="citacao-trecho">Trecho favorito</label><textarea id="citacao-trecho" rows={3} maxLength={5000} value={citacaoTrecho} onChange={e => setCitacaoTrecho(e.target.value)} required placeholder="Guarde aqui um trecho marcante do livro." /></div>
                <div className="campo-livro"><label htmlFor="citacao-pagina">Página</label><input id="citacao-pagina" type="number" min="0" max={livro.paginas ?? undefined} value={citacaoPagina} onChange={e => setCitacaoPagina(e.target.value)} required /></div>
                <div className="campo-livro"><label htmlFor="citacao-comentario">Comentário (opcional)</label><textarea id="citacao-comentario" rows={2} maxLength={3000} value={citacaoComentario} onChange={e => setCitacaoComentario(e.target.value)} /></div>
                <button type="submit" className="botao-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Guardar citação'}</button>
              </form>}
              <div className="citacoes-lista">{(leitura.atualizacoes ?? []).filter(r => interpretarCitacao(r.texto ?? '') !== null).map(registro => {
                const citacao = interpretarCitacao(registro.texto ?? '');
                if (!citacao) return null;
                return <div className="citacao-card" key={registro.id}>{citacaoEditando?.id === registro.id ? <form className="diario-edicao" onSubmit={e => { e.preventDefault(); void salvarEdicaoCitacao(); }}>
                  <label htmlFor="citacao-editar-trecho">Trecho favorito</label><textarea id="citacao-editar-trecho" rows={3} maxLength={5000} required value={citacaoEditando.trecho} onChange={e => setCitacaoEditando(v => v ? {...v,trecho:e.target.value}:v)}/>
                  <label htmlFor="citacao-editar-pagina">Página</label><input id="citacao-editar-pagina" type="number" min="0" max={livro.paginas ?? undefined} required value={citacaoEditando.pagina} onChange={e => setCitacaoEditando(v => v ? {...v,pagina:e.target.value}:v)}/>
                  <label htmlFor="citacao-editar-comentario">Comentário (opcional)</label><textarea id="citacao-editar-comentario" rows={2} maxLength={3000} value={citacaoEditando.comentario} onChange={e => setCitacaoEditando(v => v ? {...v,comentario:e.target.value}:v)}/>
                  <div className="diario-edicao-acoes"><button type="button" className="botao-secundario" disabled={salvando} onClick={() => setCitacaoEditando(null)}>Cancelar</button><button type="submit" className="botao-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar alterações'}</button></div>
                </form> : <><blockquote><p>“{citacao.trecho}”</p><small>Página {registro.pagina}</small>{citacao.comentario && <p className="citacao-comentario">{citacao.comentario}</p>}</blockquote><div className="diario-registro-acoes">
                  <button type="button" className="diario-editar-registro" onClick={() => setCitacaoEditando({id:registro.id,leituraId:leitura.id,pagina:String(registro.pagina),trecho:citacao.trecho,comentario:citacao.comentario})}>Editar citação</button>
                  <button type="button" className="diario-excluir-registro" disabled={salvando} onClick={() => confirmar('Excluir citação?', 'Esta citação será removida definitivamente. Seu progresso e as demais citações serão preservados.', () => { void excluirCitacao(leitura.id, registro.id); })}>Excluir citação</button>
                </div></>}</div>;
              })}</div>
            </section>
            <h4>Minha trajetória</h4>
            {(leitura.atualizacoes ?? []).some(registro => !interpretarCitacao(registro.texto ?? '')) ? <div className="diario-entradas">{leitura.atualizacoes!.filter(registro => !interpretarCitacao(registro.texto ?? '')).map(registro => <article key={registro.id} className="diario-entrada">
              <div className="diario-entrada-cabecalho"><strong>Página {registro.pagina}</strong><span>{registro.criadoEm && !Number.isNaN(Date.parse(registro.criadoEm)) ? new Date(registro.criadoEm).toLocaleString('pt-BR') : 'Data não informada'}</span></div>
              {anotacaoEditando?.id === registro.id ? <form className="diario-edicao" onSubmit={e => { e.preventDefault(); void salvarEdicaoAnotacao(); }}>
                <label htmlFor="editar-anotacao">Editar anotação</label>
                <textarea id="editar-anotacao" rows={4} maxLength={10000} value={anotacaoEditando.texto} onChange={e => setAnotacaoEditando(v => v ? { ...v, texto: e.target.value } : v)} />
                <label className="diario-checkbox"><input type="checkbox" checked={anotacaoEditando.spoiler} onChange={e => setAnotacaoEditando(v => v ? { ...v, spoiler: e.target.checked } : v)} /> Contém spoilers</label>
                <div className="diario-edicao-acoes"><button type="button" className="botao-secundario" disabled={salvando} onClick={() => setAnotacaoEditando(null)}>Cancelar</button><button type="submit" className="botao-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar alterações'}</button></div>
              </form> : <>
                {registro.contemSpoiler ? <details><summary>Mostrar anotação com spoiler</summary><p>{registro.texto}</p></details> : <p>{registro.texto}</p>}
                <div className="diario-registro-acoes">
                  <button type="button" className="diario-editar-registro" onClick={() => setAnotacaoEditando({ id: registro.id, leituraId: leitura.id, texto: registro.texto ?? '', spoiler: registro.contemSpoiler ?? false })}>Editar anotação</button>
                  <button type="button" className="diario-excluir-registro" disabled={salvando} onClick={() => confirmar('Excluir anotação?', 'Esta anotação será removida definitivamente. Seu progresso e os outros registros serão preservados.', () => { void excluirEntradaDiario(leitura.id, registro.id); })}>Excluir anotação</button>
                </div>
              </>}
            </article>)}</div> : <p>Esta leitura ainda não tem registros no diário.</p>}
          </section>;
        })()}
        {pagina !== 'estatisticas' && pagina !== 'series' && pagina !== 'metas' && !(pagina === 'diario' && diarioSelecionado) && <section className="secao-estante">
          <div className="secao-titulo"><div><span className="subtitulo">SUA COLEÇÃO</span><h3>{pagina === 'inicio' ? 'Minha estante' : titulos[pagina]}</h3></div><button className="botao-busca" onClick={() => { setBuscando(!buscando); setTermoBusca(''); }}><Search size={18} /> Buscar</button></div>
          <FiltrosEstante livros={livrosDaPagina} filtros={filtros} aoMudar={setFiltros} />
          {buscando && <div className="busca-livros"><Search size={18} /><input autoFocus aria-label="Pesquisar livros" placeholder="Buscar por título, autor ou gênero..." value={termoBusca} onChange={e => setTermoBusca(e.target.value)} /></div>}
          {!carregandoLivros && !erroArmazenamento && livrosExibidos.length === 0 ? <div className="estado-vazio"><div className="estado-vazio-icone">📖</div><h3>{filtrando ? 'Nenhum livro encontrado' : 'Uma estante esperando histórias...'}</h3><p>{filtrando ? 'Tente outra busca ou limpe os filtros.' : 'Ainda não há livros nesta seção. Que tal começar adicionando um livro especial?'}</p><button className="botao-primario" onClick={() => { setEditando(null); setModalAberto(true); }}><Plus size={18} /> Adicionar livro</button></div>
          : <div className="grade-livros">{livrosExibidos.map(livro => (
            <article className="cartao-livro cartao-livro-compacto" key={livro.id}>
              <div className="capa-livro capa-livro-compacta">
                <button type="button" className="capa-abrir" onClick={() => setDetalhes(livro)} aria-label={`Consultar ficha de ${livro.titulo}`} title="Ver ficha completa">
                  {livro.capa ? <img src={livro.capa} alt={`Capa de ${livro.titulo}`} onError={e => { e.currentTarget.style.display = 'none'; }} /> : <BookOpen size={45} />}
                </button>
                <button type="button" className="capa-editar" title="Editar livro" aria-label={`Editar ${livro.titulo}`} onClick={() => { setEditando(livro); setModalAberto(true); }}><Pencil size={17} /></button>
                <span className={`capa-status cartao-status--${livro.status}`}>{ROTULOS_STATUS[livro.status]}</span>
                {(livro.nota !== null || livro.favorito) && (
                  <div className="capa-avaliacao">
                    {livro.nota !== null && <span className="capa-nota" title={`Nota ${livro.nota} de 10`}>★ {livro.nota.toLocaleString('pt-BR')}</span>}
                    {livro.favorito && <Heart size={17} fill="currentColor" aria-label="Favorito" className="capa-coracao" />}
                  </div>
                )}
              </div>
              <div className="cartao-livro-corpo cartao-livro-corpo-compacto">
                <h4 title={livro.titulo}>{livro.titulo}</h4>
                <p title={livro.autor}>{livro.autor}</p>
                {livro.serieNome && <p className="cartao-serie" title={`Série ${livro.serieNome}`}>{livro.serieNome}{livro.volume != null ? ' · vol. ' + formatarVolume(livro.volume) : ''}</p>}
                {(() => {
                  const atual = livro.historico?.find(leitura => leitura.status === 'lendo');
                  if (!atual || !livro.paginas || livro.paginas <= 0) return null;
                  const percentual = Math.min(100, Math.max(0, Math.round(atual.paginaAtual / livro.paginas * 100)));
                  return <div className="cartao-progresso" title={`${atual.paginaAtual} de ${livro.paginas} páginas`}>
                    <div className="cartao-progresso-linha"><span>Progresso</span><span>{percentual}%</span></div>
                    <div className="progresso-trilho" role="progressbar" aria-label={`Progresso de ${livro.titulo}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual}>
                      <div className="progresso-preenchimento" style={{ width: `${percentual}%` }} />
                    </div>
                  </div>;
                })()}
              </div>
            </article>
          ))}</div>}
        </section>}
      </main>
      {detalhes && (
        <div className="modal-fundo" onMouseDown={evento => { if (evento.target === evento.currentTarget) setDetalhes(null); }}>
          <section className="modal-livro ficha-livro" role="dialog" aria-modal="true" aria-labelledby="ficha-titulo">
            <header className="modal-cabecalho">
              <div><span className="subtitulo">SUA COLEÇÃO</span><h2 id="ficha-titulo">Ficha do livro</h2></div>
              <button type="button" className="botao-icone" aria-label="Fechar ficha" onClick={() => setDetalhes(null)}>✕</button>
            </header>
            <div className="ficha-conteudo">
              <div className="ficha-capa">{detalhes.capa ? <img src={detalhes.capa} alt={`Capa de ${detalhes.titulo}`} /> : <BookOpen size={56} />}</div>
              <div className="ficha-informacoes">
                <h3>{detalhes.titulo}</h3>
                <p className="ficha-autor">{detalhes.autor}</p>
                <dl>
                  <dt>Exemplares</dt><dd>{formatosDoLivro(detalhes).length ? formatosDoLivro(detalhes).map(f => ROTULOS_FORMATO[f]).join(', ').replace(/, ([^,]*)$/, ' e $1') : 'Ainda não possui'}</dd>
                  <dt>Status</dt><dd>{ROTULOS_STATUS[detalhes.status]}</dd>
                  {detalhes.serieNome && <><dt>Série</dt><dd>{detalhes.serieNome}{detalhes.volume != null ? ' · volume ' + formatarVolume(detalhes.volume) : ''}
                    {(() => {
                      const outros = livros.filter(l => l.id !== detalhes.id && l.serieNome === detalhes.serieNome)
                        .sort((a, b) => (a.volume ?? Infinity) - (b.volume ?? Infinity));
                      return outros.length > 0 && <span className="ficha-serie-outros">Também na estante: {outros.map(l => l.volume != null ? 'vol. ' + formatarVolume(l.volume) : l.titulo).join(', ')}</span>;
                    })()}</dd></>}
                  <dt>Gênero</dt><dd>{detalhes.genero || 'Não informado'}</dd>
                  <dt>Páginas</dt><dd>{detalhes.paginas ?? 'Não informado'}</dd>
                  <dt>ISBN</dt><dd>{detalhes.isbn || 'Não informado'}</dd>
                  <dt>Editora</dt><dd>{detalhes.editora || 'Não informada'}</dd>
                  <dt>Ano de publicação</dt><dd>{detalhes.anoPublicacao ?? 'Não informado'}</dd>
                  <dt>Nota pessoal</dt><dd>{detalhes.nota === null ? 'Sem avaliação' : `${detalhes.nota.toLocaleString('pt-BR')} / 10`}</dd>
                  <dt>Favorito</dt><dd>{detalhes.favorito ? 'Sim ♥' : 'Não'}</dd>
                  <dt>Lista de desejos</dt><dd>{detalhes.desejo ? 'Sim' : 'Não'}</dd>
                  <dt>Cadastrado em</dt><dd>{detalhes.criadoEm && !Number.isNaN(Date.parse(detalhes.criadoEm)) ? new Date(detalhes.criadoEm).toLocaleDateString('pt-BR') : 'Não informado'}</dd>
                </dl>
                {detalhes.sinopse && <p className="ficha-sinopse">{detalhes.sinopse}</p>}
              </div>
            </div>
            {(() => {
              const realizadas = (detalhes.historico ?? []).filter(leitura =>
                leitura.status !== 'quero_ler' || leitura.dataInicio !== null ||
                leitura.dataFim !== null || leitura.paginaAtual > 0
              );
              return realizadas.length > 0 ? (
                <section className="ficha-historico" aria-label="Histórico de leituras">
                  <h3>Histórico de leituras</h3>
                  {realizadas.map((leitura, indice) => (
                    <div className="ficha-leitura" key={leitura.id}>
                      <div className="ficha-leitura-topo">
                        <strong>{indice === realizadas.length - 1 ? 'Primeira leitura' : `Leitura ${realizadas.length - indice}`}</strong>
                        <span>{ROTULOS_STATUS[leitura.status]}</span>
                      </div>
                      <p>Início: {leitura.dataInicio ? leitura.dataInicio.split('-').reverse().join('/') : 'Não informado'} · Término: {leitura.dataFim ? leitura.dataFim.split('-').reverse().join('/') : 'Não informado'}</p>
                      <p>{leitura.status === 'lendo' ? `Página atual: ${leitura.paginaAtual} · ` : ''}Nota: {leitura.nota === null ? 'Sem avaliação' : `${leitura.nota.toLocaleString('pt-BR')}/10`}{leitura.favorito ? ' · ♥ Favorito' : ''}</p>
                      {leitura.resenha && <p className="ficha-resenha">{leitura.resenha}</p>}
                      <div className="ficha-leitura-rodape">
                        <div className="progresso-leitura">
                          {detalhes.paginas !== null && detalhes.paginas > 0 ? (
                            <>
                              <div className="progresso-legenda"><span>{leitura.status === 'concluido' ? 'Leitura concluída' : `${leitura.paginaAtual} de ${detalhes.paginas} páginas`}</span><span>{leitura.status === 'concluido' ? 100 : Math.min(100, Math.max(0, Math.round(leitura.paginaAtual / detalhes.paginas * 100)))}%</span></div>
                              <div className="progresso-trilho" role="progressbar" aria-label="Progresso da leitura" aria-valuemin={0} aria-valuemax={100} aria-valuenow={leitura.status === 'concluido' ? 100 : Math.min(100, Math.max(0, Math.round(leitura.paginaAtual / detalhes.paginas * 100)))}>
                                <div className="progresso-preenchimento" style={{ width: `${leitura.status === 'concluido' ? 100 : Math.min(100, Math.max(0, leitura.paginaAtual / detalhes.paginas * 100))}%` }} />
                              </div>
                            </>
                          ) : <span className="progresso-sem-total">{leitura.paginaAtual} páginas registradas</span>}
                        </div>
                        <div className="ficha-leitura-acoes">
                          <button type="button" className="ficha-acao-suave" onClick={() => { setLeituraEmEdicao({ livro: detalhes, leitura }); setDetalhes(null); }}>Editar leitura</button>
                          <button type="button" className="ficha-acao-suave" onClick={() => { setDiarioSelecionado({ livroId: detalhes.id, leituraId: leitura.id }); setDiarioPagina(String(leitura.paginaAtual)); setDetalhes(null); setPagina('diario'); }}>Abrir diário</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </section>
              ) : null;
            })()}
            <div className="modal-acoes ficha-acoes">
              {!((detalhes.historico ?? []).some(leitura => leitura.status !== 'quero_ler' || leitura.dataInicio !== null || leitura.dataFim !== null || leitura.paginaAtual > 0)) && (
                <button type="button" className="botao-primario" onClick={() => {
                  setLeituraEmEdicao({ livro: detalhes, leitura: null });
                  setDetalhes(null);
                }}><Plus size={17} /> Adicionar leitura</button>
              )}
              {(detalhes.historico ?? []).some(leitura => leitura.status !== 'quero_ler' || leitura.dataInicio !== null || leitura.dataFim !== null || leitura.paginaAtual > 0) && (
                <button type="button" className="botao-primario" onClick={() => {
                  setLeituraEmEdicao({ livro: detalhes, leitura: null }); setDetalhes(null);
                }}><Plus size={17}/> Nova leitura</button>
              )}
              <button type="button" className="botao-secundario" disabled={salvando} onClick={() => { const livro = detalhes; setDetalhes(null); excluirLivro(livro); }}><Trash2 size={16} /> Excluir livro</button>
              <button type="button" className="botao-secundario" onClick={() => setDetalhes(null)}>Fechar</button>
              <button type="button" className="botao-primario" onClick={() => { setEditando(detalhes); setDetalhes(null); setModalAberto(true); }}><Pencil size={16} /> Editar livro</button>
            </div>
          </section>
        </div>
      )}
      {avisoDialogo && <div className="modal-fundo" onMouseDown={evento => { if (evento.target === evento.currentTarget && !salvando) setAvisoDialogo(null); }}>
        <section className="modal-livro aviso-personalizado" role="alertdialog" aria-modal="true" aria-labelledby="aviso-personalizado-titulo" aria-describedby="aviso-personalizado-texto">
          <div className="aviso-personalizado-icone">🍃</div>
          <h2 id="aviso-personalizado-titulo">{avisoDialogo.titulo}</h2>
          <p id="aviso-personalizado-texto">{avisoDialogo.mensagem}</p>
          <div className="modal-acoes">
            {avisoDialogo.aoConfirmar && <button type="button" className="botao-secundario" onClick={() => setAvisoDialogo(null)}>Cancelar</button>}
            <button type="button" className={avisoDialogo.aoConfirmar ? 'botao-perigo' : 'botao-primario'} onClick={() => { const acao = avisoDialogo.aoConfirmar; setAvisoDialogo(null); acao?.(); }}>{avisoDialogo.aoConfirmar ? 'Sim, excluir' : 'Entendi'}</button>
          </div>
        </section>
      </div>}
      {aviso.length > 0 && pendente && <AvisoDuplicidade correspondencias={aviso} livros={livros} aoVoltar={() => setAviso([])} aoContinuar={() => { const dados = pendente; setAviso([]); setPendente(null); void salvarCadastro(dados, true); }} aoEditar={(livro) => { setAviso([]); setPendente(null); setEditando(livro); setModalAberto(true); }} />}
      {progresso && <div className="modal-fundo"><section className="modal-livro" role="dialog" aria-modal="true" aria-labelledby="titulo-progresso">
        <header className="modal-cabecalho"><div><span className="subtitulo">ACOMPANHAMENTO DE LEITURA</span><h2 id="titulo-progresso">Atualizar progresso</h2><p>{progresso.livro.titulo}</p></div><button type="button" className="botao-icone" disabled={salvando} onClick={() => setProgresso(null)}>✕</button></header>
        <form className="formulario-livro" onSubmit={e => { e.preventDefault(); void salvarProgresso(); }}>
          <p>Você está na página {progresso.leitura.paginaAtual}{progresso.livro.paginas !== null ? ` de ${progresso.livro.paginas}` : ''}.</p>
          <div className="campo-livro"><label htmlFor="pagina-progresso">Nova página atual</label><input id="pagina-progresso" type="number" min={progresso.leitura.paginaAtual} max={progresso.livro.paginas ?? undefined} value={paginaProgresso} onChange={e => setPaginaProgresso(e.target.value)} required /></div>
          <div className="modal-acoes"><button type="button" className="botao-secundario" disabled={salvando} onClick={() => setProgresso(null)}>Cancelar</button><button type="submit" className="botao-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar progresso'}</button></div>
        </form></section></div>}
      {conclusao && (() => {
        const livro = livros.find(l => l.id === conclusao.livroId);
        const leitura = livro?.historico?.find(h => h.id === conclusao.leituraId);
        return livro && leitura && <ConclusaoLeitura livro={livro} leitura={leitura} salvando={salvando}
          aoConfirmar={extra => void confirmarConclusao(extra)} aoAdiar={() => setConclusao(null)} />;
      })()}
      {festaLeitura && <Comemoracao mensagem={festaLeitura} aoTerminar={encerrarFestaLeitura} />}
      {leituraEmEdicao && <FormularioLeitura titulo={leituraEmEdicao.livro.titulo} paginas={leituraEmEdicao.livro.paginas} leitura={leituraEmEdicao.leitura} salvando={salvando} aoSalvar={async d => { await salvarLeitura(d); }} aoFechar={() => { if (!salvando) setLeituraEmEdicao(null); }}/>}
      {scannerAberto && <ScannerRemoto aoFechar={() => setScannerAberto(false)} />}
      {modalAberto && <FormularioLivro key={editando?.id ?? 'novo-' + (isbnInicial ?? '')} livro={editando} livros={livros} isbnInicial={editando ? undefined : isbnInicial} aoDispensarIsbn={dispensarIsbnEmCadastro} aoSalvar={salvarCadastro} aoMesclar={mesclarCadastro} aoFechar={() => { if (!salvando) { setModalAberto(false); setEditando(null); } }} />}
    </div>
  );
}
