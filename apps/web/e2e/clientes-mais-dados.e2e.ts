import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test';
import { hojeEmSaoPaulo } from '../src/lib/datas';
import { abrirInicio, entrarComoDono, sufixoUnico } from './apoio';

// S09 (G2, G3, D-G6): "Mais dados" do cliente (CPF, aniversário, endereço pelo CEP). Nenhuma rede real: GET /cep/*
// é interceptado pelo Playwright (page.route). Dados com nome único (L-0025), achados por nome (L-0054); a prova do
// que foi salvo vem da API (L-0017). 360×640 nos 2 temas, sem estouro (L-0015).
const TEMAS = ['dark', 'light'] as const;
type Tema = (typeof TEMAS)[number];
const PASTA_SHOTS = 'D:/apps/_scratch/aprimoramento-geral/shots/S09';

const CPF_VALIDO = '529.982.247-25';
const CPF_VALIDO_DIGITOS = '52998224725';
const CPF_INVALIDO = '529.982.247-26';

const principal = (page: Page) => page.locator('[data-botao="principal"]');
const toast = (page: Page, texto: string) => page.locator('.mantine-Notifications-notification', { hasText: texto });
const letras = (s: string) => s.replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string);

interface FichaApi {
  id: string;
  nome: string;
  celular: string;
  cpf: string | null;
  nascimento: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
}

async function fichaPorNome(api: APIRequestContext, nome: string): Promise<FichaApi> {
  const lista = await api.get(`/clientes?q=${encodeURIComponent(nome)}`);
  const { clientes } = (await lista.json()) as { clientes: { id: string; nome: string }[] };
  const achado = clientes.find((c) => c.nome === nome);
  expect(achado, `cliente "${nome}" existe na API`).toBeTruthy();
  const r = await api.get(`/clientes/${(achado as { id: string }).id}`);
  return (await r.json()) as FichaApi;
}

/** Intercepta GET /cep/*: nenhuma chamada chega à API nem ao ViaCEP. Devolve o contador de pedidos. */
async function interceptarCep(page: Page, responder: (cep: string) => { status: number; corpo: unknown }) {
  const pedidos: string[] = [];
  await page.route('**/cep/*', async (rota: Route) => {
    const cep = new URL(rota.request().url()).pathname.split('/').pop() as string;
    pedidos.push(cep);
    const { status, corpo } = responder(cep);
    await rota.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
  });
  return pedidos;
}

const ENDERECO_PAULISTA = { cep: '01310100', logradouro: 'Avenida Paulista', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'SP' };

async function abrirClientes(page: Page, tema: Tema) {
  await page.addInitScript((t) => localStorage.setItem('mantine-color-scheme-value', t), tema);
  await abrirInicio(page);
  await page.getByRole('button', { name: 'Clientes' }).first().click();
  await expect(page.getByRole('heading', { name: 'Clientes', level: 1 })).toBeVisible();
}

/** Novo cliente até o passo "Confira e salve" (sem avisar para o aviso do celular). */
async function ateConfirmar(page: Page, nome: string, celular: string) {
  await page.getByRole('button', { name: 'Novo cliente' }).first().click();
  await page.getByLabel('Nome').fill(nome); // o rótulo leva o asterisco de obrigatório: não é "exact"
  await principal(page).click();
  await page.getByLabel('Celular com DDD').fill(celular);
  await principal(page).click();
  await principal(page).click(); // aviso: opcional
  await expect(page.getByRole('heading', { name: 'Confira e salve', level: 2 })).toBeVisible();
}

const maisDados = (page: Page) => page.getByRole('button', { name: /Mais dados/ });

/** Nada de elemento fora da tela nem rolagem lateral; os campos terminam acima do rodapé fixo (L-0015). */
async function semEstouro(page: Page, onde: string, comRodape: boolean) {
  const m = await page.evaluate((rodape) => {
    const raiz = document.documentElement;
    const fora: string[] = [];
    for (const e of document.querySelectorAll('input, button, textarea')) {
      const r = (e as HTMLElement).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < -0.5 || r.right > window.innerWidth + 0.5) fora.push(`${e.tagName}:${(e as HTMLElement).innerText || (e as HTMLInputElement).placeholder}`);
    }
    const dentro = [...document.querySelectorAll('[role="dialog"], #conteudo')].map((e) => (e as HTMLElement).scrollWidth - (e as HTMLElement).clientWidth);
    let sobreposto = 0;
    if (rodape) {
      const c = document.getElementById('conteudo');
      const barra = document.querySelector('[data-rodape-assistente]') as HTMLElement | null;
      if (c && barra) {
        c.scrollTop = c.scrollHeight;
        const campos = [...c.querySelectorAll('input')].filter((i) => (i as HTMLElement).getBoundingClientRect().height > 0);
        const ultimo = campos[campos.length - 1] as HTMLElement | undefined;
        if (ultimo) sobreposto = ultimo.getBoundingClientRect().bottom - barra.getBoundingClientRect().top;
      }
    }
    return { pagina: raiz.scrollWidth - raiz.clientWidth, fora, dentro, sobreposto };
  }, comRodape);
  expect(m.pagina, `${onde}: rolagem lateral da página`).toBeLessThanOrEqual(0);
  expect(m.fora, `${onde}: elementos fora da tela`).toEqual([]);
  for (const d of m.dentro) expect(d, `${onde}: rolagem lateral do contêiner`).toBeLessThanOrEqual(0);
  expect(m.sobreposto, `${onde}: último campo fica sob o rodapé`).toBeLessThanOrEqual(0);
}

