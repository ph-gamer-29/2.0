'use strict';

const estado = { livros: [], leitores: [], emprestimos: [] };
const $ = (seletor) => document.querySelector(seletor);

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

// Cria elementos de forma segura (textContent, nunca innerHTML).
function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) e.append(f instanceof Node ? f : document.createTextNode(f ?? ''));
  return e;
}

function formatarData(iso) {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

function dataLocal(deslocamentoDias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + deslocamentoDias);
  return d.toLocaleDateString('en-CA'); // AAAA-MM-DD
}

let temporizadorAviso;
function aviso(mensagem, tipo = 'ok') {
  const caixa = $('#aviso');
  caixa.textContent = mensagem;
  caixa.className = `aviso ${tipo}`;
  caixa.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { caixa.hidden = true; }, 4500);
}

async function api(url, { method = 'GET', body } = {}) {
  let resposta;
  try {
    resposta = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }
  if (resposta.status === 204) return null;
  let dados = null;
  try { dados = await resposta.json(); } catch { /* resposta sem JSON */ }
  if (!resposta.ok) throw new Error((dados && dados.erro) || `Erro ${resposta.status} na requisição.`);
  return dados;
}

// Executa uma ação, recarrega os dados e mostra o resultado ao usuário.
async function executar(acao, mensagemOk) {
  try {
    await acao();
    await carregarTudo();
    if (mensagemOk) aviso(mensagemOk);
    return true;
  } catch (e) {
    aviso(e.message, 'erro');
    return false;
  }
}

async function carregarTudo() {
  const [livros, leitores, emprestimos] = await Promise.all([
    api('/api/livros'),
    api('/api/leitores'),
    api('/api/emprestimos')
  ]);
  estado.livros = livros;
  estado.leitores = leitores;
  estado.emprestimos = emprestimos;
  renderLivros();
  renderLeitores();
  renderEmprestimos();
  preencherSelects();
}

function linhaVazia(colunas, texto) {
  return el('tr', {}, el('td', { class: 'vazio', colspan: String(colunas) }, texto));
}

const nomeLivro = (id) => (estado.livros.find((l) => l.id === id) || {}).titulo || `#${id}`;
const nomeLeitor = (id) => (estado.leitores.find((l) => l.id === id) || {}).nome || `#${id}`;

/* ------------------------------------------------------------------ */
/* Abas                                                                */
/* ------------------------------------------------------------------ */

document.querySelectorAll('.aba-btn').forEach((botao) => {
  botao.addEventListener('click', () => {
    document.querySelectorAll('.aba-btn').forEach((b) => b.classList.toggle('ativo', b === botao));
    document.querySelectorAll('.aba').forEach((s) => { s.hidden = s.id !== `aba-${botao.dataset.aba}`; });
  });
});

/* ------------------------------------------------------------------ */
/* Livros                                                              */
/* ------------------------------------------------------------------ */

function limparFormLivro() {
  $('#form-livro').reset();
  $('#livro-id').value = '';
  $('#livro-salvar').textContent = 'Cadastrar';
  $('#livro-cancelar').hidden = true;
}

function editarLivro(livro) {
  $('#livro-id').value = livro.id;
  $('#livro-titulo').value = livro.titulo;
  $('#livro-autor').value = livro.autor;
  $('#livro-ano').value = livro.ano;
  $('#livro-salvar').textContent = 'Salvar alterações';
  $('#livro-cancelar').hidden = false;
  $('#livro-titulo').focus();
}

function renderLivros() {
  const corpo = $('#tabela-livros');
  corpo.replaceChildren();
  if (!estado.livros.length) return corpo.append(linhaVazia(6, 'Nenhum livro cadastrado.'));

  for (const livro of estado.livros) {
    corpo.append(el('tr', {},
      el('td', {}, livro.id),
      el('td', {}, livro.titulo),
      el('td', {}, livro.autor),
      el('td', {}, livro.ano),
      el('td', {}, el('span', { class: `selo ${livro.disponivel ? 'disponivel' : 'indisponivel'}` },
        livro.disponivel ? 'Disponível' : 'Emprestado')),
      el('td', {}, el('div', { class: 'botoes' },
        el('button', { type: 'button', onclick: () => editarLivro(livro) }, 'Editar'),
        el('button', {
          type: 'button',
          class: 'perigo',
          onclick: () => {
            if (!confirm(`Excluir o livro "${livro.titulo}"?`)) return;
            executar(() => api(`/api/livros/${livro.id}`, { method: 'DELETE' }), 'Livro excluído.');
          }
        }, 'Excluir')
      ))
    ));
  }
}

