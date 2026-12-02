import { EstadoVazio } from '../../componentes';

/** Estados vazios da lista de produtos: busca sem resultado, filtros sem resultado e loja sem produtos. */
export function VazioProdutos(props: { busca: string; filtrada: boolean; dono: boolean; aoNovo: () => void }) {
  if (props.busca !== '') {
    return <EstadoVazio titulo="Nada encontrado" texto="Tente outro pedaço do nome, o código da peça ou o preço (ex.: 89,90)." />;
  }
  if (props.filtrada) {
    return <EstadoVazio titulo="Nada encontrado" texto="Nenhum produto com esses filtros. Toque em Limpar filtros para ver todos." />;
  }
  if (props.dono) {
    return (
      <EstadoVazio
        titulo="Nenhum produto ainda"
        texto="Cadastre o primeiro produto: tamanhos, cores, preço e quantas peças você tem."
        acao="Novo produto"
        onAcao={props.aoNovo}
      />
    );
  }
  return <EstadoVazio titulo="Nenhum produto ainda" texto="Quando o Dono cadastrar os produtos, eles aparecem aqui." />;
}
