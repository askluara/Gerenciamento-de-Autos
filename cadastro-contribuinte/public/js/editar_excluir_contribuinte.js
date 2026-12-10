document.addEventListener('DOMContentLoaded', async () => {
    const {
        el, nomeSeguro, soNumeros, requisitar, definirCarregando, formatarDocumento, formatarCep,
        validarFormulario, lerPayload, exibirErros, limparErros, limparErro, marcarErro, limparErroAoDigitar,
        vincularTipoDocumento, vincularCep, renderizarPaginacao, MSG_OBRIGATORIOS, contemObrigatorioVazio
    } = window.SIGAIContribuinte;

    aplicarMascaras(); // máscara de telefone (/js/formatadores.js)

    const $ = (id) => document.getElementById(id);
    const LIMITE = 25;

    const form = $('formEditarContribuinte');
    const tbody = $('tabela-editar-contribuintes');
    const statusLista = $('status-lista');
    const nav = $('paginacao');
    const cardEdicao = $('card-edicao');
    const fieldset = $('campos-edicao');
    const btnBuscar = $('btn-buscar');
    const btnSalvar = $('btn-salvar-edicao');
    const btnStatus = $('btn-inativar-ativar');
    const btnExcluir = $('btn-excluir');

    const campos = {
        tipo: $('edit-tipo'),
        documento: $('edit-documento'),
        nome: $('edit-nome'),
        cep: $('edit-cep'),
        rua: $('edit-rua'),
        numero: $('edit-numero'),
        bairro: $('edit-bairro'),
        email: $('edit-email'),
        telefone: $('edit-telefone')
    };

    // Mesmo comportamento do cadastro: máscara dinâmica CPF/CNPJ, troca de tipo e ViaCEP
    const tipoDocumento = vincularTipoDocumento({
        selectTipo: campos.tipo,
        inputDocumento: campos.documento,
        labelDocumento: $('edit-label-documento'),
        labelNome: $('edit-label-nome'),
        inputNome: campos.nome
    });

    const viaCep = vincularCep({
        inputCep: campos.cep,
        inputRua: campos.rua,
        inputBairro: campos.bairro,
        feedback: $('edit-cep-feedback')
    });

    limparErroAoDigitar(form);

    let selecionado = null;
    let ocupado = false;
    let ehAdmin = true;      // refinado pela sessão; a autorização real é do servidor
    let pagina = 1;
    let termoAtual = '';
    let sequencia = 0;
    let controlador = null;

    /* ------------------------------------------------------ Estado dos controles */

    function atualizarControles() {
        const temSelecao = Boolean(selecionado);
        const inativo = temSelecao && selecionado.ativo === false;
        const editavel = temSelecao && ehAdmin && !inativo && !ocupado;
        const qtd = temSelecao ? Number(selecionado.total_infracoes) || 0 : 0;

        // RF014: contribuinte inativo não pode ser editado
        fieldset.disabled = !editavel;
        btnSalvar.disabled = !editavel;
        btnStatus.disabled = !temSelecao || !ehAdmin || ocupado;
        btnExcluir.disabled = !temSelecao || !ehAdmin || ocupado;

        if (btnStatus.dataset.rotuloOriginal === undefined) {
            btnStatus.textContent = inativo ? 'Reativar Contribuinte' : 'Inativar Contribuinte';
        }

        $('aviso-inativo').hidden = !(temSelecao && inativo);
        $('aviso-permissao').hidden = ehAdmin;

        const avisoAutos = $('aviso-autos');
        avisoAutos.hidden = qtd === 0;
        avisoAutos.textContent = qtd > 0
            ? `Este contribuinte possui ${qtd} auto(s) de infração vinculado(s). Ele não pode ser excluído; utilize Inativar.`
            : '';
    }

    /** Executa uma ação de rede com botão em loading e bloqueio de cliques repetidos. */
    async function executar(botao, textoCarregando, acao) {
        if (ocupado) return null;
        ocupado = true;
        definirCarregando(botao, true, textoCarregando);
        atualizarControles();
        try {
            return await acao();
        } finally {
            definirCarregando(botao, false);
            ocupado = false;
            atualizarControles();
        }
    }

    /* ----------------------------------------------------------------- Listagem */

    function linhaMensagem(texto) {
        return el('tr', { class: 'contribuinte-linha-vazia' }, el('td', { colspan: 4 }, texto));
    }

    function criarLinha(c) {
        const inativo = c.ativo === false;
        const linha = el('tr', {
            dataset: { id: c.id_contribuinte },
            class: selecionado && selecionado.id_contribuinte === c.id_contribuinte ? 'is-selected' : null
        },
            el('td', {}, el('button', { type: 'button', class: 'contribuinte-link', 'aria-label': `Selecionar ${c.nome || c.razao_social || 'contribuinte'}` }, c.nome || c.razao_social || '-')),
            el('td', {}, formatarDocumento(c)),
            el('td', {}, String(Number(c.total_infracoes) || 0)),
            el('td', {}, el('span', { class: `contribuinte-situacao ${inativo ? 'is-inativo' : 'is-ativo'}` }, inativo ? 'Inativo' : 'Ativo'))
        );
        // O clique no botão interno (teclado ou mouse) borbulha até a linha
        linha.addEventListener('click', () => selecionarContribuinte(c, { rolar: true }));
        return linha;
    }

    async function carregarLista(novaPagina = 1) {
        if (controlador) controlador.abort();
        controlador = new AbortController();
        const meuControlador = controlador;
        const minhaSequencia = ++sequencia;
        pagina = novaPagina;

        const params = new URLSearchParams({ pagina: String(pagina), limite: String(LIMITE) });
        if (termoAtual) params.set('termo', termoAtual);

        tbody.setAttribute('aria-busy', 'true');
        tbody.replaceChildren(linhaMensagem('Carregando...'));
        nav.textContent = '';
        definirCarregando(btnBuscar, true, 'Pesquisando...');

        const resp = await requisitar(`/api/contribuintes?${params.toString()}`, { signal: meuControlador.signal });
        if (minhaSequencia !== sequencia) return;

        tbody.setAttribute('aria-busy', 'false');
        definirCarregando(btnBuscar, false);

        if (!resp.ok) {
            statusLista.textContent = resp.dados.mensagem || 'Erro ao buscar contribuintes.';
            tbody.replaceChildren(linhaMensagem('Não foi possível carregar os contribuintes. Tente novamente.'));
            return;
        }

        const lista = resp.dados.dados || [];
        const paginacao = resp.dados.paginacao || { pagina, totalPaginas: 1, total: lista.length };

        if (!lista.length) {
            // Última linha da página foi removida: volta para a página anterior
            if (pagina > 1) return carregarLista(pagina - 1);
            statusLista.textContent = resp.dados.mensagem || 'Nenhum contribuinte encontrado.';
            tbody.replaceChildren(linhaMensagem('Nenhum contribuinte encontrado.'));
            return;
        }

        statusLista.textContent = `${paginacao.total} contribuinte(s) encontrado(s). Clique em um para carregar os dados.`;
        tbody.replaceChildren(...lista.map(criarLinha));
        renderizarPaginacao(nav, paginacao, (p) => carregarLista(p));
    }

    /* ----------------------------------------------------------------- Seleção */

    function preencherFormulario(c) {
        $('edit-id').value = c.id_contribuinte;
        // Registros legados podem ter `tipo` nulo: deduz por contribuinte_tipo / cnpj
        campos.tipo.value = c.tipo || (c.contribuinte_tipo === 2 || c.cnpj ? 'Juridico' : 'Fisico');
        campos.documento.value = formatarDocumento(c) === '-' ? '' : formatarDocumento(c);
        campos.nome.value = c.nome || c.razao_social || '';
        campos.cep.value = formatarCep(c.cep || '');
        campos.rua.value = c.rua || '';
        campos.numero.value = c.numero || '';
        campos.bairro.value = c.bairro || '';
        campos.email.value = c.email || '';
        campos.telefone.value = c.telefone ? formatarTelefone(c.telefone) : '';

        tipoDocumento.atualizar(); // rótulos + máscara conforme o tipo carregado
        viaCep.reiniciar({ cepAtual: true, preservarEndereco: true });
        limparErros(form);
    }

    function selecionarContribuinte(c, { rolar = false } = {}) {
        selecionado = { ...c, documentoOriginal: soNumeros(c.cpf || c.cnpj || '') };
        tbody.querySelectorAll('tr').forEach((linha) => {
            linha.classList.toggle('is-selected', linha.dataset.id === c.id_contribuinte);
        });

        preencherFormulario(c);
        selecionado.tipoOriginal = campos.tipo.value; // tipo efetivo (deduzido em registros legados)
        cardEdicao.hidden = false;
        atualizarControles();

        if (rolar) {
            const reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            cardEdicao.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth', block: 'start' });
        }
    }

    function limparSelecao() {
        selecionado = null;
        cardEdicao.hidden = true;
        atualizarControles();
    }

    /** Recarrega o registro do servidor (status/contagem atualizados) e reaplica na tela. */
    async function recarregarSelecionado() {
        if (!selecionado) return;
        const resp = await requisitar(`/api/contribuintes/${encodeURIComponent(selecionado.id_contribuinte)}`);
        if (resp.ok && resp.dados.dados) {
            selecionarContribuinte(resp.dados.dados);
        } else {
            limparSelecao(); // provavelmente excluído por outro usuário
        }
    }

    /* --------------------------------------------------------- Salvar (RF014) */

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!selecionado || ocupado) return;
        // RF014: destaca os campos pendentes e exibe a mensagem oficial de campos obrigatórios
        const erros = validarFormulario(campos);
        if (!exibirErros(form, erros)) {
            if (contemObrigatorioVazio(erros)) {
                await abrirModal(MSG_OBRIGATORIOS, { titulo: 'Atenção' });
                erros[0][0].focus();
            }
            return;
        }

        const payload = lerPayload(campos);
        const qtd = Number(selecionado.total_infracoes) || 0;
        const mudouIdentidade = payload.documento !== selecionado.documentoOriginal || payload.tipo !== selecionado.tipoOriginal;

        if (qtd > 0 && mudouIdentidade) {
            const confirmado = await abrirModal(
                `Este contribuinte possui ${qtd} auto(s) de infração vinculado(s). Alterar o CPF/CNPJ ou o tipo de pessoa modifica a identificação do autuado nesses autos. Deseja continuar?`,
                { titulo: 'Confirmar alteração de identificação', confirmar: true }
            );
            if (!confirmado) return;
        }

        const id = selecionado.id_contribuinte;
        const resp = await executar(btnSalvar, 'Salvando...', () =>
            requisitar(`/api/contribuintes/${encodeURIComponent(id)}`, { metodo: 'PATCH', corpo: payload })
        );
        if (!resp || resp.abortado) return;

        if (!resp.ok) {
            if (resp.status === 409) {
                limparErro(campos.documento);
                marcarErro(campos.documento, resp.dados.mensagem);
                campos.documento.focus();
            }
            await abrirModal(resp.dados.mensagem || 'Erro ao atualizar contribuinte.', {
                titulo: resp.erroRede ? 'Erro' : 'Atenção'
            });
            if (resp.status === 400 && /inativo/i.test(resp.dados.mensagem || '')) {
                await recarregarSelecionado(); // alguém inativou o registro: sincroniza a tela
                await carregarLista(pagina);
            }
            return;
        }

        // Mantém a contagem de infrações (o PATCH devolve apenas a linha atualizada)
        selecionarContribuinte({ ...selecionado, ...resp.dados.contribuinte });
        await carregarLista(pagina);
        await abrirModal(resp.dados.mensagem || 'Contribuinte atualizado com sucesso!', { titulo: 'Sucesso' });
    });

    /* ---------------------------------------------- Inativar / Reativar (RF015) */

    async function alterarStatus(ativar, { confirmar = true } = {}) {
        if (!selecionado || ocupado) return;
        const nome = nomeSeguro(selecionado.nome);

        if (confirmar) {
            const confirmado = await abrirModal(
                `Deseja realmente ${ativar ? 'reativar' : 'inativar'} o contribuinte ${nome}?`,
                { titulo: 'Confirmação', confirmar: true }
            );
            if (!confirmado) return;
        }

        const id = selecionado.id_contribuinte;
        const resp = await executar(btnStatus, 'Processando...', () =>
            requisitar(`/api/contribuintes/${encodeURIComponent(id)}/status`, { metodo: 'PATCH', corpo: { ativo: ativar } })
        );
        if (!resp || resp.abortado) return;

        if (resp.ok) {
            await recarregarSelecionado();
            await carregarLista(pagina);
        }
        await abrirModal(resp.dados.mensagem || (resp.ok ? 'Status atualizado.' : 'Erro ao alterar status.'), {
            titulo: resp.ok ? 'Sucesso' : 'Erro'
        });
    }

    btnStatus.addEventListener('click', () => alterarStatus(selecionado.ativo === false));

    /* ------------------------------------------------------- Excluir (RF015) */

    async function excluir() {
        if (!selecionado || ocupado) return;
        const nome = nomeSeguro(selecionado.nome);
        const qtd = Number(selecionado.total_infracoes) || 0;
        const jaInativo = selecionado.ativo === false;

        // RF015, exceção: contribuinte inativo
        if (jaInativo) {
            await abrirModal('Contribuinte inativo.', { titulo: 'Atenção' });
            return;
        }

        // Fluxo de exceção: há autos vinculados → orienta e oferece a inativação
        if (qtd > 0) {
            const inativar = await abrirModal(
                `Não é possível excluir ${nome}: existem ${qtd} auto(s) de infração vinculado(s). Deseja inativá-lo?`,
                { titulo: 'Exclusão não permitida', confirmar: true }
            );
            if (inativar) await alterarStatus(false, { confirmar: false });
            return;
        }

        const confirmado = await abrirModal(
            `Deseja realmente excluir o contribuinte ${nome}? Esta ação não poderá ser desfeita.`,
            { titulo: 'Excluir Contribuinte', confirmar: true }
        );
        if (!confirmado) return;

        const id = selecionado.id_contribuinte;
        const resp = await executar(btnExcluir, 'Excluindo...', () =>
            requisitar(`/api/contribuintes/${encodeURIComponent(id)}`, { metodo: 'DELETE' })
        );
        if (!resp || resp.abortado) return;

        if (resp.ok) {
            limparSelecao();
            await carregarLista(pagina);
            await abrirModal(resp.dados.mensagem || 'Contribuinte excluído com sucesso!', { titulo: 'Sucesso' });
            return;
        }

        // 409: um auto foi vinculado depois da listagem. Atualiza a tela e oferece inativar.
        if (resp.status === 409 && !jaInativo) {
            const inativar = await abrirModal(`${resp.dados.mensagem} Deseja inativá-lo agora?`, {
                titulo: 'Não Permitido',
                confirmar: true
            });
            await recarregarSelecionado();
            await carregarLista(pagina);
            if (inativar) await alterarStatus(false, { confirmar: false });
            return;
        }

        await abrirModal(resp.dados.mensagem || 'Erro ao excluir contribuinte.', {
            titulo: resp.status === 409 ? 'Não Permitido' : 'Erro'
        });
    }

    btnExcluir.addEventListener('click', excluir);

    /* -------------------------------------------------------------------- Busca */

    function pesquisar() {
        termoAtual = $('busca-termo').value.trim();
        carregarLista(1);
    }

    btnBuscar.addEventListener('click', pesquisar);
    $('busca-termo').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            pesquisar();
        }
    });

    /* --------------------------------------------------------------- Inicialização */

    tipoDocumento.atualizar();
    atualizarControles();
    carregarLista(1);

    // Perfil só ajusta a interface; o servidor (protegerPerfil) continua sendo a autoridade
    const usuario = await window.SIGAIContribuinte.sessao;
    ehAdmin = Boolean(usuario && usuario.perfil === 'ADMINISTRADOR');
    atualizarControles();
});
