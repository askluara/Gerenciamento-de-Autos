document.addEventListener('DOMContentLoaded', () => {
    const {
        requisitar, definirCarregando, validarFormulario, lerPayload,
        exibirErros, limparErros, limparErro, limparErroAoDigitar, marcarErro,
        vincularTipoDocumento, vincularCep, MSG_OBRIGATORIOS, contemObrigatorioVazio
    } = window.SIGAIContribuinte;

    aplicarMascaras(); // máscara de telefone (/js/formatadores.js)

    const form = document.getElementById('formCadastroContribuinte');
    const btnGravar = document.getElementById('btn-gravar');

    const campos = {
        tipo: document.getElementById('tipo'),
        documento: document.getElementById('documento'),
        nome: document.getElementById('nome'),
        cep: document.getElementById('cep'),
        rua: document.getElementById('rua'),
        numero: document.getElementById('numero'),
        bairro: document.getElementById('bairro'),
        email: document.getElementById('email'),
        telefone: document.getElementById('telefone')
    };

    const tipoDocumento = vincularTipoDocumento({
        selectTipo: campos.tipo,
        inputDocumento: campos.documento,
        labelDocumento: document.getElementById('label-documento'),
        labelNome: document.getElementById('label-nome'),
        inputNome: campos.nome
    });

    const viaCep = vincularCep({
        inputCep: campos.cep,
        inputRua: campos.rua,
        inputBairro: campos.bairro,
        feedback: document.getElementById('cep-feedback')
    });

    limparErroAoDigitar(form);
    tipoDocumento.atualizar();

    // O botão "Limpar" (type=reset) restaura o <select> para Pessoa Física:
    // rótulos, máscara, erros e estado do CEP precisam acompanhar.
    form.addEventListener('reset', () => {
        setTimeout(() => {
            tipoDocumento.atualizar();
            viaCep.reiniciar();
            limparErros(form);
        }, 0);
    });

    let enviando = false;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (enviando) return; // evita duplo clique / Enter repetido

        // RF013: destaca os campos pendentes e exibe a mensagem oficial de campos obrigatórios
        const erros = validarFormulario(campos);
        if (!exibirErros(form, erros)) {
            if (contemObrigatorioVazio(erros)) {
                await abrirModal(MSG_OBRIGATORIOS, { titulo: 'Atenção' });
                erros[0][0].focus();
            }
            return;
        }

        enviando = true;
        definirCarregando(btnGravar, true, 'Gravando...');

        let resposta;
        try {
            resposta = await requisitar('/api/contribuintes', { metodo: 'POST', corpo: lerPayload(campos) });
        } finally {
            enviando = false;
            definirCarregando(btnGravar, false);
        }

        if (resposta.abortado) return;

        if (!resposta.ok) {
            if (resposta.status === 409) {
                // Duplicidade: destaca o campo do documento
                limparErro(campos.documento);
                marcarErro(campos.documento, resposta.dados.mensagem);
            }
            await abrirModal(resposta.dados.mensagem || 'Erro ao cadastrar contribuinte.', {
                titulo: resposta.erroRede ? 'Erro' : 'Atenção'
            });
            if (resposta.status === 409) campos.documento.focus();
            return;
        }

        form.reset(); // o listener de "reset" restaura rótulos, máscara e CEP
        await abrirModal(resposta.dados.mensagem || 'Contribuinte cadastrado com sucesso!', { titulo: 'Sucesso' });
        campos.documento.focus();
    });
});
