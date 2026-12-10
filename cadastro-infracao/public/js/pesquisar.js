
document.addEventListener('DOMContentLoaded', inicializarPagina);

const API_CATALOGO = '/api/catalogo-infracoes';
const API_CATEGORIAS = '/api/categorias-infracoes';

let todasInfracoes = [];
let categorias = [];
let perfilUsuario = '';

const tbody = document.getElementById('tabela-resultados');
const formPesquisa = document.getElementById('form-pesquisa');

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caractere => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caractere]);
}

async function requisicao(url, opcoes = {}) {
    const resposta = await fetch(url, {
        credentials: 'include',
        ...opcoes,
        headers: {
            'Content-Type': 'application/json',
            ...(opcoes.headers || {})
        }
    });

    const dados = await resposta.json().catch(() => ({}));

    if (!resposta.ok) {
        throw new Error(dados.mensagem || `Erro HTTP ${resposta.status}`);
    }

    return dados;
}

async function inicializarPagina() {
    try {
        const sessao = await requisicao('/api/verificar-sessao');

        if (!sessao.logado) {
            window.location.href = '/';
            return;
        }

        perfilUsuario = String(sessao.usuario?.perfil || '').toUpperCase();

        if (!['FISCAL', 'COORDENADOR', 'ADMINISTRADOR'].includes(perfilUsuario)) {
            alert('Você não tem permissão para consultar o catálogo.');
            window.location.href = '/';
            return;
        }

        const matricula = sessao.usuario?.login || 'Usuário';

        const elNome = document.getElementById('nome-usuario');
        const elAvatar = document.getElementById('avatar-letra');
        const elCargo = document.getElementById('cargo-usuario');

        if (elNome) elNome.textContent = matricula;
        if (elAvatar) elAvatar.textContent = perfilUsuario.charAt(0);
        if (elCargo) elCargo.textContent = perfilUsuario;

        criarModal();
        configurarEventos();

        await carregarCategorias();
        await carregarInfracoes();

    } catch (erro) {
        console.error('Erro ao inicializar pesquisa:', erro);
        mostrarMensagemTabela('Não foi possível carregar a página. Verifique sua sessão.', true);
    }
}

function podeGerenciar() {
    return ['FISCAL', 'ADMINISTRADOR'].includes(perfilUsuario);
}

function configurarEventos() {
    formPesquisa?.addEventListener('submit', evento => {
        evento.preventDefault();
        aplicarFiltros();
    });

    document.getElementById('btn-limpar-filtros')?.addEventListener('click', () => {
        formPesquisa.reset();
        aplicarFiltros();
    });

    tbody?.addEventListener('click', evento => {
        const botao = evento.target.closest('button[data-acao]');
        if (!botao) return;

        const id = Number(botao.dataset.id);
        const infracao = todasInfracoes.find(item => item.id_catalogo === id);

        if (!infracao) return;

        if (botao.dataset.acao === 'visualizar') {
            visualizarInfracao(infracao);
        }

        if (botao.dataset.acao === 'editar' && podeGerenciar()) {
            editarInfracao(infracao);
        }

        if (botao.dataset.acao === 'status' && podeGerenciar()) {
            alterarStatus(infracao);
        }
    });
}

async function carregarCategorias() {
    const seletor = document.getElementById('filtro_categoria');

    try {
        categorias = await requisicao(API_CATEGORIAS);

        seletor.innerHTML = '<option value="">Todas as categorias</option>';

        categorias.forEach(categoria => {
            const opcao = document.createElement('option');
            opcao.value = categoria.id_categoria;
            opcao.textContent = categoria.nome;
            seletor.appendChild(opcao);
        });

    } catch (erro) {
        console.error('Erro ao carregar categorias:', erro);
        throw erro;
    }
}

async function carregarInfracoes() {
    mostrarMensagemTabela('Carregando catálogo...');

    try {
        todasInfracoes = await requisicao(API_CATALOGO);
        aplicarFiltros();

    } catch (erro) {
        console.error('Erro ao consultar catálogo:', erro);
        mostrarMensagemTabela(erro.message, true);
    }
}

