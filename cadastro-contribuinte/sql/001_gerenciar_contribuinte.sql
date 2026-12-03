-- =====================================================================
-- Módulo de Contribuintes (RF013–RF016)
-- Migration idempotente: pode ser executada mais de uma vez sem efeitos colaterais.
-- Mantém compatibilidade com o cadastro rápido do módulo de Autos.
-- =====================================================================
begin;

-- 1) Colunas do módulo ------------------------------------------------
alter table public.contribuinte
    add column if not exists cep varchar(10),
    add column if not exists email varchar(150),
    add column if not exists telefone varchar(20),
    add column if not exists ativo boolean default true;

-- 2) Registros legados: ativo NULL passa a ser ativo ------------------
--    (cobre bases em que a coluna já existia como nullable e o
--     "add column if not exists ... not null" original foi ignorado)
update public.contribuinte set ativo = true where ativo is null;

alter table public.contribuinte
    alter column ativo set default true,
    alter column ativo set not null;

-- 3) Pré-checagem de duplicidade (CPF/CNPJ comparados sem pontuação) ---
--    Aborta a migration com a lista dos documentos duplicados, para que
--    sejam unificados antes de criar as constraints únicas.
do $$
declare
    dup record;
    msg text := '';
begin
    for dup in
        select 'CPF' as doc, regexp_replace(cpf, '\D', '', 'g') as digitos, count(*) as qtd
        from public.contribuinte
        where cpf is not null and btrim(cpf) <> ''
        group by 2
        having count(*) > 1
        union all
        select 'CNPJ' as doc, regexp_replace(cnpj, '\D', '', 'g') as digitos, count(*) as qtd
        from public.contribuinte
        where cnpj is not null and btrim(cnpj) <> ''
        group by 2
        having count(*) > 1
    loop
        msg := msg || format('%s %s (%s registros); ', dup.doc, dup.digitos, dup.qtd);
    end loop;

    if msg <> '' then
        raise exception 'Contribuintes duplicados encontrados: %Unifique/remova os registros e execute novamente.', msg;
    end if;
end
$$;

-- 4) Unicidade parcial de CPF e CNPJ (protege contra race condition) ---
--    Índice sobre o valor normalizado (somente dígitos): impede que
--    "123.456.789-09" (legado) e "12345678909" convivam. Registros com
--    NULL ou string vazia (PF sem CNPJ / PJ sem CPF) ficam de fora.
create unique index if not exists ux_contribuinte_cpf
    on public.contribuinte ((regexp_replace(cpf, '\D', '', 'g')))
    where cpf is not null and cpf <> '';

create unique index if not exists ux_contribuinte_cnpj
    on public.contribuinte ((regexp_replace(cnpj, '\D', '', 'g')))
    where cnpj is not null and cnpj <> '';

-- Os índices únicos substituem os não únicos criados na versão anterior.
drop index if exists public.idx_contribuinte_cpf;
drop index if exists public.idx_contribuinte_cnpj;

-- 5) Índices de apoio ---------------------------------------------------
create index if not exists idx_contribuinte_nome on public.contribuinte (nome);

-- JOIN da pesquisa (contagem de infrações) e checagem de exclusão (RF015)
create index if not exists idx_auto_infracao_fk_contribuinte
    on public.auto_infracao (fk_contribuinte_id_contribuinte);

commit;

-- 6) OPCIONAL: busca por trecho (ILIKE '%termo%') com índice trigram ----
--    Em transação separada: se a extensão não puder ser criada, o
--    restante da migration já foi aplicado.
begin;

create extension if not exists pg_trgm with schema extensions;

create index if not exists idx_contribuinte_nome_trgm
    on public.contribuinte using gin (nome extensions.gin_trgm_ops);
create index if not exists idx_contribuinte_razao_social_trgm
    on public.contribuinte using gin (razao_social extensions.gin_trgm_ops);
create index if not exists idx_contribuinte_cpf_trgm
    on public.contribuinte using gin (cpf extensions.gin_trgm_ops);
create index if not exists idx_contribuinte_cnpj_trgm
    on public.contribuinte using gin (cnpj extensions.gin_trgm_ops);

commit;
