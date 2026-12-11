// =========================================================
// ESTADO DA PÁGINA
// =========================================================
let autosPendentes = [];
let todasMultas = [];
let autoSelecionado = null;
let multaSelecionada = null;
const VALOR_UFM_REAIS = 29.00;

// =========================================================
// INICIALIZAÇÃO E VALIDAÇÃO DE SESSÃO
// =========================================================
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const respostaSessao = await fetch('/api/verificar-sessao', { credentials: 'include' });
        if (!respostaSessao.ok) throw new Error(`Erro HTTP: ${respostaSessao.status}`);

        const dados = await respostaSessao.json();
        if (!dados.logado) {
            window.location.href = '/';
            return;
        }

        const matricula = dados.usuario?.login || 'Usuário';
        const perfil = dados.usuario?.perfil || 'Cargo';

        const elNome = document.getElementById('nome-usuario');
        const elAvatar = document.getElementById('avatar-letra');
        const elCargo = document.getElementById('cargo-usuario');

        if (elNome) elNome.innerText = matricula;
        if (elAvatar) elAvatar.innerText = perfil.charAt(0).toUpperCase();
        if (elCargo) elCargo.innerText = perfil;
    } catch (error) {
        console.error('Erro na sessão:', error.message);
        window.location.href = '/';
        return;
    }

    configurarAbas();
    configurarEventos();
});

window.addEventListener('load', () => {
    setTimeout(() => {
        carregarPendentes();
        carregarMultas();
    }, 400);
});

