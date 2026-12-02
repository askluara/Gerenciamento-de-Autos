document.addEventListener('DOMContentLoaded', () => {
    const {
        el, requisitar, definirCarregando, formatarDocumento, formatarData, renderizarPaginacao
    } = window.SIGAIContribuinte;

    const LIMITE = 25;
    const COLUNAS = 6;
    const MSG_VAZIO = 'Nenhum contribuinte foi encontrado para os dados informados. Verifique os critérios de pesquisa e tente novamente.';

    const form = document.getElementById('form-pesquisa-contribuinte');
    const tbody = document.getElementById('tabela-contribuintes');
    const statusEl = document.getElementById('status-pesquisa');
    const nav = document.getElementById('paginacao');
    const btnPesquisar = document.getElementById('btn-pesquisar');

    let filtros = {};
    let sequencia = 0;      // descarta respostas de buscas antigas
    let controlador = null; // cancela a requisição anterior

    function linhaMensagem(texto) {
        return el('tr', { class: 'contribuinte-linha-vazia' }, el('td', { colspan: COLUNAS }, texto));
    }

    function lerFiltros() {
        return {
            termo: document.getElementById('filtro-termo').value.trim(),
            tipo: document.getElementById('filtro-tipo').value,
            status: document.getElementById('filtro-status').value
        };
    }

    /* ------------------------------------------------ Autos vinculados (detalhe) */

    async function carregarAutos(contribuinte, celula) {
        celula.replaceChildren(el('p', {}, 'Carregando autos vinculados...'));

        const resp = await requisitar(`/api/contribuintes/${encodeURIComponent(contribuinte.id_contribuinte)}/autos`);
        if (!resp.ok) {
            celula.replaceChildren(
                el('p', { class: 'campo-erro' }, resp.dados.mensagem || 'Não foi possível carregar os autos vinculados.'),
                el('button', { type: 'button', class: 'fiscal-button', onclick: () => carregarAutos(contribuinte, celula) }, 'Tentar novamente')
            );
            return false;
        }

        const { dados = [], total = dados.length, limite = dados.length } = resp.dados;
        const subtabela = el('table', { class: 'contribuinte-subtabela' },
            el('caption', { class: 'sr-only' }, `Autos de infração de ${contribuinte.nome || 'contribuinte'}`),
            el('thead', {}, el('tr', {},
                el('th', { scope: 'col' }, 'Nº do Auto'),
                el('th', { scope: 'col' }, 'Data'),
                el('th', { scope: 'col' }, 'Situação do Processo')
            )),
            el('tbody', {}, dados.map(auto => el('tr', {},
                el('td', {}, auto.numero_auto ?? '-'),
                el('td', {}, formatarData(auto.data_auto)),
                el('td', {}, auto.status_processo ?? '-')
            )))
        );

        celula.replaceChildren(
            el('p', { class: 'contribuinte-detalhe-titulo' }, `Histórico de infrações (${total})`),
            el('div', { class: 'fiscal-table-wrap' }, subtabela),
            total > limite ? el('p', { class: 'contribuinte-detalhe-nota' }, `Exibindo os ${limite} autos mais recentes de ${total}.`) : null
        );
        return true;
    }

    /* ------------------------------------------------------------ Linhas da tabela */

    function criarLinhas(c) {
        const qtd = Number(c.total_infracoes) || 0;
        const idDetalhe = `autos-${c.id_contribuinte}`;
        const inativo = c.ativo === false;
        const endereco = [c.rua, c.numero, c.bairro].filter(Boolean).join(', ') || '-';

        const celulaDetalhe = el('td', { colspan: COLUNAS });
        const linhaDetalhe = el('tr', { class: 'contribuinte-detalhe', id: idDetalhe, hidden: true }, celulaDetalhe);
        let carregado = false;

        let celulaInfracoes;
        if (qtd > 0) {
            const botao = el('button', {
                type: 'button',
                class: 'contribuinte-badge is-alerta',
                'aria-expanded': 'false',
                'aria-controls': idDetalhe,
                title: 'Ver autos de infração vinculados',
                onclick: async () => {
                    const abrir = botao.getAttribute('aria-expanded') !== 'true';
                    botao.setAttribute('aria-expanded', String(abrir));
                    linhaDetalhe.hidden = !abrir;
                    if (abrir && !carregado) {
                        carregado = await carregarAutos(c, celulaDetalhe);
                    }
                }
            }, `${qtd} infração(ões)`);
            celulaInfracoes = el('td', {}, botao);
        } else {
            celulaInfracoes = el('td', {}, el('span', { class: 'contribuinte-badge is-ok' }, '0 (Sem histórico)'));
        }

        const linha = el('tr', {},
            el('td', {}, el('strong', {}, c.nome || c.razao_social || '-')),
            el('td', {}, c.tipo === 'Juridico' ? 'Pessoa Jurídica' : 'Pessoa Física'),
            el('td', {}, formatarDocumento(c)),
            el('td', {}, endereco),
            celulaInfracoes,
            el('td', {}, el('span', { class: `contribuinte-situacao ${inativo ? 'is-inativo' : 'is-ativo'}` }, inativo ? 'Inativo' : 'Ativo'))
        );

        return [linha, linhaDetalhe];
    }

    /* ----------------------------------------------------------------- Pesquisa */

    async function buscar(pagina = 1) {
        if (controlador) controlador.abort();
        controlador = new AbortController();
        const meuControlador = controlador;
        const minhaSequencia = ++sequencia;

        const params = new URLSearchParams({ pagina: String(pagina), limite: String(LIMITE) });
        if (filtros.termo) params.set('termo', filtros.termo);
        if (filtros.tipo) params.set('tipo', filtros.tipo);
        if (filtros.status) params.set('status', filtros.status);

        tbody.setAttribute('aria-busy', 'true');
        tbody.replaceChildren(linhaMensagem('Carregando...'));
        statusEl.textContent = 'Pesquisando...';
        nav.textContent = '';
        definirCarregando(btnPesquisar, true, 'Pesquisando...');

        const resp = await requisitar(`/api/contribuintes?${params.toString()}`, { signal: meuControlador.signal });

        if (minhaSequencia !== sequencia) return; // há uma busca mais recente em andamento

        tbody.setAttribute('aria-busy', 'false');
        definirCarregando(btnPesquisar, false);

        if (!resp.ok) {
            statusEl.textContent = resp.dados.mensagem || 'Erro ao buscar contribuintes.';
            tbody.replaceChildren(linhaMensagem('Não foi possível carregar os contribuintes. Tente novamente.'));
            return;
        }

        const lista = resp.dados.dados || [];
        const paginacao = resp.dados.paginacao || { pagina, totalPaginas: 1, total: lista.length };

        if (!lista.length) {
            statusEl.textContent = resp.dados.mensagem || MSG_VAZIO;
            tbody.replaceChildren(linhaMensagem('Nenhum contribuinte encontrado.'));
            return;
        }

        statusEl.textContent = paginacao.totalPaginas > 1
            ? `${paginacao.total} contribuinte(s) encontrado(s) — página ${paginacao.pagina} de ${paginacao.totalPaginas}.`
            : `${paginacao.total} contribuinte(s) encontrado(s).`;

        tbody.replaceChildren(...lista.flatMap(criarLinhas));
        renderizarPaginacao(nav, paginacao, (p) => buscar(p));
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        filtros = lerFiltros();
        buscar(1);
    });

    document.getElementById('btn-limpar-filtros').addEventListener('click', () => {
        form.reset();
        filtros = {};
        buscar(1);
    });

    buscar(1);
});
