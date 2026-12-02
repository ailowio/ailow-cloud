import type { CepEndereco } from '@ailow/shared';

// Cliente do ViaCEP (S08, G3, D-G13). Documentação oficial (https://viacep.com.br): GET {base}/{cep}/json/ com 8
// dígitos; CEP bem formado e inexistente devolve um objeto com `erro` igual a true; CEP malformado devolve 400 (aqui
// já validado antes). Só o CEP sai do sistema: nenhum cabeçalho de sessão, nenhum corpo.
export type ResultadoCep =
  | { tipo: 'ok'; endereco: CepEndereco }
  | { tipo: 'nao_encontrado' }
  | { tipo: 'indisponivel'; motivo: string };

export interface OpcoesViaCep {
  baseUrl: string;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}

const texto = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t === '' ? null : t;
};

// `cep` já normalizado (8 dígitos). `motivo` é só para log (nunca vai ao cliente nem leva o CEP).
export async function consultarViaCep(cep: string, { baseUrl, fetchImpl, timeoutMs }: OpcoesViaCep): Promise<ResultadoCep> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(new Error('timeout')), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl}/${cep}/json/`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controle.signal,
    });
    if (res.status !== 200) return { tipo: 'indisponivel', motivo: `status_${res.status}` };
    let corpo: unknown;
    try {
      corpo = await res.json();
    } catch {
      return { tipo: 'indisponivel', motivo: 'resposta_invalida' };
    }
    if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) {
      return { tipo: 'indisponivel', motivo: 'resposta_invalida' };
    }
    const o = corpo as Record<string, unknown>;
    if (o.erro === true || o.erro === 'true') return { tipo: 'nao_encontrado' };
    return {
      tipo: 'ok',
      endereco: {
        cep,
        logradouro: texto(o.logradouro),
        bairro: texto(o.bairro),
        cidade: texto(o.localidade),
        uf: texto(o.uf),
      },
    };
  } catch (err) {
    return { tipo: 'indisponivel', motivo: controle.signal.aborted ? 'timeout' : err instanceof Error ? err.name : 'erro' };
  } finally {
    clearTimeout(timer);
  }
}