// =========================================================
// UTILITÁRIOS DE FORMATAÇÃO E NOTIFICAÇÃO
// =========================================================
function formatarMoeda(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarData(dataStr) {
    if (!dataStr) return '-';
    const partes = String(dataStr).split('T')[0].split('-');
    if (partes.length !== 3) return dataStr;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function dataMaisDias(dias) {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return d.toISOString().split('T')[0];
}

function notificarSucesso(msg) {
    if (typeof abrirModal === 'function') {
        abrirModal(msg);
    } else {
        alert(msg);
    }
}

function notificarErro(msg) {
    if (typeof abrirModal === 'function') {
        abrirModal(msg);
    } else {
        alert(msg);
    }
}

// =========================================================
// ABAS
// =========================================================
function ativarAba(nomeAba) {
    const botoes = document.querySelectorAll('.multas-tab');
    const abaPendentes = document.getElementById('aba-pendentes');
    const abaEmitidas = document.getElementById('aba-emitidas');

    botoes.forEach(b => b.classList.toggle('is-active', b.dataset.tab === nomeAba));
    if (abaPendentes) abaPendentes.hidden = nomeAba !== 'pendentes';
    if (abaEmitidas) abaEmitidas.hidden = nomeAba !== 'emitidas';
}

function configurarAbas() {
    document.querySelectorAll('.multas-tab').forEach(btn => {
        btn.addEventListener('click', () => ativarAba(btn.dataset.tab));
    });
}

// =========================================================
// ABA 1: AUTOS PENDENTES DE MULTA
// =========================================================
async function carregarPendentes() {
    const tbody = document.getElementById('tabela-pendentes');
    try {
        const resp = await fetch('/api/multas/pendentes', { credentials: 'include' });
        if (!resp.ok) throw new Error('Erro ao carregar autos pendentes');
        autosPendentes = await resp.json();
        renderizarPendentes(autosPendentes);
    } catch (erro) {
        console.error(erro);
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: red;">Erro ao carregar autos pendentes.</td></tr>';
        }
    }
}

function renderizarPendentes(lista) {
    const tbody = document.getElementById('tabela-pendentes');
    if (!tbody) return;

    tbody.innerHTML = '';
    autoSelecionado = null;
    document.getElementById('painel-emissao').hidden = true;

    if (!lista || lista.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 20px;">Nenhum auto pendente para emissão de multa.</td></tr>';
        return;
    }

    lista.forEach(auto => {
        const possuiFaixaVariavel =
            auto.ufm_minima !== null &&
            auto.ufm_maxima !== null &&
            auto.ufm_minima !== auto.ufm_maxima;

        const textoUfm = possuiFaixaVariavel
            ? `${auto.ufms} <small style="color: #64748b;">(${auto.ufm_minima} a ${auto.ufm_maxima})</small>`
            : `${auto.ufms}`;

        const tr = document.createElement('tr');
        tr.dataset.id = auto.id_auto;
        tr.innerHTML = `
            <td><strong>${auto.numero_auto}</strong></td>
            <td>${auto.contribuinte}</td>
            <td>${auto.descricao_infracao}</td>
            <td>${textoUfm}</td>
            <td><strong>${formatarMoeda(auto.valor_calculado)}</strong></td>
            <td>${auto.status_processo || '-'}</td>
        `;
        tr.addEventListener('click', () => selecionarAuto(auto));
        tbody.appendChild(tr);
    });
}

function selecionarAuto(auto) {
    autoSelecionado = auto;
    document.querySelectorAll('#tabela-pendentes tr[data-id]').forEach(tr => {
        tr.classList.toggle('is-selected', tr.dataset.id === String(auto.id_auto));
    });

    const inputUfms = document.getElementById('input-ufms-emissao');
    const inputValor = document.getElementById('input-valor-emissao');
    const infoFaixa = document.getElementById('faixa-ufm-info');

    const possuiFaixa = auto.ufm_minima !== null && auto.ufm_maxima !== null;
    let ufmsIniciais = Number(auto.ufms || 0);

    if (possuiFaixa) {
        ufmsIniciais = ufmsIniciais > 0 ? ufmsIniciais : Number(auto.ufm_minima);
        inputUfms.min = auto.ufm_minima;
        inputUfms.max = auto.ufm_maxima;
        inputUfms.value = ufmsIniciais;

        infoFaixa.textContent = auto.ufm_minima === auto.ufm_maxima
            ? `Penalidade fixa prevista no catálogo: ${auto.ufm_minima} UFM(s) × R$ 29,00.`
            : `Faixa legal permitida pela infração: ${auto.ufm_minima} a ${auto.ufm_maxima} UFMs (1 UFM = R$ 29,00).`;
    } else {
        inputUfms.min = 1;
        inputUfms.removeAttribute('max');
        inputUfms.value = ufmsIniciais > 0 ? ufmsIniciais : '';
        infoFaixa.textContent = 'Auto sem faixa de catálogo — informe a quantidade inteira de UFMs (1 UFM = R$ 29,00).';
    }

    document.getElementById('auto-selecionado-label').textContent =
        `Auto selecionado: ${auto.numero_auto} — ${auto.contribuinte}`;
    inputValor.value = (ufmsIniciais * VALOR_UFM_REAIS).toFixed(2);
    document.getElementById('input-vencimento-emissao').value = dataMaisDias(30);
    document.getElementById('painel-emissao').hidden = false;
}

async function emitirMulta() {
    if (!autoSelecionado) return;

    const ufmsRaw = document.getElementById('input-ufms-emissao').value;
    const data_vencimento = document.getElementById('input-vencimento-emissao').value;

    const possuiFaixa = autoSelecionado.ufm_minima !== null && autoSelecionado.ufm_maxima !== null;
    const ufms = ufmsRaw !== '' ? Number(ufmsRaw) : null;

    if (!Number.isInteger(ufms) || ufms < 1) {
        notificarErro('Informe uma quantidade inteira de UFMs maior ou igual a 1.');
        return;
    }

    if (possuiFaixa && (ufms < autoSelecionado.ufm_minima || ufms > autoSelecionado.ufm_maxima)) {
        notificarErro(`Informe um número inteiro de UFMs entre ${autoSelecionado.ufm_minima} e ${autoSelecionado.ufm_maxima}.`);
        return;
    }

    if (!data_vencimento) {
        notificarErro('Informe a data de vencimento da multa.');
        return;
    }

    try {
        const resp = await fetch('/api/multas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                fk_auto_infracao_id_auto: autoSelecionado.id_auto,
                ufms,
                data_vencimento
            })
        });

        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.mensagem || 'Erro ao emitir multa.');
        }

        await carregarPendentes();
        await carregarMultas();
        ativarAba('emitidas');
        notificarSucesso('Multa emitida com sucesso!');
    } catch (erro) {
        console.error(erro);
        notificarErro(`❌ ${erro.message}`);
    }
}

