const $ = (id) => document.getElementById(id);
const campos = ['numero_auto','data_auto','prazo_defesa','status_processo','local_ocorrencia','descricao_detalhada','assinatura_autuado','url_auto'];
let opcoes = { contribuintes: [], fiscais: [] };
let catalogoInfracoes = [];
let infracoesSelecionadas = [];
let perfilAtual = '';
let matriculaAtual = '';

function mensagem(texto, tipo='sucesso') {
  const el = $('mensagem'); el.textContent = texto; el.className = `mensagem visivel ${tipo}`;
  window.scrollTo({top: 0, behavior: 'smooth'});
}
async function requisicao(url, options={}) {
  const resposta = await fetch(url, { credentials: 'include', ...options, headers: { ...(options.headers || {}), ...(options.body ? {'Content-Type':'application/json'} : {}) } });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.mensagem || dados.erro || `Falha HTTP ${resposta.status}`);
  return dados;
}
function alternarAba(nome) {
  document.querySelectorAll('.aba').forEach(b => b.classList.toggle('ativa', b.dataset.aba === nome));
  $('painel-cadastro').classList.toggle('escondido', nome !== 'cadastro');
  $('painel-pesquisa').classList.toggle('escondido', nome !== 'pesquisa');
  $('mensagem').className = 'mensagem';
  if (nome === 'pesquisa') pesquisar();
}
document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => alternarAba(b.dataset.aba)));

async function carregarOpcoes() {
  opcoes = await requisicao('/api/autos/opcoes');
  $('contribuinte').innerHTML = '<option value="">Selecione o contribuinte</option>' + opcoes.contribuintes.map(c => {
    const nome = c.nome || c.razao_social || c.id_contribuinte;
    const documento = c.cpf || c.cnpj || '';
    return `<option value="${escapar(c.id_contribuinte)}">${escapar(nome)}${documento ? ' — ' + escapar(documento) : ''}</option>`;
  }).join('');
  $('fiscal').innerHTML = '<option value="">Selecione o fiscal</option>' + opcoes.fiscais.map(f => `<option value="${escapar(f.matricula_fiscal)}">${escapar(f.nome || f.matricula_fiscal)} — ${escapar(f.matricula_fiscal)}</option>`).join('');
}
async function carregarCatalogoInfracoes() {
  const dados = await requisicao('/api/catalogo-infracoes');

  catalogoInfracoes = (dados || []).filter(infracao =>
    infracao.ativo === true
  );

  $('seletor-infracao').innerHTML =
    '<option value="">Selecione uma infração</option>' +
    catalogoInfracoes.map(infracao =>
      `<option value="${escapar(infracao.id_catalogo)}">
        ${escapar(infracao.codigo)} - ${escapar(infracao.descricao)}
      </option>`
    ).join('');

  if (!catalogoInfracoes.length) {
    $('seletor-infracao').innerHTML =
      '<option value="">Nenhuma infração ativa no catálogo</option>';
  }
}
function exibirDetalhesInfracao() {
  const id = Number($('seletor-infracao').value);
  const infracao = catalogoInfracoes.find(
    item => Number(item.id_catalogo) === id
  );

  const detalhes = $('detalhes-infracao');

  if (!infracao) {
    detalhes.classList.add('escondido');
    return;
  }

  $('infracao-codigo').textContent = infracao.codigo || '';
  $('infracao-categoria').textContent =
    infracao.categoria?.nome || 'Não informada';
  $('infracao-descricao').textContent = infracao.descricao || '';
  $('infracao-conduta').textContent = infracao.dispositivo_conduta || '';
  $('infracao-fundamentacao').textContent =
    infracao.fundamentacao_legal || '';

  $('ufm-aplicada').min = infracao.ufm_minima;
  $('ufm-aplicada').max = infracao.ufm_maxima;
  $('ufm-aplicada').value = infracao.ufm_minima;

  $('limite-ufm').textContent =
    infracao.ufm_minima === infracao.ufm_maxima
      ? `Valor fixo: ${infracao.ufm_minima} UFMS.`
      : `Escolha um valor entre ${infracao.ufm_minima} e ${infracao.ufm_maxima} UFMS.`;

  $('ufm-aplicada').disabled =
    infracao.ufm_minima === infracao.ufm_maxima;

  detalhes.classList.remove('escondido');
}

$('seletor-infracao').addEventListener(
  'change',
  exibirDetalhesInfracao
);
function renderizarInfracoesSelecionadas() {
  const tbody = $('lista-infracoes');

  if (!infracoesSelecionadas.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4">Nenhuma infração adicionada.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = infracoesSelecionadas.map(item => `
    <tr>
      <td>${escapar(item.codigo)}</td>
      <td>${escapar(item.descricao)}</td>
      <td>${escapar(item.ufm_aplicada)}</td>
      <td>
        <button type="button" class="acao excluir"
          data-remover-infracao="${escapar(item.id_catalogo)}">
          Remover
        </button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-remover-infracao]').forEach(botao => {
    botao.addEventListener('click', () => {
      const id = Number(botao.dataset.removerInfracao);

      infracoesSelecionadas = infracoesSelecionadas.filter(
        item => Number(item.id_catalogo) !== id
      );

      renderizarInfracoesSelecionadas();
    });
  });
}

