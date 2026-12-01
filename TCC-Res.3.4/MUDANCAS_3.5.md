# TCC-Res 3.5 — registro de mudanças
> **Ordem do cardápio:** cada prato tem uma categoria, e o cardápio mostra os pratos nesta sequência: Carne do dia, Opção vegana, Guarnição, Arroz, Arroz integral, Feijão, Salada, Refresco, Sobremesa. Pratos sem categoria ficam em "Outros", no fim. A sobremesa continua aparecendo como faixa própria no fim do card. A categoria é definida em "Cadastrar/Editar prato" (migração 0004).

> **Atualização posterior:** a confirmação de e-mail foi removida, porque o sistema não envia e-mails. Contas novas são liberadas na hora do cadastro. A página de confirmação e o reenvio foram retirados, e o menu "Formulários" passou a se chamar "Restrições". A lista de domínios aceitos foi mantida. A tabela `TokensEmail` (migração 0003) continua no banco, sem uso.


Esta versão corrige os problemas relatados na 3.4.2 e acrescenta a verificação de e-mail no cadastro. O que mudou em relação à 3.4 está listado abaixo; para o histórico completo da 3.3 para a 3.4, veja `MUDANCAS_3.4.md`.

---

## 1. Correções

### 1.1. Botões de cadastro que não respondiam
**Causa:** as páginas só ligavam os botões depois de terminar a verificação de sessão (a promessa `pronto`). Se essa etapa demorasse ou falhasse, a página aparecia, mas nada respondia. Em outros trechos, um erro na inicialização deixava a página sem nenhum evento ligado.

**Correção:**
- Os botões de login e cadastro são ligados imediatamente, sem esperar a sessão.
- A verificação de sessão tem limite de 4 segundos. Se passar, a página segue sem ela.
- A página nunca fica invisível: aparece no máximo 6 segundos depois de carregar, mesmo que algo falhe.

### 1.2. Código de nutricionista
- O código de autorização **é sempre obrigatório** para criar conta de nutricionista. O código é compartilhado entre os nutricionistas, para que a troca de pessoa não dependa de uma única.
- O nutricionista se cadastra **sozinha**, sem precisar estar logada. (Na versão anterior, só um nutricionista logado podia criar outra; essa regra foi removida a pedido.)
- A opção "Nutricionista" aparece sempre na tela de cadastro, e o campo do código aparece junto.

### 1.3. Custo do hash de senha (possível estouro de CPU no plano gratuito)
Senhas novas passam de 100 mil para **20 mil iterações de PBKDF2**, que ainda usam sal. O plano gratuito do Cloudflare limita o tempo de CPU a 10 ms por requisição; o valor anterior podia estourar esse limite e fazer o cadastro e o login falharem. Senhas antigas continuam verificando com as iterações gravadas. A constante `ITERACOES_NOVAS` em `src/lib/seguranca.js` pode ser aumentada se o seu plano for pago.

### 1.4. Script `dev`
O comando `npm run dev` volta a usar `--ip 127.0.0.1 --port 8787`, o que evita o erro de bind no Debian.

---

## 2. Novidades

### 2.1. Domínios de e-mail permitidos
Só são aceitos provedores comuns: Gmail, Hotmail/Outlook/Live/MSN, Yahoo, AOL, iCloud/Me, UOL, BOL, Terra, IG, Globo, além de **ProtonMail** (`protonmail.com`, `proton.me`, `pm.me`) e **DuckMail** (`duck.com`, `duckmail.sbs`). Outros domínios são recusados com uma mensagem explicando. Para liberar mais algum, use a variável `EMAIL_DOMINIOS_EXTRAS`.

> Confirme se o domínio do seu DuckMail é `duckmail.sbs`. Se for outro, acrescente-o em `EMAIL_DOMINIOS_EXTRAS` ou na lista `DOMINIOS_PERMITIDOS` em `src/lib/email.js`.

### 2.2. Confirmação de e-mail
- Cadastro de aluno e de nutricionista fica **pendente** até o clique no link enviado por e-mail.
- O link vale por 24 horas e só pode ser usado uma vez. Ao pedir um novo, o anterior deixa de valer.
- O login de uma conta não confirmada é recusado com a mensagem "Confirme seu e-mail", e a tela oferece **Reenviar confirmação**.
- Reenvio tem limite de 1 envio a cada 2 minutos. A resposta é a mesma para e-mails cadastrados e não cadastrados, para não revelar quem usa o sistema.
- **O link nunca aparece na resposta da API.** Só é enviado por e-mail.
- Nova página: `verificar.html?token=...`, que confirma a conta.

