import { createPortal } from 'react-dom';
import type { Venda } from '@ailow/shared';
import { Valor } from '../../componentes';
import { ROTULOS_FORMA } from './rotulos';
import { caracteristicasDoItem, dataHoraDaVenda } from './impressao';
import './folha-impressao.css';

/** Folha que só aparece no papel (D-V10). Vai para o <body> (fora do #root e dos Modais) para a impressão levar só ela. */
export function FolhaImpressao(props: { venda: Venda; loja: string | null }) {
  const v = props.venda;
  return createPortal(
    <div className="folha-impressao" data-folha-impressao="">
      {props.loja && <p className="fi-loja">{props.loja}</p>}
      <h1 className="fi-titulo">Comprovante de venda</h1>
      <p>
        <strong>Venda {v.numero}</strong> · {dataHoraDaVenda(v.criado_em)}
      </p>
      <p>Vendedor: {v.vendedor_nome}</p>
      {v.cliente && <p>Cliente: {v.cliente.nome}</p>}
      {v.status === 'cancelada' && <p className="fi-cancelada">VENDA CANCELADA{v.motivo_cancelamento ? `: ${v.motivo_cancelamento}` : ''}</p>}
      <table className="fi-itens">
        <thead>
          <tr>
            <th>Qtd</th>
            <th>Item</th>
            <th className="fi-num">Valor</th>
          </tr>
        </thead>
        <tbody>
          {v.itens.map((i) => (
            <tr key={i.sku_id}>
              <td>{i.quantidade}</td>
              <td>
                {i.nome}
                <br />
                <small>{caracteristicasDoItem(i)}</small>
              </td>
              <td className="fi-num">
                <Valor centavos={i.preco_unitario_centavos * i.quantidade} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {v.desconto_centavos > 0 && (
        <p className="fi-linha">
          <span>Desconto</span>
          <span>
            <Valor centavos={v.desconto_centavos} />
          </span>
        </p>
      )}
      <p className="fi-linha fi-total">
        <span>Total</span>
        <span>
          <Valor centavos={v.total_centavos} />
        </span>
      </p>
      {v.pagamentos.map((p) => (
        <p className="fi-linha" key={`${p.forma}-${p.valor_centavos}`}>
          <span>{ROTULOS_FORMA[p.forma]}</span>
          <span>
            <Valor centavos={p.valor_centavos} />
          </span>
        </p>
      ))}
      <p className="fi-rodape">Obrigado pela preferência!</p>
    </div>,
    document.body,
  );
}
