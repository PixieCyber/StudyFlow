import json, re
from playwright.sync_api import sync_playwright, expect

SYNC = "http://localhost:4174"   # build com VITE_* apontando para o servidor local (sem AWS)
SEM = "http://localhost:4173"    # build normal, sem backend configurado
erros = []

def dlg(page):
    return page.get_by_role("dialog")

def falso_cognito(page):
    """Simula o Cognito (nenhuma chamada sai para a internet)."""
    def tratar(route):
        req = route.request
        h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST"}
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=h)
        alvo = req.headers.get("x-amz-target", "")
        corpo = json.loads(req.post_data or "{}")
        ok = {"AuthenticationResult": {"AccessToken": "tok-abc", "RefreshToken": "ref-abc", "ExpiresIn": 3600}}
        if alvo.endswith("InitiateAuth"):
            senha = corpo.get("AuthParameters", {}).get("PASSWORD")
            if senha == "Temporaria123":
                return route.fulfill(status=200, headers=h, body=json.dumps({"ChallengeName": "NEW_PASSWORD_REQUIRED", "Session": "sess"}))
            if senha == "SenhaCerta12345":
                return route.fulfill(status=200, headers=h, body=json.dumps(ok))
            return route.fulfill(status=400, headers=h, body=json.dumps({"__type": "NotAuthorizedException", "message": "Incorrect username or password."}))
        if alvo.endswith("RespondToAuthChallenge"):
            return route.fulfill(status=200, headers=h, body=json.dumps(ok))
        return route.fulfill(status=200, headers=h, body="{}")
    page.route("https://cognito-idp.us-east-1.amazonaws.com/**", tratar)

def entrar(page, senha="SenhaCerta12345"):
    page.goto(SYNC + "/configuracoes")
    page.get_by_label("E-mail").fill("eu@exemplo.com")
    page.get_by_label("Senha", exact=True).fill(senha)
    page.get_by_role("button", name="Entrar", exact=True).click()

def sincronizar(page):
    page.get_by_role("button", name="Sincronizar agora").click()
    expect(page.get_by_role("button", name="Sincronizar agora")).to_be_enabled()

