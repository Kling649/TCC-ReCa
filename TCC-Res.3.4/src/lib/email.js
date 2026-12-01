// Domínios de e-mail aceitos no cadastro.
// O sistema não envia e-mails: a lista só garante que o cadastro use provedores comuns.
//
// Para acrescentar um domínio sem mexer no código, use a variável EMAIL_DOMINIOS_EXTRAS
// (lista separada por vírgula, nas variáveis do Worker).

import { HttpErro } from './http.js';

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