function aplicarFiltros() {
    const busca = document.getElementById('filtro_busca').value
        .trim()
        .toLowerCase();

    const categoriaId = document.getElementById('filtro_categoria').value;
    const status = document.getElementById('filtro_status').value;

    const filtradas = todasInfracoes.filter(infracao => {
        const codigo = String(infracao.codigo || '').toLowerCase();
        const descricao = String(infracao.descricao || '').toLowerCase();

        const categoria = String(infracao.categoria?.nome || '').toLowerCase();

        const correspondeBusca =
            codigo.includes(busca) || descricao.includes(busca);

        const correspondeCategoria =
            !categoriaId || Number(infracao.fk_categoria) === Number(categoriaId);

        const correspondeStatus =
            status === 'todas' ||
            (status === 'ativas' && infracao.ativo) ||
            (status === 'inativas' && !infracao.ativo);

        return correspondeBusca && correspondeCategoria && correspondeStatus;
    });

    renderizarTabela(filtradas);
}

function mostrarMensagemTabela(mensagem, erro = false) {
    if (!tbody) return;

    tbody.innerHTML = '';

    const linha = document.createElement('tr');
    const celula = document.createElement('td');

    celula.colSpan = 7;
    celula.textContent = mensagem;
    celula.style.textAlign = 'center';
    celula.style.padding = '20px';

    if (erro) celula.style.color = 'red';

    linha.appendChild(celula);
    tbody.appendChild(linha);
}

function renderizarTabela(infracoes) {
    tbody.innerHTML = '';

    if (!infracoes.length) {
        mostrarMensagemTabela('Nenhuma infração encontrada.');
        return;
    }

    infracoes.forEach(infracao => {
        const linha = document.createElement('tr');

        const valores = [
            infracao.codigo || '-',
            infracao.descricao || '-',
            infracao.categoria?.nome || '-',
            infracao.dispositivo_conduta || '-',
            formatarUFM(infracao.ufm_minima, infracao.ufm_maxima)
        ];

        valores.forEach(valor => {
            const celula = document.createElement('td');
            celula.textContent = valor;
            linha.appendChild(celula);
        });

        const celulaStatus = document.createElement('td');
        celulaStatus.textContent = infracao.ativo ? 'Ativa' : 'Inativa';
        linha.appendChild(celulaStatus);

        const celulaAcoes = document.createElement('td');

        celulaAcoes.appendChild(criarBotao(
            'visualizar',
            infracao.id_catalogo,
            'Visualizar',
            'fa-eye'
        ));

        if (podeGerenciar()) {
            celulaAcoes.appendChild(criarBotao(
                'editar',
                infracao.id_catalogo,
                'Editar',
                'fa-pen'
            ));

            celulaAcoes.appendChild(criarBotao(
                'status',
                infracao.id_catalogo,
                infracao.ativo ? 'Desativar' : 'Ativar',
                infracao.ativo ? 'fa-ban' : 'fa-check'
            ));
        }

        linha.appendChild(celulaAcoes);
        tbody.appendChild(linha);
    });
}

function formatarUFM(minima, maxima) {
    if (minima == null || maxima == null) return '-';

    return Number(minima) === Number(maxima)
        ? `${minima} UFM`
        : `${minima} a ${maxima} UFMs`;
}

function criarBotao(acao, id, texto, icone) {
    const botao = document.createElement('button');

    botao.type = 'button';
    botao.className = 'fiscal-button';
    botao.dataset.acao = acao;
    botao.dataset.id = id;
    botao.innerHTML = `<i class="fa-solid ${icone}"></i> ${texto}`;

    return botao;
}

function criarModal() {
    if (document.getElementById('modal-catalogo')) return;

    const modal = document.createElement('dialog');
    modal.id = 'modal-catalogo';

    modal.style.cssText = `
        width: min(700px, 95%);
        max-height: 90vh;
        overflow-y: auto;
        border: none;
        border-radius: 10px;
        padding: 25px;
        box-shadow: 0 10px 40px rgba(0,0,0,.25);
    `;

    document.body.appendChild(modal);
}

function abrirModalCatalogo(conteudo) {
    const modal = document.getElementById('modal-catalogo');

    modal.innerHTML = conteudo;

    modal.querySelector('[data-fechar]')?.addEventListener('click', () => {
        modal.close();
    });

    modal.showModal();
}

function visualizarInfracao(infracao) {
    abrirModalCatalogo(`
        <h2>Detalhes da Infração</h2>

        <p><strong>Código:</strong> ${escaparHTML(infracao.codigo)}</p>
        <p><strong>Descrição:</strong> ${escaparHTML(infracao.descricao)}</p>
        <p><strong>Categoria:</strong> ${escaparHTML(infracao.categoria?.nome || '-')}</p>

        <p><strong>Dispositivo legal da conduta:</strong></p>
        <p>${escaparHTML(infracao.dispositivo_conduta)}</p>

        <p><strong>Fundamentação legal:</strong></p>
        <p>${escaparHTML(infracao.fundamentacao_legal)}</p>

        <p><strong>UFM mínima:</strong> ${escaparHTML(infracao.ufm_minima)}</p>
        <p><strong>UFM máxima:</strong> ${escaparHTML(infracao.ufm_maxima)}</p>
        <p><strong>Situação:</strong> ${infracao.ativo ? 'Ativa' : 'Inativa'}</p>

        <div style="margin-top:20px;text-align:right">
            <button type="button" class="fiscal-button is-primary" data-fechar>
                Fechar
            </button>
        </div>
    `);
}

