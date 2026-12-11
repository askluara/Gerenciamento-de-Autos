(function () {
    const CACHE_KEY = 'sigai-sidebar-permissions-v2';
    const grupos = [
        ['Autos de Infração', null, [
            ['/home', 'Dashboard', 'fa-house', 'dashboard'],
            ['/autos-ui/', 'Autos', 'fa-file-lines', 'autos']
        ]],
        ['Fiscais', 'fiscais', [
            ['/cadastro-fiscal/Cadastro-fiscal.html', 'Cadastrar Fiscal', 'fa-user-plus', 'cadastrar'],
            ['/cadastro-fiscal/pesquisar-fiscal.html', 'Pesquisar Fiscais', 'fa-user-gear', 'pesquisar'],
            ['/cadastro-fiscal/editar-fiscal.html', 'Editar/Inativar', 'fa-user-pen', 'editar']
        ]],
        ['Infrações', 'infracoes', [
            ['/cadastro-infracao/cadastrar_infracao.html', 'Cadastrar Infração', 'fa-triangle-exclamation', 'cadastrar-infracao'],
            ['/cadastro-infracao/pesquisar_infracao.html', 'Pesquisar Infrações', 'fa-shield-halved', 'pesquisar-infracao']
        ]],
        ['Contribuintes', 'contribuintes', [
            ['/cadastro-contribuinte/cadastrar_contribuinte.html', 'Cadastrar Contribuinte', 'fa-address-card', 'cadastrar-contribuinte'],
            ['/cadastro-contribuinte/pesquisar_contribuinte.html', 'Pesquisar Contribuintes', 'fa-magnifying-glass', 'pesquisar-contribuinte'],
            ['/cadastro-contribuinte/editar_excluir_contribuinte.html', 'Editar / Excluir', 'fa-user-pen', 'editar-contribuinte']
        ]],
        ['Gerenciar Defesa', 'defesas', [
            ['/cadastro-defesa/registrar', 'Registrar Defesa', 'fa-file-circle-plus', 'registrar-defesa'],
            ['/cadastro-defesa/gerenciar', 'Gerenciar Defesas', 'fa-folder-open', 'gerenciar-defesas']
        ]],
        ['Multas', 'infracoes', [
            ['/gerenciar-multa/multas.html', 'Gestão de Multas', 'fa-file-invoice-dollar', 'gerenciar-multa']
        ]]
    ];

    function lerPermissoesEmCache() {
        try {
            const cache = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
            const permissoes = cache?.permissoes;
            if (typeof permissoes?.fiscais === 'boolean' && typeof permissoes?.infracoes === 'boolean' && typeof permissoes?.contribuintes === 'boolean') {
                return permissoes;
            }
        } catch (error) {
            try { sessionStorage.removeItem(CACHE_KEY); } catch {}
        }
        return { fiscais: false, infracoes: false, contribuintes: false };
    }

    function renderizarMenu(aside, page, permissoes) {
        const gruposPermitidos = grupos.filter(([, permissao]) => !permissao || permissoes[permissao]);
        aside.querySelector('.sidebar-nav').innerHTML = gruposPermitidos.map(([titulo, , links]) => {
            const lista = `<ul class="sidebar-menu">${links.map(([url, nome, icone, chave]) =>
                `<li><a href="${url}" ${page === chave ? 'class="active" aria-current="page"' : ''}><span class="sidebar-icon"><i class="${icone.includes(' ') ? icone : `fa-solid ${icone}`}" aria-hidden="true"></i></span>${nome}</a></li>`
            ).join('')}</ul>`;

            if (titulo === 'Fiscais') {
                const aberto = links.some(([, , , chave]) => chave === page);
                return `<details class="sidebar-section sidebar-admin" ${aberto ? 'open' : ''}><summary class="sidebar-section-title">Administração<i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary><div class="sidebar-subsection-title">Fiscais</div>${lista}</details>`;
            }

            return `<div class="sidebar-section"><div class="sidebar-section-title">${titulo}</div>${lista}</div>`;
        }).join('');
    }

    function mount(target, page) {
        if (!target) return;

        const aside = document.createElement('aside');
        aside.className = 'sidebar';
        aside.setAttribute('aria-label', 'Navegação principal');
        aside.innerHTML = '<div class="sidebar-header"><span>SIGAI - Autos de Infração </span><button class="sidebar-toggle" type="button" aria-label="Abrir menu" aria-expanded="false"><i class="fa-solid fa-bars" aria-hidden="true"></i></button></div><nav class="sidebar-nav"></nav>';

        let permissoesAtuais = lerPermissoesEmCache();
        renderizarMenu(aside, page, permissoesAtuais);
        target.prepend(aside);

        const toggle = aside.querySelector('.sidebar-toggle');
        toggle.addEventListener('click', () => {
            const aberto = aside.classList.toggle('active');
            toggle.setAttribute('aria-expanded', String(aberto));
        });

        const launcher = document.createElement('button');
        launcher.className = 'sidebar-launcher';
        launcher.type = 'button';
        launcher.setAttribute('aria-label', 'Abrir navegação');
        launcher.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        launcher.addEventListener('click', () => {
            aside.classList.add('active');
            toggle.setAttribute('aria-expanded', 'true');
        });
        document.body.appendChild(launcher);

        fetch('/api/verificar-sessao', { credentials: 'include' })
            .then(resposta => {
                if (!resposta.ok) throw new Error(`Erro HTTP: ${resposta.status}`);
                return resposta.json();
            })
            .then(sessao => {
                if (!sessao.logado) {
                    try { sessionStorage.removeItem(CACHE_KEY); } catch {}
                    return;
                }
                const permissoes = sessao.permissoes || { fiscais: false, infracoes: false, contribuintes: false };
                try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ permissoes })); } catch {}
                if (permissoes.fiscais !== permissoesAtuais.fiscais || permissoes.infracoes !== permissoesAtuais.infracoes || permissoes.contribuintes !== permissoesAtuais.contribuintes || permissoes.defesas !== permissoesAtuais.defesas) {
                    permissoesAtuais = permissoes;
                    renderizarMenu(aside, page, permissoesAtuais);
                }
            })
            .catch(error => console.error('Não foi possível atualizar as permissões do menu:', error));

        return aside;
    }

    window.SIGAISidebar = { mount };

    if (!document.body.dataset.fiscalPage) {
        const target = document.querySelector('.container-main') || document.body;
        const page = document.body.dataset.currentPage || (location.pathname === '/home' ? 'dashboard' : '');
        const existing = document.querySelector('.sidebar');
        if (existing) existing.remove();
        mount(target, page);
    }
})();