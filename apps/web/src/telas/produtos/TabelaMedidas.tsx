import { Box, Stack, Table, Text } from '@mantine/core';
import type { MedidaItem } from '@ailow/shared';
import { Modal } from '../../componentes/navegacao';
import { fecharModal } from '../config/comum';
import { COLUNAS_MEDIDAS, faixaTexto, linhasDaTabela } from './medidas-tamanho';

/**
 * Pop-up "Tabela de medidas" do detalhe do produto (PR16 / D-P3): uma linha por tamanho, na ordem gravada pelo Dono,
 * e uma coluna por medida, em cm. Dono e Vendedor consultam. A PÁGINA não rola na horizontal: se a tabela não couber a
 * 360 px, quem rola é o contêiner dela (`position: relative` para nada escapar dele).
 */
export function TabelaMedidas(props: { itens: MedidaItem[]; aoFechar: () => void }) {
  const linhas = linhasDaTabela(props.itens);
  return (
    <Modal opened onClose={props.aoFechar} title="Tabela de medidas" closeButtonProps={fecharModal}>
      <Stack gap="sm">
        <Box data-tabela-medidas style={{ position: 'relative', overflowX: 'auto', maxWidth: '100%' }}>
          <Table withTableBorder withColumnBorders verticalSpacing="xs" horizontalSpacing={4} fz="xs" w="100%">
            <Table.Thead>
              <Table.Tr>
                <Table.Th scope="col">Tam.</Table.Th>
                {COLUNAS_MEDIDAS.map((c) => (
                  <Table.Th key={c.medida} scope="col" ta="center">
                    {c.rotulo}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {linhas.map((l) => (
                <Table.Tr key={l.tamanho}>
                  <Table.Th scope="row">{l.tamanho}</Table.Th>
                  {COLUNAS_MEDIDAS.map((c) => (
                    <Table.Td key={c.medida} ta="center" style={{ whiteSpace: 'nowrap' }}>
                      {faixaTexto(l.faixas[c.medida])}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="xs" c="dimmed">
          *Busto sobre os seios
        </Text>
        <Text size="xs" c="dimmed">
          Todas as medidas em cm (centímetros).
        </Text>
      </Stack>
    </Modal>
  );
}
