const { Buffer } = require('node:buffer');

const OBRIGATORIOS = 'Erro: Preencha todos os campos obrigatórios para continuar.';
const MAX_DOCUMENTO = 10 * 1024 * 1024;

function erroValidacao(mensagem) {
    return Object.assign(new Error(mensagem), { status: 400 });
}

function dataValida(valor) {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor.startsWith('0000')) {
        return false;
    }
    const data = new Date(valor);
    return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}


function textoOpcional(valor, campo, limite) {
    if (valor === undefined || valor === null) return null;
    if (typeof valor !== 'string' || valor.length > limite || valor.includes('\0')) {
        throw erroValidacao(`Valor inválido para ${campo}.`);
    }
    return valor.trim() || null;
}

function documentoValido(documento) {
    const base64 = documento?.conteudo_base64;
    const nome = textoOpcional(documento?.nome, 'documento.nome', 255);
    if (!nome || !base64) throw erroValidacao(OBRIGATORIOS);
    if (typeof base64 !== 'string' || base64.length > Math.ceil(MAX_DOCUMENTO / 3) * 4) {
        throw erroValidacao('O documento deve ter até 10 MiB.');
    }
    const bytes = Buffer.from(base64, 'base64');
    if (!bytes.length || bytes.length > MAX_DOCUMENTO || bytes.toString('base64') !== base64) {
        throw erroValidacao('Envie o documento em Base64 válido, com até 10 MiB.');
    }
    return { nome, conteudo_base64: base64 };
}

class DefesaService {
    constructor(supabase) {
        this.supabase = supabase;
    }

    async executar(funcao, parametros) {
        const { data, error } = await this.supabase.rpc(funcao, parametros);
        if (error) {
            const status = { PT400: 400, PT404: 404, PT409: 409 }[error.code];
            if (status) {
                const codigo = error.details === 'DEFESA_FORA_PRAZO' ? error.details : undefined;
                throw Object.assign(new Error(error.message), { status, codigo });
            }
            throw error;
        }
        return data;
    }

    async filaAutos(pagina) {
        const inicio = (pagina - 1) * 50;
        const consulta = this.supabase.from('auto_infracao')
            .select(`id_auto, numero_auto, data_auto, status_processo, prazo_defesa_ate, prazo_defesa,
                contribuinte:fk_contribuinte_id_contribuinte (nome, cpf, cnpj),
                infracao:infracao!fk_auto_infracao_id_auto (tipo, descricao), defesas:defesa(), pareceres:parecer()`)
            .not('defesas.ativa', 'is', false)
            .is('defesas', null)
            .is('pareceres', null)
            .eq('status_processo', 'Em Aberto')
            .order('data_auto', { ascending: false, nullsFirst: false })
            .order('id_auto');
        const { data, error } = await consulta.range(inicio, inicio + 49);
        if (error) throw error;
        return data.map(auto => {
            const emissao = auto.data_auto?.slice(0, 10);
            let prazo = auto.prazo_defesa_ate ?? auto.prazo_defesa?.slice(0, 10);
            if (!prazo && dataValida(emissao)) {
                const limite = new Date(emissao);
                limite.setUTCDate(limite.getUTCDate() + 10);
                prazo = limite.toISOString().slice(0, 10);
            }
            return { ...auto, prazo_defesa_ate: prazo };
        });
    }

    async pesquisar(filtros, apenasAutos = false, { listarTodos = false } = {}) {
        const numero = textoOpcional(filtros.numero_auto, 'numero_auto', 100);
        const documento = textoOpcional(filtros.cpf_cnpj, 'cpf_cnpj', 30)?.replace(/[.\/\s-]/g, '');
        if (documento !== undefined && !/^(\d{11}|\d{14})$/.test(documento)) {
            throw erroValidacao('Informe um CPF ou CNPJ válido.');
        }

        const inicio = filtros.data_inicio ?? null;
        const fim = filtros.data_fim ?? null;
        if ((inicio !== null && !dataValida(inicio)) || (fim !== null && !dataValida(fim))
            || (inicio && fim && inicio > fim)) {
            throw erroValidacao('Informe um período de protocolo válido.');
        }
        const pagina = Number(filtros.pagina ?? 1);
        if (!Number.isSafeInteger(pagina) || pagina < 1 || pagina > 1000000) {
            throw erroValidacao('Informe uma página válida.');
        }

        if (apenasAutos && !numero && !documento && !listarTodos) return this.filaAutos(pagina);

        const registros = await this.executar('gd_pesquisar', {
            p_apenas_autos: apenasAutos,
            p_numero: numero,
            p_documento: documento ?? null,
            p_nome: textoOpcional(filtros.nome_contribuinte, 'nome_contribuinte', 200),
            p_inicio: inicio,
            p_fim: fim,
            p_pagina: pagina
        });
        if (!registros.length) return registros;
        if (!apenasAutos) {
            const { data, error } = await this.supabase.from('defesa')
                .select('id_defesa,status_defesa_enum')
                .in('id_defesa', registros.map(defesa => defesa.id_defesa));
            if (error) throw error;
            const situacoes = new Map(data.map(defesa => [defesa.id_defesa, defesa.status_defesa_enum]));
            return registros.map(defesa => ({
                ...defesa,
                status_defesa_enum: situacoes.get(defesa.id_defesa) ?? defesa.status_defesa_enum
            }));
        }

        const { data, error } = await this.supabase.from('auto_infracao')
            .select('id_auto, infracao:infracao!fk_auto_infracao_id_auto (tipo, descricao), defesas:defesa (ativa)')
            .in('id_auto', registros.map(auto => auto.id_auto));
        if (error) throw error;
        const autosPorId = new Map(data.map(auto => [auto.id_auto, auto]));
        return registros.map(auto => {
            const atual = autosPorId.get(auto.id_auto);
            return {
                ...auto,
                infracao: atual?.infracao,
                possui_defesa: atual ? atual.defesas.some(defesa => defesa.ativa !== false) : auto.possui_defesa
            };
        });
    }

