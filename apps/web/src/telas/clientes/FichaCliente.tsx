import { useState } from 'react';
import { Badge, Button, Stack, Text } from '@mantine/core';
import { Modal } from '../../componentes/navegacao';
import { IconBrandWhatsapp, IconPencil } from '@tabler/icons-react';
import { formatarData, hojeEmSaoPaulo } from '../../lib/datas';
import type { ClienteFicha as Cliente } from '@ailow/shared';
import { linkWhatsApp, mascararCelular } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { fecharModal, useAcao } from '../config/comum';
import { Carregando, ErroCarregar, useCarregar } from '../estados';
import { ComprasDoCliente } from './ComprasDoCliente';
import { enderecoEmLinhas, extrasDaFicha, extrasParaApi, formatarCpf } from './cliente-extras';
import { FormCliente } from './FormCliente';
import { linhaDoAviso, mensagemClientes } from './rotulos';

/**
 * Ficha do cliente (RF-CLI-02…05), em tela cheia no celular: contato com o botão do WhatsApp, correção de nome e
 * celular, o aviso de finalidade, o histórico de compras e, só para o Dono, inativar/reativar e excluir.
 */
export function FichaCliente(props: {
  api: Api;
  dono: boolean;
  id: string;
  aoFechar: () => void;
  // Avisa a lista que algo mudou (ela busca de novo ao fechar a ficha).
  aoMudar: () => void;
}) {
  const { carga, recarregar, tentarDeNovo } = useCarregar(() => props.api.cliente(props.id));
  const [mudou, setMudou] = useState(false);

  function fechar() {
    if (mudou) props.aoMudar();
    props.aoFechar();
  }
  // Algo mudou nesta ficha: ela se recarrega e a lista, ao fechar, também.
  function aoMudarAqui() {
    setMudou(true);
    void recarregar();
  }

  return (
    <Modal opened onClose={fechar} title="Cliente" fullScreen closeButtonProps={fecharModal}>
      <Stack gap="lg">
        {carga.fase === 'carregando' && <Carregando linhas={3} />}
        {carga.fase === 'erro' && <ErroCarregar mensagem={carga.mensagem} aoTentar={tentarDeNovo} />}
        {carga.fase === 'pronto' && (
          <Conteudo
            api={props.api}
            dono={props.dono}
            cliente={carga.dados}
            aoMudar={aoMudarAqui}
            aoExcluir={() => {
              props.aoMudar();
              props.aoFechar();
            }}
          />
        )}
        <Button h={48} variant="default" onClick={fechar}>
          Fechar
        </Button>
      </Stack>
    </Modal>
  );
}

function Conteudo(props: { api: Api; dono: boolean; cliente: Cliente; aoMudar: () => void; aoExcluir: () => void }) {
  const { cliente: c } = props;
  const [editando, setEditando] = useState(false);

  if (editando) {
    return (
      <Stack gap="md">
        <Text fw={700} fz="xl">
          Corrigir dados
        </Text>
        <FormCliente
          api={props.api}
          inicial={{ nome: c.nome, celular: c.celular, ...extrasDaFicha(c) }}
          rotuloSalvar="Salvar correção"
          sucesso="Dados corrigidos"
          salvar={(d) => props.api.editarCliente(c.id, { nome: d.nome, celular: d.celular, ...extrasParaApi(d, 'editar') })}
          aoSalvo={() => {
            setEditando(false);
            props.aoMudar();
          }}
          aoCancelar={() => setEditando(false)}
        />
      </Stack>
    );
  }

  return (
    <>
      <Stack gap={2}>
        {!c.ativo && (
          <Badge color="gray" size="lg" w="fit-content">
            Inativo
          </Badge>
        )}
        <Text fw={700} fz="xl" style={{ overflowWrap: 'anywhere' }}>
          {c.nome}
        </Text>
        <Text c="dimmed" fz="lg" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {mascararCelular(c.celular)}
        </Text>
        <Text c="dimmed" size="sm">
          Cliente desde {formatarData(hojeEmSaoPaulo(new Date(c.criado_em)))}
        </Text>
      </Stack>

      <DadosExtras cliente={c} />

      <Stack gap="xs">
        <Button
          component="a"
          href={linkWhatsApp(c.celular)}
          target="_blank"
          rel="noopener noreferrer"
          h={48}
          leftSection={<IconBrandWhatsapp aria-hidden />}
        >
          Chamar no WhatsApp
        </Button>
        <Button h={48} variant="default" leftSection={<IconPencil aria-hidden />} onClick={() => setEditando(true)}>
          Editar
        </Button>
      </Stack>

      <Aviso api={props.api} cliente={c} aoAvisar={props.aoMudar} />

      <ComprasDoCliente api={props.api} clienteId={c.id} />

      {props.dono && <AcoesDoDono api={props.api} cliente={c} aoMudar={props.aoMudar} aoExcluir={props.aoExcluir} />}
    </>
  );
}

