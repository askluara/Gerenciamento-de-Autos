(() => {
    // Namespace compartilhado do módulo (utilitários são adicionados por contribuinte_utils.js)
    const ns = (window.SIGAIContribuinte = window.SIGAIContribuinte || {});

    const pageContent = document.querySelector('.main-container');
    if (!pageContent) {
        ns.sessao = Promise.resolve(null);
        return;
    }

    const currentPage = document.body.dataset.fiscalPage;

    const shell = document.createElement('div');
    shell.className = 'container-main';
    shell.innerHTML = `
        <div class="main-content">
            <header class="top-header">
                <div class="header-titles">
                    <h1>Sistema de Gerenciamento de Autos de Infração</h1>
                    <p>Prefeitura Municipal • Gerência de Posturas</p>
                </div>
                <div class="user-profile">
                    <div class="user-info">
                        <strong id="contribuinte-usuario-nome">Carregando...</strong>
                        <span id="contribuinte-usuario-perfil">Carregando...</span>
                    </div>
                    <div class="avatar" id="contribuinte-usuario-avatar" aria-hidden="true">-</div>
                </div>
            </header>
            <div class="page-content" id="contribuinte-page-container"></div>
        </div>
    `;

    document.body.classList.add('fiscal-page-body');
    document.body.insertBefore(shell, pageContent);
    document.getElementById('contribuinte-page-container').appendChild(pageContent);

    if (window.SIGAISidebar) {
        window.SIGAISidebar.mount(shell, currentPage);
    }

    const nomeEl = document.getElementById('contribuinte-usuario-nome');
    const perfilEl = document.getElementById('contribuinte-usuario-perfil');
    const avatarEl = document.getElementById('contribuinte-usuario-avatar');

    // Promise com o usuário da sessão ({ login, perfil }) ou null se não foi possível verificar.
    // As páginas usam o perfil apenas para ajustar a UI; a autorização real é feita no servidor.
    ns.sessao = fetch('/api/verificar-sessao', { credentials: 'include' })
        .then(res => res.json())
        .then(data => {
            if (!data.logado) {
                window.location.href = '/';
                return null;
            }
            const login = String(data.usuario?.login || 'Usuário');
            const perfil = String(data.usuario?.perfil || 'FISCAL');
            nomeEl.textContent = login;
            perfilEl.textContent = perfil;
            avatarEl.textContent = login.charAt(0).toUpperCase();
            return { ...data.usuario, login, perfil };
        })
        .catch(() => {
            // Falha de rede/resposta inválida não significa sessão expirada: não desloga o usuário.
            // Se a sessão realmente expirou, as chamadas à API retornam 401 e o utilitário redireciona.
            nomeEl.textContent = 'Sessão não verificada';
            perfilEl.textContent = 'Verifique sua conexão';
            avatarEl.textContent = '!';
            return null;
        });
})();
