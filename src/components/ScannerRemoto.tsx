import { useState } from 'react';
import { Smartphone, X, RotateCcw } from 'lucide-react';
import LeitorIsbn from './LeitorIsbn';
import { enviarIsbnEscaneado } from '../services/scannerRemoto';
import { buscarLivrosInternet } from '../services/buscaLivros';

/*
 * Tela do celular para o scanner remoto: a câmera fica aberta e cada ISBN lido é
 * enviado à fila da conta; o notebook, logado na mesma conta, abre o cadastro.
 */

type Envio = { isbn: string; estado: 'enviando' | 'enviado' | 'erro'; titulo?: string; erro?: string };

interface Props {
  aoFechar: () => void;
}

export default function ScannerRemoto({ aoFechar }: Props) {
  const [envios, setEnvios] = useState<Envio[]>([]);

  function atualizarEnvio(isbn: string, mudancas: Partial<Envio>) {
    setEnvios(lista => lista.map(e => e.isbn === isbn ? { ...e, ...mudancas } : e));
  }

  async function enviar(isbn: string) {
    atualizarEnvio(isbn, { estado: 'enviando', erro: undefined });
    try {
      await enviarIsbnEscaneado(isbn);
      atualizarEnvio(isbn, { estado: 'enviado' });
    } catch (falha) {
      atualizarEnvio(isbn, { estado: 'erro', erro: falha instanceof Error ? falha.message : String(falha) });
    }
  }

  function aoLer(isbn: string) {
    // O mesmo livro lido de novo nesta sessão não é reenviado.
    if (envios.some(e => e.isbn === isbn && e.estado !== 'erro')) return;
    setEnvios(lista => [{ isbn, estado: 'enviando' }, ...lista.filter(e => e.isbn !== isbn)]);
    void enviar(isbn);
    // Título apenas para conferência na lista; uma falha aqui não afeta o envio.
    void buscarLivrosInternet(isbn)
      .then(resultados => { if (resultados[0]) atualizarEnvio(isbn, { titulo: resultados[0].titulo }); })
      .catch(() => undefined);
  }

  const enviados = envios.filter(e => e.estado === 'enviado').length;

  return (
    <div className="modal-fundo">
      <section className="modal-livro scanner-remoto" role="dialog" aria-modal="true" aria-labelledby="titulo-scanner">
        <header className="modal-cabecalho">
          <div><span className="subtitulo"><Smartphone size={13} /> SCANNER PARA O NOTEBOOK</span><h2 id="titulo-scanner">Escanear livros</h2></div>
          <button type="button" className="botao-icone" onClick={aoFechar} aria-label="Fechar scanner"><X size={21} /></button>
        </header>
        <p className="scanner-remoto-ajuda">Deixe o app aberto no notebook, na mesma conta. Cada livro lido aqui abre o cadastro lá.</p>
        <LeitorIsbn continuo aoLer={aoLer} aoFechar={aoFechar} />
        {envios.length > 0 && <div className="scanner-remoto-lista">
          <strong>{enviados} {enviados === 1 ? 'livro enviado' : 'livros enviados'}</strong>
          <ul>
            {envios.map(e => (
              <li key={e.isbn} className={'scanner-envio ' + e.estado}>
                <span className="scanner-envio-estado" aria-hidden="true">{e.estado === 'enviado' ? '✓' : e.estado === 'erro' ? '!' : '…'}</span>
                <span className="scanner-envio-texto">
                  <span>{e.titulo ?? e.isbn}</span>
                  <small>{e.estado === 'erro' ? e.erro : e.estado === 'enviando' ? 'Enviando…' : e.titulo ? e.isbn : 'Enviado'}</small>
                </span>
                {e.estado === 'erro' && <button type="button" className="leitor-isbn-fechar" onClick={() => void enviar(e.isbn)}><RotateCcw size={14} /> Tentar de novo</button>}
              </li>
            ))}
          </ul>
        </div>}
      </section>
    </div>
  );
}
