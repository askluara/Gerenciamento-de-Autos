const $ = (id) => document.getElementById(id);
const campos = ['numero_auto','data_auto','prazo_defesa','status_processo','local_ocorrencia','descricao_detalhada','assinatura_autuado','url_auto'];
let opcoes = { contribuintes: [], fiscais: [] };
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
function escapar(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function limparFormulario() {
  $('form-auto').reset(); $('id_auto').value = ''; $('titulo-form').textContent = 'Novo auto de infração'; $('salvar').textContent = 'Cadastrar auto'; $('status_processo').value = 'Em Aberto';
}
$('limpar').addEventListener('click', limparFormulario);
$('form-auto').addEventListener('submit', async (e) => {
  e.preventDefault(); $('salvar').disabled = true;
  const payload = Object.fromEntries(campos.map(c => [c, $(c).value]));
  payload.fk_contribuinte_id_contribuinte = $('contribuinte').value;
  payload.fk_fiscal_matricula = $('fiscal').value;
  try {
    const id = $('id_auto').value;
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
  } catch (err) { $('resultados').innerHTML = `<tr><td colspan="5" class="vazio">${escapar(err.message)}</td></tr>`; }
}
function formatarData(v) { if (!v) return '—'; const [ano,mes,dia] = v.split('-'); return `${dia}/${mes}/${ano}`; }
$('form-pesquisa').addEventListener('submit', e => { e.preventDefault(); pesquisar(); });
$('listar-todos').addEventListener('click', () => { $('form-pesquisa').reset(); pesquisar(); });
function editar(id, autos) {
  const auto = autos.find(a => String(a.id_auto) === String(id)); if (!auto) return;
  $('id_auto').value = auto.id_auto;
  campos.forEach(c => { $(c).value = auto[c] ?? ''; });
  $('contribuinte').value = auto.fk_contribuinte_id_contribuinte ?? '';
  $('fiscal').value = auto.fk_fiscal_matricula ?? '';
  $('titulo-form').textContent = `Editar auto ${auto.numero_auto || ''}`;
  $('salvar').textContent = 'Salvar alterações'; alternarAba('cadastro');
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
    } else {
      $('abas-autos').classList.add('escondido');
      $('painel-cadastro').classList.add('escondido');
      alternarAba('pesquisa');
    }

    await pesquisar();
  } catch (err) { mensagem(err.message, 'erro'); }
})();