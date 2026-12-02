import { IconAlertTriangle, IconListDetails, IconPlus, IconQrcode, IconSettings } from '@tabler/icons-react';
import { GradeAcoes } from '../../componentes/GradeAcoes';

/**
 * UXM-10: menu em ícones. B7 (D-G12): 4 colunas numa linha, mesma grade compacta de Vendas.
 * "Chegou mercadoria" e "Ajustar estoque" ficam no pop-up de cada produto.
 */
export function AcoesProdutos(props: {
  aba: 'todos' | 'baixo';
  aoMudarAba: (aba: 'todos' | 'baixo') => void;
  aoNovo: () => void;
  aoEtiquetas: () => void;
  /** PR08 (D-P8): categorias, tamanhos, cores e eixos num lugar só. */
  aoGerenciar: () => void;
}) {
  return (
    <GradeAcoes
      cols={4}
      densidade="compacta"
      acoes={[
        { id: 'novo', rotulo: 'Novo produto', icone: <IconPlus size={32} stroke={1.75} />, aoTocar: props.aoNovo },
        { id: 'etiquetas', rotulo: 'Etiquetas', icone: <IconQrcode size={32} stroke={1.75} />, aoTocar: props.aoEtiquetas },
        props.aba === 'todos'
          ? { id: 'baixo', rotulo: 'Abaixo do mínimo', icone: <IconAlertTriangle size={32} stroke={1.75} />, aoTocar: () => props.aoMudarAba('baixo') }
          : { id: 'todos', rotulo: 'Todos os produtos', icone: <IconListDetails size={32} stroke={1.75} />, aoTocar: () => props.aoMudarAba('todos') },
        { id: 'gerenciar', rotulo: 'Gerenciar produtos', icone: <IconSettings size={32} stroke={1.75} />, aoTocar: props.aoGerenciar },
      ]}
    />
  );
}
