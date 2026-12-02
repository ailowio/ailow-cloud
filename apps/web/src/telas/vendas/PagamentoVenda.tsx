import { ActionIcon, Box, Button, Group, NativeSelect, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { IconCash, IconCards, IconCreditCard, IconPlus, IconQrcode, IconTrash } from '@tabler/icons-react';
import type { FormaPagamento } from '@ailow/shared';
import { Valor } from '../../componentes';
import { centavosParaTexto } from '../../lib/dinheiro';
import {
  adicionarLinha,
  iniciarDivisao,
  mensagemDivisao,
  removerLinha,
  resumoDivisao,
  type LinhaDivisao,
} from './pagamento-divisao';
import { FORMAS, ROTULOS_FORMA } from './rotulos';

const ICONES = { dinheiro: IconCash, pix: IconQrcode, debito: IconCreditCard, credito: IconCards } as const;
const novoId = () => crypto.randomUUID();
const MAX_LINHAS = FORMAS.length;

/** D-V8: 1 forma leva o total (padrão); "Adicionar outra forma" abre linhas forma + valor que têm de somar o total. */
export function PagamentoVenda(props: {
  total: number | null;
  forma: FormaPagamento | null;
  linhas: LinhaDivisao[] | null;
  aoMudarForma: (f: FormaPagamento | null) => void;
  aoMudarLinhas: (l: LinhaDivisao[] | null) => void;
}) {
  const { total, forma, linhas } = props;
  if (total === null) return <Text c="dimmed">Corrija o desconto para ver o total a pagar.</Text>;
  if (total === 0) return <Text>Total a pagar <Valor centavos={0} destaque />. Nada a receber: pode finalizar.</Text>;

  if (!linhas) {
    return (
      <Stack gap="sm">
        <Text fz="xl" fw={700}>
          Total a pagar <Valor centavos={total} destaque />
        </Text>
        <SimpleGrid cols={2} spacing="xs" data-formas>
          {FORMAS.map((f) => {
            const Icone = ICONES[f];
            return (
              <Button
                key={f}
                h={48}
                px={4}
                variant={forma === f ? 'filled' : 'default'}
                aria-pressed={forma === f}
                onClick={() => props.aoMudarForma(f)}
                leftSection={<Icone size={20} stroke={1.75} aria-hidden />}
              >
                {ROTULOS_FORMA[f]}
              </Button>
            );
          })}
        </SimpleGrid>
        <Button h={48} variant="default" leftSection={<IconPlus size={18} stroke={1.75} aria-hidden />} onClick={() => props.aoMudarLinhas(iniciarDivisao(forma, novoId, total))}>
          Adicionar outra forma
        </Button>
      </Stack>
    );
  }

  const r = resumoDivisao(total, linhas);
  const mensagem = mensagemDivisao(r);
  const mudar = (id: string, parte: Partial<LinhaDivisao>) =>
    props.aoMudarLinhas(linhas.map((l) => (l.id === id ? { ...l, ...parte } : l)));
  const tirar = (id: string) => {
    const x = removerLinha(linhas, id, total);
    props.aoMudarLinhas(x.linhas);
    if (!x.linhas) props.aoMudarForma(x.forma);
  };

  return (
    <Stack gap="sm">
      <Text fz="xl" fw={700}>
        Total a pagar <Valor centavos={total} destaque />
      </Text>
      {linhas.map((l, i) => {
        const ultima = i === linhas.length - 1;
        const sugerido = r.valores[i];
        return (
          <Group key={l.id} gap="xs" wrap="nowrap" align="flex-end" data-linha-pagamento>
            <NativeSelect
              size="md"
              style={{ flex: 1, minWidth: 0 }}
              aria-label={`Forma ${i + 1}`}
              autoComplete="off"
              data={FORMAS.map((f) => ({ value: f, label: ROTULOS_FORMA[f] }))}
              value={l.forma}
              onChange={(e) => mudar(l.id, { forma: e.currentTarget.value as FormaPagamento })}
            />
            <TextInput
              size="md"
              w={112}
              aria-label={`Valor da forma ${i + 1}`}
              placeholder={ultima && sugerido !== null ? centavosParaTexto(sugerido) : '0,00'}
              inputMode="decimal"
              autoComplete="off"
              value={l.texto}
              onChange={(e) => mudar(l.id, { texto: e.currentTarget.value })}
            />
            <ActionIcon size={42} variant="default" aria-label={`Remover forma ${i + 1}`} onClick={() => tirar(l.id)}>
              <IconTrash size={18} stroke={1.75} aria-hidden />
            </ActionIcon>
          </Group>
        );
      })}
      <Box data-situacao-pagamento>
        {mensagem ? (
          <Text c="red" fw={600} style={{ overflowWrap: 'anywhere' }}>
            {mensagem}
          </Text>
        ) : (
          <Text fw={600}>A soma fecha o total.</Text>
        )}
      </Box>
      {linhas.length < MAX_LINHAS && (
        <Button h={48} variant="default" leftSection={<IconPlus size={18} stroke={1.75} aria-hidden />} onClick={() => props.aoMudarLinhas(adicionarLinha(total, linhas, novoId))}>
          Adicionar outra forma
        </Button>
      )}
      <Button
        h={48}
        variant="subtle"
        onClick={() => {
          props.aoMudarForma(linhas[0]!.forma);
          props.aoMudarLinhas(null);
        }}
      >
        Voltar a uma forma só
      </Button>
    </Stack>
  );
}
