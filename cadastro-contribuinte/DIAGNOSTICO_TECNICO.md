# Diagnóstico técnico – módulo `cadastro-contribuinte` (RF013–RF016)

Severidade: 🔴 alta · 🟠 média · 🟡 baixa.

## sql/001_gerenciar_contribuinte.sql
- 🔴 Sem unicidade no banco: a checagem de CPF/CNPJ no service é "ler e depois gravar", sujeita a race condition (duas requisições simultâneas criam o mesmo contribuinte). → Índices únicos parciais sobre o valor normalizado (`regexp_replace(..., '\D', '', 'g')`), ignorando NULL e `''`.
- 🟠 `add column if not exists ativo ... not null default true` é ignorado se a coluna já existir nullable; registros `ativo IS NULL` continuam possíveis. → `UPDATE` de legados + `SET NOT NULL`/`SET DEFAULT`.
- 🟠 Índices comuns em cpf/cnpj não garantem nada e ficam redundantes. → Substituídos pelos únicos.
- 🟠 Sem índice em `auto_infracao.fk_contribuinte_id_contribuinte`: o JOIN de contagem e a checagem de exclusão fazem varredura. → Índice criado.
- 🟡 Busca por trecho (`ILIKE '%x%'`) não usa índice btree. → Índices trigram opcionais (transação separada).
- 🟡 Migration abortava de forma opaca se existissem duplicados. → Pré-checagem lista os documentos duplicados.

## ContribuinteService.js
- 🔴 `pesquisar` carregava **toda** a tabela com **todos** os autos e filtrava em memória (custo cresce com a base). → Filtros, ordenação, paginação e contagem no banco (`count: 'exact'`, `autos:auto_infracao(count)`, `range`).
- 🔴 Duplicidade só por pré-checagem (race). → Mantida para mensagem amigável + erro 23505 do índice único traduzido para 409.
- 🟠 `ativo IS NULL` tratado como "não ativo" nos filtros. → `status=ativo` usa `IS NOT FALSE`.
- 🟠 RF014 verificado em leitura separada do UPDATE (TOCTOU). → UPDATE condicionado a `ativo IS NOT FALSE`, com 400/404 coerentes.
- 🟠 `.single()` em UPDATE sem linha gerava 500. → `.maybeSingle()` e 404.
- 🟠 Payload sem tipagem: objeto/array em `nome` virava `"[object Object]"`; NUL (`\u0000`) causa erro 500 no Postgres; sem limite de tamanho; telefone/e-mail fracos. → `texto()`/`limpar()`, remoção de controle/invisíveis/bidi, limites por campo, telefone 10–11 dígitos, e-mail em minúsculas.
- 🟠 Armazenamento de `<`/`>` em nome/endereço (XSS armazenado em outros módulos que usem innerHTML). → Rejeitados no servidor (defesa em profundidade).
- 🟠 Registros legados com CPF/CNPJ pontuado escapavam da checagem de duplicidade. → Consulta as duas formas (pura e pontuada).
- 🟡 Termo de busca entrava sem tratamento em filtros PostgREST. → Whitelist de caracteres, aspas e curingas controlados; dígitos só quando o termo não tem letras.
- 🟡 Mensagem de exclusão incluía `nome` cru. → Neutralizada.
- 🟡 Erros de FK na exclusão (auto criado durante o DELETE) viravam 500. → 23503 → 409 com orientação de inativar.

## Index.js
- 🔴 `:id` sem validação (valor inválido gerava erro 22P02 → 500). → `router.param` valida UUID (400).
- 🟠 Handler devolvia `erro.message` de qualquer erro com `status` (inclusive de bibliotecas, em inglês). → Só erros de negócio (`negocio: true`); JSON malformado/grande têm mensagens próprias; erros de banco traduzidos.
- 🟠 Dados pessoais podiam ser cacheados. → `Cache-Control: no-store`.
- 🟠 Corpo sem limite/parse local. → `express.json({ limit: '20kb' })` após a autorização.
- 🟡 Log de erro imprimia o objeto completo (inclui `details` com valores). → Loga só `code` e `message`.
- 🆕 `GET /:id/autos` para o detalhamento de reincidência.