/** CPF, aniversário e endereço (S09): só aparece o que foi informado; sem nenhum, a seção some. */
function DadosExtras({ cliente: c }: { cliente: Cliente }) {
  const endereco = enderecoEmLinhas(c);
  if (c.cpf === null && c.nascimento === null && endereco.length === 0) return null;
  return (
    <Stack gap={4} className="ailow-cartao" p="md">
      {c.cpf !== null && (
        <Text style={{ fontVariantNumeric: 'tabular-nums' }}>CPF {formatarCpf(c.cpf)}</Text>
      )}
      {c.nascimento !== null && <Text>Aniversário {formatarData(c.nascimento)}</Text>}
      {endereco.map((linha) => (
        <Text key={linha} style={{ overflowWrap: 'anywhere' }}>
          {linha}
        </Text>
      ))}
    </Stack>
  );
}

function Aviso(props: { api: Api; cliente: Cliente; aoAvisar: () => void }) {
  const { pendente, rodar } = useAcao(mensagemClientes);
  const avisado = props.cliente.aviso_lgpd_em !== null;

  async function registrar() {
    if (await rodar(() => props.api.avisarCliente(props.cliente.id), 'Aviso registrado')) props.aoAvisar();
  }

  return (
    <Stack gap="xs" className="ailow-cartao" p="md">
      <Text fw={650} fz="lg">
        Aviso sobre o celular
      </Text>
      <Text style={{ overflowWrap: 'anywhere' }}>{linhaDoAviso(props.cliente.aviso_lgpd_em)}</Text>
      {!avisado && (
        <Text c="dimmed" size="sm">
          Avise o cliente que o número serve para falar da compra e das novidades da loja. Se guardar CPF, aniversário ou
          endereço, avise também: o CPF é para a nota fiscal e o aniversário e o endereço, para campanhas e ofertas. Depois
          toque no botão abaixo.
        </Text>
      )}
      {!avisado && (
        <Button h={48} variant="default" onClick={() => void registrar()} loading={pendente}>
          Registrar que avisei
        </Button>
      )}
    </Stack>
  );
}

/**
 * RF-CLI-04, só o Dono. Inativar é leve e reversível (some da lista, o número continua reservado). Excluir apaga
 * a linha do banco, não dá para desfazer e por isso pede confirmação.
 */
function AcoesDoDono(props: { api: Api; cliente: Cliente; aoMudar: () => void; aoExcluir: () => void }) {
  const { cliente: c } = props;
  const [confirmando, setConfirmando] = useState(false);
  const situacao = useAcao(mensagemClientes);
  const exclusao = useAcao(mensagemClientes);

  async function mudarSituacao() {
    const ok = await situacao.rodar(
      () => (c.ativo ? props.api.inativarCliente(c.id) : props.api.reativarCliente(c.id)),
      c.ativo ? 'Cliente inativado' : 'Cliente reativado',
    );
    if (ok) props.aoMudar();
  }

  async function excluir() {
    if (await exclusao.rodar(() => props.api.excluirCliente(c.id), 'Cliente excluído')) props.aoExcluir();
  }

  return (
    <Stack gap="sm">
      <Stack gap="xs">
        <Button h={48} variant={c.ativo ? 'default' : 'filled'} onClick={() => void mudarSituacao()} loading={situacao.pendente}>
          {c.ativo ? 'Inativar cliente' : 'Reativar cliente'}
        </Button>
        <Text c="dimmed" size="sm">
          {c.ativo
            ? 'Some da lista, mas o número continua reservado. Dá para reativar depois.'
            : 'Este cliente não aparece na lista de ativos. Reative para voltar a usá-lo.'}
        </Text>
      </Stack>

      {!confirmando ? (
        <Button h={48} variant="outline" color="red" onClick={() => setConfirmando(true)}>
          Excluir cliente
        </Button>
      ) : (
        <Stack gap="sm" className="ailow-cartao" p="md" role="group" aria-label="Confirmar a exclusão do cliente">
          <Text fw={650}>Excluir este cliente de vez?</Text>
          <Text size="sm">
            O nome e o celular são apagados do sistema e não dá para desfazer. Se é só para tirar da lista, use “Inativar”.
          </Text>
          <Button h={48} color="red" onClick={() => void excluir()} loading={exclusao.pendente}>
            Sim, excluir de vez
          </Button>
          <Button h={48} variant="default" onClick={() => setConfirmando(false)} disabled={exclusao.pendente}>
            Não, manter
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