### 2.3. Envio de e-mail
O Worker envia pela API do **Resend** (HTTP). Sem a chave `RESEND_API_KEY`, o sistema funciona normalmente, mas nenhum e-mail sai (os links ficam apenas no log do Worker). O passo a passo de configuração está no `README.md`, na seção 6a.

---

## 3. Banco de dados

Nova migração **`migrations/0003_verificacao_email.sql`**:

| Mudança | Detalhe |
|---|---|
| `Users.email_verificado` | `INTEGER` 0/1, padrão **1**. Contas antigas continuam válidas. |
| `Users.receber_avisos_email` | `INTEGER` 0/1, padrão **1**. **Não é mais usada** (ficou da versão de avisos por e-mail, que foi retirada). Pode ser ignorada. |
| `TokensEmail` (nova) | guarda o **hash** do link de confirmação, não o link. Com data de criação e de expiração. |

Aplicar no banco que está no ar: `npm run db:migrar:remoto`.

`schema.sql` e `seed.sql` continuam representando a base (migrações 0001 e 0002). A migração 0003 é o acréscimo da versão 3.5.

---

## 4. API: o que mudou

| Endereço | Mudança |
|---|---|
| `POST /api/alunos` | Valida o domínio. Cria a conta **pendente** e envia o e-mail. Resposta 201 com `precisaVerificar: true` e `emailEnviado`. |
| `POST /api/nutricionistas` | **Código sempre obrigatório** (403 sem código ou com código errado). Sem login. Conta pendente até confirmar. |
| `POST /api/login` | Recusa conta não confirmada (403 com `precisaVerificar: true`). |
| `POST /api/verificar-email` | **Novo.** Confirma a conta pelo token. |
| `POST /api/verificar-email/reenviar` | **Novo.** Reenvia o link (resposta genérica; limite de 2 minutos). |
| `GET /api/nutricionistas/situacao` | **Removido** (não é mais necessário). |

---

## 5. Páginas

| Página | Mudança |
|---|---|
| `cadastro.html` | Opção Nutricionista sempre visível; código obrigatório nela; tela "Confirme seu e-mail" depois do cadastro; reenvio. |
| `login.html` | Mensagem para conta não confirmada e bloco de reenvio. |
| `verificar.html` | **Nova.** Confirma o e-mail pelo link. |
| `formularios.html` | Destaque das restrições marcadas feito com classe (sem depender de `:has()`). |
| `comentarios.html` | Janela de comentários funciona também em navegadores sem `<dialog>` com `showModal`. |

---

## 6. Compatibilidade com navegadores

Revisão feita por análise do código e testes no **Chromium**. O Firefox não foi executado neste ambiente. Recursos usados e suporte:

| Recurso | Firefox |
|---|---|
| `dvh`, `backdrop-filter`, `aspect-ratio` | 101+, 103+, 89+ |
| `<dialog>` com `showModal` | 98+ (há alternativa para versões antigas) |
| `?.`, `??`, `Promise.allSettled` | 74+, 71+ |
| `:has()` | não é mais usado |

Se algum botão não responder no seu navegador, abra o console (F12 → Console) e envie a mensagem em vermelho.

---

## 7. Testes

| Teste | Resultado |
|---|---|
| API (`npm test`) | **66 de 66** |
| Cadastro no navegador (botões, confirmação, domínios, nutricionista) | **16 de 16** |
| Fluxos de aluno e nutricionista, desktop | **42 de 42** (com o sábado: o roteiro de agendamento é pulado, como previsto) |
| Fluxos de aluno e nutricionista, celular | **42 de 42** (rodada anterior à retirada dos avisos por e-mail) |
| Varredura de páginas, desktop e celular | **36 de 36** (rodada anterior) (sem erro de JavaScript e sem rolagem horizontal) |

Os testes de navegador estão em `tests/navegador/` (`cadastro.py`, `fluxos.py`, `varredura.py`).

---

## 8. Limites desta versão

1. **O e-mail de confirmação só sai com o Resend configurado** (`RESEND_API_KEY`). Sem isso, a confirmação não chega a ninguém.
2. **Remetente:** para enviar a partir do seu domínio, é preciso verificar o domínio no Resend. O remetente de teste só entrega para o e-mail da própria conta.
3. **Não há limite de tentativas no login** (pode ser implementado em uma próxima versão).
4. **Hash de senha com 20 mil iterações.** Equilíbrio para o plano gratuito; aumente se for possível.
5. **Contas criadas na 3.4 com 100 mil iterações** podem não entrar no plano gratuito. Nesse caso, o procedimento de recriação está na seção 6a do README.
6. **Não foi possível testar o envio real de e-mail** neste ambiente (sem acesso à internet). O envio foi testado com uma caixa de e-mails local.
