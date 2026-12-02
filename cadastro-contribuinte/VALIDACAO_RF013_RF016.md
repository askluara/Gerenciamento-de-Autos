# Validação Funcional do Módulo Contribuinte (RF013–RF016)

**Projeto:** SIGAI – Sistema de Gerenciamento de Autos de Infração
**Responsável:** Ailton · **Sprint:** 2 · **Referência:** Especificação de Requisitos v2.0

## 1. Objetivo e método

Este documento verifica se a implementação do módulo atende aos requisitos funcionais RF013 a RF016 e aos requisitos não funcionais correlatos (NF001, NF002, NF005 e NF008). Utilizou-se rastreabilidade bidirecional: cada requisito é associado ao ponto do código que o satisfaz e a casos de teste manuais, executáveis em ambiente com o Supabase configurado.

A coluna **Situação** distingue o que já foi verificado por testes automatizados de lógica (serviço com banco simulado e funções puras do cliente) do que ainda depende de execução em navegador e banco reais. Esses itens aparecem como *A executar* e devem ser preenchidos pela equipe durante a validação.

## 2. Matriz de rastreabilidade

| Requisito | Exigência | Onde é atendida | Situação |
|---|---|---|---|
| RF013 | Cadastro por FISCAL e ADMINISTRADOR | `Index.js` (`protegerPerfil('FISCAL','ADMINISTRADOR')`), `ContribuinteService.cadastrar` | Lógica testada |
| RF013 | Escolha PF (CPF) ou PJ (CNPJ) | `vincularTipoDocumento` (máscara e rótulos dinâmicos) | A executar |
| RF013 | Obrigatórios: documento, nome/razão social, CEP, endereço | `validarFormulario` (cliente) e `validarPayload` (servidor) | Lógica testada |
| RF013 | E-mail e telefone opcionais | `validarPayload` (validados apenas se informados) | Lógica testada |
| RF013 | Mensagem de sucesso | `Index.js` (POST) | Lógica testada |
| RF013 | Duplicidade bloqueada | `verificarDuplicidade` + índice único no banco → HTTP 409 | Lógica testada; índice A executar |
| RF013 | Campos vazios destacados + mensagem oficial | `exibirErros` (destaque) + `MSG_OBRIGATORIOS` | A executar |
| RF014 | Edição restrita a ADMINISTRADOR | `Index.js` (`PATCH /:id` com `protegerPerfil('ADMINISTRADOR')`) | A executar |
| RF014 | Documento inválido bloqueia | `identificarDocumento` (servidor) e `validarCpf`/`validarCnpj` (cliente) | Lógica testada |
| RF014 | Documento de outro contribuinte bloqueia | `verificarDuplicidade(dados, id)` | Lógica testada |
| RF014 | Obrigatórios vazios: mensagem oficial | Mesmo mecanismo do RF013 | A executar |
| RF014 | Inativo não pode ser editado | Atualização condicionada a `ativo IS NOT FALSE` + campos desabilitados | Lógica testada |
| RF015 | Confirmação com nome do contribuinte | `excluir()` no cliente (texto idêntico à especificação) | A executar |
| RF015 | Bloqueio se houver autos e sugestão de inativar | `excluir` (servidor, 409) e fluxo do cliente que oferece inativar | Lógica testada |
| RF015 | Exceção "Contribuinte inativo" | `excluir()` no cliente (ver ponto de atenção 5.2) | A executar |
| RF015 | Corrida: auto criado durante a exclusão | Violação de FK (23503) traduzida para 409 | Lógica testada |
| RF016 | Pesquisa por CPF/CNPJ (sem pontuação) ou nome/razão social | `pesquisar` (filtros no banco) | Lógica testada |
| RF016 | Número de infrações em destaque | Selo vermelho no cliente, `total_infracoes` no servidor | A executar |
| RF016 | Mensagem de nenhum resultado | `Index.js` e `pesquisar_contribuinte.js` | Lógica testada |
| NF005 | Sigilo de CPF/CNPJ e histórico | Autenticação e perfil obrigatórios, `Cache-Control: no-store`, logs sem dados pessoais | Parcial (ver 5.3) |
| NF008 | Layout responsivo | `contribuinte.css` (regras para até 640 px) | A executar |
| NF001/NF002 | Interface simples e operacional | Formulários, tabelas, modais e feedback de carregamento | A executar |

## 3. Casos de teste

Pré-condições gerais: migration executada; um usuário FISCAL e um ADMINISTRADOR; ao menos um contribuinte com autos vinculados e outro sem autos.

