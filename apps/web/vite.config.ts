import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// A API roda em outra porta, mas o navegador só fala com a origem do app: o proxy deixa tudo na MESMA
// origem, o que faz o cookie de sessão (httpOnly, SameSite=Strict) funcionar sem CORS e sem token no JS.
// Em produção o proxy HTTPS faz o mesmo papel (S14). API_URL permite apontar para outra porta/host local.
// Depois do prefixo vale "/", "?" (query string: /categorias?tipo=...) ou o fim da URL; o Vite casa com a URL inteira.
const alvo = process.env.API_URL ?? 'http://127.0.0.1:3000';
// Colisão de nomes: vendas, produtos, clientes, compras e financeiro são ao mesmo tempo rotas do front (ADR 013) e da
// API. Quem abre o endereço no navegador (link direto, F5) manda `Accept: text/html`; as chamadas do app usam fetch
// (`Accept: */*`). `bypass` devolve o index.html do app para a navegação, e o resto segue para a API.
const ROTAS_DO_FRONT = /^\/(vendas|produtos|clientes|compras|financeiro)(\/|\?|$)/;
const proxy = {
  '^/(acesso|usuarios|empresa|categorias|financeiro|produtos|opcoes-grade|eixos-grade|skus|estoque|etiquetas|clientes|cep|vendas|fornecedores|compras|pontos|preferencias-ui|admin|health|openapi\\.json)(/|\\?|$)': {
    target: alvo,
    changeOrigin: false,
    bypass: (req: { url?: string; headers: { accept?: string } }) =>
      ROTAS_DO_FRONT.test(req.url ?? '') && (req.headers.accept ?? '').includes('text/html') ? '/index.html' : undefined,
  },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy },
  preview: { proxy },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