$('#form-livro').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const id = $('#livro-id').value;
  const corpo = {
    titulo: $('#livro-titulo').value,
    autor: $('#livro-autor').value,
    ano: Number($('#livro-ano').value)
  };
  const ok = await executar(
    () => api(id ? `/api/livros/${id}` : '/api/livros', { method: id ? 'PUT' : 'POST', body: corpo }),
    id ? 'Livro atualizado.' : 'Livro cadastrado.'
  );
  if (ok) limparFormLivro();
});
$('#livro-cancelar').addEventListener('click', limparFormLivro);

/* ------------------------------------------------------------------ */
/* Leitores                                                            */
/* ------------------------------------------------------------------ */

function limparFormLeitor() {
  $('#form-leitor').reset();
  $('#leitor-id').value = '';
  $('#leitor-salvar').textContent = 'Cadastrar';
  $('#leitor-cancelar').hidden = true;
}

function editarLeitor(leitor) {
  $('#leitor-id').value = leitor.id;
  $('#leitor-nome').value = leitor.nome;
  $('#leitor-email').value = leitor.email;
  $('#leitor-salvar').textContent = 'Salvar alterações';
  $('#leitor-cancelar').hidden = false;
  $('#leitor-nome').focus();
}

function renderLeitores() {
  const corpo = $('#tabela-leitores');
  corpo.replaceChildren();
  if (!estado.leitores.length) return corpo.append(linhaVazia(4, 'Nenhum leitor cadastrado.'));

  for (const leitor of estado.leitores) {
    corpo.append(el('tr', {},
      el('td', {}, leitor.id),
      el('td', {}, leitor.nome),
      el('td', {}, leitor.email),
      el('td', {}, el('div', { class: 'botoes' },
        el('button', { type: 'button', onclick: () => editarLeitor(leitor) }, 'Editar'),
        el('button', {
          type: 'button',
          class: 'perigo',
          onclick: () => {
            if (!confirm(`Excluir o leitor "${leitor.nome}"?`)) return;
            executar(() => api(`/api/leitores/${leitor.id}`, { method: 'DELETE' }), 'Leitor excluído.');
          }
        }, 'Excluir')
      ))
    ));
  }
}

$('#form-leitor').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const id = $('#leitor-id').value;
  const corpo = { nome: $('#leitor-nome').value, email: $('#leitor-email').value };
  const ok = await executar(
    () => api(id ? `/api/leitores/${id}` : '/api/leitores', { method: id ? 'PUT' : 'POST', body: corpo }),
    id ? 'Leitor atualizado.' : 'Leitor cadastrado.'
  );
  if (ok) limparFormLeitor();
});
$('#leitor-cancelar').addEventListener('click', limparFormLeitor);

/* ------------------------------------------------------------------ */
/* Empréstimos                                                         */
/* ------------------------------------------------------------------ */

function preencherSelects() {
  const selLivro = $('#emp-livro');
  const selLeitor = $('#emp-leitor');
  const editando = $('#emp-id').value;

  if (editando) return; // durante a edição os selects ficam travados no empréstimo

  const livroAtual = selLivro.value;
  const leitorAtual = selLeitor.value;
  const disponiveis = estado.livros.filter((l) => l.disponivel);

  selLivro.replaceChildren(
    el('option', { value: '' }, disponiveis.length ? 'Selecione um livro…' : 'Nenhum livro disponível'),
    ...disponiveis.map((l) => el('option', { value: String(l.id) }, `${l.titulo} — ${l.autor}`))
  );
  selLeitor.replaceChildren(
    el('option', { value: '' }, estado.leitores.length ? 'Selecione um leitor…' : 'Nenhum leitor cadastrado'),
    ...estado.leitores.map((l) => el('option', { value: String(l.id) }, `${l.nome} (${l.email})`))
  );

  if (disponiveis.some((l) => String(l.id) === livroAtual)) selLivro.value = livroAtual;
  if (estado.leitores.some((l) => String(l.id) === leitorAtual)) selLeitor.value = leitorAtual;
}