for (const tema of TEMAS) {
  test(`Novo cliente com Mais dados (${tema}): CPF, aniversário e CEP buscado, salvo e visto na ficha`, async ({ page }) => {
    test.setTimeout(120_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nome = `Extras ${letras(s)}`;
    const celular = `2197${s.slice(0, 7)}`;
    const pedidos = await interceptarCep(page, () => ({ status: 200, corpo: ENDERECO_PAULISTA }));

    await abrirClientes(page, tema);
    await ateConfirmar(page, nome, celular);

    // Recolhido: os extras não aparecem e o botão é o único sinal deles.
    await expect(maisDados(page)).toBeVisible();
    await expect(page.getByLabel('CPF')).toBeHidden();
    await semEstouro(page, `${tema} novo recolhido`, true);
    await page.screenshot({ path: `${PASTA_SHOTS}/novo-recolhido-${tema}.png` });

    await maisDados(page).click();
    const cpf = page.getByLabel('CPF');
    await expect(cpf).toBeVisible();
    // Teclado numérico no celular (CPF e CEP).
    await expect(cpf).toHaveAttribute('inputmode', 'numeric');
    await expect(page.getByLabel('CEP')).toHaveAttribute('inputmode', 'numeric');

    // Máscara ao digitar.
    await cpf.pressSequentially(CPF_VALIDO_DIGITOS, { delay: 10 });
    await expect(cpf).toHaveValue(CPF_VALIDO);

    // Aniversário: dia 1 do mês corrente (nunca futuro).
    const hoje = hojeEmSaoPaulo();
    await page.getByRole('textbox', { name: 'Aniversário' }).click();
    await page.getByRole('dialog', { name: 'Escolher o dia' }).locator('.mantine-DatePicker-day:not([data-outside]):not([data-disabled])').getByText('1', { exact: true }).first().click();
    await expect(page.getByRole('textbox', { name: 'Aniversário' })).toHaveValue(new RegExp(`^01/${hoje.slice(5, 7)}/${hoje.slice(0, 4)}$`));

    // CEP: máscara, botão Buscar preenche o endereço, o resto é digitado.
    const cep = page.getByLabel('CEP');
    await cep.pressSequentially('01310100', { delay: 10 });
    await expect(cep).toHaveValue('01310-100');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByLabel('Logradouro')).toHaveValue('Avenida Paulista');
    await expect(page.getByLabel('Bairro')).toHaveValue('Bela Vista');
    await expect(page.getByLabel('Cidade')).toHaveValue('São Paulo');
    await expect(page.getByLabel('UF', { exact: true })).toHaveValue('SP');
    expect(pedidos, 'a tela pediu só o CEP digitado, ao Playwright').toEqual(['01310100']);
    await page.getByLabel('Número', { exact: true }).fill('1000');
    await page.getByLabel('Complemento').fill('Sala 12');
    // Editável depois da busca.
    await page.getByLabel('Bairro').fill('Bela Vista Alta');

    await semEstouro(page, `${tema} novo aberto`, true);
    await page.screenshot({ path: `${PASTA_SHOTS}/novo-aberto-${tema}.png` });

    const salvo = page.waitForResponse((x) => x.url().includes('/clientes') && x.request().method() === 'POST');
    await principal(page).click();
    expect((await salvo).status()).toBe(201);
    await expect(toast(page, 'Cliente cadastrado')).toBeVisible();

    // Ficha: CPF completo, aniversário dd/mm/aaaa, endereço formatado.
    const ficha = page.getByRole('dialog');
    await expect(ficha).toContainText(nome);
    await expect(ficha).toContainText(CPF_VALIDO);
    await expect(ficha).toContainText(`01/${hoje.slice(5, 7)}/${hoje.slice(0, 4)}`);
    await expect(ficha).toContainText('Avenida Paulista, 1000 · Sala 12');
    await expect(ficha).toContainText('Bela Vista Alta · São Paulo/SP');
    await expect(ficha).toContainText('CEP 01310-100');
    await expect(ficha).toContainText('Cliente desde');
    await semEstouro(page, `${tema} ficha`, false);
    await page.screenshot({ path: `${PASTA_SHOTS}/ficha-${tema}.png` });

    const c = await fichaPorNome(api, nome);
    expect(c).toMatchObject({
      celular,
      cpf: CPF_VALIDO_DIGITOS,
      nascimento: `${hoje.slice(0, 7)}-01`,
      cep: '01310100',
      logradouro: 'Avenida Paulista',
      numero: '1000',
      complemento: 'Sala 12',
      bairro: 'Bela Vista Alta',
      cidade: 'São Paulo',
      uf: 'SP',
    });
  });

  test(`Novo cliente só com nome e celular (${tema}): salva sem abrir Mais dados`, async ({ page }) => {
    test.setTimeout(90_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nome = `Rapido ${letras(s)}`;
    const celular = `2196${s.slice(0, 7)}`;

    await abrirClientes(page, tema);
    await ateConfirmar(page, nome, celular);
    await expect(page.getByLabel('CPF')).toBeHidden();
    const salvo = page.waitForResponse((x) => x.url().includes('/clientes') && x.request().method() === 'POST');
    await principal(page).click();
    const resposta = await salvo;
    expect(resposta.status()).toBe(201);
    // O corpo enviado não traz nenhum extra.
    const enviado = resposta.request().postDataJSON() as Record<string, unknown>;
    expect(Object.keys(enviado).sort()).toEqual(['aviso_lgpd', 'celular', 'nome']);

    const c = await fichaPorNome(api, nome);
    expect(c.cpf).toBeNull();
    expect(c.cep).toBeNull();
    // A ficha não mostra linha de CPF/endereço quando não há dados.
    // (O texto do aviso de finalidade cita "CPF"; o que não pode haver é um CPF ou CEP com número.)
    await expect(page.getByRole('dialog')).not.toContainText(/CPF \d/);
    await expect(page.getByRole('dialog')).not.toContainText(/CEP \d/);
    await expect(page.getByRole('dialog')).not.toContainText(/Aniversário \d/);
  });
}

test('CPF inválido mostra o erro e não salva', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nome = `CpfRuim ${letras(s)}`;
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/clientes')) posts.push(r.url());
  });

  await abrirClientes(page, 'light');
  await ateConfirmar(page, nome, `2195${s.slice(0, 7)}`);
  await maisDados(page).click();
  await page.getByLabel('CPF').fill(CPF_INVALIDO);
  await principal(page).click();
  await expect(toast(page, 'CPF inválido')).toBeVisible();
  await expect(page.getByText('CPF inválido, confira os números.').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Confira e salve', level: 2 })).toBeVisible();
  expect(posts, 'nenhum POST /clientes foi enviado').toEqual([]);
  const r = await api.get(`/clientes?q=${encodeURIComponent(nome)}`);
  expect(((await r.json()) as { clientes: unknown[] }).clientes).toHaveLength(0);

  // Corrigido, salva.
  await page.getByLabel('CPF').fill(CPF_VALIDO);
  await principal(page).click();
  await expect(toast(page, 'Cliente cadastrado')).toBeVisible();
  expect((await fichaPorNome(api, nome)).cpf).toBe(CPF_VALIDO_DIGITOS);
});