// =========================================================
// ABA 2: MULTAS EMITIDAS
// =========================================================
async function carregarMultas() {
    const tbody = document.getElementById('tabela-multas');
    try {
        const resp = await fetch('/api/multas', { credentials: 'include' });
        if (!resp.ok) throw new Error('Erro ao carregar multas');
        todasMultas = await resp.json();
        renderizarMultas(todasMultas);
    } catch (erro) {
        console.error(erro);
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: red;">Erro ao carregar multas emitidas.</td></tr>';
        }
    }
}

function renderizarMultas(lista) {
    const tbody = document.getElementById('tabela-multas');
    if (!tbody) return;

    tbody.innerHTML = '';
    multaSelecionada = null;
    document.getElementById('painel-acoes-multa').hidden = true;

    if (!lista || lista.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 20px;">Nenhuma multa encontrada.</td></tr>';
        return;
    }

    lista.forEach(multa => {
        const statusNorm = (multa.status || 'Emitida').toLowerCase();
        const classeBadge = statusNorm === 'paga'
            ? 'status-paga'
            : statusNorm === 'cancelada'
                ? 'status-cancelada'
                : 'status-emitida';

        const possuiFaixaVariavel =
            multa.ufm_minima !== null &&
            multa.ufm_maxima !== null &&
            multa.ufm_minima !== multa.ufm_maxima;

        const textoUfm = possuiFaixaVariavel
            ? `${multa.ufms} <small style="color: #64748b;">(${multa.ufm_minima} a ${multa.ufm_maxima})</small>`
            : `${multa.ufms ?? '-'}`;

        const tr = document.createElement('tr');
        tr.dataset.id = multa.id_multa;
        tr.innerHTML = `
            <td><strong>${multa.id_multa}</strong></td>
            <td>${multa.numero_auto || '-'}</td>
            <td>${multa.contribuinte || '-'}</td>
            <td>${textoUfm}</td>
            <td><strong>${formatarMoeda(multa.valor)}</strong></td>
            <td>${formatarData(multa.data_emissao)}</td>
            <td>${formatarData(multa.data_vencimento)}</td>
            <td><span class="status-badge ${classeBadge}">${multa.status || 'Emitida'}</span></td>
        `;
        tr.addEventListener('click', () => selecionarMulta(multa));
        tbody.appendChild(tr);
    });
}

function selecionarMulta(multa) {
    multaSelecionada = multa;
    document.querySelectorAll('#tabela-multas tr[data-id]').forEach(tr => {
        tr.classList.toggle('is-selected', tr.dataset.id === String(multa.id_multa));
    });

    const statusAtual = multa.status || 'Emitida';
    const isEmitida = statusAtual === 'Emitida';

    document.getElementById('multa-selecionada-label').textContent =
        `Selecionada: ${multa.id_multa} (Auto ${multa.numero_auto}) — ${multa.contribuinte} | Status: ${statusAtual}`;

    const avisoBloqueio = document.getElementById('multa-bloqueada-info');
    if (avisoBloqueio) {
        avisoBloqueio.hidden = isEmitida;
        avisoBloqueio.textContent = isEmitida
            ? ''
            : `Esta multa está com status "${statusAtual}" e não pode mais ser editada, paga ou cancelada.`;
    }

    document.getElementById('btn-marcar-paga').hidden = !isEmitida;
    document.getElementById('btn-abrir-edicao-multa').hidden = !isEmitida;
    document.getElementById('btn-abrir-cancelamento-multa').hidden = !isEmitida;

    document.getElementById('form-edicao-multa').hidden = true;
    document.getElementById('form-cancelamento-multa').hidden = true;
    document.getElementById('painel-acoes-multa').hidden = false;
}

