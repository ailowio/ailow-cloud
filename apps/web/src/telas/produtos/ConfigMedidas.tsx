import { useEffect, useState } from 'react';
import { Box, Button, Group, NumberInput, Stack, Text, TextInput } from '@mantine/core';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import type { MedidaItem, MedidaTamanho } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { EstadoVazio } from '../../componentes';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { useAcao } from '../config/comum';
import { avisarErro } from '../../lib/avisos';
import { COLUNAS_MEDIDAS, linhasDaTabela, tamanhoValido } from './medidas-tamanho';

// PR16 / D-P3: o Dono vê e edita a tabela de medidas (cm). Cada célula é uma faixa mínimo–máximo; faixa em branco
// = sem medida. "Salvar" envia a tabela inteira (o PUT substitui tudo).

type Texto = number | string;
interface Celula {
  min: Texto;
  max: Texto;
}
interface LinhaEdicao {
  tamanho: string;
  celulas: Record<MedidaTamanho, Celula>;
}

const vazia = (): Record<MedidaTamanho, Celula> => ({
  embaixo_busto: { min: '', max: '' },
  busto: { min: '', max: '' },
  cintura: { min: '', max: '' },
  quadril: { min: '', max: '' },
});

const preenchido = (v: Texto) => v !== '' && v !== undefined;

export function ListaMedidas({ api }: { api: Api }) {
  const { carga, tentarDeNovo } = useCarregar(() => api.medidasTamanho());
  const [linhas, setLinhas] = useState<LinhaEdicao[]>([]);
  const [novo, setNovo] = useState('');
  const { pendente, rodar } = useAcao();

  useEffect(() => {
    if (carga.fase !== 'pronto') return;
    setLinhas(
      linhasDaTabela(carga.dados.itens).map((l) => {
        const celulas = vazia();
        for (const c of COLUNAS_MEDIDAS) {
          const f = l.faixas[c.medida];
          if (f) celulas[c.medida] = { min: f.min, max: f.max };
        }
        return { tamanho: l.tamanho, celulas };
      }),
    );
  }, [carga]);

  function adicionar() {
    const t = novo.trim().toUpperCase();
    if (!tamanhoValido(t)) {
      avisarErro('Tamanho com 1 a 3 letras ou números, ex.: PP, 38.');
      return;
    }
    if (linhas.some((l) => l.tamanho === t)) {
      avisarErro('Esse tamanho já está na tabela.');
      return;
    }
    setLinhas([...linhas, { tamanho: t, celulas: vazia() }]);
    setNovo('');
  }

  function mudar(tamanho: string, medida: MedidaTamanho, lado: 'min' | 'max', v: Texto) {
    setLinhas(linhas.map((l) => (l.tamanho === tamanho ? { ...l, celulas: { ...l.celulas, [medida]: { ...l.celulas[medida], [lado]: v } } } : l)));
  }

  async function salvar() {
    const itens: MedidaItem[] = [];
    for (const l of linhas) {
      for (const c of COLUNAS_MEDIDAS) {
        const { min, max } = l.celulas[c.medida];
        if (!preenchido(min) && !preenchido(max)) continue;
        if (!preenchido(min) || !preenchido(max)) {
          avisarErro(`${l.tamanho}, ${c.rotulo.replace('*', '')}: preencha o mínimo e o máximo.`);
          return;
        }
        itens.push({ tamanho: l.tamanho, medida: c.medida, min_cm: Number(min), max_cm: Number(max) });
      }
    }
    // A ordem segue a tabela da tela; o PUT substitui tudo.
    const ok = await rodar(() => api.salvarMedidasTamanho({ itens }), 'Medidas salvas');
    if (ok) tentarDeNovo();
  }

  if (carga.fase === 'carregando') return <Carregando />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;

  return (
    <Stack gap="md">
      <Stack gap="xs">
        <TextInput
          label="Novo tamanho"
          autoComplete="off"
          placeholder="Ex.: PP ou 38"
          maxLength={3}
          value={novo}
          onChange={(e) => setNovo(e.currentTarget.value)}
        />
        <Button h={48} variant="light" leftSection={<IconPlus aria-hidden />} onClick={adicionar}>
          Adicionar tamanho
        </Button>
      </Stack>

      {linhas.length === 0 && <EstadoVazio titulo="Sem medidas" texto="Adicione os tamanhos e preencha as faixas em cm. Ficam à vista no detalhe de cada produto." />}

      {linhas.map((l) => (
        <Stack key={l.tamanho} gap="xs" p="sm" className="ailow-cartao" data-medida-tamanho={l.tamanho}>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={700} fz="lg">
              Tamanho {l.tamanho}
            </Text>
            <Button
              variant="subtle"
              color="red"
              h={48}
              aria-label={`Remover tamanho ${l.tamanho}`}
              onClick={() => setLinhas(linhas.filter((x) => x.tamanho !== l.tamanho))}
            >
              <IconTrash aria-hidden />
            </Button>
          </Group>
          {COLUNAS_MEDIDAS.map((c) => {
            const nome = c.rotulo.replace('*', '');
            return (
              <Box key={c.medida}>
                <Text size="sm" fw={600}>
                  {nome}
                </Text>
                <Group gap="xs" wrap="nowrap" align="center">
                  <NumberInput
                    aria-label={`${nome} mínimo (cm)`}
                    placeholder="mín."
                    inputMode="numeric"
                    autoComplete="off"
                    allowNegative={false}
                    allowDecimal={false}
                    min={0}
                    max={300}
                    hideControls
                    value={l.celulas[c.medida].min}
                    onChange={(v) => mudar(l.tamanho, c.medida, 'min', v)}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <Text size="sm" c="dimmed">
                    a
                  </Text>
                  <NumberInput
                    aria-label={`${nome} máximo (cm)`}
                    placeholder="máx."
                    inputMode="numeric"
                    autoComplete="off"
                    allowNegative={false}
                    allowDecimal={false}
                    min={0}
                    max={300}
                    hideControls
                    value={l.celulas[c.medida].max}
                    onChange={(v) => mudar(l.tamanho, c.medida, 'max', v)}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <Text size="sm" c="dimmed">
                    cm
                  </Text>
                </Group>
              </Box>
            );
          })}
        </Stack>
      ))}

      <Button h={48} loading={pendente} onClick={() => void salvar()}>
        Salvar medidas
      </Button>
    </Stack>
  );
}