test('CEP não encontrado (404) e serviço fora (503): mensagem clara e endereço à mão', async ({ page }) => {
  test.setTimeout(90_000);
  const api = await entrarComoDono(page);
  const s = sufixoUnico();
  const nome = `CepManual ${letras(s)}`;
  const pedidos = await interceptarCep(page, (cep) =>
    cep === '99999999'
      ? { status: 404, corpo: { erro: 'cep_nao_encontrado', mensagem: 'x' } }
      : { status: 503, corpo: { erro: 'cep_indisponivel', mensagem: 'x' } },
  );

  await abrirClientes(page, 'light');
  await ateConfirmar(page, nome, `2194${s.slice(0, 7)}`);
  await maisDados(page).click();
  const cep = page.getByLabel('CEP');

  await cep.fill('99999-999');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('CEP não encontrado; confira os números ou preencha o endereço à mão')).toBeVisible();

  await cep.fill('88888-888');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('Não deu para buscar o CEP agora; preencha o endereço à mão')).toBeVisible();
  expect(pedidos).toEqual(['99999999', '88888888']);

  // Os campos continuam livres e o cadastro segue com o endereço digitado.
  await page.getByLabel('Logradouro').fill('Rua das Flores');
  await page.getByLabel('Número', { exact: true }).fill('45');
  await page.getByLabel('Bairro').fill('Centro');
  await page.getByLabel('Cidade').fill('Niterói');
  await page.getByLabel('UF', { exact: true }).fill('rj');
  await semEstouro(page, 'cep manual', true);
  await page.screenshot({ path: `${PASTA_SHOTS}/cep-indisponivel-light.png` });
  await principal(page).click();
  await expect(toast(page, 'Cliente cadastrado')).toBeVisible();

  expect(await fichaPorNome(api, nome)).toMatchObject({
    cep: '88888888',
    logradouro: 'Rua das Flores',
    numero: '45',
    bairro: 'Centro',
    cidade: 'Niterói',
    uf: 'RJ',
  });
});

