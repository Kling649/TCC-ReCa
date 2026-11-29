/* Confirma o e-mail a partir do link recebido (?token=...). */
(function () {
  'use strict';
  const { api } = window.Comum;
  const el = (id) => document.getElementById(id);

  function mostrar(icone, titulo, texto, sucesso) {
    el('icone').textContent = icone;
    el('titulo').textContent = titulo;
    el('texto').textContent = texto;
    if (sucesso) el('btn-entrar').hidden = false;
  }

  async function confirmar() {
    const token = new URLSearchParams(location.search).get('token');
    if (!token) {
      mostrar('⚠️', 'Link incompleto', 'Abra o link exatamente como chegou no e-mail. Se preferir, peça um novo na tela de entrada.', false);
      return;
    }
    try {
      const r = await api('/verificar-email', { body: { token }, semToken: true });
      mostrar('✅', 'E-mail confirmado!', r.mensagem, true);
    } catch (erro) {
      mostrar('⚠️', 'Não foi possível confirmar', erro.message + ' Você pode pedir um novo link na tela de entrada.', false);
    }
  }

  // Liga o script de imediato; ele não depende da sessão.
  document.addEventListener('DOMContentLoaded', confirmar);
})();