function editarInfracao(infracao) {
    const opcoesCategoria = categorias.map(categoria => `
        <option
            value="${categoria.id_categoria}"
            ${Number(categoria.id_categoria) === Number(infracao.fk_categoria) ? 'selected' : ''}
        >${escaparHTML(categoria.nome)}</option>
    `).join('');

    abrirModalCatalogo(`
        <h2>Editar Infração ${escaparHTML(infracao.codigo)}</h2>

        <form id="form-editar-infracao">
            <div class="fiscal-field">
                <label>Categoria</label>
                <select name="fk_categoria" required>
                    ${opcoesCategoria}
                </select>
            </div>

            <div class="fiscal-field">
                <label>Descrição</label>
                <textarea name="descricao" required rows="3">${escaparHTML(infracao.descricao)}</textarea>
            </div>

            <div class="fiscal-field">
                <label>Dispositivo legal da conduta</label>
                <textarea name="dispositivo_conduta" required rows="4">${escaparHTML(infracao.dispositivo_conduta)}</textarea>
            </div>

            <div class="fiscal-field">
                <label>Fundamentação legal</label>
                <textarea name="fundamentacao_legal" required rows="4">${escaparHTML(infracao.fundamentacao_legal)}</textarea>
            </div>

            <div class="fiscal-form-grid">
                <div class="fiscal-field">
                    <label>UFM mínima</label>
                    <input type="number" name="ufm_minima" min="1" step="1" required value="${Number(infracao.ufm_minima)}">
                </div>

                <div class="fiscal-field">
                    <label>UFM máxima</label>
                    <input type="number" name="ufm_maxima" min="1" step="1" required value="${Number(infracao.ufm_maxima)}">
                </div>
            </div>

            <div class="fiscal-form-actions" style="margin-top:20px">
                <button type="submit" class="fiscal-button is-primary">
                    Salvar alterações
                </button>

                <button type="button" class="fiscal-button" data-fechar>
                    Cancelar
                </button>
            </div>
        </form>
    `);

    document.getElementById('form-editar-infracao')
        .addEventListener('submit', async evento => {
            evento.preventDefault();

            const formulario = evento.currentTarget;
            const dados = new FormData(formulario);

            const payload = {
                fk_categoria: Number(dados.get('fk_categoria')),
                descricao: dados.get('descricao').trim(),
                dispositivo_conduta: dados.get('dispositivo_conduta').trim(),
                fundamentacao_legal: dados.get('fundamentacao_legal').trim(),
                ufm_minima: Number(dados.get('ufm_minima')),
                ufm_maxima: Number(dados.get('ufm_maxima'))
            };

            if (
                !payload.descricao ||
                !payload.dispositivo_conduta ||
                !payload.fundamentacao_legal ||
                !Number.isInteger(payload.ufm_minima) ||
                !Number.isInteger(payload.ufm_maxima) ||
                payload.ufm_minima < 1 ||
                payload.ufm_maxima < payload.ufm_minima
            ) {
                alert('Verifique os campos e informe uma faixa de UFM válida.');
                return;
            }

            try {
                await requisicao(`${API_CATALOGO}/${infracao.id_catalogo}`, {
                    method: 'PATCH',
                    body: JSON.stringify(payload)
                });

                document.getElementById('modal-catalogo').close();

                alert('Infração atualizada com sucesso.');

                await carregarInfracoes();

            } catch (erro) {
                alert(erro.message);
            }
        });
}

async function alterarStatus(infracao) {
    const novoStatus = !infracao.ativo;

    const acao = novoStatus ? 'ativar' : 'desativar';

    if (!confirm(`Deseja realmente ${acao} a infração ${infracao.codigo}?`)) {
        return;
    }

    try {
        await requisicao(`${API_CATALOGO}/${infracao.id_catalogo}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ ativo: novoStatus })
        });

        alert(`Infração ${novoStatus ? 'ativada' : 'desativada'} com sucesso.`);

        await carregarInfracoes();

    } catch (erro) {
        alert(erro.message);
    }
}
