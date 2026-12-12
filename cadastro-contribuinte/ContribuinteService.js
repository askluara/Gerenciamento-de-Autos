const crypto = require('node:crypto');
const { identificarDocumento, soDigitos } = require('../Login/src/documento');

const MSG_OBRIGATORIOS = 'Erro: Preencha todos os campos obrigatórios para continuar.';

const LIMITE_PADRAO = 25;
const LIMITE_MAXIMO = 100;
const LIMITE_AUTOS = 200;

// Ajuste os tamanhos abaixo caso as colunas reais da tabela tenham limites menores.
const TAMANHOS = { nome: 150, rua: 150, numero: 20, bairro: 100, email: 150 };
const ROTULOS = { nome: 'Nome / Razão Social', rua: 'Endereço', numero: 'Número', bairro: 'Bairro', email: 'E-mail' };

const CONTROLES = /[\u0000-\u001F\u007F-\u009F]/g;
const INVISIVEIS = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const CARACTERES_PROIBIDOS = /[<>]/;

function criarErro(mensagem, status = 400) {
    return Object.assign(new Error(mensagem), { status, negocio: true });
}

/** Aceita apenas string/número; qualquer outro tipo (objeto, array, null) vira ''. */
function texto(valor) {
    if (typeof valor === 'string') return valor;
    if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
    return '';
}