## public/js/contribuinte_layout.js
- 🟠 Qualquer falha de rede em `/api/verificar-sessao` redirecionava ao login (deslogava por instabilidade). → Redireciona só quando `logado === false`; 401 nas chamadas de API continua redirecionando.
- 🟡 Perfil da sessão inacessível para as páginas. → Promise `window.SIGAIContribuinte.sessao`.

## cadastrar_contribuinte.js / .html
- 🟠 Sem loading nem proteção contra duplo envio. → `enviando` + botão em loading.
- 🟠 Sem validação de cliente (CPF/CNPJ, e-mail, telefone). → Validação imediata, mensagens por campo com `aria-invalid`/`role="alert"`.
- 🟠 Botão "Limpar" (`type=reset`) voltava o select para Física sem atualizar rótulos/máscara. → Listener de `reset`.
- 🟠 ViaCEP: respostas atrasadas podiam sobrescrever; só rodava no `blur`; só preenchia campo vazio. → AbortController, timeout, descarte de resposta obsoleta, dispara ao completar 8 dígitos, respeita campos editados manualmente, feedback acessível.
- 🟡 `innerHTML` nos rótulos. → DOM seguro.
- 🟡 Duplicidade (409) agora destaca o campo de documento.

## pesquisar_contribuinte.js / .html
- 🔴 XSS: `tr.innerHTML` com `nome`, `rua` etc. vindos do banco. → Renderização por DOM (`textContent`).
- 🟠 Sem loading, sem cancelamento de buscas concorrentes, sem paginação. → Estado de carregamento, `AbortController` + número de sequência, paginação.
- 🟠 Autos vinculados não eram exibidos. → Botão com a contagem expande o histórico (carga sob demanda, tratamento de erro com "Tentar novamente", `aria-expanded`/`aria-controls`).
- 🟡 Tabela sem `caption`/`scope`, status sem `aria-live`.

## editar_excluir_contribuinte.js / .html
- 🔴 XSS na tabela (`innerHTML`) e `selecionado.nome` interpolado em modal. → DOM seguro + `nomeSeguro()`.
- 🟠 Não tinha máscara CPF/CNPJ dinâmica, troca de tipo, ViaCEP nem máscara de CEP equivalentes ao cadastro. → Mesmos helpers compartilhados (`vincularTipoDocumento`, `vincularCep`, `validarFormulario`).
- 🟠 Registro inativo: só o botão Salvar era desabilitado (campos pareciam editáveis). → `fieldset` desabilitado + aviso.
- 🟠 Sem tratamento de erro de rede (promessas rejeitadas sem feedback), sem loading, sem proteção de duplo clique. → `requisitar` + `executar`.
- 🟠 Exclusão de quem tem autos só falhava no servidor. → Orienta antes e oferece inativar (também após 409 em corrida).
- 🟠 Alterar CPF/CNPJ de quem tem autos não tinha alerta. → Confirmação explícita.
- 🟡 Após inativar/reativar, a tela fechava e perdia o contexto. → Recarrega o registro selecionado.
- 🟡 Linhas só clicáveis com mouse. → Botão focável no nome (teclado), paginação.
- 🟡 Perfil FISCAL via a tela com ações que o servidor recusa. → Aviso e controles desabilitados (servidor continua autoridade).

## Riscos remanescentes (fora do escopo do pacote)
- Edição concorrente (lost update) não é detectada: não há `updated_at`/versão na tabela.
- CNPJ alfanumérico (Receita, a partir de jul/2026): helpers compartilhados só tratam dígitos.
- Se `modal.js` renderiza mensagens com `innerHTML`, vale escapá-las na origem; este módulo já evita enviar marcação.
- Páginas HTML estáticas precisam de proteção de perfil no servidor, se o projeto a adota para as demais.
- Validação feita com testes unitários/simulados (service) e checagem de sintaxe do frontend; **não foi executado em navegador nem contra o Supabase real**.
