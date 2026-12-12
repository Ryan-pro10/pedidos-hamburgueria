# Pedidos Hamburgueria — Projeto 5

Sistema só de software para hamburgueria: cardápio no celular/tablet do cliente,
TV da cozinha, tela do balcão e painel do dono, sincronizados pelo Supabase Realtime.

## Telas

Depois de publicado, abra o mesmo link com a tela no final:

- Cliente: `/?tela=cliente`
- TV da Cozinha: `/?tela=cozinha`
- Balcão: `/?tela=balcao`
- Dono: `/?tela=dono`

Teste sugerido: celular no Cliente, um monitor na Cozinha e outro monitor no Balcão.

## Antes de rodar

1. No Supabase, crie as tabelas `produtos`, `pedidos` e `itens_pedido` pelo SQL Editor.
2. Copie `.env.example` para `.env.local`.
3. Preencha `NEXT_PUBLIC_SUPABASE_URL` com a Project URL e
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` com a chave publishable/anon.
   - Supabase > seu projeto > Settings > API
   - Nunca use a `service_role`/secret key nem a senha do banco no site.

## Rodar no computador

```bash
npm install
npm run dev
```

Abra http://localhost:3000

## Publicar na Vercel

1. Suba esta pasta para um repositório no GitHub.
2. Na Vercel, importe o repositório.
3. Em Environment Variables, adicione as duas variáveis do `.env.local`.
4. Faça o deploy e abra o link nos aparelhos do teste.

## Avisos importantes

- O QR Code Pix desta versão é demonstrativo. Pix real depende da conta Pix da loja
  e de integração com o provedor de pagamento.
- As políticas RLS de teste são abertas para facilitar o protótipo sincronizado.
  Antes de usar numa loja de verdade, adicione login para cozinha/balcão/dono
  e aperte as políticas.
- Produtos e preços são exemplos genéricos.