    consultar(id, documento = false) {
        return this.executar('gd_consultar', { p_id: id, p_documento: documento });
    }

    gravar(acao, id, corpo, usuario) {
        const dados = {};
        if (acao === 'cadastrar' || acao === 'editar') {
            corpo ??= {};
            if (acao === 'cadastrar') {
                const idAuto = corpo.id_auto;
                if ((typeof idAuto !== 'string' && !Number.isSafeInteger(idAuto)) || !String(idAuto).trim()) {
                    throw erroValidacao(OBRIGATORIOS);
                }
                dados.id_auto = String(idAuto).trim();
            }

            if (acao === 'cadastrar' || Object.hasOwn(corpo, 'data_envio')) {
                if (!corpo.data_envio) throw erroValidacao(OBRIGATORIOS);
                if (!dataValida(corpo.data_envio)) throw erroValidacao('Informe uma data de protocolo válida.');
                dados.data_envio = corpo.data_envio;
            }
            if (Object.hasOwn(corpo, 'observacoes')) {
                dados.observacoes = textoOpcional(corpo.observacoes, 'observacoes', 10000);
            }
            if (acao === 'cadastrar' || Object.hasOwn(corpo, 'documento')) {
                dados.documento = documentoValido(corpo.documento);
            }
            if (acao === 'editar' && Object.hasOwn(corpo, 'url_defesa')) {
                const endereco = textoOpcional(corpo.url_defesa, 'url_defesa', 2048);
                if (dados.documento || !endereco || !/^https?:\/\//i.test(endereco) || !URL.canParse(endereco)) {
                    throw erroValidacao('Informe um link HTTP ou HTTPS, ou envie um arquivo.');
                }
                dados.url_defesa = endereco;
            }
            if (!Object.keys(dados).length) throw erroValidacao('Informe os dados a atualizar.');
            dados.confirmar_fora_prazo = corpo.confirmar_fora_prazo === true;
        }

        if (usuario.perfil === 'ADMINISTRADOR' && ['editar', 'ativar', 'inativar'].includes(acao)) {
            dados.ajuste_administrativo = true;
        }
        const ator = usuario.matricula_admin ?? usuario.matricula_analista
            ?? usuario.matricula_coordenador ?? usuario.matricula_fiscal ?? usuario.login;
        return this.executar('gd_gravar', { p_acao: acao, p_id: id, p_dados: dados, p_ator: String(ator ?? '') });
    }

    async parecer(id, status, justificativa) {
        if (!['Deferida', 'Indeferida'].includes(status)) {
            throw erroValidacao('Informe um parecer válido: Deferida ou Indeferida.');
        }
        const motivo = textoOpcional(justificativa, 'justificativa', 10000);
        if (!motivo) throw erroValidacao('Informe a justificativa do julgamento.');

        const { data: defesa, error } = await this.supabase
            .from('defesa')
            .select('id_defesa,ativa,fk_auto_infracao_id_auto,status_defesa_enum,observacoes')
            .eq('id_defesa', id)
            .maybeSingle();
        if (error) throw error;
        if (!defesa) throw Object.assign(new Error('Defesa não encontrada.'), { status: 404 });
        if (defesa.ativa === false) {
            throw Object.assign(new Error('Ative a defesa antes de registrar o julgamento.'), { status: 409 });
        }

        const { data: parecerExistente, error: erroParecer } = await this.supabase
            .from('parecer')
            .select('id_parecer')
            .eq('fk_auto_infracao_id_auto', defesa.fk_auto_infracao_id_auto)
            .limit(1)
            .maybeSingle();
        if (erroParecer) throw erroParecer;
        if (parecerExistente) {
            throw Object.assign(new Error('Este auto já possui parecer cadastrado.'), { status: 409 });
        }

        const { data: auto, error: erroAuto } = await this.supabase
            .from('auto_infracao')
            .select('status_processo')
            .eq('id_auto', defesa.fk_auto_infracao_id_auto)
            .maybeSingle();
        if (erroAuto) throw erroAuto;
        const situacao = String(auto?.status_processo || '').normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
        if (!['defesa apresentada', 'em analise'].includes(situacao)) {
            throw Object.assign(new Error('O julgamento só pode ser registrado com a defesa apresentada.'), { status: 409 });
        }

        const observacoesAtuais = String(defesa.observacoes || '').trim();
        const novasObservacoes = `${observacoesAtuais}${observacoesAtuais ? '\n\n' : ''}Parecer da defesa: ${motivo}`.trim();
        const { data: atualizada, error: erroAtualizar } = await this.supabase
            .from('defesa')
            .update({ status_defesa_enum: status, observacoes: novasObservacoes })
            .eq('id_defesa', id)
            .eq('ativa', true)
            .select('id_defesa,status_defesa_enum,observacoes')
            .maybeSingle();
        if (erroAtualizar) throw erroAtualizar;
        if (!atualizada) throw Object.assign(new Error('Não foi possível registrar o julgamento.'), { status: 409 });
        return atualizada;
    }
}

module.exports = DefesaService;