function limparFormEmprestimo() {
  $('#emp-id').value = '';
  $('#emp-livro').disabled = false;
  $('#emp-leitor').disabled = false;
  $('#emp-livro').required = true;
  $('#emp-leitor').required = true;
  $('#emp-data').value = dataLocal(0);
  $('#emp-prevista').value = dataLocal(14);
  $('#emp-salvar').textContent = 'Registrar empréstimo';
  $('#emp-cancelar').hidden = true;
  preencherSelects();
}

function editarEmprestimo(emp) {
  $('#emp-id').value = emp.id;
  $('#emp-livro').replaceChildren(el('option', { value: String(emp.livroId) }, nomeLivro(emp.livroId)));
  $('#emp-leitor').replaceChildren(el('option', { value: String(emp.leitorId) }, nomeLeitor(emp.leitorId)));
  $('#emp-livro').disabled = true;
  $('#emp-leitor').disabled = true;
  $('#emp-data').value = emp.dataEmprestimo;
  $('#emp-prevista').value = emp.dataDevolucaoPrevista;
  $('#emp-salvar').textContent = 'Salvar alterações';
  $('#emp-cancelar').hidden = false;
  $('#emp-data').focus();
}

function renderEmprestimos() {
  const corpo = $('#tabela-emprestimos');
  corpo.replaceChildren();
  if (!estado.emprestimos.length) return corpo.append(linhaVazia(8, 'Nenhum empréstimo registrado.'));

  const rotulos = { emprestado: 'Emprestado', atrasado: 'Atrasado', devolvido: 'Devolvido' };

  for (const emp of estado.emprestimos) {
    const ativo = emp.status !== 'devolvido';
    const botoes = [];
    if (ativo) {
      botoes.push(
        el('button', { type: 'button', onclick: () => editarEmprestimo(emp) }, 'Editar'),
        el('button', {
          type: 'button',
          class: 'sucesso',
          onclick: () => executar(() => api(`/api/emprestimos/${emp.id}/devolucao`, { method: 'PATCH' }), 'Devolução registrada.')
        }, 'Devolver')
      );
    }
    botoes.push(el('button', {
      type: 'button',
      class: 'perigo',
      onclick: async () => {
        if (!confirm(`Excluir o empréstimo #${emp.id}?`)) return;
        const ok = await executar(() => api(`/api/emprestimos/${emp.id}`, { method: 'DELETE' }), 'Empréstimo excluído.');
        if (ok && $('#emp-id').value === String(emp.id)) limparFormEmprestimo();
      }
    }, 'Excluir'));

    corpo.append(el('tr', {},
      el('td', {}, emp.id),
      el('td', {}, nomeLivro(emp.livroId)),
      el('td', {}, nomeLeitor(emp.leitorId)),
      el('td', {}, formatarData(emp.dataEmprestimo)),
      el('td', {}, formatarData(emp.dataDevolucaoPrevista)),
      el('td', {}, formatarData(emp.dataDevolucao)),
      el('td', {}, el('span', { class: `selo ${emp.status}` }, rotulos[emp.status] || emp.status)),
      el('td', {}, el('div', { class: 'botoes' }, botoes))
    ));
  }
}

$('#form-emprestimo').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const id = $('#emp-id').value;
  const datas = { dataEmprestimo: $('#emp-data').value, dataDevolucaoPrevista: $('#emp-prevista').value };
  const corpo = id
    ? datas
    : { livroId: Number($('#emp-livro').value), leitorId: Number($('#emp-leitor').value), ...datas };

  const ok = await executar(
    () => api(id ? `/api/emprestimos/${id}` : '/api/emprestimos', { method: id ? 'PUT' : 'POST', body: corpo }),
    id ? 'Empréstimo atualizado.' : 'Empréstimo registrado.'
  );
  if (ok) {
    limparFormEmprestimo();
  }
});
$('#emp-cancelar').addEventListener('click', limparFormEmprestimo);

/* ------------------------------------------------------------------ */
/* Inicialização                                                       */
/* ------------------------------------------------------------------ */

limparFormEmprestimo();
carregarTudo().catch((e) => aviso(e.message, 'erro'));
