import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

/*
 * Leitor de código de barras de livros pela câmera.
 * Usa a API BarcodeDetector do próprio navegador (disponível no Chrome para Android),
 * sem bibliotecas externas. Onde a API não existe, o botão do leitor não é exibido.
 */

interface CodigoDetectado { rawValue: string }
interface DetectorDeCodigos { detect(fonte: HTMLVideoElement): Promise<CodigoDetectado[]> }
interface ConstrutorDetector {
  new (opcoes?: { formats: string[] }): DetectorDeCodigos;
  getSupportedFormats?: () => Promise<string[]>;
}

function obterDetector(): ConstrutorDetector | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { BarcodeDetector?: ConstrutorDetector }).BarcodeDetector;
}

/** Indica se este navegador oferece leitura de código de barras e acesso à câmera. */
export function leitorIsbnDisponivel(): boolean {
  return !!obterDetector() && !!navigator.mediaDevices?.getUserMedia;
}

/** O código de barras de um livro é um EAN-13 iniciado por 978 ou 979, com dígito verificador válido. */
function eIsbnDeCodigoDeBarras(codigo: string): boolean {
  if (!/^97[89]\d{10}$/.test(codigo)) return false;
  const soma = codigo.slice(0, 12).split('').reduce((total, d, i) => total + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (soma % 10)) % 10 === Number(codigo[12]);
}

interface Props {
  aoLer: (isbn: string) => void;
  aoFechar: () => void;
}

export default function LeitorIsbn({ aoLer, aoFechar }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mensagem, setMensagem] = useState('Abrindo a câmera...');
  const [erro, setErro] = useState('');

  useEffect(() => {
    const Detector = obterDetector();
    if (!Detector) { setErro('Este navegador não oferece leitura de código de barras. Digite o ISBN.'); return; }

    let ativo = true;
    let fluxo: MediaStream | null = null;
    let temporizador: number | undefined;
    let analisando = false;

    const encerrar = () => {
      ativo = false;
      if (temporizador !== undefined) window.clearInterval(temporizador);
      fluxo?.getTracks().forEach(trilha => trilha.stop());
    };

    (async () => {
      try {
        const formatos = await Detector.getSupportedFormats?.();
        if (formatos && !formatos.includes('ean_13')) {
          setErro('A câmera deste aparelho não lê o tipo de código usado nos livros. Digite o ISBN.');
          return;
        }
        const detector = new Detector({ formats: ['ean_13'] });
        fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!ativo) { fluxo.getTracks().forEach(trilha => trilha.stop()); return; }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = fluxo;
        await video.play();
        setMensagem('Aponte para o código de barras da contracapa.');

        temporizador = window.setInterval(async () => {
          if (!ativo || analisando || video.readyState < 2) return;
          analisando = true;
          try {
            const codigos = await detector.detect(video);
            const isbn = codigos.map(c => c.rawValue).find(eIsbnDeCodigoDeBarras);
            if (isbn && ativo) {
              encerrar();
              navigator.vibrate?.(80);
              aoLer(isbn);
            }
          } catch {
            // Um quadro que não pôde ser analisado é ignorado; o próximo é tentado.
          } finally {
            analisando = false;
          }
        }, 250);
      } catch (falha) {
        const nome = falha instanceof DOMException ? falha.name : '';
        if (nome === 'NotAllowedError') setErro('A permissão da câmera foi negada. Libere a câmera nas configurações do site no navegador ou digite o ISBN.');
        else if (nome === 'NotFoundError' || nome === 'OverconstrainedError') setErro('Nenhuma câmera foi encontrada neste aparelho. Digite o ISBN.');
        else if (nome === 'NotReadableError') setErro('A câmera está em uso por outro aplicativo. Feche-o e tente de novo.');
        else setErro('Não foi possível abrir a câmera. Digite o ISBN.');
      }
    })();

    return encerrar;
  }, [aoLer]);

  return (
    <div className="leitor-isbn" role="dialog" aria-label="Ler código de barras do livro">
      {!erro && <div className="leitor-isbn-video">
        <video ref={videoRef} muted playsInline />
        <span className="leitor-isbn-mira" aria-hidden="true" />
      </div>}
      <p className="busca-catalogo-estado" role={erro ? 'alert' : 'status'}>{erro || mensagem}</p>
      <button type="button" className="leitor-isbn-fechar" onClick={aoFechar}><X size={15} /> {erro ? 'Fechar' : 'Cancelar leitura'}</button>
    </div>
  );
}
