-- =====================================================================
-- TCC-Res 3.5 — verificação de e-mail e preferência de avisos por e-mail
-- Contas que já existiam continuam válidas (DEFAULT 1 = e-mail já confirmado).
-- =====================================================================

-- Conta só entra depois de confirmar o e-mail (0 = pendente, 1 = confirmado).
ALTER TABLE Users ADD COLUMN email_verificado INTEGER NOT NULL DEFAULT 1
  CHECK (email_verificado IN (0, 1));

-- Aluno pode desativar o recebimento de avisos por e-mail.
ALTER TABLE Users ADD COLUMN receber_avisos_email INTEGER NOT NULL DEFAULT 1
  CHECK (receber_avisos_email IN (0, 1));

-- Links de confirmação. Guarda só o HASH do token, nunca o token.
CREATE TABLE IF NOT EXISTS TokensEmail (
  id_token     INTEGER PRIMARY KEY AUTOINCREMENT,
  id_user      INTEGER NOT NULL REFERENCES Users(id_user) ON DELETE CASCADE,
  token_hash   TEXT    NOT NULL UNIQUE,
  criado_em    TEXT    NOT NULL,
  expira_em    TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tokens_user ON TokensEmail (id_user);
