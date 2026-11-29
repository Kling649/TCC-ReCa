// Envio de e-mails (verificação de conta e avisos) e regras de domínio permitido.
//
// Transporte, nesta ordem:
//  1. env.EMAIL_TRANSPORTE  (testes e ambiente local: uma função recebe a mensagem)
//  2. env.RESEND_API_KEY    (produção: API HTTP do Resend)
//  3. nenhum                (apenas registra no log do Worker; o e-mail NÃO sai)

import { HttpErro } from './http.js';

/**
 * Domínios aceitos para cadastro: provedores comuns, ProtonMail e DuckMail.
 * Para acrescentar um domínio sem mexer no código, use EMAIL_DOMINIOS_EXTRAS
 * (lista separada por vírgula, nas variáveis do Worker).
 */
export const DOMINIOS_PERMITIDOS = [
  'gmail.com', 'googlemail.com',
  'hotmail.com', 'outlook.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.com.br', 'aol.com',
  'icloud.com', 'me.com',
  'uol.com.br', 'bol.com.br', 'terra.com.br', 'ig.com.br', 'globo.com',
  'protonmail.com', 'proton.me', 'pm.me',
  'duck.com', 'duckmail.sbs',
];

export function dominiosPermitidos(env = {}) {
  const extras = String(env.EMAIL_DOMINIOS_EXTRAS || '')
    .split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
  return [...new Set([...DOMINIOS_PERMITIDOS, ...extras])];
}

/** Confere se o e-mail usa um domínio da lista. Lança HttpErro(400) se não usar. */
export function validarDominioEmail(email, env) {
  const dominio = String(email).split('@')[1]?.toLowerCase();
  if (!dominio || !dominiosPermitidos(env).includes(dominio)) {
    throw new HttpErro(400,
      'Use um e-mail comum (Gmail, Hotmail/Outlook, Yahoo, iCloud, UOL, Proton ou DuckMail). Outros domínios não são aceitos.');
  }
}

const escapar = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

/** Envia uma mensagem. Retorna { modo } para o chamador saber o que aconteceu. */
export async function enviarEmail(env, { para, assunto, html, texto }) {
  if (env.EMAIL_TRANSPORTE) {
    await env.EMAIL_TRANSPORTE({ para, assunto, html, texto });
    return { modo: 'transporte-local' };
  }
  if (env.RESEND_API_KEY) {
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: remetente(env), to: [para], subject: assunto, html, text: texto }),
    });
    if (!resposta.ok) {
      console.error('Falha ao enviar e-mail:', resposta.status, await resposta.text());
      throw new Error(`Resend respondeu ${resposta.status}`);
    }
    return { modo: 'resend' };
  }
  console.warn(`[e-mail NÃO enviado: nenhum provedor configurado] para=${para} assunto=${assunto}`);
  return { modo: 'nao-configurado' };
}

function remetente(env) {
  return env.EMAIL_REMETENTE || 'Restaurante IFRJ <onboarding@resend.dev>';
}

// ---------------------------------------------------------------------
// Modelos de mensagem (texto simples, com escape)
// ---------------------------------------------------------------------
export function mensagemVerificacao({ nome, link }) {
  const n = escapar(nome);
  const l = escapar(link);
  return {
    assunto: 'Confirme seu cadastro no Restaurante IFRJ',
    html: `<p>Olá, ${n}!</p>
      <p>Para concluir seu cadastro, confirme seu e-mail clicando no botão abaixo:</p>
      <p><a href="${l}" style="background:#F47920;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Confirmar meu e-mail</a></p>
      <p>Se o botão não funcionar, copie este endereço no navegador:<br>${l}</p>
      <p>O link vale por 24 horas. Se você não fez este cadastro, ignore esta mensagem.</p>`,
    texto: `Olá, ${nome}!\n\nPara concluir seu cadastro, confirme seu e-mail neste endereço (válido por 24 horas):\n${link}\n\nSe você não fez este cadastro, ignore esta mensagem.`,
  };
}