$('adicionar-infracao').addEventListener('click', () => {
  const id = Number($('seletor-infracao').value);
  const infracao = catalogoInfracoes.find(
    item => Number(item.id_catalogo) === id
  );

  if (!infracao) {
    mensagem('Selecione uma infração do catálogo.', 'erro');
    return;
  }

  if (infracoesSelecionadas.some(
    item => Number(item.id_catalogo) === id
  )) {
    mensagem('Essa infração já foi adicionada ao auto.', 'erro');
    return;
  }

  const valor = Number($('ufm-aplicada').value);

  if (
    !Number.isInteger(valor) ||
    valor < infracao.ufm_minima ||
    valor > infracao.ufm_maxima
  ) {
    mensagem(
      `Informe um valor inteiro entre ${infracao.ufm_minima} e ${infracao.ufm_maxima} UFMS.`,
      'erro'
    );
    return;
  }

  infracoesSelecionadas.push({
    id_catalogo: infracao.id_catalogo,
    codigo: infracao.codigo,
    descricao: infracao.descricao,
    ufm_aplicada: valor
  });

  renderizarInfracoesSelecionadas();

  $('seletor-infracao').value = '';
  $('detalhes-infracao').classList.add('escondido');
});
function escapar(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function limparFormulario() {
  $('form-auto').reset();

  $('id_auto').value = '';
  $('titulo-form').textContent = 'Novo auto de infração';
  $('salvar').textContent = 'Cadastrar auto';

  campos.forEach(c => {
    $(c).disabled = false;
  });

  $('contribuinte').disabled = false;
  $('fiscal').disabled = false;

  $('salvar').classList.remove('escondido');
  $('limpar').classList.remove('escondido');

  $('status_processo').value = 'Em Aberto';

  infracoesSelecionadas = [];
  renderizarInfracoesSelecionadas();

  $('seletor-infracao').value = '';
  $('detalhes-infracao').classList.add('escondido');
  $('area-selecao-infracao').classList.remove('escondido');
  $('adicionar-infracao').classList.remove('escondido');
}
$('limpar').addEventListener('click', limparFormulario);
$('form-auto').addEventListener('submit', async (e) => {
  e.preventDefault(); $('salvar').disabled = true;
    const payload = Object.fromEntries(campos.map(c => [c, $(c).value]));
  payload.fk_contribuinte_id_contribuinte = $('contribuinte').value;
  payload.fk_fiscal_matricula = $('fiscal').value;

  const id = $('id_auto').value;

  if (!id) {
    if (!infracoesSelecionadas.length) {
      mensagem('Adicione pelo menos uma infração antes de cadastrar o auto.', 'erro');
      $('salvar').disabled = false;
      return;
    }

    payload.infracoes = infracoesSelecionadas.map(item => ({
      id_catalogo: item.id_catalogo,
      ufm_aplicada: item.ufm_aplicada
    }));
  }
  try {

    await requisicao(id ? `/api/autos/${encodeURIComponent(id)}` : '/api/autos', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
    mensagem(id ? 'Auto atualizado com sucesso.' : 'Auto cadastrado com sucesso.');
    limparFormulario();
    await pesquisar();
  } catch (err) { mensagem(err.message, 'erro'); }
  finally { $('salvar').disabled = false; }
});

async function pesquisar() {
  $('resultados').innerHTML = '<tr><td colspan="5">Consultando...</td></tr>';
  const params = new URLSearchParams();
  if ($('filtro-numero').value.trim()) params.set('numero', $('filtro-numero').value.trim());
  if ($('filtro-status').value) params.set('status', $('filtro-status').value);
  try {
    const autos = await requisicao('/api/autos?' + params.toString());
    if (!autos.length) { $('resultados').innerHTML = '<tr><td colspan="5" class="vazio">Nenhum auto encontrado.</td></tr>'; return; }
    $('resultados').innerHTML = autos.map(a => {
      const podeAlterar = perfilAtual === 'FISCAL' &&
        String(a.fk_fiscal_matricula) === String(matriculaAtual);
      const acoes = podeAlterar
        ? `<button class="acao" data-editar="${escapar(a.id_auto)}">Editar</button> <button class="acao excluir" data-excluir="${escapar(a.id_auto)}">Excluir</button>`
        : `<button class="acao" data-visualizar="${escapar(a.id_auto)}">Visualizar</button>`;
      return `<tr><td>${escapar(a.numero_auto || '—')}</td><td>${escapar(formatarData(a.data_auto))}</td><td>${escapar(a.local_ocorrencia || '—')}</td><td>${escapar(a.status_processo || '—')}</td><td>${acoes}</td></tr>`;
    }).join('');
    $('resultados').querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => editar(b.dataset.editar, autos)));
    $('resultados').querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', () => excluir(b.dataset.excluir)));
    $('resultados').querySelectorAll('[data-visualizar]').forEach(b =>
  b.addEventListener('click', () => visualizar(b.dataset.visualizar, autos))
);
  } catch (err) { $('resultados').innerHTML = `<tr><td colspan="5" class="vazio">${escapar(err.message)}</td></tr>`; }
}
function formatarData(v) { if (!v) return '—'; const [ano,mes,dia] = v.split('-'); return `${dia}/${mes}/${ano}`; }
$('form-pesquisa').addEventListener('submit', e => { e.preventDefault(); pesquisar(); });
$('listar-todos').addEventListener('click', () => { $('form-pesquisa').reset(); pesquisar(); });
function visualizar(id, autos) {
  const auto = autos.find(a => String(a.id_auto) === String(id));
  if (!auto) return;

  $('id_auto').value = auto.id_auto;

  campos.forEach(c => {
    $(c).value = auto[c] ?? '';
    $(c).disabled = true;
  });

  $('contribuinte').value =
    auto.fk_contribuinte_id_contribuinte ?? '';

  $('fiscal').value = auto.fk_fiscal_matricula ?? '';
  $('contribuinte').disabled = true;
  $('fiscal').disabled = true;

  $('titulo-form').textContent = `Visualizar auto ${auto.numero_auto || ''}`;

  $('salvar').classList.add('escondido');
  $('limpar').classList.add('escondido');

  $('area-selecao-infracao').classList.add('escondido');
  $('detalhes-infracao').classList.add('escondido');

  const infracoes = Array.isArray(auto.infracao)
    ? auto.infracao
    : auto.infracao
      ? [auto.infracao]
      : [];

  $('lista-infracoes').innerHTML = infracoes.length
    ? infracoes.map(item => `
        <tr>
          <td>${escapar(item.codigo_catalogo || '—')}</td>
          <td>${escapar(item.descricao || '—')}</td>
          <td>${escapar(item.valor_base ?? '—')}</td>
          <td>Lavrada</td>
        </tr>
      `).join('')
    : '<tr><td colspan="4">Nenhuma infração registrada.</td></tr>';

  alternarAba('cadastro');
}
function editar(id, autos) {
  const auto = autos.find(a => String(a.id_auto) === String(id));
  if (!auto) return;
    campos.forEach(c => {
    $(c).disabled = false;
  });

  $('contribuinte').disabled = false;
  $('fiscal').disabled = false;

  $('salvar').classList.remove('escondido');
  $('limpar').classList.remove('escondido');

  $('id_auto').value = auto.id_auto;

  campos.forEach(c => {
    $(c).value = auto[c] ?? '';
  });

  $('contribuinte').value =
    auto.fk_contribuinte_id_contribuinte ?? '';

  $('fiscal').value = auto.fk_fiscal_matricula ?? '';

  $('titulo-form').textContent = `Editar auto ${auto.numero_auto || ''}`;
  $('salvar').textContent = 'Salvar alterações';

  // Infrações já lavradas são exibidas somente para consulta.
  const infracoes = Array.isArray(auto.infracao)
    ? auto.infracao
    : auto.infracao
      ? [auto.infracao]
      : [];

  $('area-selecao-infracao').classList.add('escondido');
  $('detalhes-infracao').classList.add('escondido');

  $('lista-infracoes').innerHTML = infracoes.length
    ? infracoes.map(item => `
        <tr>
          <td>${escapar(item.codigo_catalogo || '—')}</td>
          <td>${escapar(item.descricao || '—')}</td>
          <td>${escapar(item.valor_base ?? '—')}</td>
          <td>Lavrada</td>
        </tr>
      `).join('')
    : '<tr><td colspan="4">Nenhuma infração registrada.</td></tr>';

  alternarAba('cadastro');
}
async function excluir(id) {
  const confirmar = confirm('ATENÇÃO: a exclusão definitiva também pode excluir defesas, infrações, multas e pareceres vinculados a este auto. Deseja realmente continuar?');
  if (!confirmar) return;
  try { await requisicao(`/api/autos/${encodeURIComponent(id)}`, {method:'DELETE'}); mensagem('Auto excluído.'); await pesquisar(); }
  catch (err) { mensagem(err.message, 'erro'); }
}
(async function iniciar() {
  try {
    const sessao = await requisicao('/api/verificar-sessao');
    if (!sessao.logado) { window.location.href = '/'; return; }

    perfilAtual = sessao.usuario?.perfil || '';
    matriculaAtual = sessao.usuario?.matricula_fiscal || '';

    if (perfilAtual === 'FISCAL') {
  await carregarOpcoes();
  await carregarCatalogoInfracoes();
    } else {
  $('abas-autos').classList.remove('escondido');
  document.querySelector('[data-aba="cadastro"]').classList.add('escondido');
  document.querySelector('[data-aba="pesquisa"]').textContent = 'Pesquisar autos';
  $('painel-cadastro').classList.add('escondido');
  alternarAba('pesquisa');
}

    await pesquisar();
  } catch (err) {
    mensagem(err.message, 'erro');
  }
})();