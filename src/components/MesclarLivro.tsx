import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { buscarCapaPorIsbn, type LivroEncontrado } from '../services/buscaLivros';
import type { CamposBibliograficos, Livro } from '../types/livro';

/*
 * Mesclagem entre um livro da biblioteca e uma sugestão do catálogo.
 * Mostra apenas os campos em que o catálogo traz algo diferente; para cada um,
 * a usuária escolhe qual versão fica. Só dados bibliográficos são alterados.
 */

type Chave = keyof CamposBibliograficos;
type Origem = 'biblioteca' | 'catalogo';

const CAMPOS: { chave: Chave; rotulo: string }[] = [
  { chave: 'titulo', rotulo: 'Título' },
  { chave: 'autor', rotulo: 'Autor(a)' },
  { chave: 'editora', rotulo: 'Editora' },
  { chave: 'anoPublicacao', rotulo: 'Ano de publicação' },
  { chave: 'isbn', rotulo: 'ISBN' },
  { chave: 'paginas', rotulo: 'Páginas' },
  { chave: 'genero', rotulo: 'Gênero' },
  { chave: 'capa', rotulo: 'Capa' },
  { chave: 'sinopse', rotulo: 'Sinopse' },
];

function camposDoLivro(livro: Livro): CamposBibliograficos {
  return {
    titulo: livro.titulo, autor: livro.autor, genero: livro.genero, paginas: livro.paginas,
    capa: livro.capa, isbn: livro.isbn ?? '', anoPublicacao: livro.anoPublicacao ?? null,
    sinopse: livro.sinopse ?? '', editora: livro.editora ?? '',
  };
}

function camposDoCatalogo(item: LivroEncontrado): CamposBibliograficos {
  return {
    titulo: item.titulo, autor: item.autor, genero: item.genero, paginas: item.paginas,
    capa: item.capa, isbn: item.isbn,
    anoPublicacao: /^\d{4}/.test(item.ano) ? Number(item.ano.slice(0, 4)) : null,
    sinopse: item.sinopse, editora: item.editora,
  };
}

function vazio(valor: unknown): boolean {
  return valor === null || valor === undefined || String(valor).trim() === '';
}

function iguais(a: unknown, b: unknown): boolean {
  return String(a ?? '').trim().toLocaleLowerCase('pt-BR') === String(b ?? '').trim().toLocaleLowerCase('pt-BR');
}

function Valor({ chave, valor }: { chave: Chave; valor: unknown }) {
  if (vazio(valor)) return <em className="mesclar-vazio">vazio</em>;
  if (chave === 'capa') return <img className="mesclar-capa" src={String(valor)} alt="Capa" loading="lazy" />;
  const texto = String(valor);
  if (chave === 'sinopse' && texto.length > 180) return <span title={texto}>{texto.slice(0, 180)}…</span>;
  return <span>{texto}</span>;
}

interface Props {
  existente: Livro;
  catalogo: LivroEncontrado;
  aoConfirmar: (campos: CamposBibliograficos) => void;
  aoVoltar: () => void;
  /** Encerra sem gravar nada, quando o catálogo não traz informação nova. */
  aoConcluirSemAlteracoes?: () => void;
}

export default function MesclarLivro({ existente, catalogo, aoConfirmar, aoVoltar, aoConcluirSemAlteracoes }: Props) {
  const daBiblioteca = useMemo(() => camposDoLivro(existente), [existente]);
  const [doCatalogo, setDoCatalogo] = useState<CamposBibliograficos>(() => camposDoCatalogo(catalogo));

  // Catálogo sem capa: tenta a capa da edição pelo ISBN, como no cadastro.
  useEffect(() => {
    if (catalogo.capa || !catalogo.isbn) return;
    let ativo = true;
    void buscarCapaPorIsbn(catalogo.isbn).then(capa => {
      if (ativo && capa) setDoCatalogo(atual => ({ ...atual, capa }));
    });
    return () => { ativo = false; };
  }, [catalogo]);

  // Só entram na comparação os campos em que o catálogo traz um valor diferente.
  const diferentes = CAMPOS.filter(({ chave }) =>
    !vazio(doCatalogo[chave]) && !iguais(doCatalogo[chave], daBiblioteca[chave]));

  // Sugestão inicial: mantém o que já está na biblioteca e completa apenas o que está vazio.
  const [escolhas, setEscolhas] = useState<Partial<Record<Chave, Origem>>>({});
  const escolha = (chave: Chave): Origem => escolhas[chave] ?? (vazio(daBiblioteca[chave]) ? 'catalogo' : 'biblioteca');

  function confirmar() {
    const resultado = { ...daBiblioteca };
    for (const { chave } of diferentes) {
      if (escolha(chave) === 'catalogo') (resultado as Record<Chave, unknown>)[chave] = doCatalogo[chave];
    }
    aoConfirmar(resultado);
  }

  return (
    <div className="mesclar-livro">
      <p>Escolha, em cada linha, qual informação fica no cadastro de <strong>{existente.titulo}</strong>.
        Leituras, avaliações, diário e exemplares não são alterados.</p>
      {diferentes.length === 0
        ? <p className="busca-catalogo-estado">O cadastro já tem todas as informações que o catálogo oferece.</p>
        : <div className="mesclar-tabela" role="table" aria-label="Comparação de informações">
            <div className="mesclar-linha mesclar-cabecalho" role="row">
              <span role="columnheader">Campo</span><span role="columnheader">Na sua biblioteca</span><span role="columnheader">Do catálogo</span>
            </div>
            {diferentes.map(({ chave, rotulo }) => (
              <div className="mesclar-linha" role="row" key={chave}>
                <span className="mesclar-rotulo" role="rowheader">{rotulo}</span>
                {(['biblioteca', 'catalogo'] as Origem[]).map(origem => (
                  <label key={origem} className={'mesclar-opcao' + (escolha(chave) === origem ? ' escolhida' : '')} role="cell">
                    <input type="radio" name={'mesclar-' + chave} checked={escolha(chave) === origem}
                      onChange={() => setEscolhas(atual => ({ ...atual, [chave]: origem }))} />
                    <Valor chave={chave} valor={origem === 'biblioteca' ? daBiblioteca[chave] : doCatalogo[chave]} />
                  </label>
                ))}
              </div>
            ))}
          </div>}
      <div className="modal-acoes">
        <button type="button" className="botao-secundario" onClick={aoVoltar}><ArrowLeft size={16} /> Voltar</button>
        {diferentes.length > 0
          ? <button type="button" className="botao-primario" onClick={confirmar}><Check size={17} /> Salvar mesclagem</button>
          : aoConcluirSemAlteracoes && <button type="button" className="botao-primario" onClick={aoConcluirSemAlteracoes}><Check size={17} /> Concluir</button>}
      </div>
    </div>
  );
}
