import { useState } from 'react';
import { Button, Group, Select, Stack, Switch, Text } from '@mantine/core';
import type { DiaDoHorario } from '@ailow/shared/puro';
import type { HorarioComercial as Horario } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { useAcao } from './comum';

// S26 / F1 / D-G7 (ADR 022): horário comercial por dia da semana. Índice 0 = domingo (igual ao contrato).
const NOMES_DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

// De 15 em 15 minutos (o contrato recusa outro passo): uma lista fechada garante isso sem digitação.
const HORAS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);

const PADRAO_ABERTO = { abre: '09:00', fecha: '17:00' };

/** Configurações › Horário comercial: um cartão por dia (Aberto/Fechado + abre/fecha) e um botão Salvar. */
export function HorarioComercial({ api }: { api: Api }) {
  const { carga, tentarDeNovo, recarregar } = useCarregar(() => api.horarioComercial());
  if (carga.fase === 'carregando') return <Carregando linhas={4} />;
  if (carga.fase === 'erro') return <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />;
  return <FormHorario atual={carga.dados} api={api} aoSalvar={recarregar} />;
}

function FormHorario(props: { atual: Horario; api: Api; aoSalvar: () => Promise<void> }) {
  const [dias, setDias] = useState<DiaDoHorario[]>(props.atual.dias);
  const { pendente, rodar } = useAcao();

  const trocar = (i: number, dia: DiaDoHorario) => setDias((d) => d.map((x, j) => (j === i ? dia : x)));

  async function salvar() {
    const ok = await rodar(() => props.api.salvarHorarioComercial({ dias }), 'Horário salvo');
    if (ok) await props.aoSalvar();
  }

  return (
    <Stack gap="md" data-horario-comercial>
      <Text size="sm" c="dimmed">
        Horário em que a loja funciona (fuso de São Paulo). Os avisos de ponto vão usar este horário.
      </Text>
      {dias.map((dia, i) => {
        const aberto = !('fechado' in dia);
        const nome = NOMES_DIAS[i] as string;
        return (
          <Stack key={nome} gap="xs" p="sm" className="ailow-cartao" data-dia={i}>
            <Group justify="space-between" wrap="nowrap" mih={44}>
              <Text fw={650} style={{ minWidth: 0 }}>
                {nome}
              </Text>
              <Switch
                size="lg"
                // Alvo de toque inteiro (trilho + rótulo) com ≥ 48 px de altura.
                style={{ minHeight: 48 }}
                styles={{ body: { alignItems: 'center', minHeight: 48 } }}
                label={aberto ? 'Aberto' : 'Fechado'}
                labelPosition="left"
                aria-label={`${nome}: aberto`}
                checked={aberto}
                onChange={(e) => trocar(i, e.currentTarget.checked ? PADRAO_ABERTO : { fechado: true })}
              />
            </Group>
            {!('fechado' in dia) && (
              <Group grow wrap="nowrap" gap="sm" align="flex-start">
                <Select
                  label="Abre"
                  aria-label={`${nome}: abre`}
                  size="lg"
                  allowDeselect={false}
                  autoComplete="off"
                  data={HORAS}
                  value={dia.abre}
                  onChange={(v) => v && trocar(i, { abre: v, fecha: dia.fecha })}
                  error={dia.abre >= dia.fecha ? 'Antes de fechar' : undefined}
                />
                <Select
                  label="Fecha"
                  aria-label={`${nome}: fecha`}
                  size="lg"
                  allowDeselect={false}
                  autoComplete="off"
                  data={HORAS}
                  value={dia.fecha}
                  onChange={(v) => v && trocar(i, { abre: dia.abre, fecha: v })}
                />
              </Group>
            )}
          </Stack>
        );
      })}
      <Button
        onClick={() => void salvar()}
        loading={pendente}
        h={52}
        disabled={dias.some((d) => !('fechado' in d) && d.abre >= d.fecha)}
      >
        Salvar horário
      </Button>
    </Stack>
  );
}
