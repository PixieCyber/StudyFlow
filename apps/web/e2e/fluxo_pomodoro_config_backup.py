import json, os, tempfile
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"
erros = []

def run(page, ctx, browser, shots, vp):
    page.on("pageerror", lambda e: erros.append(str(e)))
    page.on("console", lambda m: m.type == "error" and erros.append(m.text))
    page.goto(BASE + "/")
    expect(page.get_by_text("Ainda não há nada registrado")).to_be_visible()

    # ---------- Persistência do timer ao recarregar (relógio real) ----------
    page.goto(BASE + "/pomodoro")
    expect(page.get_by_test_id("relogio")).to_have_text("25:00")
    page.get_by_role("button", name="Iniciar foco").click()
    page.reload()
    expect(page.get_by_role("button", name="Pausar")).to_be_visible()
    expect(page.get_by_test_id("relogio")).to_have_text(__import__("re").compile(r"^(24:5\d|25:00)$"))
    page.get_by_role("button", name="Encerrar foco").click()
    expect(page.get_by_text("Foco encerrado com menos de 1 minuto: não foi registrado.")).to_be_visible()
    expect(page.get_by_text("Nenhuma sessão ainda")).to_be_visible()

    # ---------- Configurações ----------
    page.goto(BASE + "/configuracoes")
    page.get_by_role("textbox", name="Como devo te chamar?").fill("By")
    page.get_by_role("combobox", name="Tema").select_option(label="Escuro")
    expect(page.locator("html")).to_have_class(__import__("re").compile("dark"))
    page.screenshot(path=shots + "-config-escuro.png", full_page=True)
    page.get_by_role("textbox", name="Foco (min)").fill("0")
    page.get_by_role("button", name="Salvar preferências").click()
    expect(page.get_by_text("Use números inteiros entre 1 e 600")).to_be_visible()
    page.get_by_role("textbox", name="Foco (min)").fill("25")
    page.get_by_role("button", name="Salvar preferências").click()
    expect(page.get_by_text("Preferências salvas.")).to_be_visible()
    page.get_by_role("textbox", name="Horas de estudo por dia").fill("1")
    page.get_by_role("textbox", name="Questões por dia").fill("0")
    page.get_by_role("button", name="Salvar metas").click()
    expect(page.get_by_text("Cada meta precisa ser maior que zero")).to_be_visible()
    page.get_by_role("textbox", name="Questões por dia").fill("10")
    page.get_by_role("button", name="Salvar metas").click()
    expect(page.get_by_text("Metas salvas.")).to_be_visible()
    # o tema escuro persiste ao recarregar (sem piscar claro)
    page.reload()
    expect(page.locator("html")).to_have_class(__import__("re").compile("dark"))
    expect(page.get_by_role("textbox", name="Como devo te chamar?")).to_have_value("By")
    expect(page.get_by_role("textbox", name="Horas de estudo por dia")).to_have_value("1")

    # ---------- Pomodoro com relógio simulado ----------
    page.clock.install()
    page.goto(BASE + "/pomodoro")
    expect(page.get_by_test_id("relogio")).to_have_text("25:00")
    page.get_by_role("combobox", name="Categoria").select_option(label="Outro")
    page.get_by_role("button", name="Iniciar foco").click()
    page.clock.fast_forward("10:00")
    expect(page.get_by_test_id("relogio")).to_have_text("15:00")
    page.get_by_role("button", name="Pausar").click()
    page.clock.fast_forward("05:00")
    expect(page.get_by_test_id("relogio")).to_have_text("15:00")      # pausa congela
    expect(page.get_by_role("combobox", name="Categoria")).to_be_disabled()
    page.get_by_role("button", name="Retomar").click()
    # sai da tela do Pomodoro: faixa com o tempo restante
    page.get_by_role("link", name="Flashcards").first.click() if vp["width"] > 800 else page.get_by_role("link", name="Flashcards").last.click()
    expect(page.get_by_role("link", name=__import__("re").compile("Foco em andamento"))).to_be_visible()
    page.clock.fast_forward("15:10")
    expect(page.get_by_text("Foco concluído! Hora da pausa curta.")).to_be_visible()
    expect(page.get_by_role("link", name=__import__("re").compile("Abrir o Pomodoro"))).to_have_count(0)  # pausa pronta não é "em andamento"
    page.goto(BASE + "/pomodoro")
    expect(page.get_by_text("Pausa curta").first).to_be_visible()
    expect(page.get_by_text("25 min").first).to_be_visible()
    expect(page.get_by_text("Ciclo completo")).to_be_visible()
    expect(page.get_by_text("1 pausa", exact=False).first).to_be_visible()
    page.get_by_role("button", name="Pular pausa").click()
    expect(page.get_by_test_id("relogio")).to_have_text("25:00")
    page.get_by_role("button", name="Iniciar foco").click()
    page.clock.fast_forward("03:00")
    page.get_by_role("button", name="Encerrar foco").click()
    expect(page.get_by_text("Encerrado antes")).to_be_visible()
    expect(page.get_by_text("3 min").first).to_be_visible()
    page.screenshot(path=shots + "-pomodoro.png", full_page=True)

    # ---------- Dashboard: horas, sequência e metas reais ----------
    page.goto(BASE + "/")
    expect(page.get_by_role("heading", name=__import__("re").compile(", By!"))).to_be_visible()
    expect(page.get_by_text("28 min", exact=True)).to_be_visible()    # 25 + 3
    expect(page.get_by_text("Horas hoje")).to_be_visible()
    expect(page.get_by_text("0,5 h de 1 h")).to_be_visible()
    expect(page.get_by_text("0 de 10")).to_be_visible()
    page.screenshot(path=shots + "-dash-escuro.png", full_page=True)

    # ---------- Backup ----------
    page.goto(BASE + "/configuracoes")
    with page.expect_download() as d:
        page.get_by_role("button", name="Baixar backup completo (JSON)").click()
    caminho = d.value.path()
    dados = json.load(open(caminho))
    assert dados["app"] == "studyflow" and len(dados["entidades"]["sessaoEstudo"]) == 2, dados["entidades"].keys()
    assert "syncState" not in json.dumps(dados)
    page.get_by_role("combobox", name="Exportar uma tabela (CSV)").select_option(label="Sessões de estudo")
    with page.expect_download() as d2:
        page.get_by_role("button", name="Baixar CSV").click()
    csv = open(d2.value.path(), encoding="utf-8-sig").read()
    assert csv.splitlines()[0].startswith("id;") and len(csv.splitlines()) == 3, csv[:200]

    # restaurar no mesmo aparelho: tudo igual, nada a fazer
    page.get_by_label("Restaurar de um backup (JSON)").set_input_files(caminho)
    expect(page.get_by_test_id("analise-backup")).to_contain_text("já existem iguais")
    expect(page.get_by_role("button", name="Restaurar", exact=True)).to_be_disabled()
    # arquivo que não é backup
    ruim = os.path.join(tempfile.mkdtemp(), "x.json"); open(ruim, "w").write('{"app":"outro"}')
    page.get_by_label("Restaurar de um backup (JSON)").set_input_files(ruim)
    expect(page.get_by_role("alert")).to_contain_text("não é um backup do StudyFlow")

    # restaurar em um aparelho novo (contexto limpo)
    ctx2 = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow")
    p2 = ctx2.new_page(); p2.set_default_timeout(8000)
    p2.on("pageerror", lambda e: erros.append(str(e)))
    p2.goto(BASE + "/configuracoes")
    p2.get_by_label("Restaurar de um backup (JSON)").set_input_files(caminho)
    expect(p2.get_by_test_id("analise-backup")).to_contain_text("5 registros novos serão adicionados")
    p2.get_by_role("button", name="Restaurar", exact=True).click()
    expect(p2.get_by_text("Backup restaurado: 5 adicionados")).to_be_visible()
    p2.goto(BASE + "/")
    expect(p2.get_by_text("28 min", exact=True)).to_be_visible()
    expect(p2.get_by_role("heading", name=__import__("re").compile(", By!"))).to_be_visible()
    ctx2.close()

    # ---------- Offline ----------
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    ctx.set_offline(True)
    page.goto(BASE + "/pomodoro")
    expect(page.get_by_text("Sessões registradas")).to_be_visible()
    ctx.set_offline(False)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        ctx = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow", accept_downloads=True)
        page = ctx.new_page()
        page.set_default_timeout(8000)
        try:
            run(page, ctx, browser, f"./e2e-f5a-{nome}", vp)
        except Exception:
            page.screenshot(path=f"./e2e-falha-{nome}.png", full_page=True)
            print("URL na falha:", page.url)
            raise
        ctx.close()
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
