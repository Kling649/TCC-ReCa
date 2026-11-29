/* Login, cadastro e saída da conta.
 * Os botões são ligados IMEDIATAMENTE, sem esperar a verificação de sessão: assim eles
 * respondem mesmo que a rede esteja lenta ou a sessão guardada esteja inválida. */
(function () {
  'use strict';
  const { api, aviso, Sessao, destinoAposLogin, pronto } = window.Comum;
  const el = (id) => document.getElementById(id);
  const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function marcarErro(campo, mensagem) {
    const caixa = document.querySelector(`[data-erro-para="${campo}"]`);
    if (caixa) { caixa.textContent = mensagem; caixa.hidden = !mensagem; }
    caixa?.closest('.campo')?.classList.toggle('com-erro', Boolean(mensagem));
  }

  function mostrarMensagem(id, texto, tipo = 'erro') {
    const caixa = el(id);
    if (!caixa) return;
    caixa.textContent = texto;
    caixa.className = `mensagem ${tipo}`;
    caixa.hidden = !texto;
  }

  // ---------- Login ----------
  async function entrar(evento) {
    evento.preventDefault();
    marcarErro('email', '');
    marcarErro('senha', '');
    mostrarMensagem('msg-erro', '');
    const email = el('email').value.trim();
    const senha = el('senha').value;
    if (!email) { marcarErro('email', 'Informe seu e-mail.'); return el('email').focus(); }
    if (!senha) { marcarErro('senha', 'Informe sua senha.'); return el('senha').focus(); }

    const botao = el('btn-entrar');
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    try {
      const r = await api('/login', { body: { email, senha }, semToken: true });
      Sessao.salvar(r.token, r.usuario);
      aviso(`Bem-vindo, ${r.usuario.nome.split(' ')[0]}! ✓`);
      setTimeout(() => { location.href = destinoAposLogin(r.usuario); }, 400);
    } catch (erro) {
      if (erro.dados && erro.dados.precisaVerificar) {
        mostrarMensagem('msg-erro', erro.message, 'alerta');
        el('bloco-reenvio').hidden = false;
        el('email-reenvio').value = email;
      } else {
        mostrarMensagem('msg-erro', erro.status === 401 ? 'E-mail ou senha inválidos.' : erro.message);
      }
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  }

  // ---------- Cadastro ----------
  let tipoCadastro = 'aluno';

  function trocarTipo(tipo) {
    tipoCadastro = tipo;
    document.querySelectorAll('[data-tipo]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.tipo === tipo));
    });
    el('campo-matricula').hidden = tipo !== 'aluno';
    el('campo-codigo').hidden = tipo !== 'nutricionista';
    el('ajuda-perfil').textContent = tipo === 'nutricionista'
      ? 'Use o código de autorização que a equipe do restaurante informa. O código é o mesmo para todas as nutricionistas.'
      : 'Alunos informam a matrícula. Você receberá um e-mail para confirmar o cadastro.';
  }

  function validarCadastro() {
    ['nome', 'email', 'matricula', 'codigo', 'senha', 'senha2'].forEach((c) => marcarErro(c, ''));
    let valido = true;
    if (el('nome').value.trim().length < 2) { marcarErro('nome', 'Informe seu nome completo.'); valido = false; }
    if (!EMAIL_VALIDO.test(el('email').value.trim())) { marcarErro('email', 'Informe um e-mail válido.'); valido = false; }
    if (tipoCadastro === 'aluno' && !el('matricula').value.trim()) { marcarErro('matricula', 'Informe sua matrícula.'); valido = false; }
    if (tipoCadastro === 'nutricionista' && !el('codigo').value.trim()) { marcarErro('codigo', 'Informe o código de autorização.'); valido = false; }
    const senha = el('senha').value;
    if (senha.length < 6) { marcarErro('senha', 'A senha deve ter pelo menos 6 caracteres.'); valido = false; }
    if (el('senha2').value !== senha) { marcarErro('senha2', 'As senhas não são iguais.'); valido = false; }
    return valido;
  }

  /** Depois do cadastro, a tela troca para "confirme seu e-mail". */
  function mostrarConfirmacao(email, r) {
    el('form-cadastro').hidden = true;
    el('tela-confirmacao').hidden = false;
    el('texto-confirmacao').textContent = r.mensagem;
    el('email-confirmacao').textContent = email;
    if (!r.emailEnviado) el('bloco-reenvio-cadastro').hidden = false;
  }

  async function cadastrar(evento) {
    evento.preventDefault();
    mostrarMensagem('msg-erro', '');
    if (!validarCadastro()) {
      document.querySelector('.campo.com-erro input')?.focus();
      return;
    }
    const email = el('email').value.trim();
    const corpo = { nome: el('nome').value.trim(), email, senha: el('senha').value };
    if (tipoCadastro === 'aluno') corpo.matricula = el('matricula').value.trim();
    else corpo.codigoAutorizacao = el('codigo').value.trim();

    const botao = el('btn-cadastrar');
    botao.disabled = true;
    botao.textContent = 'Criando conta…';
    try {
      const r = await api(tipoCadastro === 'aluno' ? '/alunos' : '/nutricionistas', { body: corpo, semToken: true });
      mostrarConfirmacao(email, r);
    } catch (erro) {
      if (/código/i.test(erro.message)) marcarErro('codigo', erro.message);
      else if (/e-mail/i.test(erro.message)) marcarErro('email', erro.message);
      else mostrarMensagem('msg-erro', erro.message);
      botao.disabled = false;
      botao.textContent = 'Criar conta';
    }
  }

  async function reenviarConfirmacao(evento, campoEmail, botao, mensagemId) {
    evento.preventDefault();
    const email = campoEmail.value.trim();
    if (!EMAIL_VALIDO.test(email)) { mostrarMensagem(mensagemId, 'Informe um e-mail válido.'); return; }
    botao.disabled = true;
    try {
      const r = await api('/verificar-email/reenviar', { body: { email }, semToken: true });
      mostrarMensagem(mensagemId, r.mensagem, 'sucesso');
    } catch (erro) {
      mostrarMensagem(mensagemId, erro.message);
    } finally {
      setTimeout(() => { botao.disabled = false; }, 4000);
    }
  }

  // ---------- Saída ----------
  async function sair() {
    const nome = Sessao.usuario()?.nome;
    try {
      if (Sessao.token()) await api('/logout', { method: 'POST' });
    } catch { /* mesmo sem conexão, encerra a sessão local */ }
    Sessao.limpar();
    el('sair-status').textContent = nome ? `Até logo, ${nome.split(' ')[0]}! Sessão encerrada.` : 'Sessão encerrada.';
    setTimeout(() => { location.href = '/'; }, 1500);
  }

  // ---------- Ligação dos eventos (imediata) ----------
  // Página identificada pelos elementos (funciona com /login, /login.html e /cadastro).
  if (el('form-login')) {
    el('form-login').addEventListener('submit', entrar);
    el('form-reenvio').addEventListener('submit', (e) =>
      reenviarConfirmacao(e, el('email-reenvio'), el('btn-reenviar'), 'msg-reenvio'));
    if (new URLSearchParams(location.search).get('cadastrado')) {
      mostrarMensagem('msg-cadastrado', 'Cadastro feito! Confirme o link enviado para o seu e-mail antes de entrar.', 'sucesso');
    }
    // Quem já está logado é levado ao destino (depende da sessão, por isso vem por último).
    pronto.then((usuario) => { if (usuario) location.replace(destinoAposLogin(usuario)); }, () => {});
  }

  if (el('form-cadastro')) {
    document.querySelectorAll('[data-tipo]').forEach((b) => {
      b.addEventListener('click', () => trocarTipo(b.dataset.tipo));
    });
    trocarTipo('aluno');
    el('form-cadastro').addEventListener('submit', cadastrar);
    el('form-reenvio-cadastro').addEventListener('submit', (e) =>
      reenviarConfirmacao(e, el('email-confirmacao-reenvio'), el('btn-reenviar-cadastro'), 'msg-reenvio-cadastro'));
  }

  if (el('sair-status')) sair();
})();
