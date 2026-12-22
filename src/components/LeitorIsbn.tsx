import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, X } from 'lucide-react';

/*
 * Leitor de código de barras de livros pela câmera.
 * Usa a API BarcodeDetector do próprio navegador (disponível no Chrome para Android),
 * sem bibliotecas externas. Onde a API não existe, o botão do leitor não é exibido.
 */

type FonteDeImagem = HTMLVideoElement | ImageBitmap;
interface CodigoDetectado { rawValue: string }
interface DetectorDeCodigos { detect(fonte: FonteDeImagem): Promise<CodigoDetectado[]> }
interface ConstrutorDetector {
  new (opcoes?: { formats: string[] }): DetectorDeCodigos;
  getSupportedFormats?: () => Promise<string[]>;
}

/** Recursos de câmera que nem todo navegador declara nos tipos do TypeScript. */
interface RecursosCamera { focusMode?: string[]; zoom?: { min: number; max: number } }

/** Segundos sem leitura até a dica de ajuste aparecer. */
const SEGUNDOS_ATE_DICA = 8;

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

/**
 * Ajusta a câmera quando o aparelho permite: foco contínuo e um zoom leve (até 2x),
 * que deixa códigos pequenos maiores na imagem sem aproximar demais o celular.
 * Aparelhos sem esses recursos seguem com a configuração padrão.
 */
async function melhorarCamera(trilha: MediaStreamTrack): Promise<void> {
  const recursos = (trilha.getCapabilities?.() ?? {}) as RecursosCamera;
  const ajustes: Record<string, unknown> = {};
  if (recursos.focusMode?.includes('continuous')) ajustes.focusMode = 'continuous';
  if (recursos.zoom && recursos.zoom.max > recursos.zoom.min) {
    ajustes.zoom = Math.min(2, recursos.zoom.max);
  }
  if (Object.keys(ajustes).length === 0) return;
  try {
    await trilha.applyConstraints({ advanced: [ajustes as unknown as MediaTrackConstraintSet] });
  } catch {
    // Ajuste recusado pelo aparelho: a leitura continua com a configuração padrão.
  }
}

/** No modo contínuo, o mesmo código só é aceito de novo depois deste intervalo. */
const INTERVALO_REPETICAO_MS = 4000;

interface Props {
  aoLer: (isbn: string) => void;
  aoFechar: () => void;
  /** Mantém a câmera aberta após cada leitura (scanner para o notebook). */
  continuo?: boolean;
}

export default function LeitorIsbn({ aoLer, aoFechar, continuo = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const detectorRef = useRef<DetectorDeCodigos | null>(null);
  const fotoRef = useRef<HTMLInputElement>(null);
  const [mensagem, setMensagem] = useState('Abrindo a câmera...');
  const [erro, setErro] = useState('');
  const [mostrarDica, setMostrarDica] = useState(false);
  const [analisandoFoto, setAnalisandoFoto] = useState(false);
  const ultimaLeituraRef = useRef<{ isbn: string; quando: number } | null>(null);

  /**
   * Entrega um ISBN lido. No modo contínuo, ignora o mesmo código lido de novo em
   * seguida (a câmera ainda está apontada para ele). Devolve true se o ISBN foi entregue.
   */
  function entregar(isbn: string): boolean {
    const agora = Date.now();
    const ultima = ultimaLeituraRef.current;
    if (continuo && ultima && ultima.isbn === isbn && agora - ultima.quando < INTERVALO_REPETICAO_MS) return false;
    ultimaLeituraRef.current = { isbn, quando: agora };
    navigator.vibrate?.(80);
    aoLer(isbn);
    if (continuo) {
      setMensagem('Lido: ' + isbn + '. Aponte para o próximo livro.');
      setMostrarDica(false);
    }
    return true;
  }
  const entregarRef = useRef(entregar);
  entregarRef.current = entregar;

  useEffect(() => {
    const Detector = obterDetector();
    if (!Detector) { setErro('Este navegador não oferece leitura de código de barras. Digite o ISBN.'); return; }

    let ativo = true;
    let fluxo: MediaStream | null = null;
    let temporizador: number | undefined;
    let temporizadorDica: number | undefined;
    let analisando = false;

    const encerrar = () => {
      ativo = false;
      if (temporizador !== undefined) window.clearInterval(temporizador);
      if (temporizadorDica !== undefined) window.clearTimeout(temporizadorDica);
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
        detectorRef.current = detector;
        // Resolução alta: códigos pequenos, com barras finas, não são reconhecidos em 640x480.
        fluxo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (!ativo) { fluxo.getTracks().forEach(trilha => trilha.stop()); return; }
        const trilha = fluxo.getVideoTracks()[0];
        if (trilha) await melhorarCamera(trilha);
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = fluxo;
        await video.play();
        setMensagem('Aponte para o código de barras da contracapa.');
        temporizadorDica = window.setTimeout(() => { if (ativo) setMostrarDica(true); }, SEGUNDOS_ATE_DICA * 1000);

        temporizador = window.setInterval(async () => {
          if (!ativo || analisando || video.readyState < 2) return;
          analisando = true;
          try {
            const codigos = await detector.detect(video);
            const isbn = codigos.map(c => c.rawValue).find(eIsbnDeCodigoDeBarras);
            if (isbn && ativo) {
              if (!continuo) encerrar();
              entregarRef.current(isbn);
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
  }, [continuo]);

  /** Alternativa à câmera ao vivo: uma foto em resolução máxima, com o foco automático do aparelho. */
  async function lerFoto(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    const Detector = obterDetector();
    if (!arquivo || !Detector) return;
    setAnalisandoFoto(true);
    try {
      const detector = detectorRef.current ?? new Detector({ formats: ['ean_13'] });
      const imagem = await createImageBitmap(arquivo);
      const codigos = await detector.detect(imagem);
      imagem.close();
      const isbn = codigos.map(c => c.rawValue).find(eIsbnDeCodigoDeBarras);
      if (isbn) {
        entregar(isbn);
      } else {
        setMensagem('Não encontrei um código de livro na foto. Tente de novo, com o código centralizado e nítido, ou digite o ISBN.');
        setMostrarDica(false);
      }
    } catch {
      setMensagem('Não foi possível analisar a foto. Tente de novo ou digite o ISBN.');
    } finally {
      setAnalisandoFoto(false);
    }
  }

  return (
    <div className="leitor-isbn" role="dialog" aria-label="Ler código de barras do livro">
      {!erro && <div className="leitor-isbn-video">
        <video ref={videoRef} muted playsInline />
        <span className="leitor-isbn-mira" aria-hidden="true" />
      </div>}
      <p className="busca-catalogo-estado" role={erro ? 'alert' : 'status'}>
        {erro || (analisandoFoto ? 'Analisando a foto...' : mensagem)}
      </p>
      {mostrarDica && !erro && <p className="leitor-isbn-dica">
        Não leu ainda? Afaste o celular até o código ficar nítido, evite reflexos, ou use <strong>Fotografar o código</strong>.
      </p>}
      <div className="leitor-isbn-acoes">
        {!erro && <>
          <input ref={fotoRef} type="file" accept="image/*" capture="environment" hidden onChange={lerFoto} />
          <button type="button" className="leitor-isbn-fechar" disabled={analisandoFoto} onClick={() => fotoRef.current?.click()}>
            <Camera size={15} /> Fotografar o código
          </button>
        </>}
        <button type="button" className="leitor-isbn-fechar" onClick={aoFechar}><X size={15} /> {erro ? 'Fechar' : continuo ? 'Encerrar scanner' : 'Cancelar leitura'}</button>
      </div>
    </div>
  );
}