for (const tema of TEMAS) {
  test(`Editar (${tema}) mostra todos os campos; apagar o CPF o remove e o resto fica`, async ({ page }) => {
    test.setTimeout(90_000);
    const api = await entrarComoDono(page);
    const s = sufixoUnico();
    const nome = `Editar ${letras(s)}`;
    const criado = await api.post('/clientes', {
      data: {
        nome,
        celular: `2193${s.slice(0, 7)}`,
        cpf: CPF_VALIDO_DIGITOS,
        nascimento: '1990-05-17',
        cep: '01310100',
        logradouro: 'Avenida Paulista',
        numero: '1000',
        bairro: 'Bela Vista',
        cidade: 'São Paulo',
        uf: 'SP',
      },
    });
    expect(criado.status()).toBe(201);

    await abrirClientes(page, tema);
    await page.getByLabel('Buscar cliente', { exact: true }).fill(nome);
    await page.locator('.ailow-bloco', { hasText: nome }).click();
    await expect(page.getByRole('dialog')).toContainText(CPF_VALIDO);
    await expect(page.getByRole('dialog')).toContainText('17/05/1990');
    await page.screenshot({ path: `${PASTA_SHOTS}/ficha-completa-${tema}.png` });

    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    // Todos visíveis, sem "Mais dados" recolhido, na ordem pedida: nome, celular, CPF, aniversário, endereço.
    await expect(maisDados(page)).toHaveCount(0);
    const rotulos = await page.locator('label').allInnerTexts();
    const ordem = ['Nome', 'Celular', 'CPF', 'Aniversário', 'CEP', 'Logradouro', 'Número', 'Complemento', 'Bairro', 'Cidade', 'UF'];
    const posicoes = ordem.map((o) => rotulos.findIndex((r) => r.replace(/\s*\*\s*$/, '').startsWith(o)));
    expect(posicoes.every((p) => p >= 0), `rótulos presentes: ${rotulos.join(' | ')}`).toBe(true);
    expect([...posicoes].sort((a, b) => a - b), 'ordem dos campos').toEqual(posicoes);
    await expect(page.getByLabel('CPF')).toHaveValue(CPF_VALIDO);
    await expect(page.getByLabel('CEP')).toHaveValue('01310-100');
    await expect(page.getByLabel('Logradouro')).toHaveValue('Avenida Paulista');
    await expect(page.getByLabel('UF', { exact: true })).toHaveValue('SP');
    await page.screenshot({ path: `${PASTA_SHOTS}/editar-${tema}.png` });
    const m = await page.evaluate(() => ({
      pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      dialogo: (() => {
        const d = document.querySelector('[role="dialog"]') as HTMLElement | null;
        return d ? d.scrollWidth - d.clientWidth : 0;
      })(),
    }));
    expect(m.pagina).toBeLessThanOrEqual(0);
    expect(m.dialogo).toBeLessThanOrEqual(0);

    // CPF inválido na edição: erro, não grava.
    await page.getByLabel('CPF').fill(CPF_INVALIDO);
    await page.getByRole('button', { name: 'Salvar correção' }).click();
    await expect(page.getByText('CPF inválido, confira os números.').first()).toBeVisible();
    expect((await fichaPorNome(api, nome)).cpf).toBe(CPF_VALIDO_DIGITOS);

    // Vazio apaga o CPF (null); o restante permanece.
    await page.getByLabel('CPF').fill('');
    await page.getByRole('button', { name: 'Salvar correção' }).click();
    await expect(toast(page, 'Dados corrigidos')).toBeVisible();
    const c = await fichaPorNome(api, nome);
    expect(c.cpf).toBeNull();
    expect(c).toMatchObject({ nascimento: '1990-05-17', cep: '01310100', logradouro: 'Avenida Paulista', numero: '1000', uf: 'SP' });
    await expect(page.getByRole('dialog')).not.toContainText(/CPF \d/);
    await expect(page.getByRole('dialog')).toContainText('Avenida Paulista, 1000');
  });
}
