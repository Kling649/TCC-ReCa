"""
Teste de navegador do cadastro (TCC-Res 3.5, sem confirmação de e-mail).
Cobre: botões que respondem mesmo com a sessão travada, cadastro de aluno, domínio recusado,
nutricionista com código obrigatório e login imediato após o cadastro.

Uso (servidor rodando com banco limpo): python tests/navegador/cadastro.py
Variáveis: BASE_URL (padrão http://localhost:8787), CHROME_PATH, CODIGO_NUTRI (padrão CODIGO-TESTE-E2E).
"""
import asyncio, json, os, sys, urllib.request
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8787")
CHROME = os.environ.get("CHROME_PATH")
CODIGO = os.environ.get("CODIGO_NUTRI", "CODIGO-TESTE-E2E")
FALHAS, ERROS_JS = [], []


def check(nome, cond, extra=""):
    print(("PASSOU  " if cond else "FALHOU  ") + nome + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        FALHAS.append(nome)


def api(metodo, caminho, corpo=None):
    req = urllib.request.Request(BASE + "/api" + caminho,
                                 data=json.dumps(corpo).encode() if corpo is not None else None, method=metodo)
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req) as r:
            t = r.read().decode()
            return r.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t = e.read().decode()
        return e.code, (json.loads(t) if t else None)


async def novo(b, mobile=False):
    vp = {"width": 390, "height": 844} if mobile else {"width": 1366, "height": 900}
    ctx = await b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: ERROS_JS.append(f"{pg.url}: {e}"))
    return ctx, pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

        print("\n== 1. botões com sessão travada ==")
        ctx, pg = await novo(b, mobile=True)
        await pg.goto(BASE + "/login.html", wait_until="domcontentloaded")
        await pg.evaluate("localStorage.setItem('restaurante_token','token-travado')")
        await pg.route("**/api/sessao", lambda route: None)
        await pg.goto(BASE + "/cadastro", wait_until="domcontentloaded")  # URL sem .html
        await pg.wait_for_timeout(800)
        await pg.click('[data-tipo="nutricionista"]'); await pg.wait_for_timeout(200)
        check("Nutricionista responde em /cadastro (sem .html)",
              await pg.get_attribute('[data-tipo="nutricionista"]', "aria-pressed") == "true")
        check("campo do código aparece", await pg.is_visible("#campo-codigo"))
        await pg.unroute("**/api/sessao")
        await pg.evaluate("localStorage.clear()")
        await ctx.close()

        print("\n== 2. aluno: cadastro e entrada imediata ==")
        ctx, pg = await novo(b)
        await pg.goto(BASE + "/cadastro.html", wait_until="networkidle")
        await pg.fill("#nome", "Lia Teste"); await pg.fill("#email", "lia.teste@gmail.com")
        await pg.fill("#matricula", "2026777"); await pg.fill("#senha", "segredo1"); await pg.fill("#senha2", "segredo1")
        await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(1500)
        check("após cadastrar, vai para a tela de entrada", "/login.html" in pg.url, pg.url)
        check("mensagem de cadastro realizado", "Cadastro realizado" in (await pg.text_content("#msg-cadastrado")))
        await pg.fill("#email", "lia.teste@gmail.com"); await pg.fill("#senha", "segredo1")
        await pg.click("#btn-entrar"); await pg.wait_for_timeout(1500)
        check("entra logo após o cadastro", "Olá, Lia" in (await pg.text_content(".menu-usuario")))
        await ctx.close()

        print("\n== 3. domínio não permitido ==")
        ctx, pg = await novo(b)
        await pg.goto(BASE + "/cadastro.html", wait_until="networkidle")
        await pg.fill("#nome", "Teste Dominio"); await pg.fill("#email", "fulano@empresa-x.com")
        await pg.fill("#matricula", "1"); await pg.fill("#senha", "segredo1"); await pg.fill("#senha2", "segredo1")
        await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(900)
        check("domínio desconhecido é recusado", "e-mail comum" in (await pg.text_content('[data-erro-para="email"]')))
        await ctx.close()

        print("\n== 4. nutricionista: código obrigatório ==")
        ctx, pg = await novo(b)
        await pg.goto(BASE + "/cadastro.html", wait_until="networkidle")
        await pg.click('[data-tipo="nutricionista"]')
        await pg.fill("#nome", "Nutri Nova"); await pg.fill("#email", "nutri.nova@duck.com")
        await pg.fill("#senha", "segredo1"); await pg.fill("#senha2", "segredo1")
        await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(800)
        check("sem código, o campo mostra erro", await pg.is_visible('[data-erro-para="codigo"]'))
        await pg.fill("#codigo", "codigo-errado"); await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(900)
        check("código errado é recusado", "inválido" in (await pg.text_content('[data-erro-para="codigo"]')))
        await pg.fill("#codigo", CODIGO); await pg.click("#btn-cadastrar"); await pg.wait_for_timeout(1200)
        check("código certo cria a conta e leva à entrada", "/login.html" in pg.url, pg.url)
        await ctx.close()
        await b.close()

    print("\nErros de JavaScript:", ERROS_JS if ERROS_JS else "nenhum")
    print("Falhas:", FALHAS if FALHAS else "nenhuma")
    sys.exit(1 if FALHAS else 0)


asyncio.run(main())
