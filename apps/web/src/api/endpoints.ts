import type {
  AjusteEditar,
  AjusteEstoque,
  AjusteExcluir,
  AjusteNovo,
  AlertaEstoque,
  Categoria,
  CepEndereco,
  ClienteFicha,
  ContaAPagar,
  OrigemConta,
  DespesaEntrada,
  CategoriaEixosDefinir,
  EixoGrade,
  EixoGradeNovo,
  OpcaoGradeAlterar,
  OpcaoGradeCorpo,
  OpcoesGrade,
  ValorEixoAlterar,
  ValorEixoNovo,
  ReceitaEntrada,
  Empresa,
  HorarioComercial,
  Espelho,
  EtiquetasPedido,
  FormaPagamento,
  Fornecedor,
  FornecedorNovo,
  Lancamento,
  Marca,
  MedidasTamanho,
  Movimento,
  Pedido,
  PedidoEnviado,
  PedidoNovo,
  PedidoReceber,
  PontoBatido,
  PontoEstado,
  PreferenciaUiPut,
  PreferenciasUi,
  Produto,
  ProdutoEditar,
  ProdutoNovo,
  Relatorio,
  RelatorioCompras,
  RelatorioVendas,
  SkuParaVenda,
  StatusPedido,
  TipoCategoria,
  UsuarioPublico,
  Venda,
  VendaFinalizar,
  VendaResumo,
} from '@ailow/shared';
import type { Cliente } from './cliente';

// Tipos vêm do pacote compartilhado (só tipos: nada de Zod no bundle do navegador).
export type QuemUsaItem = UsuarioPublico & { bloqueado: boolean };
export type UsuarioAdminItem = QuemUsaItem & { ativo: boolean };
// O tipo só vale na criação (a API não deixa trocá-lo depois); sem tipo, é categoria de produto.
export type CategoriaCorpo = Pick<Categoria, 'nome' | 'atributos'> & { tipo?: TipoCategoria };
export type CategoriaAlterar = Pick<Categoria, 'nome' | 'atributos' | 'ativa'>;
export interface ConsultaProdutos {
  q?: string | undefined;
  depois?: string | undefined;
  categoria_id?: string | undefined;
  cor?: string | undefined;
}
// O celular segue como a pessoa digitou (máscara, +55); a API devolve só os dígitos.
export interface ClienteCorpo extends ClienteExtrasCorpo {
  nome: string;
  celular: string;
  aviso_lgpd: boolean;
}
// CPF, aniversário e endereço (S09, ADR 021): opcionais. Na edição, ausente mantém e `null` apaga.
export interface ClienteExtrasCorpo {
  cpf?: string | null;
  nascimento?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
}
export type ClienteEdicaoCorpo = Pick<ClienteCorpo, 'nome' | 'celular'> & ClienteExtrasCorpo;

