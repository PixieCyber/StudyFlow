"""Fase 7: o app precisa abrir, ler e gravar SEM internet, e não perder nada ao voltar."""
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"
erros = []

def run(page, ctx, shots):
    page.on("pageerror", lambda e: erros.append(str(e)))
    # Com a rede desligada o navegador registra falhas de rede no console; só importam erros do app.
    page.on("console", lambda m: m.type == "error" and "net::ERR" not in m.text and "Failed to load resource" not in m.text and erros.append(m.text))

    # 1) online: abre o app e cria um concurso
    page.goto(BASE + "/concursos")
    page.get_by_role("button", name="Novo concurso").first.click()
    d = page.get_by_role("dialog")
    d.get_by_role("textbox", name="Nome", exact=True).fill("Concurso Offline")
    d.get_by_label("Instituição", exact=False).last.fill("Banco X")
    d.get_by_role("button", name="Criar concurso").click()
    expect(page.get_by_role("heading", name="Concurso Offline")).to_be_visible()

    # 2) espera o service worker assumir o controle (cache do app pronto)
    page.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null || navigator.serviceWorker.ready.then(() => true)", timeout=20000)
    page.evaluate("navigator.serviceWorker.ready")
    page.reload()
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=20000)

    # 3) desliga a rede e recarrega: o app e os dados locais têm que aparecer
    ctx.set_offline(True)
    page.goto(BASE + "/concursos")
    expect(page.get_by_text("Concurso Offline")).to_be_visible()
    expect(page.get_by_text("Offline", exact=False).first).to_be_visible()  # indicador de conexão
    page.screenshot(path=shots + "-offline-lista.png", full_page=True)

    # 4) grava sem internet (novo concurso + edição) e recarrega ainda offline
    page.get_by_role("button", name="Novo concurso").first.click()
    d = page.get_by_role("dialog")
    d.get_by_role("textbox", name="Nome", exact=True).fill("Criado sem internet")
    d.get_by_label("Instituição", exact=False).last.fill("Banco Y")
    d.get_by_role("button", name="Criar concurso").click()
    expect(page.get_by_role("heading", name="Criado sem internet")).to_be_visible()
    page.goto(BASE + "/concursos")
    expect(page.get_by_text("Criado sem internet")).to_be_visible()
    expect(page.get_by_text("Concurso Offline")).to_be_visible()

    # 5) outras telas abrem offline (rotas do app vêm do cache)
    for rota, titulo in [("/dashboard", None), ("/flashcards", None), ("/pomodoro", None), ("/configuracoes", None)]:
        page.goto(BASE + rota)
        expect(page.locator("main, #root").first).to_be_visible()
        assert page.get_by_text("Algo deu errado", exact=False).count() == 0, rota

    # 6) a fila de sincronização guardou as alterações feitas offline
    pend = page.evaluate("""async () => {
      const dbs = await indexedDB.databases();
      const nome = dbs.map(d => d.name).find(n => n && n.toLowerCase().includes('studyflow'));
      return await new Promise((res, rej) => {
        const r = indexedDB.open(nome);
        r.onsuccess = () => { const db = r.result; const tx = db.transaction('outbox'); const c = tx.objectStore('outbox').count(); c.onsuccess = () => res(c.result); c.onerror = rej };
        r.onerror = rej;
      });
    }""")
    assert pend >= 2, f"fila de envio deveria ter >= 2 itens, tem {pend}"

    # 7) volta a rede: nada se perde
    ctx.set_offline(False)
    page.goto(BASE + "/concursos")
    expect(page.get_by_text("Criado sem internet")).to_be_visible()
    expect(page.get_by_text("Concurso Offline")).to_be_visible()

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        ctx = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow")
        page = ctx.new_page()
        run(page, ctx, f"./e2e-p7-{nome}")
        ctx.close()
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
