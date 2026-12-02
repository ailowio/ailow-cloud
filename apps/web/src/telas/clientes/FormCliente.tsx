import { useState } from 'react';
import { Button, Stack, TextInput } from '@mantine/core';
import { mascararCelular, normalizarCelular } from '@ailow/shared/puro';
import type { Api } from '../../api/endpoints';
import { hojeEmSaoPaulo } from '../../lib/datas';
import { avisoDoPasso } from '../../componentes/Assistente';
import { useAcao } from '../config/comum';
import { CamposExtras } from './CamposExtras';
import { CAMPOS_EXTRAS, type ExtrasCliente, errosDosExtras, primeiroErro } from './cliente-extras';
import { mensagemClientes } from './rotulos';

export interface DadosCliente extends ExtrasCliente {
  nome: string;
  celular: string;
}

export interface InicialCliente extends ExtrasCliente {
  nome: string;
  celular: string;
}

/**
 * Edição do cliente (RF-CLI-05, D8; S09): nome, celular e, na ordem pedida, CPF, aniversário e endereço (CEP com
 * "Buscar"), todos visíveis. O cadastro novo é o assistente em passos (NovoCliente, com "Mais dados" recolhido) e o
 * aviso de finalidade (LGPD) tem botão próprio na ficha. `salvar` chama a API; campo extra vazio apaga o dado.
 */
export function FormCliente<T = void>(props: {
  api: Api;
  // Os campos já vêm preenchidos e "Salvar" só liga quando algo mudou.
  inicial: InicialCliente;
  rotuloSalvar: string;
  sucesso: string;
  salvar: (d: DadosCliente) => Promise<T>;
  // Recebe o que `salvar` devolveu.
  aoSalvo: (resultado: T) => void;
  aoCancelar?: () => void;
}) {
  const [nome, setNome] = useState(props.inicial.nome);
  const [celular, setCelular] = useState(mascararCelular(props.inicial.celular));
  const [extras, setExtras] = useState<ExtrasCliente>(() => {
    const e = {} as ExtrasCliente;
    for (const c of CAMPOS_EXTRAS) e[c] = props.inicial[c];
    return e;
  });
  // O erro do celular só aparece depois que a pessoa sai do campo: não reclamar no meio da digitação.
  const [celularVisitado, setCelularVisitado] = useState(false);
  const [tentou, setTentou] = useState(false);
  const { pendente, rodar } = useAcao(mensagemClientes);

  const numero = normalizarCelular(celular);
  const celularComErro = celularVisitado && celular.trim() !== '' && numero === null;
  const erros = errosDosExtras(extras, hojeEmSaoPaulo());
  const mudou =
    nome.trim() !== props.inicial.nome ||
    numero !== props.inicial.celular ||
    CAMPOS_EXTRAS.some((c) => extras[c].trim() !== props.inicial[c].trim());
  const pronto = nome.trim() !== '' && numero !== null && mudou;

  async function salvar() {
    if (!pronto) return;
    const problema = primeiroErro(erros);
    if (problema) {
      setTentou(true);
      avisoDoPasso(problema);
      return;
    }
    let resultado: T | undefined;
    const ok = await rodar(async () => {
      resultado = await props.salvar({ ...extras, nome: nome.trim(), celular });
    }, props.sucesso);
    if (ok) props.aoSalvo(resultado as T);
  }

  return (
    <Stack gap="md">
      <TextInput
        label="Nome"
        required
        size="lg"
        maxLength={80}
        autoComplete="off"
        placeholder="Ex.: Ana Souza"
        value={nome}
        onChange={(e) => setNome(e.currentTarget.value)}
      />
      <TextInput
        label="Celular com DDD"
        required
        size="lg"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        maxLength={40}
        placeholder="(21) 98888-0001"
        value={celular}
        onChange={(e) => setCelular(e.currentTarget.value)}
        onBlur={() => setCelularVisitado(true)}
        error={celularComErro ? 'Escreva o celular com DDD e 9 dígitos, por exemplo (21) 98888-0001.' : undefined}
        description={numero !== null ? `Fica ${mascararCelular(numero)}` : undefined}
      />
      <CamposExtras
        api={props.api}
        valor={extras}
        aoMudar={(p) => setExtras((x) => ({ ...x, ...p }))}
        erros={erros}
        mostrarErros={tentou}
      />
      <Button h={48} onClick={() => void salvar()} loading={pendente} disabled={!pronto}>
        {props.rotuloSalvar}
      </Button>
      {props.aoCancelar && (
        <Button h={48} variant="default" onClick={props.aoCancelar} disabled={pendente}>
          Cancelar
        </Button>
      )}
    </Stack>
  );
}