/** Caminho + query string só com os parâmetros preenchidos, na ordem dada, cada valor codificado. */
function comConsulta(caminho: string, pares: [string, string | undefined][]): string {
  const partes = pares.filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`);
  return partes.length ? `${caminho}?${partes.join('&')}` : caminho;
}

export function criarApi(c: Cliente) {
  const p = c.pedir;
  return {
    // --- acesso (S04)
    entrar: (email: string, senha: string) =>
      p<{ usuario: UsuarioPublico; precisa_definir_pin: boolean }>('POST', '/acesso/entrar', { email, senha }),
    quemUsa: () => p<{ usuarios: QuemUsaItem[] }>('GET', '/acesso/usuarios'),
    pin: (usuarioId: string, pin: string) =>
      p<{ usuario: UsuarioPublico }>('POST', '/acesso/pin', { usuario_id: usuarioId, pin }),
    eu: () => p<{ usuario: UsuarioPublico; inatividade_minutos: number }>('GET', '/acesso/eu'),
    sair: () => p('POST', '/acesso/sair'),
    // "Sair" do menu: encerra as sessões do aparelho e o desvincula (entrar de novo pede e-mail e senha do Dono).
    desvincular: () => p('POST', '/acesso/desvincular'),
    definirMeuPin: (senha: string, pin: string) => p('PUT', '/acesso/meu-pin', { senha, pin }),
    // --- usuários (RF-CFG-01)
    usuarios: () => p<{ usuarios: UsuarioAdminItem[] }>('GET', '/usuarios'),
    criarVendedor: (nome: string, pin: string) => p<{ id: string }>('POST', '/usuarios', { nome, pin }),
    redefinirPin: (id: string, pin: string) => p('PUT', `/usuarios/${id}/pin`, { pin }),
    desbloquear: (id: string) => p('POST', `/usuarios/${id}/desbloquear`),
    derrubarSessoes: (id: string) => p('POST', `/usuarios/${id}/derrubar-sessoes`),
    desativar: (id: string) => p('POST', `/usuarios/${id}/desativar`),
    reativar: (id: string) => p('POST', `/usuarios/${id}/reativar`),
    editarUsuario: (id: string, nome: string) => p('PUT', `/usuarios/${id}`, { nome }),
    // --- empresa + markup + logo (RF-CFG-02/03)
    empresa: () => p<Empresa>('GET', '/empresa'),
    salvarEmpresa: (e: Omit<Empresa, 'tem_logo'>) => p<Empresa>('PUT', '/empresa', e),
    enviarLogo: (arquivo: File) => c.enviarArquivo<Empresa>('/empresa/logo', arquivo),
    removerLogo: () => p<Empresa>('DELETE', '/empresa/logo'),
    // S26 / ADR 022: horário comercial por dia da semana (lê: Dono e Vendedor; grava: só Dono).
    horarioComercial: () => p<HorarioComercial>('GET', '/empresa/horario-comercial'),
    salvarHorarioComercial: (h: HorarioComercial) => p<HorarioComercial>('PUT', '/empresa/horario-comercial', h),
    // --- categorias (RF-CFG-04)
    categorias: (tipo?: TipoCategoria) =>
      p<{ categorias: Categoria[] }>('GET', tipo ? `/categorias?tipo=${tipo}` : '/categorias'),
    criarCategoria: (c: CategoriaCorpo) => p<{ id: string }>('POST', '/categorias', c),
    alterarCategoria: (id: string, c: CategoriaAlterar) => p('PUT', `/categorias/${id}`, c),
    // --- financeiro (S06, só Dono)
    novaDespesa: (d: DespesaEntrada) => p<{ id: string }>('POST', '/financeiro/despesas', d),
    contasAPagar: () => p<{ hoje: string; contas: ContaAPagar[] }>('GET', '/financeiro/contas-a-pagar'),
    // ADR 015: receita manual (entrada) e as contas a receber; a baixa usa `pagar`.
    novaReceita: (d: ReceitaEntrada) => p<{ id: string }>('POST', '/financeiro/receitas', d),
    // S22 · E4: sem argumento = em aberto (como sempre); `recebidas` = entradas já recebidas do mês de `data` (vendas incluídas).
    contasAReceber: (o?: { situacao: 'recebidas'; data?: string }) =>
      p<{ hoje: string; contas: ContaAPagar[]; de?: string; ate?: string }>(
        'GET',
        o ? `/financeiro/contas-a-receber?situacao=${o.situacao}${o.data ? `&data=${o.data}` : ''}` : '/financeiro/contas-a-receber',
      ),
    // S21 · E2/E3: pedido de compra, venda ou a própria conta que originou a parcela (leitura).
    origemDaConta: (id: string) => p<OrigemConta>('GET', `/financeiro/lancamentos/${id}/origem`),
    pagar: (id: string, forma: FormaPagamento) =>
      p('POST', `/financeiro/lancamentos/${id}/pagar`, { forma_pagamento: forma }),
    estornar: (id: string, motivo: string) => p<{ id: string }>('POST', `/financeiro/lancamentos/${id}/estornar`, { motivo }),
    // Estorna a venda inteira (todos os pagamentos dela de uma vez, RN-08); `origemId` é o id da venda.
    estornarVenda: (origemId: string, motivo: string) =>
      p<{ ids: string[] }>('POST', `/financeiro/vendas/${origemId}/estornar`, { motivo }),
    extrato: (data: string) => p<{ data: string; lancamentos: Lancamento[] }>('GET', `/financeiro/extrato?data=${data}`),
    relatorio: (periodo: 'dia' | 'mes', data: string) =>
      p<Relatorio>('GET', `/financeiro/relatorio?periodo=${periodo}&data=${data}`),
    // --- produtos e estoque (S07). Listar é do Dono e do Vendedor (sem custo); o resto é só do Dono.
    // ADR 016: `depois` = o `proximo` da página anterior (cursor opaco); sem ele, a primeira página.
    // P02: também aceita `{ q, depois, categoria_id, cor }` (filtros da P01, combináveis com a busca e o cursor).
    produtos: (filtro?: string | ConsultaProdutos, depois?: string) => {
      const f = typeof filtro === 'object' ? filtro : { q: filtro, depois };
      return p<{ produtos: Produto[]; truncado: boolean; proximo: string | null }>(
        'GET',
        comConsulta('/produtos', [
          ['q', f.q?.trim()],
          ['depois', f.depois],
          ['categoria_id', f.categoria_id],
          ['cor', f.cor],
        ]),
      );
    },
    sugestoesVenda: () => p<{ produtos: Produto[] }>('GET', '/produtos/sugestoes-venda'),
    preferenciasUi: () => p<PreferenciasUi>('GET', '/preferencias-ui'),
    salvarPreferenciasUi: (corpo: PreferenciaUiPut) => p<PreferenciasUi>('PUT', '/preferencias-ui', corpo),
    criarProduto: (n: ProdutoNovo) =>
      p<{ id: string; numero: number; skus: { id: string; codigo: string }[] }>('POST', '/produtos', n),
    editarProduto: (id: string, e: ProdutoEditar) => p<{ id: string }>('PUT', `/produtos/${id}`, e),
    // ADR 020 / D-P2 (só Dono): custo próprio de uma variação; `null` volta a usar o custo do produto.
    editarCustoDoSku: (skuId: string, custo_centavos: number | null) =>
      p<{ id: string }>('PUT', `/skus/${skuId}/custo`, { custo_centavos }),
    // PR16 / D-P3: tabela de medidas da empresa (lê: Dono e Vendedor; grava a tabela inteira: só Dono).
    medidasTamanho: () => p<MedidasTamanho>('GET', '/produtos/medidas-tamanho'),
    salvarMedidasTamanho: (m: MedidasTamanho) => p<MedidasTamanho>('PUT', '/produtos/medidas-tamanho', m),
    arquivarProduto:(id: string) => p<{ id: string }>('POST', `/produtos/${id}/arquivar`),
    // --- tamanhos e cores da grade (ADR 017, só Dono)
    opcoesGrade: () => p<OpcoesGrade>('GET', '/opcoes-grade'),
    criarOpcaoGrade: (o: OpcaoGradeCorpo) => p<{ id: string }>('POST', '/opcoes-grade', o),
    alterarOpcaoGrade: (id: string, o: OpcaoGradeAlterar) => p('PUT', `/opcoes-grade/${id}`, o),
    // --- eixos de grade (biblioteca + categoria)
    eixosGrade: () => p<{ eixos: EixoGrade[] }>('GET', '/eixos-grade'),
    criarEixoGrade: (o: EixoGradeNovo) => p<{ id: string; slug: string }>('POST', '/eixos-grade', o),
    criarValorEixo: (eixoId: string, o: ValorEixoNovo) => p<{ id: string }>('POST', `/eixos-grade/${eixoId}/valores`, o),
    alterarValorEixo: (id: string, o: ValorEixoAlterar) => p('PUT', `/eixos-grade/valores/${id}`, o),
    eixosDaCategoria: (categoriaId: string) =>
      p<{ eixos: { eixo_id: string; slug: string; nome: string; tipo_valor: string; seq: number }[] }>(
        'GET',
        `/categorias/${categoriaId}/eixos`,
      ),
    definirEixosDaCategoria: (categoriaId: string, corpo: CategoriaEixosDefinir) =>
      p('PUT', `/categorias/${categoriaId}/eixos`, corpo),
    ajustarEstoque: (skuId: string, a: AjusteEstoque) => p<{ estoque: number }>('POST', `/skus/${skuId}/estoque`, a),
    movimentos: (skuId: string) => p<{ movimentos: Movimento[] }>('GET', `/skus/${skuId}/movimentos`),
    alertasEstoque: () => p<{ total: number; itens: AlertaEstoque[] }>('GET', '/estoque/alertas'),
    // --- etiquetas (S08, só Dono): o PDF volta como Blob.
    etiquetasPdf: (itens: EtiquetasPedido['itens']) => c.baixar('/etiquetas', { itens }),
    // --- clientes (S09/S09b). Dono e Vendedor cadastram, editam, buscam e registram o aviso; só o Dono inativa/reativa/exclui.
    // A API assume "ativos"; só os inativos (aba do Dono) levam a situação na URL.
    clientes: (q?: string, situacao: 'ativos' | 'inativos' = 'ativos', depois?: string) =>
      p<{ clientes: ClienteFicha[]; truncado: boolean; proximo: string | null }>(
        'GET',
        comConsulta('/clientes', [
          ['q', q?.trim()],
          ['situacao', situacao === 'inativos' ? 'inativos' : undefined],
          ['depois', depois],
        ]),
      ),
    criarCliente: (n: ClienteCorpo) => p<{ id: string }>('POST', '/clientes', n),
    cliente: (id: string) => p<ClienteFicha>('GET', `/clientes/${id}`),
    editarCliente: (id: string, d: ClienteEdicaoCorpo) => p<ClienteFicha>('PUT', `/clientes/${id}`, d),
    // G3: consulta o CEP (8 dígitos) pela API, que fala com o ViaCEP; 404 = não existe, 503 = serviço fora.
    buscarCep: (cep: string) => p<CepEndereco>('GET', `/cep/${cep}`),
    avisarCliente: (id: string) => p<ClienteFicha>('POST', `/clientes/${id}/aviso-lgpd`),
    inativarCliente: (id: string) => p<ClienteFicha>('POST', `/clientes/${id}/inativar`),
    reativarCliente: (id: string) => p<ClienteFicha>('POST', `/clientes/${id}/reativar`),
    excluirCliente: (id: string) => p('DELETE', `/clientes/${id}`),
    // --- vendas (S10). Dono e Vendedor; o relatório do mês é só do Dono.
    skuPorCodigo: (codigo: string) => p<SkuParaVenda>('GET', `/skus/por-codigo?codigo=${encodeURIComponent(codigo)}`),
    finalizarVenda: (corpo: VendaFinalizar) => p<Venda>('POST', '/vendas', corpo),
    venda: (id: string) => p<Venda>('GET', `/vendas/${id}`),
    cancelarVenda: (id: string, motivo: string) => p<Venda>('POST', `/vendas/${id}/cancelar`, { motivo }),
    relatorioVendas: (periodo: 'dia' | 'mes', data: string) =>
      p<RelatorioVendas>('GET', `/vendas/relatorio?periodo=${periodo}&data=${data}`),
    listaVendas: (periodo: 'dia' | 'mes', data: string) =>
      p<{ vendas: VendaResumo[] }>('GET', `/vendas/lista?periodo=${periodo}&data=${data}`),
    comprasDoCliente: (id: string) =>
      p<{ compras: { id: string; numero: number; total_centavos: number; status: Venda['status']; criado_em: string }[] }>(
        'GET',
        `/vendas/por-cliente/${id}`,
      ),
    // --- compras (S11, só Dono)
    fornecedores: (q?: string, depois?: string) =>
      p<{ fornecedores: Fornecedor[]; truncado: boolean; proximo: string | null }>(
        'GET',
        comConsulta('/fornecedores', [['q', q?.trim()], ['depois', depois]]),
      ),
    criarFornecedor: (n: FornecedorNovo) => p<{ id: string }>('POST', '/fornecedores', n),
    fornecedor: (id: string) => p<Fornecedor>('GET', `/fornecedores/${id}`),
    editarFornecedor: (id: string, n: FornecedorNovo) => p<Fornecedor>('PUT', `/fornecedores/${id}`, n),
    pedidosCompra: (status?: StatusPedido) =>
      p<{
        pedidos: {
          id: string;
          numero: number;
          status: StatusPedido;
          total_centavos: number;
          fornecedor_nome: string;
          criado_em: string;
          enviado_em: string | null;
          recebido_em: string | null;
        }[];
      }>('GET', status ? `/compras?status=${status}` : '/compras'),
    criarPedidoCompra: (corpo: PedidoNovo) => p<Pedido>('POST', '/compras', corpo),
    pedidoCompra: (id: string) => p<Pedido>('GET', `/compras/${id}`),
    editarPedidoCompra: (id: string, corpo: PedidoNovo) => p<Pedido>('PUT', `/compras/${id}`, corpo),
    enviarPedidoCompra: (id: string) => p<PedidoEnviado>('POST', `/compras/${id}/enviar`),
    receberPedidoCompra: (id: string, corpo: PedidoReceber) => p<Pedido>('POST', `/compras/${id}/receber`, corpo),
    relatorioCompras: (data: string) => p<RelatorioCompras>('GET', `/compras/relatorio?periodo=mes&data=${data}`),
    // --- pessoas / ponto (S12): a hora é do servidor, o corpo da batida é vazio
    estadoDoPonto: () => p<PontoEstado>('GET', '/pontos/estado'),
    baterPonto: () => p<PontoBatido>('POST', '/pontos'),
    // Ajustes do Dono (RF-PES-03): dia + HH:MM de São Paulo e motivo; o servidor converte e valida a sequência.
    adicionarPonto: (n: AjusteNovo) => p<Marca>('POST', '/pontos/manual', n),
    editarPonto: (id: string, e: AjusteEditar) => p<Marca>('PUT', `/pontos/${id}`, e),
    excluirPonto: (id: string, e: AjusteExcluir) => p('POST', `/pontos/${id}/excluir`, e),
    espelhoDePonto: (mes: string, usuarioId?: string) => {
      const filtro = usuarioId ? `&usuario_id=${usuarioId}` : '';
      return p<Espelho>('GET', `/pontos/espelho?mes=${mes}${filtro}`);
    },
  };
}

export type Api = ReturnType<typeof criarApi>;
