"""
Teste de navegador do cadastro (TCC-Res 3.5).
Cobre: botões que respondem mesmo com a sessão travada, cadastro de aluno com confirmação
por e-mail, domínio recusado e nutricionista com código obrigatório (sem login).

Uso (servidor rodando com banco limpo):
  python tests/navegador/cadastro.py
Variáveis: BASE_URL (padrão http://localhost:8787), CHROME_PATH, EMAILS_FILE
(padrão: .dados-local/emails.jsonl, gerado pelo servidor local).
"""
import asyncio, json, os, re, sys, urllib.request
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8787")
CHROME = os.environ.get("CHROME_PATH")
EMAILS = os.environ.get("EMAILS_FILE", os.path.join(os.path.dirname(__file__), "..", "..", ".dados-local", "emails.jsonl"))
CODIGO = os.environ.get("CODIGO_NUTRI", "CODIGO-TESTE-E2E")
FALHAS = []
ERROS_JS = []


def check(nome, cond, extra=""):
    print(("PASSOU  " if cond else "FALHOU  ") + nome + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        FALHAS.append(nome)


def api(metodo, caminho, corpo=None, token=None):
    req = urllib.request.Request(BASE + "/api" + caminho,
                                 data=json.dumps(corpo).encode() if corpo is not None else None, method=metodo)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req) as r:
            t = r.read().decode()
            return r.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t = e.read().decode()
        return e.code, (json.loads(t) if t else None)


