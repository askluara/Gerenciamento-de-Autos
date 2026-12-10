const express = require('express');
const ContribuinteService = require('./ContribuinteService');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG_NENHUM_RESULTADO =
    'Nenhum contribuinte foi encontrado para os dados informados. Verifique os critérios de pesquisa e tente novamente.';

module.exports = function criarRotasContribuinte(supabase, protegerPerfil) {
    const router = express.Router();
    const service = new ContribuinteService(supabase);

    // Dados pessoais: nunca devem ficar em cache de navegador/proxy
    router.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    // Garante que apenas usuários logados acessem a API
    router.use((req, res, next) => {
        if (req.session?.usuarioLogado) return next();
        return res.status(401).json({ sucesso: false, mensagem: 'Autenticação obrigatória.' });
    });

    // Perfil permitido conforme RF013-RF016 (Fiscal e Administrador)
    router.use(protegerPerfil('FISCAL', 'ADMINISTRADOR'));

    // Corpo JSON limitado (se o app já aplicou express.json, o parser é ignorado)
    router.use(express.json({ limit: '20kb' }));

    // Valida o parâmetro :id (UUID) antes de qualquer consulta ao banco
    router.param('id', (req, res, next, id) => {
        if (!UUID_REGEX.test(id)) {
            return res.status(400).json({ sucesso: false, mensagem: 'Identificador de contribuinte inválido.' });
        }
        req.params.id = id.toLowerCase();
        return next();
    });

    // [RF016] Pesquisar / Listar Contribuintes (filtros: termo, tipo, status, pagina, limite)
    router.get('/', async (req, res, next) => {
        try {
            const { dados, paginacao } = await service.pesquisar(req.query);
            return res.json({
                sucesso: true,
                dados,
                paginacao,
                mensagem: dados.length ? undefined : MSG_NENHUM_RESULTADO
            });
        } catch (err) {
            next(err);
        }
    });

    // Autos de infração vinculados ao contribuinte (histórico / reincidência)
    router.get('/:id/autos', async (req, res, next) => {
        try {
            const resultado = await service.listarAutosVinculados(req.params.id);
            return res.json({ sucesso: true, ...resultado });
        } catch (err) {
            next(err);
        }
    });

    // Consultar Contribuinte específico por ID
    router.get('/:id', async (req, res, next) => {
        try {
            const dados = await service.buscarPorId(req.params.id);
            return res.json({ sucesso: true, dados });
        } catch (err) {
            next(err);
        }
    });

    // [RF013] Cadastrar Contribuinte
    router.post('/', async (req, res, next) => {
        try {
            const contribuinte = await service.cadastrar(req.body);
            return res.status(201).json({
                sucesso: true,
                mensagem: 'Contribuinte cadastrado com sucesso!',
                contribuinte
            });
        } catch (err) {
            next(err);
        }
    });

    // [RF014] Editar Contribuinte (Restrito a Administrador conforme RF014)
    router.patch('/:id', protegerPerfil('ADMINISTRADOR'), async (req, res, next) => {
        try {
            const contribuinte = await service.editar(req.params.id, req.body);
            return res.json({
                sucesso: true,
                mensagem: 'Contribuinte atualizado com sucesso!',
                contribuinte
            });
        } catch (err) {
            next(err);
        }
    });

    // Inativar / Reativar Contribuinte (Alternativa segura quando há autos vinculados)
    router.patch('/:id/status', protegerPerfil('ADMINISTRADOR'), async (req, res, next) => {
        try {
            if (typeof req.body?.ativo !== 'boolean') {
                return res.status(400).json({ sucesso: false, mensagem: 'Informe um status válido.' });
            }
            const contribuinte = await service.alterarStatus(req.params.id, req.body.ativo);
            return res.json({
                sucesso: true,
                mensagem: req.body.ativo
                    ? 'Contribuinte reativado com sucesso!'
                    : 'Contribuinte inativado com sucesso!',
                contribuinte
            });
        } catch (err) {
            next(err);
        }
    });

    // [RF015] Excluir Contribuinte (Restrito a Administrador conforme RF015)
    router.delete('/:id', protegerPerfil('ADMINISTRADOR'), async (req, res, next) => {
        try {
            await service.excluir(req.params.id);
            return res.json({
                sucesso: true,
                mensagem: 'Contribuinte excluído com sucesso!'
            });
        } catch (err) {
            next(err);
        }
    });

    // Tratamento padronizado de erros do módulo
    router.use((erro, req, res, next) => {
        if (res.headersSent) return next(erro);

        // Regras de negócio (criadas por criarErro)
        if (erro && erro.negocio && erro.status) {
            return res.status(erro.status).json({ sucesso: false, mensagem: erro.message });
        }

        // Erros do parser JSON
        if (erro && erro.type === 'entity.parse.failed') {
            return res.status(400).json({ sucesso: false, mensagem: 'Erro: Corpo da requisição inválido (JSON malformado).' });
        }
        if (erro && erro.type === 'entity.too.large') {
            return res.status(413).json({ sucesso: false, mensagem: 'Erro: Corpo da requisição excede o tamanho permitido.' });
        }

        // Erros conhecidos do banco (duplicidade, FK, tamanho, formato)
        const traduzido = ContribuinteService.traduzirErro(erro);
        if (traduzido) {
            return res.status(traduzido.status).json({ sucesso: false, mensagem: traduzido.mensagem });
        }

        // Log sem dados pessoais (não registra details/valores do registro)
        console.error('Erro no módulo de contribuintes:', erro?.code || '', erro?.message || erro);
        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro interno ao processar operação do contribuinte.'
        });
    });

    return router;
};