def run(browser, vp, shots):
    # ---------- Sem backend configurado ----------
    ctx0 = browser.new_context(viewport=vp, locale="pt-BR")
    p0 = ctx0.new_page()
    p0.on("pageerror", lambda e: erros.append(str(e)))
    p0.goto(SEM + "/configuracoes")
    expect(p0.get_by_text("Desativada: este aplicativo ainda não está ligado")).to_be_visible()
    expect(p0.get_by_role("button", name="Entrar", exact=True)).to_have_count(0)
    p0.screenshot(path=shots + "-sync-desativada.png", full_page=True)
    ctx0.close()

    # ---------- Aparelho A: login (erro, 1º acesso com troca de senha) ----------
    ctxA = browser.new_context(viewport=vp, locale="pt-BR")
    A = ctxA.new_page()
    A.set_default_timeout(10000)
    A.on("pageerror", lambda e: erros.append(str(e)))
    A.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and erros.append(m.text))
    falso_cognito(A)
    entrar(A, "errada")
    expect(A.get_by_role("alert")).to_have_text("E-mail ou senha incorretos.")
    A.get_by_label("Senha", exact=True).fill("Temporaria123")
    A.get_by_role("button", name="Entrar", exact=True).click()
    expect(A.get_by_text("Primeiro acesso")).to_be_visible()
    A.get_by_label("Nova senha").fill("curta")
    A.get_by_role("button", name="Definir senha e entrar").click()
    expect(A.get_by_role("alert")).to_contain_text("12 caracteres")
    A.get_by_label("Nova senha").fill("SenhaCerta12345")
    A.get_by_role("button", name="Definir senha e entrar").click()
    expect(A.get_by_text("eu@exemplo.com")).to_be_visible()
    assert "SenhaCerta12345" not in A.evaluate("JSON.stringify(localStorage)")   # só tokens, nunca a senha

    # ---------- A cria um concurso e sincroniza ----------
    A.goto(SYNC + "/concursos")
    A.get_by_role("button", name="Novo concurso").first.click()
    dlg(A).get_by_role("textbox", name="Nome", exact=True).fill("Banco do Brasil")
    dlg(A).get_by_role("textbox", name="Instituição").fill("BB")
    dlg(A).get_by_role("button", name="Criar concurso").click()
    expect(dlg(A)).to_have_count(0)
    A.goto(SYNC + "/configuracoes")
    expect(A.get_by_text("Aguardando envio").locator("..")).to_contain_text("1")
    sincronizar(A)
    expect(A.get_by_text("Aguardando envio").locator("..")).to_contain_text("0")
    A.screenshot(path=shots + "-sync-conectado.png", full_page=True)

    # ---------- Aparelho B: entra e recebe ----------
    ctxB = browser.new_context(viewport=vp, locale="pt-BR")
    B = ctxB.new_page()
    B.set_default_timeout(10000)
    B.on("pageerror", lambda e: erros.append(str(e)))
    B.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and erros.append(m.text))
    falso_cognito(B)
    entrar(B)
    expect(B.get_by_text("eu@exemplo.com")).to_be_visible()
    sincronizar(B)
    B.goto(SYNC + "/concursos")
    expect(B.get_by_role("link", name="Banco do Brasil").first).to_be_visible()

    # ---------- Conflito: os dois editam o mesmo concurso ----------
    def renomear(page, de, para):
        page.goto(SYNC + "/concursos")
        page.get_by_role("button", name=f"Ações do concurso {de}").click()
        page.get_by_role("menuitem", name="Editar").click()
        dlg(page).get_by_role("textbox", name="Nome", exact=True).fill(para)
        dlg(page).get_by_role("button", name="Salvar").click()
        expect(dlg(page)).to_have_count(0)

    ctxB.set_offline(True)
    renomear(B, "Banco do Brasil", "BB versão B")
    renomear(A, "Banco do Brasil", "BB versão A")
    A.goto(SYNC + "/configuracoes"); sincronizar(A)
    ctxB.set_offline(False)
    B.goto(SYNC + "/configuracoes")
    sincronizar(B)
    expect(B.get_by_text("Conflitos para resolver (1)")).to_be_visible()
    expect(B.get_by_role("status").get_by_text("1 registro foi alterado em dois aparelhos.")).to_be_visible()
    expect(B.get_by_text("BB versão B").first).to_be_visible()
    expect(B.get_by_text("BB versão A").first).to_be_visible()
    B.screenshot(path=shots + "-sync-conflito.png", full_page=True)

    # B escolhe manter a sua; A recebe
    B.get_by_role("button", name="Manter a deste aparelho").click()
    expect(B.get_by_text(re.compile(r"Conflitos para resolver \(\d+\)"))).to_have_count(0)
    expect(B.get_by_text("Aguardando envio").locator("..")).to_contain_text("0", timeout=15000)
    A.goto(SYNC + "/configuracoes"); sincronizar(A)
    A.goto(SYNC + "/concursos")
    expect(A.get_by_role("link", name="BB versão B").first).to_be_visible()

    # ---------- Sair mantém os dados locais ----------
    A.goto(SYNC + "/configuracoes")
    A.get_by_role("button", name="Sair desta conta").click()
    expect(A.get_by_role("button", name="Entrar", exact=True)).to_be_visible()
    assert A.evaluate("localStorage.getItem('studyflow:sessao')") is None
    A.goto(SYNC + "/concursos")
    expect(A.get_by_role("link", name="BB versão B").first).to_be_visible()
    ctxA.close(); ctxB.close()

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        try:
            run(browser, vp, f"./e2e-p6-{nome}")
        except Exception:
            print("falhou em", nome)
            raise
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
