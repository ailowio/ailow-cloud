import { useState } from 'react';
import { Stack, Text, TextInput, UnstyledButton, Group } from '@mantine/core';
import type { Produto } from '@ailow/shared';
import { SeloEstoque } from '../../componentes';
import { Modal } from '../../componentes/navegacao';
import { filtrarPorBusca } from '../../lib/busca';
import { fecharModal } from '../config/comum';

type SkuDoProduto = Produto['skus'][number];

/** Acima disto o seletor ganha busca por tamanho/cor (com poucas variações, a lista cabe na tela). */
export const LIMITE_SEM_BUSCA = 8;

/**
 * Seletor de variação do detalhe (PR01): "Chegou mercadoria" e "Ajustar estoque" em produto com 2+ variações
 * abrem esta folha, visível na tela, em vez de um aviso perdido no alto da lista.
 */
export function SeletorVariacao(props: {
  skus: SkuDoProduto[];
  /** O que a pessoa vai fazer com a variação escolhida (texto de apoio). */
  acaoRotulo: string;
  aoEscolher: (skuId: string) => void;
  aoFechar: () => void;
}) {
  const [consulta, setConsulta] = useState('');
  const comBusca = props.skus.length > LIMITE_SEM_BUSCA;
  const visiveis = comBusca
    ? filtrarPorBusca(props.skus, consulta, (s) => ({ textos: [s.codigo, `${s.tamanho} ${s.cor}`, `${s.cor} ${s.tamanho}`] }))
    : props.skus;

  return (
    <Modal opened onClose={props.aoFechar} title="Qual variação?" closeButtonProps={fecharModal}>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Toque na variação que vai {props.acaoRotulo}.
        </Text>
        {comBusca && (
          <TextInput
            label="Buscar variação"
            size="md"
            autoComplete="off"
            placeholder="Tamanho ou cor, ex.: GG vinho"
            value={consulta}
            onChange={(e) => setConsulta(e.currentTarget.value)}
          />
        )}
        {visiveis.length === 0 && <Text c="dimmed">Nenhuma variação encontrada.</Text>}
        {visiveis.map((s) => (
          <UnstyledButton
            key={s.id}
            className="ailow-bloco"
            data-sku-codigo={s.codigo}
            mih={56}
            p="sm"
            w="100%"
            aria-label={`${s.tamanho} ${s.cor}, código ${s.codigo}, ${s.estoque} em estoque`}
            onClick={() => props.aoEscolher(s.id)}
          >
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Stack gap={0} style={{ minWidth: 0 }}>
                <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
                  {s.tamanho} · {s.cor}
                </Text>
                <Text size="xs" c="dimmed" ff="monospace">
                  {s.codigo}
                </Text>
              </Stack>
              <SeloEstoque atual={s.estoque} minimo={s.estoque_minimo ?? 0} />
            </Group>
          </UnstyledButton>
        ))}
      </Stack>
    </Modal>
  );
}
