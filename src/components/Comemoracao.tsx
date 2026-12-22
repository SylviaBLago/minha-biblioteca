import { useEffect, useMemo } from 'react';

const CORES = ['#738a70', '#b98b2a', '#a4573f', '#5d7a8c', '#d98aa6', '#354f3d', '#e2c14a'];

/** Confete discreto e um aviso. Quem pediu menos movimento no sistema vê só o aviso. */
export default function Comemoracao({ mensagem, aoTerminar }: { mensagem: string; aoTerminar: () => void }) {
  useEffect(() => { const t = setTimeout(aoTerminar, 4200); return () => clearTimeout(t); }, [mensagem, aoTerminar]);
  const pecas = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    left: Math.random() * 100, atraso: Math.random() * 0.6, duracao: 2.2 + Math.random() * 1.4,
    cor: CORES[i % CORES.length], giro: Math.random() * 720 - 360, largura: 6 + Math.random() * 6,
  })), [mensagem]);
  return <div className="comemoracao" aria-hidden="false">
    <div className="confete" aria-hidden="true">{pecas.map((p, i) => <span key={i} style={{
      left: `${p.left}%`, background: p.cor, width: p.largura, animationDelay: `${p.atraso}s`, animationDuration: `${p.duracao}s`,
      ['--giro' as string]: `${p.giro}deg`,
    }} />)}</div>
    <div className="comemoracao-aviso" role="status">{mensagem}</div>
  </div>;
}
