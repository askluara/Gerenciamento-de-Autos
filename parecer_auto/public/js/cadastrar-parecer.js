(() => {
    const formBusca = document.getElementById('form-buscar-auto');
    const form = document.getElementById('form-cadastrar-parecer');
    const resumo = document.getElementById('card-resumo-auto');
    let autosCadastro = [];

    function possuiParecer(autoId, pareceres) {
        return pareceres.some(item => String(item.id_auto) === String(autoId));
    }

    function encerrado(auto) {
        const situacao = String(auto?.status_processo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
        return ['encerrado com multa', 'multa emitida', 'arquivado'].includes(situacao);
    }

    function formatarData(valor) {
        if (!valor) return '-';
        const data = String(valor).slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(data)
            ? data.split('-').reverse().join('/')
            : '-';
    }

    function situacaoDefesa(auto) {
        if (!auto?.defesa) return 'Não apresentada';
        if (auto.defesa.ativa === false) return 'Inativa';
        if (String(auto.status_processo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'defesa apresentada'
            && String(auto.defesa.status || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'aguardando defesa') {
            return 'Em Análise';
        }
        return auto.defesa.status || 'Defesa ativa';
    }

    function configurarDecisao(auto) {
        const select = document.getElementById('decisao');
        if (!select) return;

        if (auto?.parecer_decisao) {
            select.value = auto.parecer_decisao;
            select.disabled = true;
            Array.from(select.options).forEach(option => {
                option.disabled = Boolean(option.value) && option.value !== auto.parecer_decisao;
            });
        } else {
            select.value = '';
            select.disabled = false;
            Array.from(select.options).forEach(option => { option.disabled = false; });
        }

        const hint = select.parentElement?.querySelector('.fiscal-field-hint');
        if (hint) hint.textContent = auto?.parecer_motivo || 'Decisões disponíveis: Procedente ou Improcedente.';
    }

    function prepararSelecao(auto) {
        if (!auto?.parecer_elegivel) {
            if (window.abrirModal) window.abrirModal(auto?.parecer_motivo || 'Este auto ainda não pode receber parecer.', { titulo: 'Parecer indisponível' });
            resumo.hidden = true;
            return false;
        }

        document.getElementById('numero-auto').value = auto.numero_auto || auto.id_auto || '';
        document.getElementById('resumo-contribuinte').value = auto.nome_contribuinte || 'Não informado';
        document.getElementById('resumo-documento').value = auto.cpf || auto.cnpj || 'Não informado';
        document.getElementById('resumo-infracao').value = auto.descricao_infracao || auto.tipo_infracao || 'Não informada';
        document.getElementById('resumo-data-auto').value = formatarData(auto.data_auto);
        document.getElementById('resumo-local').value = auto.local_ocorrencia || auto.local || 'Não informado';
        document.getElementById('resumo-base-legal').value = auto.base_legal || 'Não informada';
        document.getElementById('resumo-status-auto').value = auto.status_processo || 'Não informado';
        document.getElementById('resumo-defesa').value = situacaoDefesa(auto);
        document.getElementById('resumo-prazo-defesa').value = formatarData(auto.prazo_defesa_ate);
        document.getElementById('resumo-decisaoesperada').value = auto.parecer_decisao || 'Não informada';
        document.getElementById('resumo-motivo').value = auto.parecer_motivo || 'Este auto está elegível para parecer.';
        document.getElementById('resumo-observacoes-defesa').value = auto.defesa?.observacoes || 'Nenhuma observação registrada.';
        document.getElementById('resumo-documento-defesa').value = auto.defesa?.documento_nome || 'Documento não informado.';
        resumo.hidden = false;
        form.dataset.autoId = auto.id_auto;
        configurarDecisao(auto);

        const fundamentacao = document.getElementById('fundamentacao');
        if (fundamentacao) {
            fundamentacao.value = auto.parecer_observacao || '';
        }
        document.getElementById('decisao').focus();
        return true;
    }

    async function renderizarListaCadastro(lista) {
        const tbody = document.getElementById('lista-autos-cadastro');
        const pareceres = await fetch('/api/pareceres', { credentials: 'include' }).then(resposta => resposta.ok ? resposta.json() : []);
        const registros = (lista || []).filter(auto =>
            !possuiParecer(auto.id_auto, pareceres)
            && !encerrado(auto)
        );
        document.getElementById('cadastro-autos-contador').textContent = `${registros.length} ${registros.length === 1 ? 'auto encontrado' : 'autos encontrados'}.`;
        if (!registros.length) {
            tbody.innerHTML = '<tr><td class="parecer-empty" colspan="8">Nenhum auto encontrado para consulta de parecer.</td></tr>';
            return;
        }

        tbody.innerHTML = registros.map(auto => {
            const data = auto.data_auto ? new Date(auto.data_auto + 'T12:00:00').toLocaleDateString('pt-BR') : '-';
            const defesa = situacaoDefesa(auto);
            const prazo = formatarData(auto.prazo_defesa_ate);
            const decisao = auto.parecer_decisao || '-';
            const defesaApresentada = auto.defesa
                ? `${defesa}${auto.defesa.data_envio ? `<small>Protocolo: ${formatarData(auto.defesa.data_envio)}</small>` : ''}`
                : 'Não apresentada';
            return `<tr data-auto-id="${auto.id_auto}" tabindex="0">
                <td class="parecer-table-code">${auto.numero_auto || auto.id_auto || '-'}</td>
                <td>${auto.nome_contribuinte || '-'}</td>
                <td>${auto.tipo_infracao || auto.descricao_infracao || '-'}</td>
                <td>${auto.status_processo || '-'}</td>
                <td>${defesaApresentada}</td>
                <td>${prazo}</td>
                <td>${decisao}</td>
                <td>${data}</td>
            </tr>`;
        }).join('');
    }

    async function carregarListaCadastro() {
        try {
            const resposta = await fetch('/api/autos', { credentials: 'include' });
            if (!resposta.ok) throw new Error('Não foi possível carregar os autos.');
            autosCadastro = await resposta.json();
            await renderizarListaCadastro(autosCadastro.slice(0, 100));
        } catch (error) {
            document.getElementById('lista-autos-cadastro').innerHTML = `<tr><td class="parecer-empty" colspan="6">${error.message}</td></tr>`;
        }
    }

    fetch('/api/verificar-sessao', { credentials: 'include' })
        .then(resposta => resposta.json())
        .then(sessao => {
            if (!['COORDENADOR', 'ADMINISTRADOR'].includes(sessao.usuario?.perfil)) {
                document.querySelector('main')?.remove();
                window.location.replace('/cadastro-parecer/pesquisar-pareceres.html');
            }
        }).catch(error => console.error('Não foi possível verificar a sessão:', error));

    formBusca?.addEventListener('submit', async event => {
        event.preventDefault();
        const numero = document.getElementById('numero-auto').value.trim();
        if (!numero) return;
        try {
            const resposta = await fetch(`/api/autos?numero=${encodeURIComponent(numero)}`, { credentials: 'include' });
            const autos = resposta.ok ? await resposta.json() : [];
            const auto = autos.find(item => String(item.numero_auto).toUpperCase() === numero.toUpperCase()) || autos[0];
            if (!auto) {
                if (window.abrirModal) await window.abrirModal('Nenhum auto foi encontrado com este número.', { titulo: 'Auto não encontrado' });
                return;
            }
            if (encerrado(auto)) {
                if (window.abrirModal) await window.abrirModal('Este auto está encerrado ou arquivado e não pode receber parecer.', { titulo: 'Auto encerrado' });
                resumo.hidden = true;
                return;
            }

            const pareceres = await fetch('/api/pareceres', { credentials: 'include' }).then(r => r.ok ? r.json() : []);
            if (pareceres.some(item => String(item.id_auto) === String(auto.id_auto))) {
                if (window.abrirModal) await window.abrirModal('Este auto já possui um parecer cadastrado.', { titulo: 'Parecer já cadastrado' });
                resumo.hidden = true;
                return;
            }

            prepararSelecao(auto);
        } catch (error) {
            console.error(error);
            if (window.abrirModal) await window.abrirModal('Não foi possível consultar o auto. Tente novamente.', { titulo: 'Erro na consulta' });
        }
    });

    document.getElementById('lista-autos-cadastro')?.addEventListener('click', event => {
        const linha = event.target.closest('tr[data-auto-id]');
        if (!linha) return;
        const auto = autosCadastro.find(item => String(item.id_auto) === linha.dataset.autoId);
        if (auto) prepararSelecao(auto);
    });

    document.getElementById('lista-autos-cadastro')?.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        const linha = event.target.closest('tr[data-auto-id]');
        if (!linha) return;
        const auto = autosCadastro.find(item => String(item.id_auto) === linha.dataset.autoId);
        if (auto) prepararSelecao(auto);
    });

    form?.addEventListener('submit', async event => {
        event.preventDefault();
        if (!form.dataset.autoId) {
            if (window.abrirModal) await window.abrirModal('Busque um auto antes de cadastrar o parecer.', { titulo: 'Auto não localizado' });
            return;
        }
        const decisao = document.getElementById('decisao').value;
        const observacao = document.getElementById('fundamentacao').value.trim();
        if (!decisao || !observacao) return;

        try {
            const resposta = await fetch('/api/pareceres', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id_auto: form.dataset.autoId, decisao, observacao })
            });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível cadastrar o parecer.');
            if (window.abrirModal) await window.abrirModal('Parecer cadastrado com sucesso.', { titulo: 'Ação concluída' });
            window.location.assign('/cadastro-parecer/pesquisar-pareceres.html');
        } catch (error) {
            if (window.abrirModal) await window.abrirModal(error.message, { titulo: 'Não foi possível gravar' });
        }
    });

    document.getElementById('cancelar-cadastro')?.addEventListener('click', () => {
        window.location.assign('/cadastro-parecer/pesquisar-pareceres.html');
    });

    document.getElementById('numero-auto')?.addEventListener('input', event => {
        const termo = event.target.value.trim().toLowerCase();
        void renderizarListaCadastro((autosCadastro || []).filter(auto =>
            !termo || String(auto.numero_auto || auto.id_auto || '').toLowerCase().includes(termo)
        ).slice(0, 100));
    });

    void carregarListaCadastro();
})();
