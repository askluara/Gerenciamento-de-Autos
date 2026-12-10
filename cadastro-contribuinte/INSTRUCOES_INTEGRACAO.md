# Integração do Módulo `cadastro-contribuinte` (RF013–RF016)

## 1. Instalação

1. Copie a pasta `cadastro-contribuinte/` para a raiz do repositório `Gerenciamento-de-Autos`
   (substitua os arquivos da versão anterior).
2. **Antes de subir o código**, execute `cadastro-contribuinte/sql/001_gerenciar_contribuinte.sql`
   no SQL Editor do Supabase. A migration é idempotente.
   - Se houver CPF/CNPJ duplicados (comparados sem pontuação), ela **aborta** e lista os documentos
     duplicados. Unifique/remova os registros e execute novamente.
   - A parte final (índices `pg_trgm`) é opcional e roda em transação separada.
3. Em `Login/src/server.js`:
   - Registre a API logo após `/api/defesas` (sem mudança em relação à versão anterior):
     ```js
     app.use('/api/contribuintes', require('../../cadastro-contribuinte/Index')(supabase, protegerPerfil));
     ```
   - Adicione `contribuintes: ['FISCAL', 'ADMINISTRADOR'].includes(perfil)` em `obterPermissoes(usuario)`.
   - Adicione as rotas estáticas `/cadastro-contribuinte/...` apontando para `cadastro-contribuinte/public`.
     Isso já serve os **novos** `public/css/contribuinte.css` e `public/js/contribuinte_utils.js`.
     Se o projeto protege páginas HTML por perfil, aplique a mesma proteção às páginas deste módulo.
4. Em `Login/public/js/sidebar.js`:
   - Adicione o item `Contribuintes` no array `grupos` e inclua `permissoes.contribuintes` na verificação
     de cache da sessão.

**Nenhuma permissão nova é necessária.** A matriz continua: cadastrar e pesquisar → `FISCAL` e
`ADMINISTRADOR`; editar, inativar/reativar e excluir → somente `ADMINISTRADOR`.

## 2. O que mudou na API

| Método e rota | Perfil | Observações |
|---|---|---|
| `GET /api/contribuintes` | FISCAL, ADMINISTRADOR | Filtros `termo`, `tipo`, `status`. **Novo:** `pagina` (padrão 1) e `limite` (padrão 25, máx. 100). Resposta mantém `dados` (array) e ganha `paginacao: { pagina, limite, total, totalPaginas }`. Cada item traz `total_infracoes`; o array `autos_vinculados` **foi removido** da listagem. |
| `GET /api/contribuintes/:id/autos` | FISCAL, ADMINISTRADOR | **Novo.** Autos vinculados (`id_auto`, `numero_auto`, `data_auto`, `status_processo`), mais recentes primeiro, máx. 200, com `total`. |
| `GET /api/contribuintes/:id` | FISCAL, ADMINISTRADOR | Passa a retornar `total_infracoes` em vez da lista de autos. |
| `POST /api/contribuintes` | FISCAL, ADMINISTRADOR | 201 / 400 / 409 (duplicidade, inclusive em corrida). |
| `PATCH /api/contribuintes/:id` | ADMINISTRADOR | Bloqueio de inativo agora é atômico (400). |
| `PATCH /api/contribuintes/:id/status` | ADMINISTRADOR | Corpo `{ "ativo": true|false }`; 404 se não existir. |
| `DELETE /api/contribuintes/:id` | ADMINISTRADOR | 409 se houver autos (inclusive criados durante a exclusão, via FK). |

Comportamentos gerais: `:id` precisa ser UUID (senão 400); respostas com `Cache-Control: no-store`;
corpo JSON limitado a 20 KB; mensagens de erro de banco traduzidas (23505→409, 23503→409,
22P02/22001/22021→400); o log de erro 500 não registra dados pessoais.

## 3. Arquivos

```
cadastro-contribuinte/
├── sql/001_gerenciar_contribuinte.sql      (reescrito)
├── ContribuinteService.js                  (reescrito)
├── Index.js                                (reescrito)
├── INSTRUCOES_INTEGRACAO.md                (este arquivo)
├── VALIDACAO_RF013_RF016.md                (NOVO – matriz de rastreabilidade e casos de teste)
└── public/
    ├── css/contribuinte.css                (NOVO)
    ├── js/contribuinte_utils.js            (NOVO – utilitários compartilhados)
    ├── js/contribuinte_layout.js           (ajustado)
    ├── js/cadastrar_contribuinte.js        (reescrito)
    ├── js/pesquisar_contribuinte.js        (reescrito)
    ├── js/editar_excluir_contribuinte.js   (reescrito)
    └── html/*.html                         (3 páginas ajustadas: novo CSS/JS, acessibilidade)
```

Ordem de carga dos scripts nas páginas: `sidebar.js`, `formatadores.js`, `modal.js`,
`contribuinte_layout.js`, `contribuinte_utils.js`, script da página.

## 4. Pontos de atenção

- **Tamanhos de campo** (`TAMANHOS` em `ContribuinteService.js`): nome 150, endereço 150, número 20,
  bairro 100, e-mail 150. Ajuste se as colunas reais forem menores (excesso vira 400 amigável).
- **Embed de contagem** `autos:auto_infracao(count)`: depende da FK entre `auto_infracao` e
  `contribuinte` (já usada na versão anterior). Valide a listagem após o deploy.
- **ViaCEP** é chamado pelo navegador; se o projeto adotar CSP, libere `https://viacep.com.br`
  em `connect-src`. Se falhar, o usuário preenche manualmente.
- **CNPJ alfanumérico**: a Receita Federal prevê CNPJs com letras para novos registros a partir de
  julho/2026. `identificarDocumento` e `soDigitos` (Login/src/documento) e as máscaras deste módulo
  trabalham só com dígitos. Avalie a evolução desses helpers compartilhados.