def ler_emails():
    if not os.path.exists(EMAILS):
        return []
    with open(EMAILS, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def ultimo_link(para, assunto_inicio):
    msgs = [m for m in ler_emails() if m["para"] == para and m["assunto"].startswith(assunto_inicio)]
    if not msgs:
        return None
    m = re.search(r"verificar\.html\?token=([\w-]+)", msgs[-1]["html"])
    return m.group(1) if m else None


def contar_avisos_para(para):
    return len([m for m in ler_emails() if m["para"] == para and m["assunto"].startswith("Novo aviso")])


async def novo_contexto(b, mobile=False):
    vp = {"width": 390, "height": 844} if mobile else {"width": 1366, "height": 900}
    ctx = await b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: ERROS_JS.append(f"{pg.url}: {e}"))
    return ctx, pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

        # ---- 1) Botões respondem mesmo com a verificação de sessão travada (bug reportado) ----
        print("\n== 1. botões com sessão travada ==")
        ctx, pg = await novo_contexto(b, mobile=True)
        await pg.goto(BASE + "/login.html", wait_until="domcontentloaded")
        await pg.evaluate("localStorage.setItem('restaurante_token','token-travado')")
        await pg.route("**/api/sessao", lambda route: None)  # a resposta nunca chega
        await pg.goto(BASE + "/cadastro.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(800)
        await pg.click('[data-tipo="nutricionista"]')
        await pg.wait_for_timeout(200)
        check("botão Nutricionista responde (aria-pressed=true)",
              await pg.get_attribute('[data-tipo="nutricionista"]', "aria-pressed") == "true")
        check("campo do código aparece ao escolher Nutricionista", await pg.is_visible("#campo-codigo"))
        await pg.click('[data-tipo="aluno"]'); await pg.wait_for_timeout(150)
        check("botão Aluno volta a responder", await pg.is_visible("#campo-matricula"))
        await pg.unroute("**/api/sessao")
        await pg.evaluate("localStorage.clear()")
        await ctx.close()

        # ---- 2) Aluno: cadastro pendente, login bloqueado, confirmação pelo link ----
        print("\n== 2. aluno com confirmação por e-mail ==")
        ctx, pg = await novo_contexto(b)
        await pg.goto(BASE + "/cadastro.html", wait_until="networkidle")
        await pg.fill("#nome", "Lia Teste"); await pg.fill("#email", "lia.teste@gmail.com")
        await pg.fill("#matricula", "2026777"); await pg.fill("#senha", "segredo1"); await pg.fill("#senha2", "segredo1")
        await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(1500)
        check("após cadastrar aparece a tela 'Confirme seu e-mail'", await pg.is_visible("#tela-confirmacao"))
        check("tela mostra o e-mail usado", "lia.teste@gmail.com" in (await pg.text_content("#email-confirmacao")))
        link = ultimo_link("lia.teste@gmail.com", "Confirme")
        check("e-mail de confirmação foi gerado", link is not None)

        await pg.goto(BASE + "/login.html", wait_until="networkidle")
        await pg.fill("#email", "lia.teste@gmail.com"); await pg.fill("#senha", "segredo1")
        await pg.click("#btn-entrar"); await pg.wait_for_timeout(1000)
        msg = await pg.text_content("#msg-erro")
        check("login bloqueado antes de confirmar, com mensagem clara", "Confirme seu e-mail" in msg, msg)
        check("aparece o bloco para reenviar a confirmação", await pg.is_visible("#bloco-reenvio"))

        if link:
            await pg.goto(BASE + f"/verificar.html?token={link}", wait_until="networkidle")
            await pg.wait_for_timeout(700)
            check("página de confirmação mostra sucesso", "confirmado" in (await pg.text_content("#titulo")).lower())
            await pg.goto(BASE + "/login.html", wait_until="networkidle")
            await pg.fill("#email", "lia.teste@gmail.com"); await pg.fill("#senha", "segredo1")
            await pg.click("#btn-entrar"); await pg.wait_for_timeout(1500)
            check("depois de confirmar, o login funciona", pg.url.rstrip("/") == BASE or "/?" in pg.url or pg.url == BASE + "/",
                  pg.url)
            check("menu mostra a saudação da aluna", "Olá, Lia" in (await pg.text_content(".menu-usuario")))
        await ctx.close()

        # ---- 3) Domínio não permitido ----
        print("\n== 3. domínio de e-mail ==")
        ctx, pg = await novo_contexto(b)
        await pg.goto(BASE + "/cadastro.html", wait_until="networkidle")
        await pg.fill("#nome", "Teste Dominio"); await pg.fill("#email", "fulano@empresa-x.com")
        await pg.fill("#matricula", "1"); await pg.fill("#senha", "segredo1"); await pg.fill("#senha2", "segredo1")
        await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(900)
        texto = await pg.text_content('[data-erro-para="email"]')
        check("domínio desconhecido é recusado no campo e-mail", "e-mail comum" in texto, texto)
        await pg.fill("#email", "pessoa.proton@proton.me"); await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(1200)
        check("ProtonMail é aceito", await pg.is_visible("#tela-confirmacao"))
        await ctx.close()

        # ---- 4) Nutricionista: código obrigatório, sem login ----
        print("\n== 4. nutricionista ==")
        ctx, pg = await novo_contexto(b)
        await pg.goto(BASE + "/cadastro.html", wait_until="networkidle")
        await pg.click('[data-tipo="nutricionista"]')
        await pg.fill("#nome", "Nutri Nova"); await pg.fill("#email", "nutri.nova@duck.com")
        await pg.fill("#senha", "segredo1"); await pg.fill("#senha2", "segredo1")
        await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(800)
        check("sem código, o campo do código mostra erro", await pg.is_visible('[data-erro-para="codigo"]'))
        await pg.fill("#codigo", "codigo-errado"); await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(900)
        check("código errado é recusado", "inválido" in (await pg.text_content('[data-erro-para="codigo"]')))
        await pg.fill("#codigo", CODIGO); await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(1200)
        check("código certo cria a conta (sem login) e pede confirmação",
              await pg.is_visible("#tela-confirmacao") and ultimo_link("nutri.nova@duck.com", "Confirme") is not None)
        await ctx.close()

        await b.close()

    print("\nErros de JavaScript:", ERROS_JS if ERROS_JS else "nenhum")
    print("Falhas:", FALHAS if FALHAS else "nenhuma")
    sys.exit(1 if FALHAS else 0)


asyncio.run(main())
