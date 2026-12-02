import { useState } from 'react';
import { Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { MENSAGEM_CEP_INDISPONIVEL, MENSAGEM_CEP_NAO_ENCONTRADO } from '@ailow/shared';
import { normalizarCep, NASCIMENTO_MINIMO } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { ErroApi } from '../../api/cliente';
import { CampoData } from '../../componentes/CampoData';
import { hojeEmSaoPaulo } from '../../lib/datas';
import {
  type ErrosExtras,
  type ExtrasCliente,
  mascararCepDigitando,
  mascararCpfDigitando,
} from './cliente-extras';

/**
 * Os "Mais dados" do cliente (S09, G2, G3, ADR 021), todos opcionais, na ordem pedida: CPF, aniversário e o endereço,
 * que começa pelo CEP. "Buscar" traz logradouro, bairro, cidade e UF; número e complemento são digitados, e tudo
 * continua editável depois da busca. Se o CEP não existe ou o serviço está fora, a mensagem aparece e o endereço
 * se preenche à mão. Controlado: quem usa guarda os valores (`valor`) e recebe as mudanças (`aoMudar`).
 */
export function CamposExtras(props: {
  api: Api;
  valor: ExtrasCliente;
  aoMudar: (parcial: Partial<ExtrasCliente>) => void;
  /** Erros por campo (vindos de `errosDosExtras`); só aparecem para o CPF depois de sair do campo, ou todos se `mostrarErros`. */
  erros: ErrosExtras;
  mostrarErros: boolean;
}) {
  const { valor: v, erros } = props;
  const [cpfVisitado, setCpfVisitado] = useState(false);
  const [buscando, setBuscando] = useState(false);
  // Mensagem da busca do CEP (não existe / serviço fora / CEP incompleto); some ao mexer no CEP.
  const [avisoCep, setAvisoCep] = useState<string | null>(null);

  async function buscar() {
    const cep = normalizarCep(v.cep);
    if (cep === null) {
      setAvisoCep('CEP com 8 dígitos, por exemplo 01310-100.');
      return;
    }
    setAvisoCep(null);
    setBuscando(true);
    try {
      const e = await props.api.buscarCep(cep);
      props.aoMudar({
        cep: mascararCepDigitando(e.cep),
        logradouro: e.logradouro ?? '',
        bairro: e.bairro ?? '',
        cidade: e.cidade ?? '',
        uf: e.uf ?? '',
      });
    } catch (erro) {
      setAvisoCep(erro instanceof ErroApi && erro.status === 404 ? MENSAGEM_CEP_NAO_ENCONTRADO : MENSAGEM_CEP_INDISPONIVEL);
    } finally {
      setBuscando(false);
    }
  }

  const erroCep = props.mostrarErros ? erros.cep : undefined;
  const mensagemCep = avisoCep ?? erroCep ?? null;

  return (
    <Stack gap="md">
      <TextInput
        label="CPF"
        size="lg"
        inputMode="numeric"
        autoComplete="off"
        maxLength={14}
        placeholder="000.000.000-00"
        value={v.cpf}
        onChange={(e) => props.aoMudar({ cpf: mascararCpfDigitando(e.currentTarget.value) })}
        onBlur={() => setCpfVisitado(true)}
        error={cpfVisitado || props.mostrarErros ? erros.cpf : undefined}
      />
      <CampoData
        label="Aniversário"
        value={v.nascimento}
        onChange={(d) => props.aoMudar({ nascimento: d })}
        min={NASCIMENTO_MINIMO}
        max={hojeEmSaoPaulo()}
        {...(props.mostrarErros && erros.nascimento ? { error: erros.nascimento } : {})}
      />

      <Stack gap={6}>
        <Group wrap="nowrap" gap="sm" align="flex-end">
          <TextInput
            label="CEP"
            size="lg"
            style={{ flex: 1, minWidth: 0 }}
            inputMode="numeric"
            autoComplete="off"
            maxLength={9}
            placeholder="00000-000"
            value={v.cep}
            onChange={(e) => {
              setAvisoCep(null);
              props.aoMudar({ cep: mascararCepDigitando(e.currentTarget.value) });
            }}
          />
          <Button h={50} variant="default" onClick={() => void buscar()} loading={buscando}>
            Buscar
          </Button>
        </Group>
        {mensagemCep && (
          <Text c="red" size="sm" role="alert" style={{ overflowWrap: 'anywhere' }}>
            {mensagemCep}
          </Text>
        )}
      </Stack>

      <TextInput
        label="Logradouro"
        size="lg"
        maxLength={100}
        autoComplete="off"
        placeholder="Rua, avenida…"
        value={v.logradouro}
        onChange={(e) => props.aoMudar({ logradouro: e.currentTarget.value })}
      />
      <Group wrap="nowrap" gap="sm" align="flex-start">
        <TextInput
          label="Número"
          size="lg"
          style={{ flex: 1, minWidth: 0 }}
          maxLength={20}
          autoComplete="off"
          value={v.numero}
          onChange={(e) => props.aoMudar({ numero: e.currentTarget.value })}
        />
        <TextInput
          label="Complemento"
          size="lg"
          style={{ flex: 2, minWidth: 0 }}
          maxLength={60}
          autoComplete="off"
          placeholder="Apto, sala…"
          value={v.complemento}
          onChange={(e) => props.aoMudar({ complemento: e.currentTarget.value })}
        />
      </Group>
      <TextInput
        label="Bairro"
        size="lg"
        maxLength={60}
        autoComplete="off"
        value={v.bairro}
        onChange={(e) => props.aoMudar({ bairro: e.currentTarget.value })}
      />
      <Group wrap="nowrap" gap="sm" align="flex-start">
        <TextInput
          label="Cidade"
          size="lg"
          style={{ flex: 1, minWidth: 0 }}
          maxLength={60}
          autoComplete="off"
          value={v.cidade}
          onChange={(e) => props.aoMudar({ cidade: e.currentTarget.value })}
        />
        <TextInput
          label="UF"
          size="lg"
          style={{ width: 84, flex: '0 0 84px' }}
          maxLength={2}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="SP"
          value={v.uf}
          onChange={(e) => props.aoMudar({ uf: e.currentTarget.value.toUpperCase() })}
          error={props.mostrarErros ? erros.uf : undefined}
        />
      </Group>
    </Stack>
  );
}