| ID | Requisito | Perfil | Passos | Resultado esperado |
|---|---|---|---|---|
| CT01 | RF013 | Fiscal | Cadastrar PF com CPF válido e dados obrigatórios | Mensagem "Contribuinte cadastrado com sucesso!"; formulário limpo |
| CT02 | RF013 | Admin | Cadastrar PJ com CNPJ válido | Cadastro concluído; rótulo exibe "Razão Social" |
| CT03 | RF013 | Fiscal | Gravar com todos os campos vazios | Campos destacados e mensagem "Erro: Preencha todos os campos obrigatórios para continuar." |
| CT04 | RF013 | Fiscal | Informar CPF com dígito verificador incorreto | Erro de CPF inválido no campo |
| CT05 | RF013 | Fiscal | Cadastrar o mesmo CPF duas vezes | Segundo envio bloqueado com erro de duplicidade (409) |
| CT06 | RF013 | Fiscal | Duplo clique rápido em "Gravar" | Apenas um registro criado |
| CT07 | RF013 | Fiscal | Digitar CEP válido | Rua e bairro preenchidos; digitados manualmente permanecem |
| CT08 | RF014 | Admin | Alterar nome e salvar | Mensagem "Contribuinte atualizado com sucesso!" |
| CT09 | RF014 | Admin | Informar documento já usado por outro contribuinte | Bloqueio com erro de duplicidade |
| CT10 | RF014 | Admin | Trocar o tipo de Física para Jurídica | Máscara, rótulos e validação passam a ser de CNPJ |
| CT11 | RF014 | Fiscal | Acessar a tela de edição e tentar salvar | Controles desabilitados; o servidor responde 403 se forçado |
| CT12 | RF014 | Admin | Abrir contribuinte inativo | Campos e botão Salvar desabilitados, com aviso |
| CT13 | RF015 | Admin | Excluir contribuinte sem autos | Confirmação com o nome; depois "Contribuinte excluído com sucesso!" |
| CT14 | RF015 | Admin | Excluir contribuinte com autos | Exclusão bloqueada; oferta de inativação |
| CT15 | RF015 | Admin | Tentar excluir contribuinte inativo | Bloqueado com a mensagem "Contribuinte inativo." |
| CT16 | RF016 | Fiscal | Pesquisar por CPF com e sem pontuação | Mesmo resultado nos dois casos |
| CT17 | RF016 | Fiscal | Pesquisar por parte do nome | Lista com selo de infrações em destaque |
| CT18 | RF016 | Fiscal | Expandir infrações de um contribuinte reincidente | Tabela com número, data e situação dos autos |
| CT19 | RF016 | Fiscal | Pesquisar termo inexistente | Mensagem oficial de nenhum resultado |
| CT20 | Segurança | Qualquer | Informar `<script>` no nome | Rejeitado pelo servidor; nada é executado nas telas |
| CT21 | NF008 | Qualquer | Abrir as três telas em 360 px de largura | Sem rolagem horizontal da página; botões com área de toque adequada |
| CT22 | Sessão | Qualquer | Chamar a API sem login | HTTP 401 |

## 4. Resultado dos testes automatizados já executados

- **Serviço (banco simulado):** 25 verificações aprovadas, cobrindo validação, duplicidade, sanitização da pesquisa, paginação, tratamento de `ativo` nulo, exclusão com vínculo e tradução de erros do banco.
- **Cliente (funções puras):** 7 verificações aprovadas, cobrindo validação de CPF/CNPJ, máscaras, datas e regras do formulário.
- Os casos CT01 a CT22 permanecem *A executar* em ambiente real.

## 5. Pontos de atenção e divergências

1. **Modelo de classes versus esquema real.** O diagrama de classes prevê `nomeFantasia` e `inscricaoEstadual`, mas a tabela `public.contribuinte` e os campos de RF013 não os contemplam. O módulo segue o esquema real. Recomenda-se atualizar o diagrama ou registrar a decisão no documento de requisitos.
2. **Exceção "Contribuinte inativo" no RF015.** Tanto o front-end quanto o back-end bloqueiam a exclusão de qualquer contribuinte inativo exibindo literalmente "Contribuinte inativo.", exigindo sua reativação prévia.
3. **NF005 (sigilo).** O acesso exige autenticação e perfil, e as respostas não são armazenadas em cache. Ainda assim, FISCAL e ADMINISTRADOR visualizam o documento completo, o que a especificação autoriza. Se houver exigência de mascaramento, a alteração é localizada em `formatarDocumento`.
4. **Edição concorrente.** A tabela não possui campo de versão ou `updated_at`; duas edições simultâneas resultam na prevalência da última gravação.
5. **CNPJ alfanumérico.** Previsto pela Receita Federal para novos registros a partir de julho de 2026 (convém confirmar o cronograma); os helpers compartilhados tratam somente dígitos.
