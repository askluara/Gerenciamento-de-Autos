// ==========================================
// IMPORTS E CONFIGURAÇÕES INICIAIS
// ==========================================
const express = require('express');
const path = require('path');
const dotenv = require('dotenv');
dotenv.config();

const supabase = require('./supabase');
const { identificarDocumento } = require('./documento');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;


// Configurações Legadas do Supabase para o CRUD de Infrações (via fetch)
const SUPABASE_URL_INFRACOES = `${process.env.SUPABASE_URL}/rest/v1/infracao`;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const headersFetch = {
    'apikey': SUPABASE_KEY,
    'Authorization': `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
};

// ==========================================
// SESSÃO E SEGURANÇA
// ==========================================
app.use(session({
    secret: 'abracadabra',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false,
        maxAge: 1000 * 60 * 60 * 24,
        httpOnly: true
    }
}));

function protegerRota(req, res, next) {
    if (req.session.usuarioLogado) {
        next();
    } else {
        return res.status(302).redirect('/');
    }
}

function normalizarPerfil(usuario) {
    const adminAtivo = usuario?.is_admin === true
        || usuario?.is_admin === 1
        || ['true', '1'].includes(String(usuario?.is_admin).toLowerCase());
    if (adminAtivo) return 'ADMINISTRADOR';

    const perfil = String(usuario?.perfil || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toUpperCase();
    if (perfil.includes('ADMIN')) return 'ADMINISTRADOR';
    if (perfil.includes('ANALISTA') || usuario?.matricula_analista) return 'ANALISTA';
    if (perfil.includes('COORDENADOR')) return 'COORDENADOR';
    if (perfil.includes('FISCAL')) return 'FISCAL';
    if (usuario?.matricula_admin) return 'ADMINISTRADOR';
    if (usuario?.matricula_coordenador) return 'COORDENADOR';
    if (usuario?.matricula_fiscal) return 'FISCAL';
    return 'SEM_PERFIL';
}

function protegerPerfil(...perfisPermitidos) {
    return (req, res, next) => {
        if (perfisPermitidos.includes(req.session.usuario?.perfil)) {
            return next();
        }
        if (req.originalUrl.split('?')[0].startsWith('/api/')) {
            return res.status(403).json({ sucesso: false, mensagem: 'Você não tem permissão para acessar este recurso.' });
        }
        return res.status(403).send('Você não tem permissão para acessar este recurso.');
    };
}

app.use('/api/defesas', require('../../cadastro-defesa/Index')(supabase, protegerPerfil));
app.use('/api/contribuintes', require('../../cadastro-contribuinte/Index')(supabase, protegerPerfil));
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true }));

function obterPermissoes(usuario) {
    const perfil = usuario?.perfil;
    const podeGerirPareceres = ['COORDENADOR', 'ADMINISTRADOR'].includes(perfil);
    return {
        fiscais: ['COORDENADOR', 'ADMINISTRADOR'].includes(perfil),
        contribuintes: ['FISCAL', 'ADMINISTRADOR'].includes(perfil),
        infracoes: ['FISCAL', 'ADMINISTRADOR'].includes(perfil),
        pareceres: ['FISCAL', 'COORDENADOR', 'ADMINISTRADOR'].includes(perfil),
        gerirPareceres: podeGerirPareceres,
        multas: ['FISCAL', 'ADMINISTRADOR'].includes(perfil),
        defesas: ['ANALISTA', 'ADMINISTRADOR'].includes(perfil)
    };
}

// ==========================================
// CONFIGURAÇÃO DAS PASTAS ESTÁTICAS
// ==========================================
// 1. Arquivos globais e Login (public na raiz do Login)
const autosUiBuild = path.join(__dirname, '../public/autos-ui');

app.use('/autos-ui', protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), express.static(autosUiBuild));

app.use(express.static(path.join(__dirname, '../public')));

// 2. Módulo de Fiscais (Luara)
const publicFiscais = path.join(__dirname, '../../cadastro-fiscal/public');
const publicFiscaisHtml = path.join(publicFiscais, 'html');

app.get('/cadastro-fiscal', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.redirect('/cadastro-fiscal/Cadastro-fiscal.html');
});
app.get('/cadastro-fiscal/Cadastro-fiscal.html', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicFiscaisHtml, 'Cadastro-fiscal.html'));
});
app.get('/cadastro-fiscal/pesquisar-fiscal.html', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicFiscaisHtml, 'pesquisar-fiscal.html'));
});
app.get('/cadastro-fiscal/editar-fiscal.html', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicFiscaisHtml, 'editar-fiscal.html'));
});
app.get('/cadastro-fiscal/inativar-fiscal.html', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicFiscaisHtml, 'inativar-fiscal.html'));
});
app.use('/cadastro-fiscal/css', express.static(path.join(publicFiscais, 'css')));
app.use('/cadastro-fiscal/js', express.static(path.join(publicFiscais, 'js')));

// 3. Módulo de Infrações (Luis Gabriel)
const publicInfracoes = path.join(__dirname, '../../cadastro-infracao/public');
const publicInfracoesHtml = path.join(publicInfracoes, 'html');
app.get('/cadastro-infracao', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), (req, res) => {
    return res.redirect('/cadastro-infracao/cadastrar_infracao.html');
});
app.get('/cadastro-infracao/cadastrar_infracao.html', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicInfracoesHtml, 'cadastrar_infracao.html'));
});
app.get('/cadastro-infracao/pesquisar_infracao.html', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicInfracoesHtml, 'pesquisar_infracao.html'));
});
app.get('/cadastro-infracao/editar_excluir_infracao.html', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicInfracoesHtml, 'editar_excluir_infracao.html'));
});
app.use('/cadastro-infracao/css', express.static(path.join(publicInfracoes, 'css')));
app.use('/cadastro-infracao/js', express.static(path.join(publicInfracoes, 'js')));

// 4. Módulo de Pareceres
const publicPareceres = path.join(__dirname, '../../parecer_auto/public');
const publicPareceresHtml = path.join(publicPareceres, 'html');

app.get('/cadastro-parecer', protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    if (['COORDENADOR', 'ADMINISTRADOR'].includes(req.session.usuario?.perfil)) {
        return res.redirect('/cadastro-parecer/cadastrar-parecer.html');
    }
    return res.redirect('/cadastro-parecer/pesquisar-pareceres.html');
});
app.get('/cadastro-parecer/cadastrar-parecer.html', protegerRota, protegerPerfil('ADMINISTRADOR', 'COORDENADOR'), (req, res) => {
    return res.sendFile(path.join(publicPareceresHtml, 'cadastrar-parecer.html'));
});
app.get('/cadastro-parecer/pesquisar-pareceres.html', protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicPareceresHtml, 'pesquisar-pareceres.html'));
});
app.get('/cadastro-parecer/editar-parecer.html', protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicPareceresHtml, 'editar-parecer.html'));
});
app.get('/cadastro-parecer/cancelar-parecer.html', protegerRota, protegerPerfil('ADMINISTRADOR', 'COORDENADOR'), (req, res) => {
    return res.sendFile(path.join(publicPareceresHtml, 'cancelar-parecer.html'));
});
app.use('/parecer_auto/css', express.static(path.join(publicPareceres, 'css')));
app.use('/parecer_auto/js', express.static(path.join(publicPareceres, 'js')));

// 5. Módulo de Multas
const publicMultas = path.join(__dirname, '../../gerenciar-multa/public');
const publicMultasHtml = path.join(publicMultas, 'html');

app.get('/gerenciar-multa', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), (req, res) => {
    return res.redirect('/gerenciar-multa/multas.html');
});
app.get('/gerenciar-multa/multas.html', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), (req, res) => {
    return res.sendFile(path.join(publicMultasHtml, 'multas.html'));
});
app.use('/gerenciar-multa/css', express.static(path.join(publicMultas, 'css')));
app.use('/gerenciar-multa/js', express.static(path.join(publicMultas, 'js')));

const publicContribuintes = path.join(__dirname, '../../cadastro-contribuinte/public');
const protegerContribuintes = protegerPerfil('FISCAL', 'ADMINISTRADOR');

app.get('/cadastro-contribuinte', protegerRota, protegerContribuintes, (req, res) => {
    res.redirect('/cadastro-contribuinte/pesquisar_contribuinte.html');
});
app.get(['/cadastro-contribuinte/cadastrar_contribuinte.html', '/cadastro-contribuinte/pesquisar_contribuinte.html'],
    protegerRota, protegerContribuintes, (req, res) => {
        res.sendFile(path.join(publicContribuintes, 'html', path.basename(req.path)));
    });
app.get('/cadastro-contribuinte/editar_excluir_contribuinte.html', protegerRota, protegerPerfil('ADMINISTRADOR'), (req, res) => {
    res.sendFile(path.join(publicContribuintes, 'html', 'editar_excluir_contribuinte.html'));
});
app.use('/cadastro-contribuinte/css', express.static(path.join(publicContribuintes, 'css')));
app.use('/cadastro-contribuinte/js', express.static(path.join(publicContribuintes, 'js')));

// 6. Módulo de Defesas
const publicDefesas = path.join(__dirname, '../../cadastro-defesa/public');
app.get(['/cadastro-defesa/registrar', '/cadastro-defesa/gerenciar'],
    protegerRota, protegerPerfil('ANALISTA', 'ADMINISTRADOR'), (req, res) => {
        res.sendFile(path.join(publicDefesas, 'index.html'));
    });
app.use('/cadastro-defesa/assets', express.static(path.join(publicDefesas, 'assets')));


// ==========================================
// ROTAS DE PÁGINAS GERAIS
// ==========================================
app.get(['/cadastro-auto', '/cadastro-auto/gerenciar-autos.html'], protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), (req, res) => {
    return res.redirect('/autos-ui/');
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public', 'html', 'index.html'));
});

app.get('/home', protegerRota, (req, res) => {
    res.sendFile(path.join(__dirname, '../public', 'html', 'home.html'));
});


// ==========================================
// ROTAS DE AUTENTICAÇÃO
// ==========================================
app.post('/api/login', async(req, res) => {
    const { matricula, senha } = req.body;

    const mat = (matricula !== null && matricula !== undefined) ? String(matricula).trim() : '';
    const senhaInformada = (senha !== null && senha !== undefined) ? String(senha).trim() : '';

    if (!mat || !senhaInformada) {
        return res.status(400).json({
            sucesso: false,
            mensagem: 'Preencha a matrícula e a senha.'
        });
    }

    // Colunas de matrícula aceitas no login
    const COLUNAS_MATRICULA = [
        'matricula_coordenador',
        'matricula_fiscal',
        'matricula_admin'
    ];

    const buscar = (coluna) => supabase
        .from('credencial')
        .select('*')
        .eq(coluna, mat)
        .eq('senha_hash', senhaInformada)
        .eq('ativo', true);

    try {
        const respostas = await Promise.all(COLUNAS_MATRICULA.map(buscar));

        const erro = respostas.map(r => r.error).find(Boolean);
        if (erro) {
            console.error('Erro no Supabase:', erro);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível conectar ao banco de dados.'
            });
        }

        const credenciais = respostas.flatMap(r => r.data || []);
        if (!credenciais.length) {
            const { data, error } = await buscar('matricula_analista');
            if (error && error.code !== '42703') throw error;
            credenciais.push(...(data || []));
        }

        if (credenciais.length > 0) {
            // Não envia o hash/senha para a sessão nem para o front
            const { senha_hash, ...usuario } = credenciais[0];
            usuario.perfil = normalizarPerfil(usuario);

            req.session.usuarioLogado = true;
            req.session.usuario = usuario;

            return req.session.save((err) => {
                if (err) {
                    console.error('Erro ao salvar sessão:', err);
                    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao criar sessão.' });
                }
                return res.json({ sucesso: true, usuario: usuario });
            });
        }

        return res.status(401).json({
            sucesso: false,
            mensagem: 'Matrícula ou senha inválidas.'
        });

    } catch (err) {
        console.error('Erro interno:', err);
        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro de processamento interno no servidor.'
        });
    }
});

app.get('/api/verificar-sessao', (req, res) => {
    if (req.session.usuarioLogado) {
        return res.json({
            logado: true,
            usuario: req.session.usuario,
            permissoes: obterPermissoes(req.session.usuario)
        });
    } else {
        return res.json({ logado: false });
    }
});

app.get('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).json({ sucesso: false });
        res.json({ sucesso: true });
    });
});


// ==========================================
// ROTAS DE PARECERES
// ==========================================
function gerarIdParecer(data = new Date()) {
    const ano = data.getFullYear();
    const aleatorio = require('crypto').randomBytes(3).toString('hex').slice(0, 6).toUpperCase();
    return `PAR-${ano}-${aleatorio}`;
}

function mapearStatusParecer(status) {
    const valor = String(status || '').trim();
    if (valor === 'Deferido' || valor === 'Procedente') return 'Procedente';
    if (valor === 'Indeferido' || valor === 'Improcedente') return 'Improcedente';
    return 'Aguardando Parecer';
}

function formatarStatusParecer(status, observacao = '') {
    const valor = String(status || '').trim();
    if (valor === 'Procedente' || valor === 'Deferido') return 'Procedente';
    if (valor === 'Improcedente' || valor === 'Indeferido') return 'Improcedente';
    if (/(?:^|(?:\r?\n){2})Cancelamento:\s*/i.test(String(observacao || '').trim())) return 'Cancelado';
    return 'Aguardando Parecer';
}

function limparObservacaoCancelamento(observacao) {
    const texto = String(observacao || '').trim();
    const marcador = texto.search(/(?:\r?\n){2}Cancelamento:\s*/i);
    if (marcador >= 0) return texto.slice(0, marcador).trim();
    if (/^Cancelamento:\s*/i.test(texto)) return '';
    return texto;
}

async function buscarParecerCompleto(id) {
    const { data, error } = await supabase
        .from('parecer')
        .select(`*, auto:fk_auto_infracao_id_auto (id_auto, numero_auto, data_auto, descricao_detalhada, status_processo, contribuinte:fk_contribuinte_id_contribuinte (id_contribuinte, nome, razao_social, cpf, cnpj))`)
        .eq('id_parecer', id)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;

    const auto = Array.isArray(data.auto) ? data.auto[0] : data.auto;
    const contribuinte = Array.isArray(auto?.contribuinte) ? auto.contribuinte[0] : auto?.contribuinte;

    return {
        id_parecer: data.id_parecer,
        parecer: data.id_parecer,
        data: data.data,
        observacao: data.observacao || '',
        status_banco: data.status,
        decisao: formatarStatusParecer(data.status, data.observacao),
        id_auto: auto?.id_auto || data.fk_auto_infracao_id_auto,
        numero_auto: auto?.numero_auto || '',
        descricao_infracao: auto?.descricao_detalhada || '',
        contribuinte: contribuinte?.nome || contribuinte?.razao_social || 'Não informado',
        documento: contribuinte?.cpf || contribuinte?.cnpj || ''
    };
}

app.get('/api/pareceres', protegerRota, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('parecer')
            .select(`*, auto:fk_auto_infracao_id_auto (id_auto, numero_auto, data_auto, descricao_detalhada, status_processo, contribuinte:fk_contribuinte_id_contribuinte (id_contribuinte, nome, razao_social, cpf, cnpj))`)
            .order('data', { ascending: false });
        if (error) throw error;

        const resultado = (data || []).map(item => {
            const auto = Array.isArray(item.auto) ? item.auto[0] : item.auto;
            const contribuinte = Array.isArray(auto?.contribuinte) ? auto.contribuinte[0] : auto?.contribuinte;

            return {
                id_parecer: item.id_parecer,
                parecer: item.id_parecer,
                data: item.data,
                observacao: item.observacao || '',
                status_banco: item.status,
                decisao: formatarStatusParecer(item.status, item.observacao),
                id_auto: auto?.id_auto || item.fk_auto_infracao_id_auto,
                numero_auto: auto?.numero_auto || '',
                descricao_infracao: auto?.descricao_detalhada || '',
                contribuinte: contribuinte?.nome || contribuinte?.razao_social || 'Não informado',
                documento: contribuinte?.cpf || contribuinte?.cnpj || ''
            };
        });

        return res.json(resultado);
    } catch (error) {
        console.error('Erro ao listar pareceres:', error);
        return res.status(500).json({ mensagem: 'Não foi possível listar os pareceres.' });
    }
});

app.post('/api/pareceres', protegerRota, protegerPerfil('ADMINISTRADOR', 'COORDENADOR'), async (req, res) => {
    try {
        const { id_auto, decisao, observacao } = req.body || {};
        if (!id_auto || !decisao || !String(observacao || '').trim()) return res.status(400).json({ mensagem: 'Informe o auto, a decisão e a fundamentação.' });

        const contexto = await obterContextoParecer(String(id_auto).trim());
        if (!contexto.auto) return res.status(404).json({ mensagem: contexto.motivo });
        if (!contexto.elegivel) return res.status(409).json({ mensagem: contexto.motivo });

        if (contexto.decisaoObrigatoria && String(decisao).trim() !== contexto.decisaoObrigatoria) {
            return res.status(409).json({
                mensagem: `${contexto.motivo} Decisão esperada: ${contexto.decisaoObrigatoria}.`
            });
        }

        const { data: parecerExistente, error: parecerErro } = await supabase.from('parecer').select('id_parecer').eq('fk_auto_infracao_id_auto', id_auto).limit(1).maybeSingle();
        if (parecerErro) throw parecerErro;
        if (parecerExistente) return res.status(409).json({ mensagem: 'Este auto já possui parecer cadastrado.' });

        const registro = { id_parecer: gerarIdParecer(), data: new Date().toISOString().slice(0, 10), observacao: String(observacao).trim(), status: mapearStatusParecer(decisao), fk_auto_infracao_id_auto: id_auto };
        const { data: criado, error } = await supabase.from('parecer').insert(registro).select('id_parecer').single();
        if (error) throw error;
        await supabase.from('auto_infracao').update({ status_processo: 'Em Julgamento' }).eq('id_auto', id_auto);
        const statusDefesa = String(decisao).trim() === 'Procedente' ? 'Indeferida' : 'Deferida';
        await supabase.from('defesa')
            .update({ status_defesa_enum: statusDefesa })
            .eq('fk_auto_infracao_id_auto', id_auto)
            .eq('ativa', true);
        return res.status(201).json(await buscarParecerCompleto(criado.id_parecer));
    } catch (error) {
        console.error('Erro ao cadastrar parecer:', error);
        return res.status(400).json({ mensagem: error.message || 'Não foi possível cadastrar o parecer.' });
    }
});

app.patch('/api/pareceres/:id', protegerRota, protegerPerfil('ADMINISTRADOR', 'COORDENADOR'), async (req, res) => {
    try {
        const id = String(req.params.id).trim();
        const { decisao, observacao } = req.body || {};
        if (!decisao || !String(observacao || '').trim()) return res.status(400).json({ mensagem: 'Informe a decisão e a fundamentação.' });
        const decisaoNormalizada = mapearStatusParecer(decisao);
        if (!['Procedente', 'Improcedente'].includes(decisaoNormalizada)) {
            return res.status(400).json({ mensagem: 'Decisão inválida. Use Procedente ou Improcedente.' });
        }

        const atual = await buscarParecerCompleto(id);
        if (!atual) return res.status(404).json({ mensagem: 'Parecer não encontrado ou não cadastrado no sistema.' });
        if (atual.id_auto) {
            const contexto = await obterContextoParecer(atual.id_auto);
            if (contexto.decisaoObrigatoria && decisaoNormalizada !== contexto.decisaoObrigatoria) {
                return res.status(409).json({
                    mensagem: `${contexto.motivo} Decisão esperada: ${contexto.decisaoObrigatoria}.`
                });
            }
        }

        const observacaoAtualizada = limparObservacaoCancelamento(observacao);
        if (!observacaoAtualizada) {
            return res.status(400).json({ mensagem: 'Informe uma fundamentação válida para o parecer.' });
        }
        const atualizacao = { status: decisaoNormalizada, observacao: observacaoAtualizada };
        const { data, error } = await supabase.from('parecer').update(atualizacao).eq('id_parecer', id).select('id_parecer').maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ mensagem: 'Parecer não encontrado ou não cadastrado no sistema.' });

        if (atual.id_auto) {
            const statusDefesa = decisaoNormalizada === 'Procedente' ? 'Indeferida' : 'Deferida';
            const { error: erroDefesa } = await supabase.from('defesa')
                .update({ status_defesa_enum: statusDefesa })
                .eq('fk_auto_infracao_id_auto', atual.id_auto)
                .eq('ativa', true);
            if (erroDefesa) throw erroDefesa;

            const { error: erroAuto } = await supabase.from('auto_infracao')
                .update({ status_processo: 'Em Julgamento' })
                .eq('id_auto', atual.id_auto);
            if (erroAuto) throw erroAuto;
        }
        return res.json(await buscarParecerCompleto(id));
    } catch (error) {
        console.error('Erro ao editar parecer:', error);
        return res.status(400).json({ mensagem: error.message || 'Não foi possível editar o parecer.' });
    }
});

app.patch('/api/pareceres/:id/cancelar', protegerRota, protegerPerfil('ADMINISTRADOR', 'COORDENADOR'), async (req, res) => {
    try {
        const id = String(req.params.id).trim();
        const justificativa = String(req.body?.justificativa || '').trim();
        if (!justificativa) return res.status(400).json({ mensagem: 'A justificativa do cancelamento é obrigatória.' });
        const atual = await buscarParecerCompleto(id);
        if (!atual) return res.status(404).json({ mensagem: 'Parecer não encontrado ou não cadastrado no sistema.' });
        const { data: multa, error: erroMulta } = await supabase
            .from('multa')
            .select('id_multa')
            .eq('fk_auto_infracao_id_auto', atual.id_auto)
            .in('status', ['Emitida', 'Pendente', 'Paga'])
            .limit(1)
            .maybeSingle();
        if (erroMulta) throw erroMulta;
        if (multa) return res.status(409).json({ mensagem: 'Não é possível cancelar um parecer que já possui multa emitida.' });
        const observacaoCancelamento = `${atual.observacao || ''}${atual.observacao ? '\n\n' : ''}Cancelamento: ${justificativa}`.trim();
        const { data, error } = await supabase.from('parecer').update({ status: 'Aguardando Parecer', observacao: observacaoCancelamento }).eq('id_parecer', id).select('id_parecer').maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ mensagem: 'Parecer não encontrado ou não cadastrado no sistema.' });
        await supabase.from('auto_infracao').update({ status_processo: 'Em Aberto' }).eq('id_auto', atual.id_auto);
        await supabase.from('defesa')
            .update({ status_defesa_enum: 'Em Análise' })
            .eq('fk_auto_infracao_id_auto', atual.id_auto)
            .eq('ativa', true);
        return res.json({ mensagem: 'Parecer cancelado e auto retornou para aguardando parecer.', parecer: await buscarParecerCompleto(id) });
    } catch (error) {
        console.error('Erro ao cancelar parecer:', error);
        return res.status(400).json({ mensagem: error.message || 'Não foi possível cancelar o parecer.' });
    }
});


// ==========================================
// ROTAS DO DASHBOARD
// ==========================================
app.get('/api/dashboard/estatisticas', protegerRota, async(req, res) => {
    try {
        const { count: totalAutos } = await supabase.from('auto_infracao').select('*', { count: 'exact', head: true });
        const { count: defesasPendentes } = await supabase.from('defesa').select('*', { count: 'exact', head: true });
        const { count: pareceresAnalise } = await supabase.from('parecer').select('*', { count: 'exact', head: true });
        const { count: multasEmitidas } = await supabase.from('multa').select('*', { count: 'exact', head: true });

        return res.json({
            totalAutos: totalAutos || 0,
            defesasPendentes: defesasPendentes || 0,
            pareceresAnalise: pareceresAnalise || 0,
            multasEmitidas: multasEmitidas || 0
        });
    } catch (err) {
        return res.status(500).json({ mensagem: 'Erro ao carregar estatísticas.' });
    }
});

function statusAutoRecente(auto) {
    const status = auto.status_processo || 'Pendente';
    if (status !== 'Em Aberto') return status;

    const pareceres = auto.pareceres || [];
    if (pareceres.some(parecer => parecer.status && parecer.status !== 'Aguardando Parecer')) {
        return 'Em Julgamento';
    }
    if (pareceres.length) return 'Aguardando Parecer';

    const defesas = auto.defesas || [];
    if (defesas.some(defesa => defesa.ativa !== false)) return 'Defesa Apresentada';
    return status;
}

app.get('/api/dashboard/recentes', protegerRota, async(req, res) => {
    try {
        const { data: autos, error } = await supabase
            .from('auto_infracao')
            .select(`id_auto, numero_auto, data_auto, status_processo,
                contribuinte:fk_contribuinte_id_contribuinte (nome, cpf, cnpj),
                infracao (tipo, descricao), defesas:defesa (ativa), pareceres:parecer (status)`)
            .order('data_auto', { ascending: false }).limit(5);

        if (error) throw error;

        const autosFormatados = autos.map(item => {
            const contrib = Array.isArray(item.contribuinte) ? item.contribuinte[0] : item.contribuinte;
            const inf = Array.isArray(item.infracao) ? item.infracao[0] : item.infracao;
            return {
                protocolo: item.numero_auto || item.id_auto,
                contribuinte: (contrib && contrib.nome) || 'Não informado',
                cpf_cnpj: (contrib && (contrib.cpf || contrib.cnpj)) || 'N/A',
                data: item.data_auto,
                tipo_infracao: (inf && (inf.tipo || inf.descricao)) || 'Geral',
                status: statusAutoRecente(item)
            };
        });
        return res.json(autosFormatados);
    } catch (err) {
        return res.status(500).json({ mensagem: 'Erro ao carregar autos recentes.' });
    }
});


// ==========================================
// ROTAS DE FISCAIS (LUARA) E DADOS DE APOIO
// ==========================================

// Rota para buscar Cargos
app.get('/api/cargos', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('cargo')
            .select('id, nome_cargo') // CORRIGIDO PARA 'id'
            .order('nome_cargo', { ascending: true });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ erro: 'Erro ao buscar cargos' });
    }
});

// Rota para buscar Setores
app.get('/api/setores', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('setor')
            .select('id_setor, nome_setor')
            .order('nome_setor', { ascending: true });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ erro: 'Erro ao buscar setores' });
    }
});

// Rota para buscar Níveis de Acesso
app.get('/api/niveis-acesso', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('nivel_acesso')
            .select('id_nivelAcesso, descrição') // CORRIGIDO PARA 'descrição'
            .order('id_nivelAcesso', { ascending: true });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ erro: 'Erro ao buscar níveis de acesso' });
    }
});

// Rota para Cadastrar o Fiscal no Banco de Dados
app.post('/api/fiscais/cadastrar', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { credencial, ...novoFiscal } = req.body;
        const matricula = String(novoFiscal.matricula_fiscal || '').trim();
        const senha = String(credencial?.senha || '');
        if (!matricula || senha.length < 6) {
            return res.status(400).json({ sucesso: false, mensagem: 'Informe uma matrícula e uma senha com pelo menos 6 caracteres.' });
        }

        const { data: credenciaisExistentes, error: erroConsulta } = await supabase
            .from('credencial').select('login').eq('login', matricula).limit(1);
        if (erroConsulta) throw erroConsulta;
        if (credenciaisExistentes?.length) {
            return res.status(409).json({ sucesso: false, mensagem: 'Já existe uma credencial com essa matrícula.' });
        }

        // Insere o fiscal na tabela 'fiscal' do Supabase
        const { data, error } = await supabase
            .from('fiscal')
            .insert([novoFiscal])
            .select();

        if (error) throw error;

        const { error: erroCredencial } = await supabase.from('credencial').insert([{
            login: matricula,
            senha_hash: senha,
            perfil: 'FISCAL',
            matricula_fiscal: matricula,
            matricula_coordenador: null,
            ativo: true,
            data_criacao: new Date().toISOString(),
            is_admin: false
        }]);
        if (erroCredencial) {
            await supabase.from('fiscal').delete().eq('matricula_fiscal', matricula);
            throw erroCredencial;
        }
        return res.status(201).json({ sucesso: true, fiscal: data[0] });
    } catch (err) {
        console.error("Erro no cadastro de fiscal:", err);
        return res.status(500).json({ sucesso: false, mensagem: 'Erro ao gravar fiscal no banco de dados.' });
    }
});

app.patch('/api/fiscais/:matricula/senha', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    const matricula = String(req.params.matricula || '').trim();
    const senha = String(req.body.senha || '').trim();
    if (!matricula || senha.length < 6) {
        return res.status(400).json({ sucesso: false, mensagem: 'Informe uma senha com pelo menos 6 caracteres.' });
    }

    try {
        const { data, error } = await supabase
            .from('credencial')
            .update({ senha_hash: senha })
            .eq('login', matricula)
            .eq('matricula_fiscal', matricula)
            .select('login');

        if (error) throw error;
        if (!data?.length) {
            return res.status(404).json({ sucesso: false, mensagem: 'Não foi encontrada uma credencial de fiscal para essa matrícula.' });
        }
        return res.json({ sucesso: true });
    } catch (err) {
        console.error('Erro ao atualizar senha do fiscal:', err);
        return res.status(500).json({ sucesso: false, mensagem: 'Não foi possível atualizar a senha.' });
    }
});

app.patch('/api/fiscais/:matricula/status', protegerRota, protegerPerfil('COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    const matricula = String(req.params.matricula || '').trim();
    const { ativo } = req.body;
    if (!matricula || typeof ativo !== 'boolean') {
        return res.status(400).json({ sucesso: false, mensagem: 'Informe uma matrícula e um status válido.' });
    }

    try {
        const { data, error } = await supabase
            .from('fiscal')
            .update({ ativo })
            .eq('matricula_fiscal', matricula)
            .select('matricula_fiscal, ativo');

        if (error) throw error;
        if (!data?.length) {
            return res.status(404).json({ sucesso: false, mensagem: 'Fiscal não encontrado.' });
        }
        return res.json({ sucesso: true, fiscal: data[0] });
    } catch (err) {
        console.error('Erro ao alterar status do fiscal:', err);
        return res.status(500).json({ sucesso: false, mensagem: 'Não foi possível alterar o status do fiscal.' });
    }
});


// ==========================================
// ROTAS DE INFRAÇÕES (LUIS)
// ==========================================
app.post('/infracoes', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    const { descricao, tipo, artigo, valor_base } = req.body;
    if (!descricao || !tipo || !artigo || !valor_base) {
        return res.status(400).json({ erro: "Erro: Preencha todos os campos obrigatórios para continuar." });
    }
    try {
        const getResp = await fetch(SUPABASE_URL_INFRACOES, { headers: headersFetch });
        const infracoesExistentes = await getResp.json();

        const proximoNumero = infracoesExistentes.length + 1;
        const novoId = `INF-${String(proximoNumero).padStart(3, '0')}`;

        const novaInfracao = { id_infracao: novoId, descricao, tipo, artigo, valor_base };

        const postResp = await fetch(SUPABASE_URL_INFRACOES, {
            method: 'POST',
            headers: headersFetch,
            body: JSON.stringify(novaInfracao)
        });

        if (postResp.ok) {
            return res.status(201).json({ mensagem: "Infração cadastrada com sucesso na Base de Dados!", infracao: novaInfracao });
        } else {
            return res.status(500).json({ erro: "Erro ao gravar no Supabase." });
        }
    } catch (error) {
        return res.status(500).json({ erro: "Erro interno no servidor." });
    }
});

app.get('/infracoes', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const urlOrdenada = `${SUPABASE_URL_INFRACOES}?order=id_infracao.asc`;
        const resposta = await fetch(urlOrdenada, { headers: headersFetch });
        const dados = await resposta.json();
        return res.status(200).json(dados);
    } catch (error) {
        return res.status(500).json({ erro: "Erro ao pesquisar infrações." });
    }
});

app.patch('/infracoes/:id', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    const idParam = req.params.id;
    try {
        const urlEdicao = `${SUPABASE_URL_INFRACOES}?id_infracao=eq.${idParam}`;
        const patchResp = await fetch(urlEdicao, {
            method: 'PATCH',
            headers: headersFetch,
            body: JSON.stringify(req.body)
        });
        if (patchResp.ok) {
            return res.status(200).json({ mensagem: "Infração atualizada com sucesso na Base de Dados!" });
        } else {
            return res.status(404).json({ erro: "Erro ao atualizar ou infração não encontrada." });
        }
    } catch (error) {
        return res.status(500).json({ erro: "Erro interno no servidor." });
    }
});

app.delete('/infracoes/:id', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    const idParam = req.params.id;
    try {
        const urlExclusao = `${SUPABASE_URL_INFRACOES}?id_infracao=eq.${idParam}`;
        const deleteResp = await fetch(urlExclusao, { method: 'DELETE', headers: headersFetch });
        if (deleteResp.ok) {
            return res.status(200).json({ mensagem: "Auto de Infração excluído com sucesso da Base de Dados!" });
        } else {
            return res.status(404).json({ erro: "Erro ao excluir ou infração não encontrada." });
        }
    } catch (error) {
        return res.status(500).json({ erro: "Erro interno no servidor." });
    }
});

// ==========================================
// CATEGORIAS DE INFRAÇÕES
// ==========================================

// Consultar categorias: Fiscal, Coordenador e Administrador
app.get('/api/categorias-infracoes',
    protegerRota,
    protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const { data, error } = await supabase
                .from('categoria_infracao')
                .select('id_categoria, nome, ativo')
                .eq('ativo', true)
                .order('nome', { ascending: true });

            if (error) throw error;

            return res.json(data || []);
        } catch (error) {
            console.error('Erro ao consultar categorias:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível consultar as categorias.'
            });
        }
    }
);

// Cadastrar categoria: Fiscal e Administrador
app.post('/api/categorias-infracoes',
    protegerRota,
    protegerPerfil('FISCAL', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const nome = typeof req.body.nome === 'string'
                ? req.body.nome.trim()
                : '';

            if (!nome) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Informe o nome da categoria.'
                });
            }

            if (nome.length > 150) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'O nome da categoria deve ter até 150 caracteres.'
                });
            }

            const { data: existente, error: erroConsulta } = await supabase
                .from('categoria_infracao')
                .select('id_categoria')
                .ilike('nome', nome)
                .limit(1)
                .maybeSingle();

            if (erroConsulta) throw erroConsulta;

            if (existente) {
                return res.status(409).json({
                    sucesso: false,
                    mensagem: 'Já existe uma categoria com esse nome.'
                });
            }

            const { data, error } = await supabase
                .from('categoria_infracao')
                .insert({ nome })
                .select('id_categoria, nome, ativo')
                .single();

            if (error) {
                if (error.code === '23505') {
                    return res.status(409).json({
                        sucesso: false,
                        mensagem: 'Já existe uma categoria com esse nome.'
                    });
                }
                throw error;
            }

            return res.status(201).json({
                sucesso: true,
                mensagem: 'Categoria cadastrada com sucesso.',
                categoria: data
            });
        } catch (error) {
            console.error('Erro ao cadastrar categoria:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível cadastrar a categoria.'
            });
        }
    }
);

// Editar nome ou status da categoria: Fiscal e Administrador
app.patch('/api/categorias-infracoes/:id',
    protegerRota,
    protegerPerfil('FISCAL', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Identificador de categoria inválido.'
                });
            }

            const payload = {};

            if (Object.prototype.hasOwnProperty.call(req.body, 'nome')) {
                if (
                    typeof req.body.nome !== 'string' ||
                    !req.body.nome.trim() ||
                    req.body.nome.trim().length > 150
                ) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: 'Informe um nome válido para a categoria.'
                    });
                }

                payload.nome = req.body.nome.trim();
            }

            if (Object.prototype.hasOwnProperty.call(req.body, 'ativo')) {
                if (typeof req.body.ativo !== 'boolean') {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: 'Informe um status válido.'
                    });
                }

                payload.ativo = req.body.ativo;
            }

            if (Object.keys(payload).length === 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Nenhum campo válido foi informado.'
                });
            }

            if (payload.nome) {
                const { data: existente, error: erroConsulta } = await supabase
                    .from('categoria_infracao')
                    .select('id_categoria')
                    .ilike('nome', payload.nome)
                    .neq('id_categoria', id)
                    .limit(1)
                    .maybeSingle();

                if (erroConsulta) throw erroConsulta;

                if (existente) {
                    return res.status(409).json({
                        sucesso: false,
                        mensagem: 'Já existe outra categoria com esse nome.'
                    });
                }
            }

            const { data, error } = await supabase
                .from('categoria_infracao')
                .update(payload)
                .eq('id_categoria', id)
                .select('id_categoria, nome, ativo')
                .maybeSingle();

            if (error) {
                if (error.code === '23505') {
                    return res.status(409).json({
                        sucesso: false,
                        mensagem: 'Já existe outra categoria com esse nome.'
                    });
                }
                throw error;
            }

            if (!data) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: 'Categoria não encontrada.'
                });
            }

            return res.json({
                sucesso: true,
                mensagem: 'Categoria atualizada com sucesso.',
                categoria: data
            });
        } catch (error) {
            console.error('Erro ao editar categoria:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível atualizar a categoria.'
            });
        }
    }
);

// ==========================================
// CATÁLOGO DE INFRAÇÕES
// ==========================================

// Consultar catálogo: Fiscal, Coordenador e Administrador
app.get('/api/catalogo-infracoes',
    protegerRota,
    protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const { data, error } = await supabase
                .from('catalogo_infracao')
                .select(`
                    *,
                    categoria:categoria_infracao (
                        id_categoria,
                        nome
                    )
                `)
                .order('codigo', { ascending: true });

            if (error) throw error;

            return res.json(data || []);
        } catch (error) {
            console.error('Erro ao consultar catálogo:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível consultar o catálogo de infrações.'
            });
        }
    }
);

// Cadastrar infração: Fiscal e Administrador
app.post('/api/catalogo-infracoes',
    protegerRota,
    protegerPerfil('FISCAL', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const {
                fk_categoria,
                descricao,
                dispositivo_conduta,
                fundamentacao_legal,
                ufm_minima,
                ufm_maxima
            } = req.body;

            const categoriaId = Number(fk_categoria);

            if (
                !Number.isInteger(categoriaId) || categoriaId <= 0 ||
                typeof descricao !== 'string' || !descricao.trim() ||
                typeof dispositivo_conduta !== 'string' || !dispositivo_conduta.trim() ||
                typeof fundamentacao_legal !== 'string' || !fundamentacao_legal.trim()
            ) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Preencha a categoria, a descrição, o dispositivo da conduta e a fundamentação legal.'
                });
            }

            if (
                !Number.isInteger(ufm_minima) ||
                !Number.isInteger(ufm_maxima) ||
                ufm_minima < 1 ||
                ufm_maxima < ufm_minima
            ) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Informe valores de UFM válidos. O máximo deve ser igual ou superior ao mínimo.'
                });
            }

            const { data: categoria, error: erroCategoria } = await supabase
                .from('categoria_infracao')
                .select('id_categoria')
                .eq('id_categoria', categoriaId)
                .eq('ativo', true)
                .maybeSingle();

            if (erroCategoria) throw erroCategoria;

            if (!categoria) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'A categoria selecionada não existe ou está inativa.'
                });
            }

            const payload = {
                fk_categoria: categoriaId,
                descricao: descricao.trim(),
                dispositivo_conduta: dispositivo_conduta.trim(),
                fundamentacao_legal: fundamentacao_legal.trim(),
                ufm_minima,
                ufm_maxima
            };

            const { data, error } = await supabase
                .from('catalogo_infracao')
                .insert(payload)
                .select(`
                    *,
                    categoria:categoria_infracao (
                        id_categoria,
                        nome
                    )
                `)
                .single();

            if (error) throw error;

            return res.status(201).json({
                sucesso: true,
                mensagem: 'Infração cadastrada com sucesso.',
                infracao: data
            });
        } catch (error) {
            console.error('Erro ao cadastrar infração:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível cadastrar a infração.'
            });
        }
    }
);

// Editar infração: Fiscal e Administrador
app.patch('/api/catalogo-infracoes/:id',
    protegerRota,
    protegerPerfil('FISCAL', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Identificador de infração inválido.'
                });
            }

            const camposPermitidos = [
                'fk_categoria',
                'descricao',
                'dispositivo_conduta',
                'fundamentacao_legal',
                'ufm_minima',
                'ufm_maxima'
            ];

            const payload = {};

            for (const campo of camposPermitidos) {
                if (Object.prototype.hasOwnProperty.call(req.body, campo)) {
                    payload[campo] = req.body[campo];
                }
            }

            if (Object.keys(payload).length === 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Nenhum campo válido foi informado para edição.'
                });
            }

            for (const campo of [
                'descricao',
                'dispositivo_conduta',
                'fundamentacao_legal'
            ]) {
                if (
                    Object.prototype.hasOwnProperty.call(payload, campo) &&
                    (typeof payload[campo] !== 'string' || !payload[campo].trim())
                ) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: `O campo ${campo} não pode ficar vazio.`
                    });
                }

                if (typeof payload[campo] === 'string') {
                    payload[campo] = payload[campo].trim();
                }
            }

            if (Object.prototype.hasOwnProperty.call(payload, 'fk_categoria')) {
                const categoriaId = Number(payload.fk_categoria);

                if (!Number.isInteger(categoriaId) || categoriaId <= 0) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: 'Categoria inválida.'
                    });
                }

                const { data: categoria, error: erroCategoria } = await supabase
                    .from('categoria_infracao')
                    .select('id_categoria')
                    .eq('id_categoria', categoriaId)
                    .eq('ativo', true)
                    .maybeSingle();

                if (erroCategoria) throw erroCategoria;

                if (!categoria) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: 'A categoria selecionada não existe ou está inativa.'
                    });
                }

                payload.fk_categoria = categoriaId;
            }

            for (const campo of ['ufm_minima', 'ufm_maxima']) {
                if (
                    Object.prototype.hasOwnProperty.call(payload, campo) &&
                    (!Number.isInteger(payload[campo]) || payload[campo] < 1)
                ) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: `O campo ${campo} deve ser um número inteiro igual ou superior a 1.`
                    });
                }
            }

            if (
                Object.prototype.hasOwnProperty.call(payload, 'ufm_minima') ||
                Object.prototype.hasOwnProperty.call(payload, 'ufm_maxima')
            ) {
                const { data: atual, error: erroConsulta } = await supabase
                    .from('catalogo_infracao')
                    .select('ufm_minima, ufm_maxima')
                    .eq('id_catalogo', id)
                    .maybeSingle();

                if (erroConsulta) throw erroConsulta;

                if (!atual) {
                    return res.status(404).json({
                        sucesso: false,
                        mensagem: 'Infração não encontrada.'
                    });
                }

                const minimo = payload.ufm_minima ?? atual.ufm_minima;
                const maximo = payload.ufm_maxima ?? atual.ufm_maxima;

                if (maximo < minimo) {
                    return res.status(400).json({
                        sucesso: false,
                        mensagem: 'A UFM máxima não pode ser inferior à UFM mínima.'
                    });
                }
            }

            const { data, error } = await supabase
                .from('catalogo_infracao')
                .update(payload)
                .eq('id_catalogo', id)
                .select(`
                    *,
                    categoria:categoria_infracao (
                        id_categoria,
                        nome
                    )
                `)
                .maybeSingle();

            if (error) throw error;

            if (!data) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: 'Infração não encontrada.'
                });
            }

            return res.json({
                sucesso: true,
                mensagem: 'Infração atualizada com sucesso.',
                infracao: data
            });
        } catch (error) {
            console.error('Erro ao editar infração:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível atualizar a infração.'
            });
        }
    }
);

// Ativar ou desativar infração: Fiscal e Administrador
app.patch('/api/catalogo-infracoes/:id/status',
    protegerRota,
    protegerPerfil('FISCAL', 'ADMINISTRADOR'),
    async (req, res) => {
        try {
            const id = Number(req.params.id);
            const { ativo } = req.body;

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Identificador de infração inválido.'
                });
            }

            if (typeof ativo !== 'boolean') {
                return res.status(400).json({
                    sucesso: false,
                    mensagem: 'Informe um status válido.'
                });
            }

            const { data, error } = await supabase
                .from('catalogo_infracao')
                .update({ ativo })
                .eq('id_catalogo', id)
                .select('*')
                .maybeSingle();

            if (error) throw error;

            if (!data) {
                return res.status(404).json({
                    sucesso: false,
                    mensagem: 'Infração não encontrada.'
                });
            }

            return res.json({
                sucesso: true,
                mensagem: ativo
                    ? 'Infração ativada com sucesso.'
                    : 'Infração desativada com sucesso.',
                infracao: data
            });
        } catch (error) {
            console.error('Erro ao alterar status da infração:', error);
            return res.status(500).json({
                sucesso: false,
                mensagem: 'Não foi possível alterar o status da infração.'
            });
        }
    }
);

// ==========================================

// ==========================================
const STATUS_PROCESSO_VALIDOS = [
    'Em Aberto', 'Defesa Apresentada', 'Em Julgamento',
    'Encerrado com Multa', 'Arquivado', 'Não Apresentou'
];

app.get('/api/autos/opcoes', protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const [contribuintes, fiscais] = await Promise.all([
            supabase.from('contribuinte').select('id_contribuinte,nome,razao_social,cpf,cnpj,tipo').order('nome'),
            supabase.from('fiscal').select('matricula_fiscal,nome').order('nome')
        ]);
        if (contribuintes.error) throw contribuintes.error;
        if (fiscais.error) throw fiscais.error;
        return res.json({ contribuintes: contribuintes.data || [], fiscais: fiscais.data || [] });
    } catch (error) {
        console.error('Erro ao carregar opções dos autos:', error);
        return res.status(500).json({ mensagem: 'Não foi possível carregar contribuintes e fiscais.' });
    }
});

app.get('/api/autos', protegerRota, protegerPerfil('FISCAL', 'COORDENADOR', 'ADMINISTRADOR'), async (req, res) => {
    try {
        let consulta = supabase.from('auto_infracao').select(`
            *,
            contribuinte:fk_contribuinte_id_contribuinte (*),
            infracao:infracao!fk_auto_infracao_id_auto (*),
            fiscal:fk_fiscal_matricula (nome)
        `).order('data_auto', { ascending: false });

        if (req.query.numero) consulta = consulta.ilike('numero_auto', `%${String(req.query.numero).trim()}%`);
        if (req.query.status && STATUS_PROCESSO_VALIDOS.includes(req.query.status)) consulta = consulta.eq('status_processo', req.query.status);

        const { data, error } = await consulta;
        if (error) throw error;

        const idsAutos = (data || []).map(auto => auto.id_auto).filter(Boolean);

        let defesasResult = { data: [], error: null };
        let pareceresResult = { data: [], error: null };

        if (idsAutos.length) {
            [defesasResult, pareceresResult] = await Promise.all([
                supabase.from('defesa').select('id_defesa,fk_auto_infracao_id_auto,status_defesa_enum,ativa,data_envio,observacoes,fora_prazo,documento_nome').in('fk_auto_infracao_id_auto', idsAutos),
                supabase.from('parecer').select('fk_auto_infracao_id_auto').in('fk_auto_infracao_id_auto', idsAutos)
            ]);
        }
        if (defesasResult.error) throw defesasResult.error;
        if (pareceresResult.error) throw pareceresResult.error;

        const defesasPorAuto = new Map();
        for (const defesa of defesasResult.data || []) {
            const chave = String(defesa.fk_auto_infracao_id_auto);
            const atual = defesasPorAuto.get(chave);
            if (!atual || (defesa.ativa !== false && atual.ativa === false)) {
                defesasPorAuto.set(chave, defesa);
            }
        }
        const idsComParecer = new Set(
            (pareceresResult.data || []).map(item => String(item.fk_auto_infracao_id_auto))
        );

        // Formata os dados unificando os relacionamentos para o frontend
               const resultado = (data || []).map(auto => {
            const infracoes = Array.isArray(auto.infracao)
                ? auto.infracao
                : auto.infracao
                    ? [auto.infracao]
                    : [];

            const inf = infracoes[0] || null;
            const contrib = Array.isArray(auto.contribuinte) ? auto.contribuinte[0] : auto.contribuinte;
            const fisc = Array.isArray(auto.fiscal) ? auto.fiscal[0] : auto.fiscal;
            const defesa = defesasPorAuto.get(String(auto.id_auto));
            const statusAuto = normalizarStatusTexto(auto.status_processo);
            const statusDefesaOriginal = normalizarStatusTexto(defesa?.status_defesa_enum);
            const statusDefesa = defesa?.ativa !== false
                && statusAuto === 'defesa apresentada'
                && statusDefesaOriginal === 'aguardando defesa'
                ? 'em analise'
                : statusDefesaOriginal;
            const prazo = calcularPrazoDefesaAuto(auto);
            const prazoExpirado = prazo ? new Date().toISOString().slice(0, 10) > prazo : false;

            let parecerElegivel = false;
            let parecerDecisao = null;
            let parecerMotivo = '';
            let parecerObservacao = '';
            const statusProcesso = normalizarStatusTexto(auto.status_processo);
            const processoBloqueado = ['encerrado com multa', 'arquivado']
                .includes(statusProcesso);

            if (processoBloqueado) {
                parecerMotivo = 'Este auto está encerrado ou arquivado.';
            } else if (idsComParecer.has(String(auto.id_auto))) {
                parecerMotivo = 'Este auto já possui parecer cadastrado.';
            } else if (defesa && defesa.ativa === false) {
                parecerMotivo = 'A defesa está inativa. Ative-a no módulo de Defesa antes de emitir o parecer.';
            } else if (defesa) {
                if (statusDefesa === 'deferida') {
                    parecerElegivel = true;
                    parecerDecisao = 'Improcedente';
                    parecerMotivo = 'Defesa deferida: o parecer deve ser improcedente.';
                    parecerObservacao = 'Defesa deferida - Aguardando parecer';
                } else if (statusDefesa === 'indeferida') {
                    parecerElegivel = true;
                    parecerDecisao = 'Procedente';
                    parecerMotivo = 'Defesa indeferida: o parecer deve ser procedente.';
                    parecerObservacao = 'Defesa indeferida - Aguardando parecer';
                } else {
                    parecerMotivo = 'A defesa ainda aguarda julgamento.';
                }
            } else if (prazoExpirado) {
                parecerElegivel = true;
                parecerMotivo = 'Não existe defesa registrada e o prazo de defesa expirou.';
                parecerObservacao = 'Defesa não apresentada - Aguardando parecer';
            } else {
                parecerMotivo = prazo
                    ? `O prazo de defesa ainda está vigente até ${prazo.split('-').reverse().join('/')}.`
                    : 'Não foi possível calcular o prazo de defesa.';
            }

            return {
                ...auto,
                infracao: infracoes,
                local: auto.local_ocorrencia || null,
                local_ocorrencia: auto.local_ocorrencia || null,
                valor_base: inf?.valor_base ?? null,
                tipo_infracao: inf?.tipo || auto.tipo_infracao || null,
                base_legal: inf?.artigo || auto.base_legal || null,
                nome_fiscal: fisc?.nome || null,
                nome_contribuinte: contrib?.nome || contrib?.razao_social || null,
                cpf: contrib?.cpf || null,
                cnpj: contrib?.cnpj || null,
                rua: contrib?.rua || null,
                numero: contrib?.numero || null,
                bairro: contrib?.bairro || null,
                parecer_elegivel: parecerElegivel,
                parecer_decisao: parecerDecisao,
                parecer_motivo: parecerMotivo,
                parecer_observacao: parecerObservacao,
                prazo_defesa_ate: prazo,
                defesa: defesa ? {
                    id_defesa: defesa.id_defesa,
                    status: defesa.status_defesa_enum || null,
                    ativa: defesa.ativa !== false,
                    data_envio: defesa.data_envio || null,
                    observacoes: defesa.observacoes || '',
                    fora_prazo: Boolean(defesa.fora_prazo),
                    documento_nome: defesa.documento_nome || null
                } : null
            };
        });

        return res.json(resultado);
    } catch (error) {
        console.error('Erro ao pesquisar autos:', error);
        return res.status(500).json({ mensagem: 'Não foi possível pesquisar os autos.' });
    }
});
app.post('/api/autos/imagens', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { nome, tipo, base64 } = req.body || {};
        if (!nome || !tipo || !String(tipo).startsWith('image/') || !base64) return res.status(400).json({ mensagem: 'Imagem inválida.' });
        const buffer = Buffer.from(String(base64), 'base64');
        if (!buffer.length || buffer.length > 2 * 1024 * 1024) return res.status(400).json({ mensagem: 'Cada imagem deve ter no máximo 2 MB.' });
        const extensao = (String(nome).split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const caminho = `${Date.now()}-${require('crypto').randomUUID()}.${extensao}`;
        const { error } = await supabase.storage.from('autos-evidencias').upload(caminho, buffer, { contentType: tipo, upsert: false });
        if (error) throw error;
        const { data } = supabase.storage.from('autos-evidencias').getPublicUrl(caminho);
        return res.status(201).json({ url: data.publicUrl });
    } catch (error) {
        console.error('Erro ao enviar imagem do auto:', error);
        return res.status(500).json({ mensagem: 'Não foi possível armazenar a imagem. Confira se o bucket autos-evidencias foi criado no Supabase.' });
    }
});

function gerarIdAuto() {
    // A coluna id_auto é CHAR(11), sem sequence/default no PostgreSQL.
    return require('crypto').randomBytes(8).toString('hex').slice(0, 11).toUpperCase();
}

// Recebe um único documento (CPF ou CNPJ), identifica o tipo, localiza o contribuinte
// e, se ele ainda não existir, cadastra. Retorna { id, criado }.
async function localizarOuCriarContribuinte(payload) {
    const informado = payload.documento || payload.cpf || payload.cnpj;
    if (!informado) throw new Error('Informe o CPF ou o CNPJ do contribuinte.');
    const doc = identificarDocumento(informado);
    if (doc.erro) throw new Error(doc.erro);

    const fisica = doc.tipo === 'CPF';
    const { data: encontrados, error: buscaErro } = await supabase.from('contribuinte')
        .select('id_contribuinte,tipo,contribuinte_tipo,cpf,cnpj,nome,razao_social')
        .or(`${doc.coluna}.eq.${doc.digitos},${doc.coluna}.eq.${doc.formatado}`)
        .limit(1);
    if (buscaErro) throw buscaErro;
    const existente = encontrados?.[0];
    if (existente) {
        const tipoEsperado = fisica ? 'Fisico' : 'Juridico';
        if (existente.tipo && existente.tipo !== tipoEsperado) throw new Error('O documento encontrado está classificado com um tipo incompatível no cadastro de contribuintes.');
        return { id: existente.id_contribuinte, criado: false };
    }

    const nome = String(payload.nome_contribuinte || payload.razao_social || '').trim();
    if (!nome) throw new Error(fisica ? 'Informe o nome da pessoa física.' : 'Informe a razão social da pessoa jurídica.');

    const novo = {
        id_contribuinte: require('crypto').randomUUID(),
        nome,
        tipo: fisica ? 'Fisico' : 'Juridico',
        contribuinte_tipo: fisica ? 1 : 2,
        cpf: fisica ? doc.digitos : null,
        cnpj: fisica ? null : doc.digitos,
        razao_social: fisica ? null : nome,
        rua: payload.rua || null,
        numero: payload.numero || null,
        bairro: payload.bairro || null
    };

    const { data, error } = await supabase.from('contribuinte').insert(novo).select('id_contribuinte').single();
    if (error) throw error;
    return { id: data.id_contribuinte, criado: true };
}

function camposAuto(payload) {
    const permitidos = ['numero_auto','data_auto','prazo_defesa','local_ocorrencia','descricao_detalhada','assinatura_autuado','url_auto','status_processo','base_legal','cnae','nome_fantasia','inicio_fiscalizacao','fim_fiscalizacao','responsavel_assinou','testemunha_nome','testemunha_matricula','observacoes','imagens_urls'];
    const resultado = {};
    for (const campo of permitidos) if (payload[campo] !== undefined) resultado[campo] = payload[campo] === '' ? null : payload[campo];
    return resultado;
}
async function prepararInfracoesAuto(selecionadas, idAuto) {
    if (!Array.isArray(selecionadas) || selecionadas.length === 0) {
        throw new Error('Selecione pelo menos uma infração para o auto.');
    }

    const ids = selecionadas.map(item => Number(item?.id_catalogo));

    if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
        throw new Error('Uma ou mais infrações selecionadas são inválidas.');
    }

    if (new Set(ids).size !== ids.length) {
        throw new Error('A mesma infração não pode ser adicionada duas vezes ao mesmo auto.');
    }

    const { data: catalogo, error } = await supabase
        .from('catalogo_infracao')
        .select(`
            id_catalogo,
            codigo,
            descricao,
            dispositivo_conduta,
            fundamentacao_legal,
            ufm_minima,
            ufm_maxima,
            ativo,
            categoria:categoria_infracao (
                id_categoria,
                nome
            )
        `)
        .in('id_catalogo', ids)
        .eq('ativo', true);

    if (error) throw error;

    if (!catalogo || catalogo.length !== ids.length) {
        throw new Error('Uma ou mais infrações não existem ou estão inativas no catálogo.');
    }

    return selecionadas.map(item => {
        const idCatalogo = Number(item.id_catalogo);
        const infracao = catalogo.find(
            registro => Number(registro.id_catalogo) === idCatalogo
        );

        if (!infracao) {
            throw new Error('Não foi possível localizar uma infração selecionada.');
        }

        const valorAplicado = Number(item.ufm_aplicada);
        const minimo = Number(infracao.ufm_minima);
        const maximo = Number(infracao.ufm_maxima);

        if (
            !Number.isInteger(valorAplicado) ||
            !Number.isInteger(minimo) ||
            !Number.isInteger(maximo) ||
            valorAplicado < minimo ||
            valorAplicado > maximo
        ) {
            throw new Error(
                `O valor aplicado à infração ${infracao.codigo} deve estar entre ${minimo} e ${maximo} UFMS.`
            );
        }

        if (minimo === maximo && valorAplicado !== minimo) {
            throw new Error(
                `A infração ${infracao.codigo} possui valor fixo de ${minimo} UFMS.`
            );
        }

        const categoria = Array.isArray(infracao.categoria)
            ? infracao.categoria[0]
            : infracao.categoria;

        return {
            id_infracao: require('crypto').randomUUID(),
            fk_auto_infracao_id_auto: idAuto,
            fk_catalogo_infracao: infracao.id_catalogo,
            codigo_catalogo: infracao.codigo,
            categoria_nome: categoria?.nome || null,
            descricao: infracao.descricao,
            dispositivo_conduta: infracao.dispositivo_conduta,
            fundamentacao_legal: infracao.fundamentacao_legal,
            tipo: categoria?.nome || null,
            artigo: infracao.fundamentacao_legal,
            valor_base: valorAplicado,
            ufm_minima: minimo,
            ufm_maxima: maximo
        };
    });
}
// Função auxiliar para buscar o auto com todas as suas relações montadas
async function buscarAutoCompleto(idAuto) {
    const { data: auto, error } = await supabase
        .from('auto_infracao')
        .select(`
            *,
            contribuinte:fk_contribuinte_id_contribuinte (*),
            infracao:infracao!fk_auto_infracao_id_auto (*),
            fiscal:fk_fiscal_matricula (nome)
        `)
        .eq('id_auto', idAuto)
        .single();

    if (error || !auto) return null;

    const infracoes = Array.isArray(auto.infracao)
        ? auto.infracao
        : auto.infracao
            ? [auto.infracao]
            : [];

    const inf = infracoes[0] || null;
    const contrib = Array.isArray(auto.contribuinte) ? auto.contribuinte[0] : auto.contribuinte;
    const fisc = Array.isArray(auto.fiscal) ? auto.fiscal[0] : auto.fiscal;

        return {
        ...auto,
        infracao: infracoes,
        local: auto.local_ocorrencia || null,
        local_ocorrencia: auto.local_ocorrencia || null,
        valor_base: inf?.valor_base ?? null,
        tipo_infracao: inf?.tipo || auto.tipo_infracao || null,
        base_legal: inf?.artigo || auto.base_legal || null,
        descricao_infracao: inf?.descricao || auto.descricao_detalhada || null,
        nome_fiscal: fisc?.nome || null,
        nome_contribuinte: contrib?.nome || contrib?.razao_social || null,
        cpf: contrib?.cpf || null,
        cnpj: contrib?.cnpj || null,
        rua: contrib?.rua || null,
        numero: contrib?.numero || null,
        bairro: contrib?.bairro || null
    };
}
// ROTA DE CRIAÇÃO (POST)
app.post('/api/autos', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    const usuario = req.session.usuario;
    const body = req.body || {};
    const administrador = usuario.perfil === 'ADMINISTRADOR';
    const matricula = administrador
        ? String(body.fk_fiscal_matricula || '').trim()
        : usuario.matricula_fiscal;
    if (administrador && !matricula) {
        return res.status(400).json({ mensagem: 'Selecione o fiscal responsável pelo auto.' });
    }
    if (!matricula) return res.status(403).json({ mensagem: 'A sessão não está vinculada a uma matrícula de fiscal.' });

    try {
        if (administrador) {
            const { data: fiscal, error } = await supabase.from('fiscal')
                .select('matricula_fiscal').eq('matricula_fiscal', matricula).maybeSingle();
            if (error) throw error;
            if (!fiscal) return res.status(400).json({ mensagem: 'Fiscal responsável não encontrado.' });
        }

        if (!body.numero_auto || !body.data_auto) {
            return res.status(400).json({
                mensagem: 'Informe o número e a data do auto.'
            });
        }

        const idAuto = gerarIdAuto();

        const infracoesParaSalvar = await prepararInfracoesAuto(
            body.infracoes,
            idAuto
        );

        const contribuinte = await localizarOuCriarContribuinte(body);
        const auto = {
            ...camposAuto(body),
            id_auto: idAuto,
            fk_fiscal_matricula: matricula,
            fk_contribuinte_id_contribuinte: contribuinte.id,
            status_processo: body.status_processo || 'Em Aberto'
        };

        if (!STATUS_PROCESSO_VALIDOS.includes(auto.status_processo)) {
            throw new Error('Status de processo inválido.');
        }

        const { data: criado, error: autoErro } = await supabase
            .from('auto_infracao')
            .insert(auto)
            .select()
            .single();

        if (autoErro) throw autoErro;

        const { error: infracaoErro } = await supabase
            .from('infracao')
            .insert(infracoesParaSalvar);

        if (infracaoErro) {
            await supabase
                .from('auto_infracao')
                .delete()
                .eq('id_auto', criado.id_auto);

            throw infracaoErro;
        }

        // Retorna o objeto completo formatado
        const autoCompleto = await buscarAutoCompleto(criado.id_auto);
        return res.status(201).json({ ...autoCompleto, contribuinte_criado: contribuinte.criado });
    } catch (error) {
        console.error('Erro ao cadastrar auto:', error);
        return res.status(400).json({ mensagem: error.message || 'Não foi possível cadastrar o auto.' });
    }
});

// ROTA DE EDIÇÃO (PATCH)
app.patch('/api/autos/:id', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    const usuario = req.session.usuario;
    const administrador = usuario.perfil === 'ADMINISTRADOR';
    const matricula = usuario.matricula_fiscal;
    if (!administrador && !matricula) return res.status(403).json({ mensagem: 'Somente o fiscal responsável pode editar este auto.' });
    try {
        const camposProtegidos = [
            'infracoes',
            'tipo_infracao',
            'base_legal',
            'descricao_infracao',
            'valor_base'
        ];

        if (camposProtegidos.some(campo =>
            Object.prototype.hasOwnProperty.call(req.body || {}, campo)
        )) {
            return res.status(400).json({
                mensagem: 'As infrações e seus enquadramentos não podem ser alterados após a lavratura do auto.'
            });
        }

        const payload = camposAuto(req.body || {});


        const busca = supabase.from('auto_infracao').select('id_auto').eq('id_auto', req.params.id);
        if (!administrador) busca.eq('fk_fiscal_matricula', matricula);
        const { data: autoAtual, error: buscaErro } = await busca.maybeSingle();
        if (buscaErro) throw buscaErro;
        if (!autoAtual) return res.status(404).json({ mensagem: 'Auto não encontrado ou você não é o fiscal responsável.' });

        if (payload.status_processo && !STATUS_PROCESSO_VALIDOS.includes(payload.status_processo)) throw new Error('Status de processo inválido.');

        if (Object.keys(payload).length) {
            const atualizacao = supabase.from('auto_infracao').update(payload).eq('id_auto', req.params.id);
            if (!administrador) atualizacao.eq('fk_fiscal_matricula', matricula);
            const { error } = await atualizacao;
            if (error) throw error;
        }
        if (camposProtegidos.some(campo =>
            Object.prototype.hasOwnProperty.call(req.body || {}, campo)
        )) {
            return res.status(400).json({
                mensagem: 'As infrações e seus enquadramentos não podem ser alterados após a lavratura do auto.'
            });
        }
        // Retorna o objeto completo atualizado
        const autoCompleto = await buscarAutoCompleto(req.params.id);
        return res.json(autoCompleto);
    } catch (error) {
        console.error('Erro ao editar auto:', error);
        return res.status(400).json({ mensagem: error.message || 'Não foi possível atualizar o auto.' });
    }
});

app.delete('/api/autos/:id', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    const usuario = req.session.usuario;
    const administrador = usuario.perfil === 'ADMINISTRADOR';
    const matricula = usuario.matricula_fiscal;
    if (!administrador && !matricula) return res.status(403).json({ mensagem: 'Somente o fiscal responsável pode excluir este auto.' });
    try {
        const exclusao = supabase.from('auto_infracao').delete().eq('id_auto', req.params.id);
        if (!administrador) exclusao.eq('fk_fiscal_matricula', matricula);
        const { data, error } = await exclusao.select('id_auto').maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ mensagem: 'Auto não encontrado ou você não é o fiscal responsável.' });
        return res.json({ mensagem: 'Auto excluído.', id_auto: data.id_auto });
    } catch (error) {
        console.error('Erro ao excluir auto:', error);
        return res.status(400).json({ mensagem: error.message || 'Não foi possível excluir o auto.' });
    }
});

// ==========================================
// ROTAS DE MULTAS (LUIS)
// ==========================================
const VALOR_UFM_REAIS = 29.00;

function prazoDefesaVencido(dataAutoStr) {
    if (!dataAutoStr) return false;
    const partes = String(dataAutoStr).split('T')[0].split('-');
    if (partes.length !== 3) return false;

    const limite = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
    limite.setDate(limite.getDate() + 15);
    limite.setHours(23, 59, 59, 999);

    return new Date() > limite;
}

function extrairIdAuto(obj) {
    if (!obj) return '';
    return String(
        obj.fk_auto_infracao_id_auto ??
        obj.fk_auto_infracao ??
        obj.id_auto ??
        obj.auto_id ??
        obj.numero_auto ??
        ''
    ).trim();
}

function extrairIdDefesa(obj) {
    if (!obj) return '';
    return String(
        obj.fk_defesa_id_defesa ??
        obj.fk_defesa ??
        obj.id_defesa ??
        obj.defesa_id ??
        obj.id ??
        ''
    ).trim();
}

async function buscarDefesasEPareceres() {
    let defesas = [];
    let pareceres = [];

    try {
        const resDef = await supabase.from('defesa').select('*');
        if (!resDef.error && resDef.data) {
            defesas = resDef.data;
        } else {
            const resDefPlural = await supabase.from('defesas').select('*');
            if (!resDefPlural.error && resDefPlural.data) defesas = resDefPlural.data;
        }
    } catch (_) {
        defesas = [];
    }

    try {
        const resPar = await supabase.from('parecer').select('*');
        if (!resPar.error && resPar.data) {
            pareceres = resPar.data;
        } else {
            const resParPlural = await supabase.from('pareceres').select('*');
            if (!resParPlural.error && resParPlural.data) pareceres = resParPlural.data;
        }
    } catch (_) {
        pareceres = [];
    }

    return { defesas, pareceres };
}

function autoAptoParaMulta(auto, defesas = [], pareceres = []) {
    const status = (auto.status_processo || 'Em Aberto').trim();

    if (['Encerrado com Multa', 'Arquivado', 'Deferido', 'Improcedente', 'Cancelado'].includes(status)) {
        return false;
    }

    if (['Procedente', 'Indeferido', 'Em Julgamento'].includes(status)) {
        return true;
    }

    const idAuto = String(auto.id_auto || '').trim();
    const numAuto = String(auto.numero_auto || '').trim();

    const defesasDoAuto = defesas.filter(d => {
        const refAuto = extrairIdAuto(d);
        return refAuto !== '' && (refAuto === idAuto || (numAuto !== '' && refAuto === numAuto));
    });
    const idsDefesa = defesasDoAuto.map(d => extrairIdDefesa(d)).filter(Boolean);

    const pareceresAtivos = pareceres.filter(p => {
        const refAuto = extrairIdAuto(p);
        const refDefesa = extrairIdDefesa(p);
        const mesmoAuto =
            (refAuto !== '' && (refAuto === idAuto || (numAuto !== '' && refAuto === numAuto))) ||
            (refDefesa !== '' && idsDefesa.includes(refDefesa));

        const statusParecer = String(p.decisao || p.resultado || p.status || '').toLowerCase().trim();
        return mesmoAuto && statusParecer !== 'cancelado';
    });

    // Se há parecer ativo (ex: Procedente), ele prevalece mesmo se prazo_cobranca_suspenso ainda estiver true
    if (pareceresAtivos.length > 0) {
        return pareceresAtivos.some(p => {
            const decisao = String(p.decisao || p.resultado || p.status || '').toLowerCase().trim();
            return decisao === 'procedente' || decisao === 'indeferido';
        });
    }

    // Sem parecer ativo: se houver defesa em andamento ou cobrança suspensa, aguarda julgamento
    if (
        auto.prazo_cobranca_suspenso === true ||
        defesasDoAuto.length > 0 ||
        ['Em Análise', 'Em Defesa', 'Aguardando Parecer', 'Defesa Apresentada'].includes(status)
    ) {
        return false;
    }

    // Sem defesa e sem parecer: libera apenas após vencer o prazo de 15 dias
    return prazoDefesaVencido(auto.data_auto);
}

app.get('/api/multas/pendentes', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('auto_infracao')
            .select(`
                id_auto,
                numero_auto,
                data_auto,
                status_processo,
                prazo_cobranca_suspenso,
                descricao_detalhada,
                base_legal,
                contribuinte:fk_contribuinte_id_contribuinte (nome, cpf, cnpj),
                infracao:infracao!fk_auto_infracao_id_auto (
                    id_infracao,
                    descricao,
                    tipo,
                    artigo,
                    valor_base,
                    categoria_nome,
                    dispositivo_conduta,
                    ufm_minima,
                    ufm_maxima,
                    catalogo:fk_catalogo_infracao (
                        codigo,
                        descricao,
                        ufm_minima,
                        ufm_maxima
                    )
                )
            `)
            .not('status_processo', 'in', '("Encerrado com Multa","Arquivado")')
            .order('data_auto', { ascending: false });

        if (error) throw error;

        const { defesas, pareceres } = await buscarDefesasEPareceres();

        const pendentes = (data || [])
            .filter(auto => autoAptoParaMulta(auto, defesas, pareceres))
            .map(auto => {
                const contrib = Array.isArray(auto.contribuinte) ? auto.contribuinte[0] : auto.contribuinte;
                const listaInf = Array.isArray(auto.infracao)
                    ? auto.infracao
                    : (auto.infracao ? [auto.infracao] : []);

                let somaUfms = 0;
                let somaMin = 0;
                let somaMax = 0;
                let possuiFaixa = false;
                const descricoes = [];

                listaInf.forEach(inf => {
                    const cat = inf?.catalogo
                        ? (Array.isArray(inf.catalogo) ? inf.catalogo[0] : inf.catalogo)
                        : null;

                    const minItem = inf?.ufm_minima ?? cat?.ufm_minima ?? null;
                    const maxItem = inf?.ufm_maxima ?? cat?.ufm_maxima ?? minItem;
                    const baseItem = inf?.valor_base ?? minItem ?? 0;

                    if (minItem !== null && minItem !== undefined) {
                        possuiFaixa = true;
                        somaMin += Number(minItem);
                        somaMax += Number(maxItem ?? minItem);
                    }

                    somaUfms += Number(baseItem || 0);

                    const descItem =
                        (cat?.codigo && cat?.descricao ? `${cat.codigo} - ${cat.descricao}` : null) ||
                        cat?.descricao ||
                        inf?.descricao ||
                        inf?.categoria_nome ||
                        inf?.tipo ||
                        inf?.dispositivo_conduta ||
                        inf?.artigo;

                    if (descItem) descricoes.push(descItem);
                });

                const descricaoInfracao =
                    descricoes.join(' | ') ||
                    auto.descricao_detalhada ||
                    auto.base_legal ||
                    '-';

                return {
                    id_auto: auto.id_auto,
                    numero_auto: auto.numero_auto || auto.id_auto,
                    data_auto: auto.data_auto,
                    status_processo: auto.status_processo,
                    contribuinte: contrib?.nome || 'Não informado',
                    documento: contrib?.cpf || contrib?.cnpj || 'N/A',
                    descricao_infracao: descricaoInfracao,
                    ufms: somaUfms,
                    ufm_minima: possuiFaixa ? somaMin : null,
                    ufm_maxima: possuiFaixa ? somaMax : null,
                    valor_calculado: somaUfms * VALOR_UFM_REAIS
                };
            });

        return res.json(pendentes);
    } catch (err) {
        console.error('Erro ao buscar autos pendentes de multa:', err);
        return res.status(500).json({ mensagem: 'Erro ao carregar autos pendentes.' });
    }
});

app.get('/api/multas', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('multa')
            .select(`
                *,
                auto_infracao:fk_auto_infracao_id_auto (
                    numero_auto,
                    contribuinte:fk_contribuinte_id_contribuinte (nome, cpf, cnpj),
                    infracao:infracao!fk_auto_infracao_id_auto (
                        valor_base,
                        ufm_minima,
                        ufm_maxima,
                        catalogo:fk_catalogo_infracao (ufm_minima, ufm_maxima)
                    )
                )
            `)
            .order('data_emissao', { ascending: false });

        if (error) throw error;

        const multasFormatadas = (data || []).map(m => {
            const auto = Array.isArray(m.auto_infracao) ? m.auto_infracao[0] : m.auto_infracao;
            const contrib = auto?.contribuinte
                ? (Array.isArray(auto.contribuinte) ? auto.contribuinte[0] : auto.contribuinte)
                : null;
            const listaInf = Array.isArray(auto?.infracao)
                ? auto.infracao
                : (auto?.infracao ? [auto.infracao] : []);

            let somaMin = 0;
            let somaMax = 0;
            let somaBase = 0;
            let possuiFaixa = false;

            listaInf.forEach(inf => {
                const cat = inf?.catalogo
                    ? (Array.isArray(inf.catalogo) ? inf.catalogo[0] : inf.catalogo)
                    : null;
                const minItem = inf?.ufm_minima ?? cat?.ufm_minima ?? null;
                const maxItem = inf?.ufm_maxima ?? cat?.ufm_maxima ?? minItem;

                if (minItem !== null && minItem !== undefined) {
                    possuiFaixa = true;
                    somaMin += Number(minItem);
                    somaMax += Number(maxItem ?? minItem);
                }
                somaBase += Number(inf?.valor_base ?? minItem ?? 0);
            });

            const valorNum = Number(m.valor || 0);
            const ufmsCalculadas = valorNum > 0 && valorNum % VALOR_UFM_REAIS === 0
                ? valorNum / VALOR_UFM_REAIS
                : (somaBase > 0 ? somaBase : Number((valorNum / VALOR_UFM_REAIS).toFixed(2)));

            return {
                ...m,
                numero_auto: auto?.numero_auto || m.fk_auto_infracao_id_auto,
                contribuinte: contrib?.nome || 'Não informado',
                documento: contrib?.cpf || contrib?.cnpj || 'N/A',
                ufms: ufmsCalculadas,
                ufm_minima: possuiFaixa ? somaMin : null,
                ufm_maxima: possuiFaixa ? somaMax : null
            };
        });

        return res.json(multasFormatadas);
    } catch (err) {
        console.error('Erro ao listar multas:', err);
        return res.status(500).json({ mensagem: 'Erro ao listar multas.' });
    }
});

app.post('/api/multas', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const { fk_auto_infracao_id_auto, ufms, data_vencimento } = req.body;
        if (!fk_auto_infracao_id_auto || ufms === undefined || ufms === null || ufms === '') {
            return res.status(400).json({ mensagem: 'Informe o auto de infração e a quantidade de UFMs.' });
        }

        const ufmsInformadas = Number(ufms);
        if (!Number.isInteger(ufmsInformadas) || ufmsInformadas < 1) {
            return res.status(400).json({ mensagem: 'A quantidade de UFMs deve ser um número inteiro maior ou igual a 1.' });
        }

        if (!data_vencimento || !/^\d{4}-\d{2}-\d{2}$/.test(data_vencimento)) {
            return res.status(400).json({ mensagem: 'Informe uma data de vencimento válida.' });
        }

        const { data: autoExistente, error: erroAuto } = await supabase
            .from('auto_infracao')
            .select(`
                id_auto,
                numero_auto,
                data_auto,
                status_processo,
                prazo_cobranca_suspenso,
                infracao:infracao!fk_auto_infracao_id_auto (
                    id_infracao,
                    ufm_minima,
                    ufm_maxima,
                    catalogo:fk_catalogo_infracao (ufm_minima, ufm_maxima)
                )
            `)
            .eq('id_auto', fk_auto_infracao_id_auto)
            .maybeSingle();
        if (erroAuto) throw erroAuto;
        if (!autoExistente) {
            return res.status(404).json({ mensagem: 'Auto de infração não encontrado.' });
        }
        if (['Encerrado com Multa', 'Arquivado'].includes(autoExistente.status_processo)) {
            return res.status(409).json({ mensagem: 'Este auto já está encerrado ou arquivado.' });
        }

        const { defesas, pareceres } = await buscarDefesasEPareceres();
        if (!autoAptoParaMulta(autoExistente, defesas, pareceres)) {
            return res.status(409).json({
                mensagem: 'Este auto ainda está no prazo de defesa ou aguardando julgamento.'
            });
        }

        const listaInf = Array.isArray(autoExistente.infracao)
            ? autoExistente.infracao
            : (autoExistente.infracao ? [autoExistente.infracao] : []);

        let somaMin = 0;
        let somaMax = 0;
        let possuiFaixa = false;

        listaInf.forEach(inf => {
            const cat = inf?.catalogo
                ? (Array.isArray(inf.catalogo) ? inf.catalogo[0] : inf.catalogo)
                : null;
            const minItem = inf?.ufm_minima ?? cat?.ufm_minima ?? null;
            const maxItem = inf?.ufm_maxima ?? cat?.ufm_maxima ?? minItem;
            if (minItem !== null && minItem !== undefined) {
                possuiFaixa = true;
                somaMin += Number(minItem);
                somaMax += Number(maxItem ?? minItem);
            }
        });

        if (possuiFaixa && (ufmsInformadas < somaMin || ufmsInformadas > somaMax)) {
            return res.status(400).json({
                mensagem: `A quantidade de UFMs deve ser um número inteiro entre ${somaMin} e ${somaMax}.`
            });
        }

        const { data: multaExistente, error: erroMultaExistente } = await supabase
            .from('multa')
            .select('id_multa')
            .eq('fk_auto_infracao_id_auto', fk_auto_infracao_id_auto)
            .in('status', ['Emitida', 'Pendente', 'Paga'])
            .limit(1)
            .maybeSingle();
        if (erroMultaExistente) throw erroMultaExistente;
        if (multaExistente) {
            return res.status(409).json({ mensagem: 'Este auto já possui uma multa emitida.' });
        }

        const { data: multasIds, error: erroIds } = await supabase
         .from('multa')
         .select('id_multa');
     if (erroIds) throw erroIds;

     const maiorNumero = (multasIds || []).reduce((max, item) => {
         const match = String(item.id_multa || '').match(/^MUL-(\d+)$/i);
         const num = match ? Number(match[1]) : 0;
         return num > max ? num : max;
     }, 0);

     const novoId = `MUL-${String(maiorNumero + 1).padStart(3, '0')}`;
     const hoje = new Date().toISOString().split('T')[0];

        const novaMulta = {
            id_multa: novoId,
            fk_auto_infracao_id_auto,
            valor: ufmsInformadas * VALOR_UFM_REAIS,
            data_emissao: hoje,
            data_vencimento,
            status: 'Emitida',
            arquivo_dam: `/dam/${novoId}.pdf`
        };

        const { data, error } = await supabase.from('multa').insert([novaMulta]).select().single();
        if (error) throw error;

        if (listaInf.length === 1) {
            await supabase
                .from('infracao')
                .update({ valor_base: ufmsInformadas })
                .eq('id_infracao', listaInf[0].id_infracao);
        }

        const { error: erroStatus } = await supabase
            .from('auto_infracao')
            .update({ status_processo: 'Encerrado com Multa' })
            .eq('id_auto', fk_auto_infracao_id_auto);
        if (erroStatus) {
            await supabase.from('multa').delete().eq('id_multa', novoId);
            throw erroStatus;
        }

        return res.status(201).json({ mensagem: 'Multa emitida com sucesso!', multa: data });
    } catch (err) {
        console.error('Erro ao emitir multa:', err);
        return res.status(500).json({ mensagem: 'Erro ao emitir multa no banco de dados.' });
    }
});

app.patch('/api/multas/:id', protegerRota, protegerPerfil('FISCAL', 'ADMINISTRADOR'), async (req, res) => {
    try {
        const idMulta = req.params.id;
        const { ufms, data_vencimento, status, motivo_cancelamento } = req.body;

        const { data: multaAtual, error: erroBusca } = await supabase
            .from('multa')
            .select(`
                id_multa,
                status,
                fk_auto_infracao_id_auto,
                auto_infracao:fk_auto_infracao_id_auto (
                    infracao:infracao!fk_auto_infracao_id_auto (
                        id_infracao,
                        ufm_minima,
                        ufm_maxima,
                        catalogo:fk_catalogo_infracao (ufm_minima, ufm_maxima)
                    )
                )
            `)
            .eq('id_multa', idMulta)
            .maybeSingle();

        if (erroBusca) throw erroBusca;
        if (!multaAtual) {
            return res.status(404).json({ mensagem: 'Multa não encontrada.' });
        }

        if ((multaAtual.status || 'Emitida') !== 'Emitida') {
            return res.status(409).json({
                mensagem: `Não é possível alterar uma multa com status "${multaAtual.status}".`
            });
        }

        const auto = Array.isArray(multaAtual.auto_infracao) ? multaAtual.auto_infracao[0] : multaAtual.auto_infracao;
        const listaInf = Array.isArray(auto?.infracao)
            ? auto.infracao
            : (auto?.infracao ? [auto.infracao] : []);

        let somaMin = 0;
        let somaMax = 0;
        let possuiFaixa = false;

        listaInf.forEach(inf => {
            const cat = inf?.catalogo
                ? (Array.isArray(inf.catalogo) ? inf.catalogo[0] : inf.catalogo)
                : null;
            const minItem = inf?.ufm_minima ?? cat?.ufm_minima ?? null;
            const maxItem = inf?.ufm_maxima ?? cat?.ufm_maxima ?? minItem;
            if (minItem !== null && minItem !== undefined) {
                possuiFaixa = true;
                somaMin += Number(minItem);
                somaMax += Number(maxItem ?? minItem);
            }
        });

        const atualizacao = {};

        if (ufms !== undefined && ufms !== null && ufms !== '') {
            const ufmsInformadas = Number(ufms);
            if (!Number.isInteger(ufmsInformadas) || ufmsInformadas < 1) {
                return res.status(400).json({ mensagem: 'A quantidade de UFMs deve ser um número inteiro maior ou igual a 1.' });
            }
            if (possuiFaixa && (ufmsInformadas < somaMin || ufmsInformadas > somaMax)) {
                return res.status(400).json({
                    mensagem: `A quantidade de UFMs deve ser um número inteiro entre ${somaMin} e ${somaMax}.`
                });
            }
            atualizacao.valor = ufmsInformadas * VALOR_UFM_REAIS;

            if (listaInf.length === 1) {
                await supabase
                    .from('infracao')
                    .update({ valor_base: ufmsInformadas })
                    .eq('id_infracao', listaInf[0].id_infracao);
            }
        }

        if (data_vencimento !== undefined) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(data_vencimento)) {
                return res.status(400).json({ mensagem: 'Informe uma data de vencimento válida.' });
            }
            atualizacao.data_vencimento = data_vencimento;
        }
        if (status !== undefined) {
            if (!['Paga', 'Cancelada'].includes(status)) {
                return res.status(400).json({ mensagem: 'Transição de status inválida.' });
            }
            atualizacao.status = status;
        }
        if (motivo_cancelamento !== undefined) atualizacao.motivo_cancelamento = motivo_cancelamento;
        if (Object.keys(atualizacao).length === 0) {
            return res.status(400).json({ mensagem: 'Informe pelo menos um campo para atualizar.' });
        }

        const { data, error } = await supabase
            .from('multa')
            .update(atualizacao)
            .eq('id_multa', idMulta)
            .select()
            .single();

        if (error) throw error;

        if (status === 'Cancelada' && data?.fk_auto_infracao_id_auto) {
            const { error: erroStatus } = await supabase
                .from('auto_infracao')
                .update({ status_processo: 'Em Julgamento' })
                .eq('id_auto', data.fk_auto_infracao_id_auto);
            if (erroStatus) throw erroStatus;
        }

        return res.json({ mensagem: 'Multa atualizada com sucesso!', multa: data });
    } catch (err) {
        console.error('Erro ao atualizar multa:', err);
        return res.status(500).json({ mensagem: 'Erro ao atualizar multa.' });
    }
});


// ==========================================
// INICIAR SERVIDOR
// ==========================================
app.listen(PORT, () => {
    console.log(`Servidor unificado rodando em: http://localhost:${PORT}`);
});

