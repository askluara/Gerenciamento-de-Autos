/**
 * Utilitários compartilhados das telas de Contribuinte (cadastro, pesquisa, edição).
 * Expostos em window.SIGAIContribuinte. Depende de /js/formatadores.js (formatarCpf)
 * e é carregado depois de contribuinte_layout.js.
 */
(() => {
    const ns = (window.SIGAIContribuinte = window.SIGAIContribuinte || {});

    const soNumeros = (valor) => String(valor ?? '').replace(/\D/g, '');

    /* ------------------------------------------------------------------ DOM */

    /** Cria elementos sem innerHTML: todo texto entra como nó de texto (imune a XSS). */
    function el(tag, props = {}, ...filhos) {
        const elemento = document.createElement(tag);
        for (const [chave, valor] of Object.entries(props)) {
            if (valor == null || valor === false) continue;
            if (chave === 'class') elemento.className = valor;
            else if (chave === 'text') elemento.textContent = valor;
            else if (chave === 'dataset') Object.assign(elemento.dataset, valor);
            else if (chave.startsWith('on') && typeof valor === 'function') elemento.addEventListener(chave.slice(2), valor);
            else elemento.setAttribute(chave, valor === true ? '' : String(valor));
        }
        for (const filho of filhos.flat()) {
            if (filho == null || filho === false) continue;
            elemento.append(filho.nodeType ? filho : document.createTextNode(String(filho)));
        }
        return elemento;
    }

    /** Remove marcação de textos que serão exibidos por abrirModal (cuja implementação pode usar HTML). */
    function nomeSeguro(valor) {
        return String(valor ?? '').replace(/[<>&"]/g, '');
    }

    /* ------------------------------------------------------------ Formatação */

    function formatarCnpj(valor) {
        const numeros = soNumeros(valor).slice(0, 14);
        return numeros
            .replace(/^(\d{2})(\d)/, '$1.$2')
            .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
            .replace(/\.(\d{3})(\d)/, '.$1/$2')
            .replace(/(\d{4})(\d)/, '$1-$2');
    }

    function formatarCpfLocal(valor) {
        return soNumeros(valor).slice(0, 11)
            .replace(/^(\d{3})(\d)/, '$1.$2')
            .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
            .replace(/\.(\d{3})(\d)/, '.$1-$2');
    }

    function formatarCpfPadrao(valor) {
        return typeof formatarCpf === 'function' ? formatarCpf(valor) : formatarCpfLocal(valor);
    }

    function formatarCep(valor) {
        return soNumeros(valor).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
    }

    /** CPF/CNPJ de um registro do banco (inclusive legados já gravados com pontuação). */
    function formatarDocumento(item) {
        if (item && item.cpf) return formatarCpfPadrao(soNumeros(item.cpf));
        if (item && item.cnpj) return formatarCnpj(item.cnpj);
        return '-';
    }

    function formatarData(valor) {
        if (!valor) return '-';
        const texto = String(valor);
        const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
        if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
        const data = new Date(texto);
        return Number.isNaN(data.getTime()) ? '-' : data.toLocaleDateString('pt-BR');
    }

    /* ------------------------------------------------------------- Validação */

    function validarCpf(valor) {
        const d = soNumeros(valor);
        if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
        for (let t = 9; t < 11; t++) {
            let soma = 0;
            for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i);
            if (((soma * 10) % 11) % 10 !== Number(d[t])) return false;
        }
        return true;
    }

    function validarCnpj(valor) {
        const d = soNumeros(valor);
        if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
        const digito = (base) => {
            const pesos = base.length === 12
                ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
                : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
            const soma = [...base].reduce((acc, n, i) => acc + Number(n) * pesos[i], 0);
            const resto = soma % 11;
            return resto < 2 ? 0 : 11 - resto;
        };
        const d1 = digito(d.slice(0, 12));
        const d2 = digito(d.slice(0, 12) + d1);
        return d1 === Number(d[12]) && d2 === Number(d[13]);
    }

    /* ------------------------------------------------- Erros de campo (a11y) */

    function limparErro(campo) {
        if (!campo) return;
        campo.removeAttribute('aria-invalid');
        const erro = document.getElementById(`${campo.id}-erro`);
        if (erro) erro.remove();
        if (campo.dataset.descOrig !== undefined) {
            if (campo.dataset.descOrig) campo.setAttribute('aria-describedby', campo.dataset.descOrig);
            else campo.removeAttribute('aria-describedby');
            delete campo.dataset.descOrig;
        }
    }

    function marcarErro(campo, mensagem) {
        limparErro(campo);
        const idErro = `${campo.id}-erro`;
        const original = campo.getAttribute('aria-describedby') || '';
        campo.dataset.descOrig = original;
        campo.setAttribute('aria-invalid', 'true');
        campo.setAttribute('aria-describedby', `${idErro} ${original}`.trim());
        campo.insertAdjacentElement('afterend', el('p', { class: 'campo-erro', id: idErro, role: 'alert' }, mensagem));
    }

    function limparErros(formulario) {
        formulario.querySelectorAll('[aria-invalid="true"]').forEach(limparErro);
    }

    /** Mostra os erros, foca o primeiro campo inválido e retorna true quando não há erros. */
    function exibirErros(formulario, erros) {
        limparErros(formulario);
        erros.forEach(([campo, mensagem]) => marcarErro(campo, mensagem));
        if (erros.length) erros[0][0].focus();
        return erros.length === 0;
    }

    /** Remove o erro de um campo assim que o usuário volta a digitar nele. */
    function limparErroAoDigitar(formulario) {
        formulario.addEventListener('input', (e) => limparErro(e.target));
        formulario.addEventListener('change', (e) => limparErro(e.target));
    }

    /**
     * Validação de cliente idêntica para cadastro e edição (feedback imediato).
     * O servidor continua sendo a autoridade (identificarDocumento).
     */
    function validarFormulario(c) {
        const erros = [];
        const fisico = c.tipo.value === 'Fisico';
        const rotuloDoc = fisico ? 'CPF' : 'CNPJ';
        const doc = soNumeros(c.documento.value);

        if (!doc) erros.push([c.documento, `Informe o ${rotuloDoc}.`, 'obrigatorio']);
        else if (!(fisico ? validarCpf(doc) : validarCnpj(doc))) erros.push([c.documento, `${rotuloDoc} inválido.`]);

        if (!c.nome.value.trim()) erros.push([c.nome, fisico ? 'Informe o nome completo.' : 'Informe a razão social.', 'obrigatorio']);

        const cep = soNumeros(c.cep.value);
        if (!cep) erros.push([c.cep, 'Informe o CEP.', 'obrigatorio']);
        else if (cep.length !== 8) erros.push([c.cep, 'O CEP deve ter 8 dígitos.']);

        if (!c.rua.value.trim()) erros.push([c.rua, 'Informe o endereço.', 'obrigatorio']);

        const email = c.email.value.trim();
        if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) erros.push([c.email, 'E-mail inválido.']);

        const telefone = soNumeros(c.telefone.value);
        if (telefone && ![10, 11].includes(telefone.length)) erros.push([c.telefone, 'Telefone inválido. Informe DDD e número.']);

        for (const campo of ['nome', 'rua', 'numero', 'bairro']) {
            if (/[<>]/.test(c[campo].value)) erros.push([c[campo], 'Caracteres "<" e ">" não são permitidos.']);
        }
        return erros;
    }

    /** Mensagem oficial exigida pelos RF013 e RF014 quando há campos obrigatórios vazios. */
    const MSG_OBRIGATORIOS = 'Erro: Preencha todos os campos obrigatórios para continuar.';

    function contemObrigatorioVazio(erros) {
        return erros.some((erro) => erro[2] === 'obrigatorio');
    }

    /** Lê o formulário no formato esperado pela API (mesmo payload no cadastro e na edição). */
    function lerPayload(c) {
        return {
            tipo: c.tipo.value,
            documento: soNumeros(c.documento.value),
            nome: c.nome.value.trim(),
            cep: soNumeros(c.cep.value),
            rua: c.rua.value.trim(),
            numero: c.numero.value.trim(),
            bairro: c.bairro.value.trim(),
            email: c.email.value.trim(),
            telefone: soNumeros(c.telefone.value)
        };
    }

    /* --------------------------------------------------- Máscaras e comportamento */

    function definirRotulo(label, texto) {
        if (!label) return;
        label.textContent = '';
        label.append(`${texto} `, el('span', { class: 'required', 'aria-hidden': 'true' }, '*'));
    }

    /**
     * Troca de tipo de pessoa (Fisico/Juridico) + máscara dinâmica CPF/CNPJ.
     * Usado igualmente no cadastro e na edição. Retorna { atualizar } para reaplicar
     * rótulos/máscara depois de preencher o formulário por código.
     */
    function vincularTipoDocumento({ selectTipo, inputDocumento, labelDocumento, labelNome, inputNome }) {
        const formatarPorTipo = (valor) =>
            selectTipo.value === 'Fisico' ? formatarCpfPadrao(valor) : formatarCnpj(valor);

        function atualizar() {
            const fisico = selectTipo.value === 'Fisico';
            definirRotulo(labelDocumento, fisico ? 'CPF' : 'CNPJ');
            inputDocumento.placeholder = fisico ? '000.000.000-00' : '00.000.000/0000-00';
            inputDocumento.maxLength = fisico ? 14 : 18;
            inputDocumento.value = formatarPorTipo(inputDocumento.value);
            definirRotulo(labelNome, fisico ? 'Nome Completo' : 'Razão Social');
            if (inputNome) inputNome.placeholder = fisico ? 'Informe o nome completo' : 'Informe a razão social da empresa';
        }

        selectTipo.addEventListener('change', () => {
            inputDocumento.value = '';
            atualizar();
        });

        inputDocumento.addEventListener('input', () => {
            inputDocumento.value = formatarPorTipo(inputDocumento.value);
        });

        return { atualizar };
    }

    /**
     * Máscara de CEP + autocompletar via ViaCEP, com:
     *  - cancelamento/descarte de respostas atrasadas (race de digitação),
     *  - timeout,
     *  - não sobrescreve campos que o usuário editou manualmente,
     *  - mensagens de feedback acessíveis (role="status").
     * Retorna { reiniciar({ cepAtual }) } para usar ao limpar o formulário ou carregar um registro.
     */
    function vincularCep({ inputCep, inputRua, inputBairro, feedback }) {
        let controlador = null;
        let ultimoCep = '';

        const mensagem = (texto) => { if (feedback) feedback.textContent = texto; };

        [inputRua, inputBairro].forEach((campo) => {
            campo.addEventListener('input', () => { campo.dataset.manual = campo.value ? '1' : '0'; });
        });

        function preencher(campo, valor) {
            const novo = String(valor || '').trim().slice(0, 150);
            if (!novo) return;
            if (!campo.value || campo.dataset.manual !== '1') {
                campo.value = novo;
                campo.dataset.manual = '0';
                limparErro(campo);
            }
        }

        async function consultar() {
            const cep = soNumeros(inputCep.value);
            if (cep.length !== 8 || cep === ultimoCep) return;
            ultimoCep = cep;

            if (controlador) controlador.abort();
            const atual = new AbortController();
            controlador = atual;
            const temporizador = setTimeout(() => atual.abort(), 6000);
            mensagem('Buscando endereço…');

            try {
                const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: atual.signal });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const end = await resp.json();
                if (soNumeros(inputCep.value) !== cep) return; // usuário já mudou o CEP

                if (!end || end.erro) {
                    mensagem('CEP não encontrado. Preencha o endereço manualmente.');
                    return;
                }
                preencher(inputRua, end.logradouro);
                preencher(inputBairro, end.bairro);
                mensagem(end.logradouro
                    ? 'Endereço preenchido automaticamente. Confira os dados.'
                    : 'CEP sem logradouro específico. Informe o endereço manualmente.');
            } catch (erro) {
                if (controlador !== atual) return; // substituída por uma consulta mais nova
                ultimoCep = ''; // permite nova tentativa (ex.: ao sair do campo)
                mensagem('Não foi possível consultar o CEP agora. Preencha o endereço manualmente.');
            } finally {
                clearTimeout(temporizador);
            }
        }

        inputCep.addEventListener('input', () => {
            inputCep.value = formatarCep(inputCep.value);
            if (soNumeros(inputCep.value).length < 8) {
                ultimoCep = '';
                mensagem('');
            } else {
                consultar();
            }
        });
        inputCep.addEventListener('blur', consultar);

        function reiniciar({ cepAtual = false, preservarEndereco = false } = {}) {
            if (controlador) controlador.abort();
            controlador = null;
            // Ao carregar um registro existente, o CEP atual não deve disparar consulta
            // (evita sobrescrever o endereço gravado só por focar/sair do campo).
            ultimoCep = cepAtual ? soNumeros(inputCep.value) : '';
            mensagem('');
            if (preservarEndereco && inputRua.value.trim()) inputRua.dataset.manual = '1';
            else delete inputRua.dataset.manual;
            if (preservarEndereco && inputBairro.value.trim()) inputBairro.dataset.manual = '1';
            else delete inputBairro.dataset.manual;
        }

        return { reiniciar };
    }

    /* ----------------------------------------------------------------- Rede */

    const MENSAGENS_STATUS = {
        403: 'Você não tem permissão para executar esta ação.',
        404: 'Registro não encontrado.',
        413: 'Os dados enviados excedem o tamanho permitido.',
        429: 'Muitas requisições. Aguarde um instante e tente novamente.'
    };

    /**
     * fetch com credenciais, timeout, JSON seguro e tratamento padronizado de erros.
     * Nunca lança: retorna { ok, status, dados, erroRede?, abortado? }.
     * Sessão expirada (401) redireciona para o login.
     */
    async function requisitar(url, { metodo = 'GET', corpo, signal, timeout = 15000 } = {}) {
        const controlador = new AbortController();
        const abortar = () => controlador.abort();
        if (signal) {
            if (signal.aborted) controlador.abort();
            else signal.addEventListener('abort', abortar, { once: true });
        }
        const temporizador = setTimeout(abortar, timeout);

        try {
            const res = await fetch(url, {
                method: metodo,
                credentials: 'include',
                headers: corpo !== undefined ? { 'Content-Type': 'application/json' } : undefined,
                body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
                signal: controlador.signal
            });

            let dados = null;
            try { dados = await res.json(); } catch { dados = null; }

            if (res.status === 401) {
                window.location.href = '/';
                return { ok: false, status: 401, dados: { sucesso: false, mensagem: 'Sessão expirada.' } };
            }

            if (!dados || typeof dados !== 'object') {
                dados = { sucesso: false, mensagem: MENSAGENS_STATUS[res.status] || `Resposta inesperada do servidor (HTTP ${res.status}).` };
            } else if (!res.ok && !dados.mensagem) {
                dados.mensagem = MENSAGENS_STATUS[res.status] || `Falha na operação (HTTP ${res.status}).`;
            }
            return { ok: res.ok && dados.sucesso !== false, status: res.status, dados };
        } catch (erro) {
            if (signal && signal.aborted) {
                return { ok: false, status: 0, abortado: true, dados: { sucesso: false, mensagem: '' } };
            }
            return {
                ok: false,
                status: 0,
                erroRede: true,
                dados: {
                    sucesso: false,
                    mensagem: erro && erro.name === 'AbortError'
                        ? 'O servidor demorou para responder. Tente novamente.'
                        : 'Erro de conexão com o servidor. Verifique sua conexão e tente novamente.'
                }
            };
        } finally {
            clearTimeout(temporizador);
            if (signal) signal.removeEventListener('abort', abortar);
        }
    }

    /* ----------------------------------------------------------- Loading / UI */

    /** Estado de carregamento em botões (desabilita, troca o rótulo e restaura depois). */
    function definirCarregando(botao, carregando, textoCarregando) {
        if (!botao) return;
        if (carregando) {
            if (botao.dataset.rotuloOriginal === undefined) botao.dataset.rotuloOriginal = botao.textContent;
            botao.disabled = true;
            botao.setAttribute('aria-busy', 'true');
            if (textoCarregando) botao.textContent = textoCarregando;
        } else {
            if (botao.dataset.rotuloOriginal !== undefined) {
                botao.textContent = botao.dataset.rotuloOriginal;
                delete botao.dataset.rotuloOriginal;
            }
            botao.disabled = false;
            botao.removeAttribute('aria-busy');
        }
    }

    function renderizarPaginacao(nav, { pagina, totalPaginas }, irPara) {
        nav.textContent = '';
        if (!totalPaginas || totalPaginas <= 1) return;
        nav.append(
            el('button', { type: 'button', class: 'fiscal-button', disabled: pagina <= 1, onclick: () => irPara(pagina - 1) }, 'Anterior'),
            el('span', {}, `Página ${pagina} de ${totalPaginas}`),
            el('button', { type: 'button', class: 'fiscal-button', disabled: pagina >= totalPaginas, onclick: () => irPara(pagina + 1) }, 'Próxima')
        );
    }

    Object.assign(ns, {
        soNumeros, el, nomeSeguro,
        formatarCnpj, formatarCep, formatarDocumento, formatarData,
        validarCpf, validarCnpj, validarFormulario, lerPayload,
        limparErro, marcarErro, limparErros, exibirErros, limparErroAoDigitar,
        MSG_OBRIGATORIOS, contemObrigatorioVazio,
        vincularTipoDocumento, vincularCep,
        requisitar, definirCarregando, renderizarPaginacao
    });
})();