/** Remove caracteres de controle/invisíveis (inclui NUL e bidi), normaliza e compacta espaços. */
function limpar(valor) {
    return texto(valor)
        .normalize('NFC')
        .replace(CONTROLES, ' ')
        .replace(INVISIVEIS, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function inteiro(valor, padrao, minimo, maximo) {
    const n = Number.parseInt(texto(valor), 10);
    if (!Number.isFinite(n)) return padrao;
    return Math.min(Math.max(n, minimo), maximo);
}

/** Evita que dados vindos do banco carreguem marcação HTML para mensagens exibidas em modais. */
function neutralizar(valor) {
    return texto(valor).replace(/[<>&"]/g, '');
}

function formatarDocumento(coluna, digitos) {
    if (coluna === 'cpf' && digitos.length === 11) {
        return digitos.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    }
    if (coluna === 'cnpj' && digitos.length === 14) {
        return digitos.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    }
    return digitos;
}

function normalizarRegistro(registro) {
    if (!registro) return registro;
    const { autos, ...resto } = registro;
    const total = Array.isArray(autos) && autos[0] ? Number(autos[0].count) || 0 : 0;
    return { ...resto, total_infracoes: total };
}

class ContribuinteService {
    constructor(supabase) {
        this.supabase = supabase;
    }

    /**
     * Converte erros do PostgreSQL/PostgREST em respostas HTTP amigáveis.
     * Retorna null quando o erro não é reconhecido (tratado como 500 pelo chamador).
     */
    static traduzirErro(erro) {
        const codigo = erro && erro.code;
        const mensagem = String((erro && erro.message) || '');

        if (['PGRST204', '42703'].includes(codigo)
            && /\bcontribuinte\b/i.test(mensagem)
            && /\b(ativo|cep|email|telefone)\b/i.test(mensagem)) {
            return {
                status: 503,
                mensagem: 'O cadastro de contribuintes precisa de uma atualização no banco. Aplique a migração 001_gerenciar_contribuinte.sql no Supabase.'
            };
        }

        switch (codigo) {
            case '23505': {
                const doc = /cnpj/i.test(mensagem) ? 'CNPJ' : (/cpf/i.test(mensagem) ? 'CPF' : null);
                return {
                    status: 409,
                    mensagem: doc
                        ? `Erro: Já existe um contribuinte cadastrado com este ${doc}.`
                        : 'Erro: Já existe um contribuinte cadastrado com estes dados.'
                };
            }
            case '23503':
                return {
                    status: 409,
                    mensagem: 'Erro: Existem registros vinculados a este contribuinte. Utilize a opção Inativar.'
                };
            case '22P02':
                return { status: 400, mensagem: 'Erro: Identificador ou valor em formato inválido.' };
            case '22001':
                return { status: 400, mensagem: 'Erro: Um ou mais campos excedem o tamanho permitido.' };
            case '22021':
                return { status: 400, mensagem: 'Erro: O texto informado contém caracteres inválidos.' };
            case 'PGRST103':
                return { status: 400, mensagem: 'Erro: Página solicitada fora do intervalo de resultados.' };
            default:
                return null;
        }
    }

    /**
     * Valida e normaliza os dados de entrada do Contribuinte (PF ou PJ)
     * seguindo a estrutura da tabela `contribuinte` usada no módulo de Autos.
     * Apenas campos conhecidos são lidos (sem mass assignment).
     */
    validarPayload(payload, edicao = false) {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            throw criarErro('Erro: Corpo da requisição inválido.', 400);
        }

        const tipoSelecionado = limpar(payload.tipo); // 'Fisico' ou 'Juridico'
        const documentoInformado = limpar(payload.documento || payload.cpf || payload.cnpj);
        const nome = limpar(payload.nome || payload.razao_social);
        const cep = soDigitos(limpar(payload.cep));
        const rua = limpar(payload.rua || payload.endereco);
        const numero = limpar(payload.numero) || null;
        const bairro = limpar(payload.bairro) || null;
        const email = limpar(payload.email).toLowerCase() || null;
        const telefone = soDigitos(limpar(payload.telefone)) || null;

        // Campos obrigatórios (RF013 / RF014)
        if (!documentoInformado || !nome || !cep || !rua) {
            throw criarErro(MSG_OBRIGATORIOS, 400);
        }

        // CPF/CNPJ: reutiliza o helper oficial do projeto
        const doc = identificarDocumento(documentoInformado);
        if (doc.erro) {
            throw criarErro(doc.erro, 400);
        }

        const fisica = doc.tipo === 'CPF';
        if (tipoSelecionado && ((fisica && tipoSelecionado !== 'Fisico') || (!fisica && tipoSelecionado !== 'Juridico'))) {
            throw criarErro('O documento informado não corresponde ao tipo de pessoa selecionado.', 400);
        }

        if (cep.length !== 8) {
            throw criarErro('Informe um CEP válido com 8 dígitos.', 400);
        }

        // Tamanho máximo e caracteres não permitidos (defesa em profundidade contra XSS armazenado)
        const valores = { nome, rua, numero, bairro, email };
        for (const [campo, valor] of Object.entries(valores)) {
            if (!valor) continue;
            if (valor.length > TAMANHOS[campo]) {
                throw criarErro(`Erro: O campo ${ROTULOS[campo]} excede ${TAMANHOS[campo]} caracteres.`, 400);
            }
            if (campo !== 'email' && CARACTERES_PROIBIDOS.test(valor)) {
                throw criarErro(`Erro: O campo ${ROTULOS[campo]} contém caracteres não permitidos.`, 400);
            }
        }

        if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) {
            throw criarErro('Erro: O e-mail informado é inválido.', 400);
        }

        if (telefone && ![10, 11].includes(telefone.length)) {
            throw criarErro('Erro: Informe um telefone válido com DDD (10 ou 11 dígitos).', 400);
        }

        return {
            nome,
            tipo: fisica ? 'Fisico' : 'Juridico',
            contribuinte_tipo: fisica ? 1 : 2,
            cpf: fisica ? doc.digitos : null,
            cnpj: fisica ? null : doc.digitos,
            razao_social: fisica ? null : nome,
            cep,
            rua,
            numero,
            bairro,
            email,
            telefone,
            ...(edicao ? {} : { ativo: true })
        };
    }

    /**
     * Verificação amigável de duplicidade (mensagem clara ao usuário).
     * A garantia real contra race conditions é o índice único parcial do banco:
     * se duas requisições passarem juntas por aqui, a segunda recebe 23505 → HTTP 409.
     * Também considera registros legados gravados com pontuação.
     */
    async verificarDuplicidade(dados, idIgnorar = null) {
        const coluna = dados.cpf ? 'cpf' : 'cnpj';
        const valor = dados.cpf || dados.cnpj;
        const variantes = [...new Set([valor, formatarDocumento(coluna, valor)])];

        let query = this.supabase
            .from('contribuinte')
            .select('id_contribuinte')
            .in(coluna, variantes);

        if (idIgnorar) {
            query = query.neq('id_contribuinte', idIgnorar);
        }

        const { data, error } = await query.limit(1);
        if (error) throw error;

        if (data && data.length > 0) {
            throw criarErro(`Erro: Já existe um contribuinte cadastrado com este ${coluna.toUpperCase()}.`, 409);
        }
    }

    /**
     * [RF013] Cadastrar Contribuinte
     */
    async cadastrar(payload) {
        const dados = this.validarPayload(payload, false);
        await this.verificarDuplicidade(dados);

        const novoRegistro = {
            id_contribuinte: crypto.randomUUID(),
            ...dados
        };

        const { data, error } = await this.supabase
            .from('contribuinte')
            .insert([novoRegistro])
            .select()
            .single();

        if (error) throw error; // 23505 (race) é traduzido para 409 no handler de erros
        return data;
    }

    /**
     * [RF016] Pesquisar Contribuinte + contagem de infrações (reincidência).
     * Filtros, paginação e contagem são resolvidos no banco (sem carregar a tabela inteira).
     * O detalhamento dos autos é carregado sob demanda em listarAutosVinculados().
     */
    async pesquisar(filtros = {}) {
        const termo = limpar(filtros.termo).slice(0, 100);
        const tipo = limpar(filtros.tipo);
        const status = limpar(filtros.status); // 'ativo', 'inativo' ou ''
        const limite = inteiro(filtros.limite, LIMITE_PADRAO, 1, LIMITE_MAXIMO);
        const pagina = inteiro(filtros.pagina, 1, 1, 100000);
        const de = (pagina - 1) * limite;

        const vazio = { dados: [], paginacao: { pagina, limite, total: 0, totalPaginas: 0 } };

        let query = this.supabase
            .from('contribuinte')
            .select('*, autos:auto_infracao(count)', { count: 'exact' })
            .order('nome', { ascending: true })
            .order('id_contribuinte', { ascending: true })
            .range(de, de + limite - 1);

        if (tipo === 'Fisico' || tipo === 'Juridico') {
            query = query.eq('tipo', tipo);
        }

        // ativo IS NOT FALSE: registros legados com NULL contam como ativos
        if (status === 'ativo') query = query.not('ativo', 'is', false);
        if (status === 'inativo') query = query.eq('ativo', false);

        if (termo) {
            // Whitelist: letras, números, espaço, apóstrofo e hífen. Remove vírgulas, parênteses,
            // aspas, '%', '_' e '*' que alterariam a sintaxe do filtro .or() / curingas do LIKE.
            const termoBusca = termo.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim();
            // Dígitos só entram na busca por CPF/CNPJ quando o termo não tem letras
            const digitos = /\p{L}/u.test(termo) ? '' : soDigitos(termo);

            const clausulas = [];
            if (termoBusca && /[\p{L}\p{N}]/u.test(termoBusca)) {
                clausulas.push(`nome.ilike."*${termoBusca}*"`, `razao_social.ilike."*${termoBusca}*"`);
            }
            if (digitos.length >= 3) {
                clausulas.push(`cpf.ilike."*${digitos}*"`, `cnpj.ilike."*${digitos}*"`);
                // Registros legados gravados com pontuação
                if (digitos.length === 11) clausulas.push(`cpf.eq."${formatarDocumento('cpf', digitos)}"`);
                if (digitos.length === 14) clausulas.push(`cnpj.eq."${formatarDocumento('cnpj', digitos)}"`);
            }

            if (!clausulas.length) return vazio; // termo sem nenhum caractere pesquisável
            query = query.or(clausulas.join(','));
        }

        const { data, error, count } = await query;
        if (error) {
            if (error.code === 'PGRST103') return vazio; // página além do último resultado
            throw error;
        }

        const total = Number.isFinite(count) ? count : (data || []).length;
        return {
            dados: (data || []).map(normalizarRegistro),
            paginacao: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) }
        };
    }

    /**
     * Buscar contribuinte único por ID (já validado como UUID na camada de rotas)
     */
    async buscarPorId(id) {
        const { data, error } = await this.supabase
            .from('contribuinte')
            .select('*, autos:auto_infracao(count)')
            .eq('id_contribuinte', id)
            .maybeSingle();

        if (error) throw error;
        if (!data) throw criarErro('Contribuinte não encontrado.', 404);
        return normalizarRegistro(data);
    }

    /**
     * Autos de infração vinculados (histórico / reincidência), mais recentes primeiro.
     */
    async listarAutosVinculados(id) {
        await this.buscarPorId(id);

        const { data, error, count } = await this.supabase
            .from('auto_infracao')
            .select('id_auto, numero_auto, data_auto, status_processo', { count: 'exact' })
            .eq('fk_contribuinte_id_contribuinte', id)
            .order('data_auto', { ascending: false })
            .limit(LIMITE_AUTOS);

        if (error) throw error;

        const dados = data || [];
        const total = Number.isFinite(count) ? count : dados.length;
        return { dados, total, limite: LIMITE_AUTOS };
    }

    /**
     * [RF014] Editar Contribuinte
     */
    async editar(id, payload) {
        const atual = await this.buscarPorId(id);
        if (atual.ativo === false) {
            throw criarErro('Contribuinte inativo. Reative-o antes de editar os dados.', 400);
        }

        const dados = this.validarPayload(payload, true);
        await this.verificarDuplicidade(dados, id);

        // O filtro "ativo IS NOT FALSE" torna a regra RF014 atômica: se outro administrador
        // inativar o registro entre a leitura e a gravação, nenhuma linha é atualizada.
        const { data, error } = await this.supabase
            .from('contribuinte')
            .update(dados)
            .eq('id_contribuinte', id)
            .not('ativo', 'is', false)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            await this.buscarPorId(id); // 404 se foi excluído no intervalo
            throw criarErro('Contribuinte inativo. Reative-o antes de editar os dados.', 400);
        }
        return data;
    }

    /**
     * Alterar Status (Ativar / Inativar - Fluxo de Exceção do RF015)
     */
    async alterarStatus(id, ativo) {
        const { data, error } = await this.supabase
            .from('contribuinte')
            .update({ ativo: Boolean(ativo) })
            .eq('id_contribuinte', id)
            .select()
            .maybeSingle();

        if (error) throw error;
        if (!data) throw criarErro('Contribuinte não encontrado.', 404);
        return data;
    }

    /**
     * [RF015] Excluir Contribuinte (Bloqueia se houver autos vinculados)
     */
    async excluir(id) {
        const contribuinte = await this.buscarPorId(id);

        if (contribuinte.ativo === false) {
            throw criarErro('Contribuinte inativo.', 400);
        }

        const { count, error: erroAutos } = await this.supabase
            .from('auto_infracao')
            .select('id_auto', { count: 'exact', head: true })
            .eq('fk_contribuinte_id_contribuinte', id);

        if (erroAutos) throw erroAutos;

        const mensagemVinculo = (qtd) =>
            `Erro: Não é possível excluir ${neutralizar(contribuinte.nome)} pois existem ${qtd} auto(s) de infração vinculado(s). Utilize a opção Inativar.`;

        if ((count || 0) > 0) {
            throw criarErro(mensagemVinculo(count), 409);
        }

        const { error } = await this.supabase
            .from('contribuinte')
            .delete()
            .eq('id_contribuinte', id);

        if (error) {
            // Um auto criado entre a checagem e o DELETE é barrado pela FK do banco
            if (error.code === '23503') throw criarErro(mensagemVinculo('um ou mais'), 409);
            throw error;
        }
        return { id_contribuinte: id };
    }
}

module.exports = ContribuinteService;
