const titles = {
  cadastro: 'Criar conta',
  login: 'Entrar com autenticação em duas etapas',
  usuarios: 'Usuários cadastrados',
  tentativas: 'Histórico de tentativas',
};

let token = sessionStorage.getItem('accessToken') || '';

function notice(message, type = '') {
  const element = document.querySelector('#notice');
  element.textContent = message;
  element.className = `notice visible ${type}`;
  window.clearTimeout(notice.timeout);
  notice.timeout = window.setTimeout(() => {
    element.className = 'notice';
  }, 3500);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, { ...options, headers });
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const message = body?.details?.map((item) => item.message).join('; ') || body?.error || 'Erro na requisição';
    throw new Error(message);
  }
  return body;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function switchPanel(name) {
  document.querySelectorAll('.panel').forEach((panel) => panel.classList.remove('active'));
  document.querySelectorAll('.nav-button').forEach((button) => button.classList.remove('active'));
  document.querySelector(`#panel-${name}`).classList.add('active');
  document.querySelector(`[data-panel="${name}"]`).classList.add('active');
  document.querySelector('#panel-title').textContent = titles[name];
  if (name === 'usuarios') loadUsers();
  if (name === 'tentativas') loadAttempts();
}

document.querySelectorAll('.nav-button').forEach((button) => {
  button.addEventListener('click', () => switchPanel(button.dataset.panel));
});

document.querySelector('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/users', { method: 'POST', body: JSON.stringify(formData(event.currentTarget)) });
    notice(`Conta criada para ${result.email}. Abra a pré-visualização Ethereal no terminal para ver o código.`, 'success');
    document.querySelector('#verify-form [name=email]').value = result.email;
  } catch (error) {
    notice(error.message, 'error');
  }
});

document.querySelector('#verify-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/users/verify', { method: 'POST', body: JSON.stringify(formData(event.currentTarget)) });
    notice(`Conta verificada: ${result.email}`, 'success');
  } catch (error) {
    notice(error.message, 'error');
  }
});

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/auth/login', { method: 'POST', body: JSON.stringify(formData(event.currentTarget)) });
    document.querySelector('#challenge-id').value = result.challengeId;
    notice(`Código solicitado. O desafio expira em ${result.expiresIn} segundos.`, 'success');
  } catch (error) {
    notice(error.message, 'error');
  }
});

document.querySelector('#two-fa-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/auth/2fa/verify', { method: 'POST', body: JSON.stringify(formData(event.currentTarget)) });
    token = result.token;
    sessionStorage.setItem('accessToken', token);
    updateSessionStatus();
    notice('Login concluído com sucesso.', 'success');
  } catch (error) {
    notice(error.message, 'error');
  }
});

document.querySelector('#me-button').addEventListener('click', async () => {
  if (!token) {
    notice('Faça o login 2FA antes de consultar a sessão.', 'error');
    return;
  }
  try {
    const result = await api('/me');
    notice(`Sessão válida: ${result.name} (${result.email})`, 'success');
  } catch (error) {
    token = '';
    sessionStorage.removeItem('accessToken');
    updateSessionStatus();
    notice(error.message, 'error');
  }
});

async function loadUsers() {
  const filter = document.querySelector('#verified-filter').value;
  const query = filter ? `?verified=${filter}` : '';
  try {
    const page = await api(`/users${query}`);
    document.querySelector('#users-content').innerHTML = `
      <table>
        <thead><tr><th>Nome</th><th>E-mail</th><th>Status</th></tr></thead>
        <tbody>${page.items.map((user) => `
          <tr><td>${escapeHtml(user.name)}</td><td>${escapeHtml(user.email)}</td>
          <td><span class="badge ${user.verified ? 'success' : ''}">${user.verified ? 'Verificado' : 'Pendente'}</span></td></tr>
        `).join('') || '<tr><td colspan="3">Nenhum usuário encontrado.</td></tr>'}</tbody>
      </table>`;
  } catch (error) {
    notice(error.message, 'error');
  }
}

async function loadAttempts() {
  try {
    const page = await api('/auth/attempts');
    document.querySelector('#attempts-content').innerHTML = `
      <table>
        <thead><tr><th>E-mail</th><th>Status</th><th>Data/hora</th></tr></thead>
        <tbody>${page.items.map((attempt) => `
          <tr><td>${attempt.email ? escapeHtml(attempt.email) : '—'}</td>
          <td><span class="badge">${escapeHtml(attempt.status)}</span></td>
          <td>${escapeHtml(new Date(attempt.occurredAt).toLocaleString('pt-BR'))}</td></tr>
        `).join('') || '<tr><td colspan="3">Nenhuma tentativa registrada.</td></tr>'}</tbody>
      </table>`;
  } catch (error) {
    notice(error.message, 'error');
  }
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = String(value);
  return element.innerHTML;
}

function updateSessionStatus() {
  const status = document.querySelector('#session-status');
  status.textContent = token ? 'Sessão ativa' : 'Sem sessão';
  status.className = `session-status${token ? ' authenticated' : ''}`;
}

document.querySelector('#refresh-users').addEventListener('click', loadUsers);
document.querySelector('#verified-filter').addEventListener('change', loadUsers);
document.querySelector('#refresh-attempts').addEventListener('click', loadAttempts);
updateSessionStatus();
