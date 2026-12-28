import { useState, type FormEvent } from 'react';
import { BookOpen, Heart } from 'lucide-react';
import type { HistoricoLeitura, Livro } from '../types/livro';

interface Props {
  livro: Livro;
  leitura: HistoricoLeitura;
  salvando: boolean;
  aoConfirmar: (dados: { dataFim: string; nota: number | null; favorito: boolean }) => void;
  aoAdiar: () => void;
}

const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Cartão que aparece ao chegar à última página: confirma a conclusão e já pede data, nota e favorito. */
export default function ConclusaoLeitura({ livro, leitura, salvando, aoConfirmar, aoAdiar }: Props) {
  const [dataFim, setDataFim] = useState(hoje);
  const [nota, setNota] = useState(leitura.nota !== null && leitura.nota !== undefined ? String(leitura.nota) : '');
  const [favorito, setFavorito] = useState(!!leitura.favorito);
  const [erro, setErro] = useState('');

  function enviar(e: FormEvent) {
    e.preventDefault();
    const valor = nota.trim() === '' ? null : Number(nota.replace(',', '.'));
    if (valor !== null && (!Number.isFinite(valor) || valor < 0 || valor > 10)) { setErro('A nota vai de 0 a 10.'); return; }
    if (!dataFim) { setErro('Informe a data de conclusão.'); return; }
    if (leitura.dataInicio && dataFim < leitura.dataInicio) { setErro('A conclusão não pode ser antes do início da leitura.'); return; }
    aoConfirmar({ dataFim, nota: valor, favorito });
  }

  return <div className="modal-fundo conclusao-fundo" onClick={() => { if (!salvando) aoAdiar(); }}>
    <form className="conclusao-cartao" role="dialog" aria-modal="true" aria-labelledby="conclusao-titulo" onClick={e => e.stopPropagation()} onSubmit={enviar}>
      <div className="conclusao-topo">
        <span className="conclusao-capa">{livro.capa ? <img src={livro.capa} alt="" /> : <BookOpen size={26} aria-hidden="true" />}</span>
        <div><span className="subtitulo">ÚLTIMA PÁGINA</span><h3 id="conclusao-titulo">Você terminou {livro.titulo}! 🎉</h3><p>{livro.autor}</p></div>
      </div>
      <div className="conclusao-campos">
        <label><span>Concluído em</span><input type="date" value={dataFim} max={hoje()} onChange={e => setDataFim(e.target.value)} required /></label>
        <label><span>Nota (0 a 10)</span><input type="number" min={0} max={10} step={0.5} inputMode="decimal" value={nota} onChange={e => { setNota(e.target.value); setErro(''); }} placeholder="opcional" autoFocus /></label>
        <label className="conclusao-favorito"><input type="checkbox" checked={favorito} onChange={e => setFavorito(e.target.checked)} /><Heart size={16} aria-hidden="true" /> Favorito</label>
      </div>
      {erro && <p className="conclusao-erro" role="alert">{erro}</p>}
      <div className="conclusao-acoes">
        <button type="submit" className="botao-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Marcar como lido'}</button>
        <button type="button" className="botao-secundario" disabled={salvando} onClick={aoAdiar}>Ainda não terminei</button>
      </div>
    </form>
  </div>;
}
