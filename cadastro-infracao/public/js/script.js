
document.addEventListener('DOMContentLoaded', async () => {

    // ==========================================
    // VALIDAÇÃO DE SESSÃO E PERFIL
    // ==========================================
    try {
        const resposta = await fetch('/api/verificar-sessao', {
            credentials: 'include'
        });

        if (!resposta.ok) {
            throw new Error(`Erro HTTP: ${resposta.status}`);
        }

        const dados = await resposta.json();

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

        if (!['FISCAL', 'ADMINISTRADOR'].includes(perfil)) {
            alert('Você não tem permissão para cadastrar infrações.');
            window.location.href = '/';
            return;
        }

    } catch (error) {
        console.error('Erro na validação da sessão:', error);
        window.location.href = '/';
        return;
    }

    // ==========================================
    // ELEMENTOS E ROTAS
    // ==========================================
    const API_URL = '/api/catalogo-infracoes';
    const API_CATEGORIAS = '/api/categorias-infracoes';

    const formInfracao = document.getElementById('form-infracao');
    const resultadoCadastro = document.getElementById('resultado-cadastro');

    const selectCategoria = document.getElementById('categoria');
    const containerNovaCategoria = document.getElementById('nova-categoria-container');
    const inputNovaCategoria = document.getElementById('nova_categoria');
    const botaoAdicionarCategoria = document.getElementById('btn-adicionar-categoria');

    if (!formInfracao) return;

    // ==========================================
    // EXIBIÇÃO DO RESULTADO
    // ==========================================
    function exibirResultado(mensagem, sucesso) {
        if (resultadoCadastro) {
            resultadoCadastro.hidden = false;
            resultadoCadastro.textContent = mensagem;
            resultadoCadastro.style.padding = '12px';
            resultadoCadastro.style.marginBottom = '15px';
            resultadoCadastro.style.borderRadius = '6px';
            resultadoCadastro.style.backgroundColor = sucesso ? '#dcfce7' : '#fee2e2';
            resultadoCadastro.style.color = sucesso ? '#166534' : '#991b1b';
            resultadoCadastro.style.border = sucesso
                ? '1px solid #86efac'
                : '1px solid #fca5a5';
        } else if (typeof abrirModal === 'function') {
            abrirModal(mensagem);
        } else {
            alert(mensagem);
        }
    }

    // ==========================================
    // CARREGAR CATEGORIAS
    // ==========================================
    async function carregarCategorias(categoriaSelecionada = '') {
        if (!selectCategoria) return;

        selectCategoria.disabled = true;
        selectCategoria.innerHTML = '<option value="">Carregando categorias...</option>';

        try {
            const resposta = await fetch(API_CATEGORIAS, {
                credentials: 'include'
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(dados.mensagem || 'Não foi possível carregar as categorias.');
            }

            selectCategoria.innerHTML = '';

            const opcaoInicial = document.createElement('option');
            opcaoInicial.value = '';
            opcaoInicial.textContent = 'Selecione a categoria';
            opcaoInicial.disabled = true;
            opcaoInicial.selected = true;
            selectCategoria.appendChild(opcaoInicial);

            dados.forEach(categoria => {
                const opcao = document.createElement('option');
                opcao.value = categoria.id_categoria;
                opcao.textContent = categoria.nome;

                if (String(categoria.id_categoria) === String(categoriaSelecionada)) {
                    opcao.selected = true;
                    opcaoInicial.selected = false;
                }

                selectCategoria.appendChild(opcao);
            });

            const opcaoNova = document.createElement('option');
            opcaoNova.value = '__nova_categoria__';
            opcaoNova.textContent = '+ Cadastrar nova categoria';
            selectCategoria.appendChild(opcaoNova);

        } catch (erro) {
            console.error('Erro ao carregar categorias:', erro);
            selectCategoria.innerHTML = '<option value="">Erro ao carregar categorias</option>';
            exibirResultado(erro.message, false);

        } finally {
            selectCategoria.disabled = false;
        }
    }

    // ==========================================
    // SELEÇÃO DE NOVA CATEGORIA
    // ==========================================
    if (selectCategoria && containerNovaCategoria) {
        selectCategoria.addEventListener('change', () => {
            const criarNova = selectCategoria.value === '__nova_categoria__';

            containerNovaCategoria.hidden = !criarNova;

            if (inputNovaCategoria) {
                inputNovaCategoria.required = criarNova;

                if (criarNova) {
                    inputNovaCategoria.focus();
                } else {
                    inputNovaCategoria.value = '';
                }
            }
        });
    }

    // ==========================================
    // CADASTRAR NOVA CATEGORIA
    // ==========================================
    if (botaoAdicionarCategoria) {
        botaoAdicionarCategoria.addEventListener('click', async () => {
            const nome = inputNovaCategoria?.value.trim();

            if (!nome) {
                exibirResultado('Informe o nome da nova categoria.', false);
                inputNovaCategoria?.focus();
                return;
            }

            botaoAdicionarCategoria.disabled = true;
            botaoAdicionarCategoria.textContent = 'Adicionando...';

            try {
                const resposta = await fetch(API_CATEGORIAS, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ nome })
                });

                const dados = await resposta.json();

                if (!resposta.ok) {
                    throw new Error(dados.mensagem || 'Não foi possível cadastrar a categoria.');
                }

                await carregarCategorias(dados.categoria.id_categoria);

                containerNovaCategoria.hidden = true;
                inputNovaCategoria.value = '';
                inputNovaCategoria.required = false;

                exibirResultado('Categoria cadastrada com sucesso!', true);

            } catch (erro) {
                console.error('Erro ao cadastrar categoria:', erro);
                exibirResultado(erro.message, false);

            } finally {
                botaoAdicionarCategoria.disabled = false;
                botaoAdicionarCategoria.innerHTML =
                    '<i class="fa-solid fa-plus"></i> Adicionar categoria';
            }
        });
    }

    // ==========================================
    // INICIALIZAR CATEGORIAS
    // ==========================================
    await carregarCategorias();

    // ==========================================
    // CADASTRO NO CATÁLOGO DE INFRAÇÕES
    // ==========================================
    formInfracao.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const categoriaSelecionada = selectCategoria.value;

        const descricao = document.getElementById('descricao').value.trim();
        const dispositivoConduta = document.getElementById('dispositivo_conduta').value.trim();
        const fundamentacaoLegal = document.getElementById('fundamentacao_legal').value.trim();

        const ufmMinima = Number(document.getElementById('ufm_minima').value);
        const ufmMaxima = Number(document.getElementById('ufm_maxima').value);

        if (!categoriaSelecionada || categoriaSelecionada === '__nova_categoria__') {
            exibirResultado('Selecione uma categoria válida.', false);
            return;
        }

        if (!descricao || !dispositivoConduta || !fundamentacaoLegal) {
            exibirResultado('Preencha todos os campos obrigatórios.', false);
            return;
        }

        if (
            !Number.isInteger(ufmMinima) ||
            !Number.isInteger(ufmMaxima) ||
            ufmMinima < 1 ||
            ufmMaxima < ufmMinima
        ) {
            exibirResultado(
                'Informe limites de UFM válidos. A UFM máxima deve ser igual ou superior à mínima.',
                false
            );
            return;
        }

        const novaInfracao = {
            fk_categoria: Number(categoriaSelecionada),
            descricao,
            dispositivo_conduta: dispositivoConduta,
            fundamentacao_legal: fundamentacaoLegal,
            ufm_minima: ufmMinima,
            ufm_maxima: ufmMaxima
        };

        const botaoCadastrar = formInfracao.querySelector('button[type="submit"]');

        try {
            if (botaoCadastrar) {
                botaoCadastrar.disabled = true;
                botaoCadastrar.innerHTML = 'Cadastrando...';
            }

            const resposta = await fetch(API_URL, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(novaInfracao)
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || 'Não foi possível cadastrar a infração.'
                );
            }

            const codigoGerado = dados.infracao?.codigo;

            exibirResultado(
                codigoGerado
                    ? `Infração cadastrada com sucesso! Código gerado: ${codigoGerado}`
                    : 'Infração cadastrada com sucesso!',
                true
            );

            formInfracao.reset();

            if (containerNovaCategoria) {
                containerNovaCategoria.hidden = true;
            }

            if (inputNovaCategoria) {
                inputNovaCategoria.required = false;
            }

            await carregarCategorias();

        } catch (erro) {
            console.error('Erro ao cadastrar infração:', erro);
            exibirResultado(erro.message || 'Falha na comunicação com o servidor.', false);

        } finally {
            if (botaoCadastrar) {
                botaoCadastrar.disabled = false;
                botaoCadastrar.innerHTML =
                    '<i class="fa-solid fa-floppy-disk"></i> Cadastrar Infração';
            }
        }
    });

});
