import { type ReactNode, useState } from 'react';
import { Button, Group, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { Modal } from '../../componentes/navegacao';
import { IconMinus, IconPlus, IconTruckDelivery } from '@tabler/icons-react';
import type { AjusteEstoque } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { SeloEstoque } from '../../componentes';
import { fecharModal, useAcao } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { formatarReais } from '../../lib/dinheiro';
import { CampoDinheiro } from './CampoDinheiro';
import { inteiroOuNulo } from './grade';
import { mascaraCentavos } from './valores-produto';
import { QrSku } from './QrSku';
import { dataHoraCurta, mensagemProdutos, rotuloMovimento, sinalDaQuantidade } from './rotulos';

/** O SKU aberto na folha. O mínimo só existe para o Dono (RF-PRO-07 pede ao Vendedor só produto, preço e estoque). */
export interface SkuAberto {
  id: string;
  codigo: string;
  produto: string;
  tamanho: string;
  cor: string;
  estoque: number;
  estoque_minimo?: number;
  /** PR15, só Dono: custo geral do produto e custo próprio desta variação (null = herda). */
  custo_geral_centavos?: number;
  custo_centavos?: number | null;
}

export type Acao = 'chegou' | 'mais' | 'tirar';

// `rotulo` é o nome completo (aria-label); `curto` é o que aparece no botão (3 numa linha a 360 px, PR02).
const ACOES: { id: Acao; rotulo: string; curto: string; icone: ReactNode; sugestoes: string[] }[] = [
  { id: 'chegou', rotulo: 'Chegou mercadoria (+)', curto: 'Chegou', icone: <IconTruckDelivery size={24} aria-hidden />, sugestoes: ['Chegou pedido', 'Reposição'] },
  { id: 'mais', rotulo: 'Ajustar para mais (+)', curto: 'Ajustar +', icone: <IconPlus size={24} aria-hidden />, sugestoes: ['Contagem', 'Devolução'] },
  { id: 'tirar', rotulo: 'Tirar do estoque (−)', curto: 'Tirar −', icone: <IconMinus size={24} aria-hidden />, sugestoes: ['Peça com defeito', 'Perda', 'Contagem'] },
];

/** Corpo do contrato (RF-PRO-04): entrada é sempre positiva; ajuste leva o sinal. */
function ajusteDe(acao: Acao, quantidade: number, motivo: string): AjusteEstoque {
  if (acao === 'chegou') return { tipo: 'entrada', quantidade, motivo: motivo.trim() };
  return { tipo: 'ajuste', quantidade: acao === 'tirar' ? -quantidade : quantidade, motivo: motivo.trim() };
}

/**
 * Folha do SKU: código e QR (RF-PRO-02) para todos; o Dono também lança entrada/ajuste com motivo (RF-PRO-04)
 * e vê o histórico com o autor. Tela cheia no celular.
 */
export function SkuFolha(props: {
  api: Api;
  dono: boolean;
  sku: SkuAberto;
  /** Qual ação já vem marcada (o pop-up do produto abre direto em "Chegou mercadoria" ou "Ajustar"). */
  acaoInicial?: Acao;
  aoFechar: () => void;
  // Avisa a lista que o saldo mudou (ela recarrega ao fechar a folha).
  aoMudar: () => void;
}) {
  const [estoque, setEstoque] = useState(props.sku.estoque);
  const [mudou, setMudou] = useState(false);
  const { sku } = props;

  function fechar() {
    if (mudou) props.aoMudar();
    props.aoFechar();
  }

  return (
    <Modal opened onClose={fechar} title="Peça" fullScreen closeButtonProps={fecharModal}>
      <Stack gap="lg">
        <Stack gap={2}>
          <Text fw={700} fz="xl" style={{ overflowWrap: 'anywhere' }}>
            {sku.produto}
          </Text>
          <Text c="dimmed">
            Tamanho {sku.tamanho} · {sku.cor}
          </Text>
        </Stack>

        <Group justify="space-between" wrap="wrap">
          <Text fw={600}>No estoque agora</Text>
          <Group gap="xs">
            <Text fw={700} fz="xl" aria-live="polite">
              {estoque}
            </Text>
            {props.dono && sku.estoque_minimo !== undefined && <SeloEstoque atual={estoque} minimo={sku.estoque_minimo} />}
            {!props.dono && estoque <= 0 && <SeloEstoque atual={estoque} minimo={0} />}
          </Group>
        </Group>
        {props.dono && sku.estoque_minimo !== undefined && <Text size="sm" c="dimmed">Mínimo definido: {sku.estoque_minimo}</Text>}

        {/* D-G4: Ajuste de estoque › variação (custo) › QR code › Histórico (último). */}
        {props.dono && (
          <AjusteForm
            key={estoque}
            api={props.api}
            skuId={sku.id}
            estoque={estoque}
            acaoInicial={props.acaoInicial}
            aoAjustar={(novo) => {
              setEstoque(novo);
              setMudou(true);
            }}
          />
        )}

        {props.dono && sku.custo_geral_centavos !== undefined && (
          <CustoDaVariacao api={props.api} skuId={sku.id} geral={sku.custo_geral_centavos} proprio={sku.custo_centavos ?? null} aoMudar={props.aoMudar} />
        )}

        <Stack align="center" gap="xs" className="ailow-cartao" p="md">
          <QrSku codigo={sku.codigo} />
          <Text ff="monospace" fw={700} fz={22} aria-label={`Código ${sku.codigo}`}>
            {sku.codigo}
          </Text>
          <Text size="sm" c="dimmed" ta="center">
            Este é o código da peça. A etiqueta com QR sai na próxima versão.
          </Text>
        </Stack>

        {props.dono && <Historico key={`h-${estoque}`} api={props.api} skuId={sku.id} />}

        <Button h={48} variant="default" onClick={fechar}>
          Fechar
        </Button>
      </Stack>
    </Modal>
  );
}

/** PR15 / D-P2: custo próprio de UMA variação (RN-01: centavos). "Voltar ao custo geral" manda null. Só o Dono vê. */
function CustoDaVariacao(props: { api: Api; skuId: string; geral: number; proprio: number | null; aoMudar: () => void }) {
  const [salvo, setSalvo] = useState<number | null>(props.proprio);
  const [valor, setValor] = useState<number | null>(props.proprio);
  const { pendente, rodar } = useAcao(mensagemProdutos);
  const mudou = valor !== salvo;

  async function gravar(novo: number | null) {
    const ok = await rodar(() => props.api.editarCustoDoSku(props.skuId, novo), novo === null ? 'Voltou ao custo geral' : 'Custo da variação salvo');
    if (!ok) return;
    setSalvo(novo);
    setValor(novo);
    props.aoMudar();
  }

  return (
    <Stack gap="sm" className="ailow-cartao" p="md" data-custo-variacao>
      <Text fw={650} fz="lg">
        Custo desta variação
      </Text>
      <Text size="sm" c="dimmed">
        {salvo === null ? `Usa o custo geral: ${formatarReais(props.geral)}.` : `Custo próprio: ${formatarReais(salvo)} (o geral é ${formatarReais(props.geral)}).`}
      </Text>
      <CampoDinheiro label="Custo desta variação" opcional placeholder={mascaraCentavos(props.geral)} valor={valor} aoMudar={setValor} />
      {/* L-0015: a 360 px os 2 rótulos não cabem lado a lado; empilhados, cada um ocupa a largura toda do card. */}
      <Stack gap="xs">
        <Button h={48} variant="default" disabled={salvo === null || pendente} onClick={() => void gravar(null)}>
          Voltar ao custo geral
        </Button>
        <Button h={48} loading={pendente} disabled={!mudou || valor === null} onClick={() => void gravar(valor)}>
          Salvar custo
        </Button>
      </Stack>
    </Stack>
  );
}

function AjusteForm(props: { api: Api; skuId: string; estoque: number; acaoInicial?: Acao; aoAjustar: (novo: number) => void }) {
  const [acao, setAcao] = useState<Acao>(props.acaoInicial ?? 'chegou');
  const [quantidadeTexto, setQuantidadeTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const { pendente, rodar } = useAcao(mensagemProdutos);

  const quantidade = inteiroOuNulo(quantidadeTexto);
  const valida = quantidade !== null && quantidade > 0;
  const ficaria = valida ? props.estoque + (acao === 'tirar' ? -quantidade : quantidade) : null;
  const negativo = ficaria !== null && ficaria < 0;
  const pronto = valida && !negativo && motivo.trim().length >= 3;
  const sugestoes = ACOES.find((a) => a.id === acao)?.sugestoes ?? [];

  async function registrar() {
    if (!pronto || quantidade === null) return;
    const corpo = ajusteDe(acao, quantidade, motivo);
    let novo = props.estoque;
    const ok = await rodar(async () => {
      novo = (await props.api.ajustarEstoque(props.skuId, corpo)).estoque;
    }, 'Estoque atualizado');
    if (ok) props.aoAjustar(novo);
  }

  return (
    <Stack gap="md" className="ailow-cartao" p="md">
      <Text fw={650} fz="lg">
        Ajuste de estoque
      </Text>
      <SimpleGrid cols={3} spacing="xs" role="group" aria-label="O que aconteceu?">
        {ACOES.map((a) => {
          const marcada = acao === a.id;
          return (
            <Button
              key={a.id}
              h={72}
              px={4}
              py={8}
              variant={marcada ? 'filled' : 'default'}
              aria-pressed={marcada}
              aria-label={a.rotulo}
              styles={{ inner: { flexDirection: 'column', gap: 2 }, section: { margin: 0 } }}
              leftSection={a.icone}
              onClick={() => setAcao(a.id)}
            >
              {a.curto}
            </Button>
          );
        })}
      </SimpleGrid>
      <TextInput
        label="Quantas peças?"
        size="lg"
        inputMode="numeric"
        autoComplete="off"
        placeholder="Ex.: 5"
        value={quantidadeTexto}
        onChange={(e) => setQuantidadeTexto(e.currentTarget.value)}
        error={
          quantidadeTexto.trim() !== '' && !valida
            ? 'Escreva só números inteiros, de 1 a 100.000.'
            : negativo
              ? `Só há ${props.estoque} no estoque: não dá para tirar ${quantidade}.`
              : undefined
        }
        description={ficaria !== null && !negativo ? `Vai ficar com ${ficaria}` : undefined}
      />
      <TextInput
        label="Motivo"
        size="lg"
        maxLength={200}
        autoComplete="off"
        placeholder="Diga o que aconteceu"
        value={motivo}
        onChange={(e) => setMotivo(e.currentTarget.value)}
      />
      <Group gap="xs">
        {sugestoes.map((s) => (
          <Button key={s} h={48} variant="default" fz={15} onClick={() => setMotivo(s)}>
            {s}
          </Button>
        ))}
      </Group>
      <Button h={48} onClick={() => void registrar()} loading={pendente} disabled={!pronto}>
        Registrar
      </Button>
    </Stack>
  );
}

function Historico({ api, skuId }: { api: Api; skuId: string }) {
  const { carga, tentarDeNovo } = useCarregar(() => api.movimentos(skuId).then((r) => r.movimentos));
  return (
    <Stack gap="xs">
      <Text fw={650} fz="lg">
        Histórico
      </Text>
      {carga.fase === 'carregando' && <Carregando linhas={2} />}
      {carga.fase === 'erro' && <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />}
      {carga.fase === 'pronto' && carga.dados.length === 0 && <Text c="dimmed">Ainda não há movimentos.</Text>}
      {carga.fase === 'pronto' &&
        carga.dados.map((m) => (
          <Stack key={m.id} gap={2} pb="xs" style={{ borderBottom: '1px solid var(--ailow-borda)' }}>
            <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
              {sinalDaQuantidade(m.quantidade)} · {rotuloMovimento(m.tipo)}
            </Text>
            <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
              {m.motivo}
            </Text>
            <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
              Ficou com {m.saldo_apos} · {m.autor_nome} · {dataHoraCurta(m.criado_em)}
            </Text>
          </Stack>
        ))}
    </Stack>
  );
}