function normalizarStatusTexto(valor) {
    return String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

function calcularPrazoDefesaAuto(auto) {
    if (auto?.prazo_defesa_ate) return String(auto.prazo_defesa_ate).slice(0, 10);
    if (!auto?.data_auto) return null;
    const emissao = new Date(`${String(auto.data_auto).slice(0, 10)}T12:00:00Z`);
    if (Number.isNaN(emissao.getTime())) return null;
    emissao.setUTCDate(emissao.getUTCDate() + 10);
    return emissao.toISOString().slice(0, 10);
}

async function obterContextoParecer(idAuto) {
    const { data: auto, error: erroAuto } = await supabase
        .from('auto_infracao')
        .select('id_auto,numero_auto,data_auto,prazo_defesa_ate,status_processo')
        .eq('id_auto', idAuto)
        .maybeSingle();
    if (erroAuto) throw erroAuto;
    if (!auto) return { auto: null, defesa: null, elegivel: false, motivo: 'Auto não encontrado.' };

    const statusProcesso = normalizarStatusTexto(auto.status_processo);
    if (['encerrado com multa', 'arquivado'].includes(statusProcesso)) {
        return { auto, defesa: null, elegivel: false, motivo: 'Este auto já foi encerrado ou arquivado.' };
    }

    const { data: defesas, error: erroDefesa } = await supabase
        .from('defesa')
        .select('id_defesa,status_defesa_enum,ativa,data_envio,fora_prazo')
        .eq('fk_auto_infracao_id_auto', idAuto);
    if (erroDefesa) throw erroDefesa;

    const defesaAtiva = (defesas || []).find(item => item.ativa !== false)
        || (defesas || []).find(item => item.status_defesa_enum);

    if (defesaAtiva) {
        const statusAuto = normalizarStatusTexto(auto.status_processo);
        const statusDefesaOriginal = normalizarStatusTexto(defesaAtiva.status_defesa_enum);
        const statusDefesa = defesaAtiva.ativa !== false
            && statusAuto === 'defesa apresentada'
            && statusDefesaOriginal === 'aguardando defesa'
            ? 'em analise'
            : statusDefesaOriginal;
        if (statusDefesa === 'deferida') {
            return { auto, defesa: defesaAtiva, elegivel: true, decisaoObrigatoria: 'Improcedente', motivo: 'Defesa deferida: o parecer deve ser improcedente.', observacao: 'Defesa deferida - Aguardando parecer' };
        }
        if (statusDefesa === 'indeferida') {
            return { auto, defesa: defesaAtiva, elegivel: true, decisaoObrigatoria: 'Procedente', motivo: 'Defesa indeferida: o parecer deve ser procedente.', observacao: 'Defesa indeferida - Aguardando parecer' };
        }
        return {
            auto,
            defesa: defesaAtiva,
            elegivel: false,
            motivo: 'Este auto possui uma defesa pendente de julgamento. Aguarde a decisão Deferida ou Indeferida.'
        };
    }

    const prazo = calcularPrazoDefesaAuto(auto);
    const hoje = new Date().toISOString().slice(0, 10);
    if (!prazo) {
        return { auto, defesa: null, elegivel: false, motivo: 'O auto não possui data para calcular o prazo de defesa.' };
    }
    if (hoje <= prazo) {
        return {
            auto,
            defesa: null,
            elegivel: false,
            motivo: `O prazo de defesa ainda está vigente até ${prazo.split('-').reverse().join('/')}.`
        };
    }

    return {
        auto,
        defesa: null,
        elegivel: true,
        motivo: 'Não existe defesa registrada e o prazo de defesa expirou.',
        observacao: 'Defesa não apresentada - Aguardando parecer'
    };
}

// ==========================================