async function atualizarMulta(payload, mensagemSucesso) {
    if (!multaSelecionada) return;

    if ((multaSelecionada.status || 'Emitida') !== 'Emitida') {
        notificarErro(`Não é possível alterar uma multa com status "${multaSelecionada.status}".`);
        return;
    }

    try {
        const resp = await fetch(`/api/multas/${multaSelecionada.id_multa}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload)
        });

        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.mensagem || 'Erro ao atualizar multa.');
        }

        await carregarMultas();
        await carregarPendentes();
        notificarSucesso(mensagemSucesso);
    } catch (erro) {
        console.error(erro);
        notificarErro(`❌ ${erro.message}`);
    }
}

// =========================================================
// EVENTOS DOS BOTÕES E FILTROS
// =========================================================
function configurarEventos() {
    // Emissão
    document.getElementById('btn-confirmar-emissao')?.addEventListener('click', emitirMulta);
    document.getElementById('btn-cancelar-selecao-auto')?.addEventListener('click', () => {
        autoSelecionado = null;
        document.querySelectorAll('#tabela-pendentes tr').forEach(tr => tr.classList.remove('is-selected'));
        document.getElementById('painel-emissao').hidden = true;
    });

    document.getElementById('input-ufms-emissao')?.addEventListener('input', (e) => {
        const qtd = Number(e.target.value || 0);
        const inputValor = document.getElementById('input-valor-emissao');
        if (inputValor && qtd >= 0) {
            inputValor.value = (qtd * VALOR_UFM_REAIS).toFixed(2);
        }
    });

    // Filtros da tabela de multas
    document.getElementById('form-filtro-multas')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const texto = (document.getElementById('filtro-texto-multa')?.value || '').toLowerCase().trim();
        const status = (document.getElementById('filtro-status-multa')?.value || '').toLowerCase().trim();

        const filtradas = todasMultas.filter(m => {
            const alvoTexto = `${m.id_multa} ${m.numero_auto} ${m.contribuinte}`.toLowerCase();
            const statusMulta = (m.status || 'emitida').toLowerCase();
            return alvoTexto.includes(texto) && (!status || statusMulta === status);
        });
        renderizarMultas(filtradas);
    });

    document.getElementById('btn-limpar-filtro-multa')?.addEventListener('click', () => {
        document.getElementById('form-filtro-multas').reset();
        renderizarMultas(todasMultas);
    });

    // Visualizar / Imprimir DAM
    document.getElementById('btn-visualizar-dam')?.addEventListener('click', () => {
        if (!multaSelecionada) return;
        abrirVisualizacaoDAM(multaSelecionada);
    });

    // Marcar como Paga
    document.getElementById('btn-marcar-paga')?.addEventListener('click', () => {
        atualizarMulta({ status: 'Paga' }, 'Multa marcada como Paga!');
    });

    // Abrir Edição
    document.getElementById('btn-abrir-edicao-multa')?.addEventListener('click', () => {
        if (!multaSelecionada || (multaSelecionada.status || 'Emitida') !== 'Emitida') return;
        document.getElementById('form-cancelamento-multa').hidden = true;

        const inputUfms = document.getElementById('edit-ufms-multa');
        const inputValor = document.getElementById('edit-valor-multa');
        const infoFaixa = document.getElementById('edit-faixa-ufm-info');

        const possuiFaixa = multaSelecionada.ufm_minima !== null && multaSelecionada.ufm_maxima !== null;
        const ufmsAtuais = Number(multaSelecionada.ufms || 0);

        if (possuiFaixa) {
            const ufmsIniciais = Number.isInteger(ufmsAtuais) && ufmsAtuais > 0
                ? ufmsAtuais
                : Number(multaSelecionada.ufm_minima);

            inputUfms.min = multaSelecionada.ufm_minima;
            inputUfms.max = multaSelecionada.ufm_maxima;
            inputUfms.value = ufmsIniciais;
            inputValor.value = (ufmsIniciais * VALOR_UFM_REAIS).toFixed(2);

            infoFaixa.textContent = multaSelecionada.ufm_minima === multaSelecionada.ufm_maxima
                ? `Penalidade fixa prevista no catálogo: ${multaSelecionada.ufm_minima} UFM(s) × R$ 29,00.`
                : `Faixa legal permitida pela infração: ${multaSelecionada.ufm_minima} a ${multaSelecionada.ufm_maxima} UFMs (1 UFM = R$ 29,00).`;
        } else {
            const ufmsIniciais = ufmsAtuais > 0 ? Math.max(1, Math.round(ufmsAtuais)) : 1;
            inputUfms.min = 1;
            inputUfms.removeAttribute('max');
            inputUfms.value = ufmsIniciais;
            inputValor.value = (ufmsIniciais * VALOR_UFM_REAIS).toFixed(2);

            infoFaixa.textContent = 'Multa legada sem faixa de catálogo — informe a quantidade inteira de UFMs (1 UFM = R$ 29,00).';
        }

        document.getElementById('edit-vencimento-multa').value = (multaSelecionada.data_vencimento || '').split('T')[0];
        document.getElementById('form-edicao-multa').hidden = false;
    });

    document.getElementById('edit-ufms-multa')?.addEventListener('input', (e) => {
        const qtd = Number(e.target.value || 0);
        const inputValor = document.getElementById('edit-valor-multa');
        if (inputValor && qtd >= 0) {
            inputValor.value = (qtd * VALOR_UFM_REAIS).toFixed(2);
        }
    });

    document.getElementById('btn-salvar-edicao-multa')?.addEventListener('click', () => {
        if (!multaSelecionada) return;

        const ufmsRaw = document.getElementById('edit-ufms-multa').value;
        const data_vencimento = document.getElementById('edit-vencimento-multa').value;

        const possuiFaixa = multaSelecionada.ufm_minima !== null && multaSelecionada.ufm_maxima !== null;
        const ufms = ufmsRaw !== '' ? Number(ufmsRaw) : null;

        if (!Number.isInteger(ufms) || ufms < 1) {
            notificarErro('Informe uma quantidade inteira de UFMs maior ou igual a 1.');
            return;
        }

        if (possuiFaixa && (ufms < multaSelecionada.ufm_minima || ufms > multaSelecionada.ufm_maxima)) {
            notificarErro(`Informe um número inteiro de UFMs entre ${multaSelecionada.ufm_minima} e ${multaSelecionada.ufm_maxima}.`);
            return;
        }

        if (!data_vencimento) {
            notificarErro('Informe uma data de vencimento válida.');
            return;
        }

        atualizarMulta(
            { ufms, data_vencimento },
            'Multa atualizada com sucesso!'
        );
    });

    // Abrir Cancelamento
    document.getElementById('btn-abrir-cancelamento-multa')?.addEventListener('click', () => {
        if (!multaSelecionada || (multaSelecionada.status || 'Emitida') !== 'Emitida') return;
        document.getElementById('form-edicao-multa').hidden = true;
        document.getElementById('input-motivo-cancelamento').value = multaSelecionada.motivo_cancelamento || '';
        document.getElementById('form-cancelamento-multa').hidden = false;
    });

    document.getElementById('btn-confirmar-cancelamento')?.addEventListener('click', () => {
        const motivo = document.getElementById('input-motivo-cancelamento').value.trim();
        atualizarMulta(
            { status: 'Cancelada', motivo_cancelamento: motivo || 'Cancelada pelo administrador' },
            'Multa cancelada e auto devolvido para julgamento.'
        );
    });
}

// =========================================================
// VISUALIZAÇÃO / IMPRESSÃO DO DAM (PDF)
// =========================================================
function abrirVisualizacaoDAM(multa) {
    const numLimpo = String(multa.id_multa || '000').replace(/\D/g, '').padStart(6, '0');
    const linhaDigitavel = `81660000000-4 ${numLimpo}0001-2 20260000000-8 00000000000-1`;

    const janela = window.open('', '_blank', 'width=850,height=700');
    if (!janela) {
        notificarErro('Permita pop-ups no navegador para visualizar o DAM.');
        return;
    }

    janela.document.write(`
        <!DOCTYPE html>
        <html lang="pt-br">
        <head>
            <meta charset="UTF-8">
            <title>DAM - ${multa.id_multa}</title>
            <style>
                body { font-family: Arial, sans-serif; color: #1e293b; padding: 30px; max-width: 780px; margin: 0 auto; }
                .dam-box { border: 2px solid #0f172a; border-radius: 6px; padding: 24px; }
                .dam-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
                .dam-header h1 { font-size: 18px; margin: 0; text-transform: uppercase; }
                .dam-header p { font-size: 12px; margin: 4px 0 0; color: #475569; }
                .dam-tag { font-size: 14px; font-weight: bold; border: 1px solid #0f172a; padding: 6px 12px; border-radius: 4px; }
                .dam-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
                .dam-field { border: 1px solid #cbd5e1; padding: 10px; border-radius: 4px; }
                .dam-field span { display: block; font-size: 11px; text-transform: uppercase; color: #64748b; margin-bottom: 4px; }
                .dam-field strong { font-size: 14px; }
                .dam-valor { background: #f8fafc; border: 2px solid #0f172a; }
                .dam-valor strong { font-size: 18px; color: #0f172a; }
                .dam-barcode-area { border-top: 2px dashed #64748b; margin-top: 20px; padding-top: 16px; text-align: center; }
                .linha-digitavel { font-family: monospace; font-size: 15px; letter-spacing: 1px; margin-bottom: 12px; font-weight: bold; }
                .barcode-bars { height: 50px; background: repeating-linear-gradient(90deg, #000 0, #000 2px, #fff 2px, #fff 4px, #000 4px, #000 7px, #fff 7px, #fff 9px); width: 85%; margin: 0 auto 10px; }
                .acoes-print { text-align: center; margin-top: 20px; }
                .btn-print { background: #1d4ed8; color: #fff; border: none; padding: 10px 22px; border-radius: 6px; font-size: 14px; cursor: pointer; font-weight: bold; }
                @media print { .acoes-print { display: none; } body { padding: 0; } }
            </style>
        </head>
        <body>
            <div class="dam-box">
                <div class="dam-header">
                    <div>
                        <h1>Prefeitura Municipal de Vitória da Conquista</h1>
                        <p>Gerência de Posturas • Documento de Arrecadação Municipal (DAM)</p>
                    </div>
                    <div class="dam-tag">${multa.id_multa}</div>
                </div>

                <div class="dam-grid">
                    <div class="dam-field">
                        <span>Contribuinte / Autuado</span>
                        <strong>${multa.contribuinte || 'Não informado'}</strong>
                    </div>
                    <div class="dam-field">
                        <span>CPF / CNPJ</span>
                        <strong>${multa.documento || 'N/A'}</strong>
                    </div>
                    <div class="dam-field">
                        <span>Nº do Auto de Infração</span>
                        <strong>${multa.numero_auto || '-'}</strong>
                    </div>
                    <div class="dam-field">
                        <span>Status da Multa</span>
                        <strong>${multa.status || 'Emitida'}</strong>
                    </div>
                    <div class="dam-field">
                        <span>Data de Emissão</span>
                        <strong>${formatarData(multa.data_emissao)}</strong>
                    </div>
                    <div class="dam-field">
                        <span>Data de Vencimento</span>
                        <strong>${formatarData(multa.data_vencimento)}</strong>
                    </div>
                    <div class="dam-field dam-valor" style="grid-column: span 2;">
                        <span>Valor Total a Pagar</span>
                        <strong>${formatarMoeda(multa.valor)}</strong>
                    </div>
                </div>

                <div class="dam-barcode-area">
                    <div class="linha-digitavel">${linhaDigitavel}</div>
                    <div class="barcode-bars"></div>
                    <small>Documento gerado eletronicamente pelo SIGAI — Válido para apresentação e pagamento na rede conveniada.</small>
                </div>
            </div>

            <div class="acoes-print">
                <button class="btn-print" onclick="window.print()">Imprimir / Salvar em PDF</button>
            </div>
        </body>
        </html>
    `);
    janela.document.close();
}