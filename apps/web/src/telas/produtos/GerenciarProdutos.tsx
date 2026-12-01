import { useState } from 'react';
import { SegmentedControl, Stack, Text } from '@mantine/core';
import type { Api } from '../../api/endpoints';
import { Modal } from '../../componentes/navegacao';
import { ListaCategorias } from '../config/Categorias';
import { fecharModal } from '../config/comum';
import { ListaEixosGrade } from './ConfigEixosGrade';
import { ListaMedidas } from './ConfigMedidas';
import { ListaOpcoesGrade } from './ConfigOpcoesGrade';

export type AbaGerenciar = 'categorias' | 'tamanhos' | 'cores' | 'eixos' | 'medidas';
const TITULOS: Record<AbaGerenciar, string> = {
  categorias: 'Categorias',
  tamanhos: 'Tamanhos',
  cores: 'Cores',
  eixos: 'Eixos',
  medidas: 'Medidas',
};

// PR08: o que é cada coisa, em palavras simples, no topo da aba.
const AJUDA: Partial<Record<AbaGerenciar, string>> = {
  categorias: 'A ficha (renda, bojo…) descreve a peça e não gera variações.',
  eixos:
    'Um eixo é uma escolha a mais que gera variações, como a Taça do sutiã (A, B, C, D) ou a Modelagem (Slim, Plus). Ligue o eixo só às categorias que usam.',
};

/**
 * Tela de gerenciar produtos (S10; ADR 017; PR08): pop-up com as categorias de produto, os tamanhos, as cores e os
 * eixos da grade, em abas. Serve a engrenagem do Novo/Editar produto, o 4º botão de Produtos e Configurações › Categorias.
 * O título do pop-up é o da aba aberta. Ao fechar, `aoFechar` avisa para a tela buscar de novo.
 */
export function GerenciarProdutos(props: { api: Api; abaInicial?: AbaGerenciar; aoFechar: () => void }) {
  const [aba, setAba] = useState<AbaGerenciar>(props.abaInicial ?? 'categorias');
  return (
    <Modal opened title={TITULOS[aba]} closeButtonProps={fecharModal} onClose={props.aoFechar}>
      <Stack gap="md">
        <SegmentedControl
          fullWidth
          value={aba}
          onChange={(v) => setAba(v as AbaGerenciar)}
          data={(Object.keys(TITULOS) as AbaGerenciar[]).map((a) => ({ value: a, label: TITULOS[a] }))}
          // 5 abas em 296 px (PR16): fonte e folga menores para nenhum rótulo ser cortado.
          styles={{ label: { minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, padding: '0 2px' } }}
        />
        {AJUDA[aba] && (
          <Text size="sm" c="dimmed">
            {AJUDA[aba]}
          </Text>
        )}
        {/* key: trocar de aba remonta a lista (busca de novo, com esqueleto). */}
        {aba === 'categorias' && <ListaCategorias key="categorias" api={props.api} tipo="produto" />}
        {aba === 'tamanhos' && <ListaOpcoesGrade key="tamanhos" api={props.api} tipo="tamanho" />}
        {aba === 'cores' && <ListaOpcoesGrade key="cores" api={props.api} tipo="cor" />}
        {aba === 'eixos' && <ListaEixosGrade key="eixos" api={props.api} />}
        {aba === 'medidas' && <ListaMedidas key="medidas" api={props.api} />}
      </Stack>
    </Modal>
  );
}
