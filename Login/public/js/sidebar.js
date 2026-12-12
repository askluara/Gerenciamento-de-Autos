(function () {
    const CACHE_KEY = 'sigai-sidebar-permissions-v6';
    const semPermissoes = { fiscais: false, contribuintes: false, infracoes: false, pareceres: false, multas: false, defesas: false };
    const grupos = [
        ['Autos de Infração', null, [
            ['/home', 'Dashboard', 'fa-house', 'dashboard'],
            ['/autos-ui/#cadastrar', 'Cadastrar Auto', 'fa-file-circle-plus', 'cadastrar-auto', ['FISCAL', 'ADMINISTRADOR']],
            ['/autos-ui/', 'Pesquisar Autos', 'fa-magnifying-glass', 'autos', ['FISCAL', 'COORDENADOR', 'ADMINISTRADOR']]
        ]],
        ['Administração', null, [
            ['Fiscais', 'fiscais', [
                ['/cadastro-fiscal/Cadastro-fiscal.html', 'Cadastrar Fiscal', 'fa-user-plus', 'cadastrar'],
                ['/cadastro-fiscal/pesquisar-fiscal.html', 'Pesquisar Fiscais', 'fa-user-gear', 'pesquisar'],
                ['/cadastro-fiscal/editar-fiscal.html', 'Editar/Inativar', 'fa-user-pen', 'editar']
            ]],
            ['Contribuintes', 'contribuintes', [
                ['/cadastro-contribuinte/cadastrar_contribuinte.html', 'Cadastrar Contribuinte', 'fa-user-plus', 'cadastrar-contribuinte'],
                ['/cadastro-contribuinte/pesquisar_contribuinte.html', 'Pesquisar Contribuintes', 'fa-magnifying-glass', 'pesquisar-contribuinte'],
                ['/cadastro-contribuinte/editar_excluir_contribuinte.html', 'Gerenciar Contribuintes', 'fa-user-pen', 'editar-contribuinte', ['ADMINISTRADOR']]
            ]]
        ]],
        ['Infrações', 'infracoes', [
            ['/cadastro-infracao/cadastrar_infracao.html', 'Cadastrar Infração', 'fa-triangle-exclamation', 'cadastrar-infracao'],
            ['/cadastro-infracao/pesquisar_infracao.html', 'Pesquisar Infrações', 'fa-shield-halved', 'pesquisar-infracao']
        ]],
        ['Parecer do Auto', 'pareceres', [
            ['/cadastro-parecer/pesquisar-pareceres.html', 'Pesquisar Parecer do Auto', 'fa-file-lines', 'pesquisar-parecer'],
            ['/cadastro-parecer/cadastrar-parecer.html', 'Cadastrar Parecer do Auto', 'fa-file-circle-plus', 'cadastrar-parecer', ['COORDENADOR', 'ADMINISTRADOR']],
            ['/cadastro-parecer/editar-parecer.html', 'Editar Parecer do Auto', 'fa-pen-to-square', 'editar-parecer', ['COORDENADOR', 'ADMINISTRADOR']],
            ['/cadastro-parecer/cancelar-parecer.html', 'Excluir Parecer do Auto', 'fa-trash', 'cancelar-parecer', ['COORDENADOR', 'ADMINISTRADOR']]
        ]],
        ['Gerenciar Defesa', 'defesas', [
            ['/cadastro-defesa/registrar', 'Registrar Defesa', 'fa-file-circle-plus', 'registrar-defesa'],
            ['/cadastro-defesa/gerenciar', 'Gerenciar Defesas', 'fa-folder-open', 'gerenciar-defesas']
        ]],
        ['Multas', 'multas', [
            ['/gerenciar-multa/multas.html', 'Gestão de Multas', 'fa-file-invoice-dollar', 'gerenciar-multa']
        ]]
    ];

    let perfilEmCache = '';

    function lerPermissoesEmCache() {
        try {
            const cache = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
            const permissoes = cache?.permissoes;
            if (Object.keys(semPermissoes).every(chave => typeof permissoes?.[chave] === 'boolean')) {
                perfilEmCache = cache?.perfil || '';
                return permissoes;
            }
        } catch (error) {
            try { sessionStorage.removeItem(CACHE_KEY); } catch {}
        }
        return semPermissoes;
    }

    function renderizarLinks(links, page) {
        const visiveis = links.filter(([, , , , perfis]) => !perfis || perfis.includes(perfilEmCache));
        return `<ul class="sidebar-menu">${visiveis.map(([url, nome, icone, chave]) => {
            const classeAtiva = page === chave ? 'class="active" aria-current="page"' : '';
            return `<li><a href="${url}" ${classeAtiva}><span class="sidebar-icon"><i class="fa-solid ${icone}" aria-hidden="true"></i></span>${nome}</a></li>`;
        }).join('')}</ul>`;
    }

    function renderizarMenu(aside, page, permissoes) {
        const nav = aside.querySelector('.sidebar-nav');
        const administracaoAberta = nav.querySelector('.sidebar-admin')?.open;
        nav.innerHTML = grupos.map(([titulo, permissao, itens]) => {
            if (permissao && !permissoes[permissao]) return '';
            if (titulo === 'Administração') {
                const secoes = itens.filter(([, chave]) => permissoes[chave]);
                if (!secoes.length) return '';
                const aberto = administracaoAberta || secoes.some(([, , links]) => links.some(([, , , chave]) => chave === page));
                const conteudo = secoes.map(([nome, , links]) =>
                    `<div class="sidebar-subsection-title">${nome}</div>${renderizarLinks(links, page)}`).join('');
                return `<details class="sidebar-section sidebar-admin" ${aberto ? 'open' : ''}><summary class="sidebar-section-title">${titulo}<i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>${conteudo}</details>`;
            }
            return `<div class="sidebar-section"><div class="sidebar-section-title">${titulo}</div>${renderizarLinks(itens, page)}</div>`;
        }).join('');
    }

    function mount(target, page) {
        if (!target) return;

        const aside = document.createElement('aside');
        aside.className = 'sidebar';
        aside.setAttribute('aria-label', 'Navegação principal');
        aside.innerHTML = '<div class="sidebar-header"><span>SIGAI - Autos de Infração </span><button class="sidebar-toggle" type="button" aria-label="Abrir menu" aria-expanded="false"><i class="fa-solid fa-bars" aria-hidden="true"></i></button></div><nav class="sidebar-nav"></nav>';

        let permissoesAtuais = lerPermissoesEmCache();
        const emAutos = document.body.dataset.currentPage === 'autos';
        const paginaAtual = () => emAutos && location.hash === '#cadastrar'
            && ['FISCAL', 'ADMINISTRADOR'].includes(perfilEmCache) ? 'cadastrar-auto' : page;
        const atualizarMenu = () => renderizarMenu(aside, paginaAtual(), permissoesAtuais);
        atualizarMenu();
        if (emAutos) window.addEventListener('hashchange', atualizarMenu);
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
                perfilEmCache = sessao.usuario?.perfil || '';
                permissoesAtuais = {
                    ...semPermissoes,
                    ...sessao.permissoes,
                    contribuintes: sessao.permissoes?.contribuintes ?? ['FISCAL', 'ADMINISTRADOR'].includes(perfilEmCache)
                };
                try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ permissoes: permissoesAtuais, perfil: perfilEmCache })); } catch {}
                atualizarMenu();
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
