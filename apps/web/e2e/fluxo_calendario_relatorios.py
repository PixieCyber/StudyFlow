import datetime, re
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"
erros = []

def dlg(page):
    return page.get_by_role("dialog")

def run(page, ctx, shots):
    page.on("pageerror", lambda e: erros.append(str(e)))
    page.on("console", lambda m: m.type == "error" and erros.append(m.text))
    page.clock.install()
    agora = datetime.datetime.now()
    hoje = agora.strftime("%Y-%m-%d")
    em5 = (agora + datetime.timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M")

    # ---------- Calendário vazio ----------
    page.goto(BASE + "/calendario")
    expect(page.get_by_text("Nada neste dia.")).to_be_visible()
    page.screenshot(path=shots + "-cal-vazio.png", full_page=True)

    # ---------- Evento com lembrete (avisa só com o app aberto) ----------
    page.get_by_role("button", name="Novo evento").first.click()
    dlg(page).get_by_role("textbox", name=re.compile("^Título")).fill("Simulado BB")
    dlg(page).get_by_label("Categoria").select_option(label="Simulado")
    dlg(page).get_by_label(re.compile("^Início")).fill(em5)
    dlg(page).get_by_label("Lembrete").select_option(label="10 minutos antes")
    dlg(page).get_by_role("button", name="Criar evento").click()
    expect(dlg(page)).to_have_count(0)
    expect(page.locator("li").get_by_text("Simulado BB", exact=True)).to_be_visible()
    page.clock.fast_forward("00:31")
    expect(page.get_by_text(re.compile("^Lembrete: Simulado BB às"))).to_be_visible()

    # Fim antes do início é rejeitado
    page.get_by_role("button", name="Editar Simulado BB").click()
    dlg(page).get_by_label("Fim").fill((agora - datetime.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M"))
    dlg(page).get_by_role("button", name="Salvar").click()
    expect(dlg(page).get_by_role("alert")).to_contain_text("fim não pode ser antes")
    dlg(page).get_by_role("button", name="Cancelar").click()
    expect(dlg(page)).to_have_count(0)

    # ---------- Evento semanal aparece nos meses seguintes ----------
    page.get_by_role("button", name="Novo evento").first.click()
    dlg(page).get_by_role("textbox", name=re.compile("^Título")).fill("Mentoria semanal")
    dlg(page).get_by_label("Categoria").select_option(label="Aula")
    dlg(page).get_by_label("Repetição").select_option(label="Toda semana")
    dlg(page).get_by_role("button", name="Criar evento").click()
    expect(dlg(page)).to_have_count(0)
    page.get_by_role("button", name="Próximo mês").click()
    expect(page.locator("button[aria-pressed][aria-label*=', 1 item']").nth(3)).to_be_visible()   # ao menos 4 semanas
    page.get_by_role("button", name="Hoje", exact=True).click()

    # ---------- Prova da faculdade entra sozinha no calendário ----------
    page.goto(BASE + "/faculdade")
    page.get_by_role("button", name="Nova graduação").first.click()
    dlg(page).get_by_role("textbox", name="Nome").fill("Engenharia de Software")
    dlg(page).get_by_role("button", name="Criar").click()
    page.get_by_role("button", name="Nova disciplina").first.click()
    dlg(page).get_by_role("textbox", name="Nome").fill("Algoritmos")
    dlg(page).get_by_role("button", name="Adicionar disciplina").click()
    expect(dlg(page)).to_have_count(0)
    page.get_by_role("button", name="Atividade", exact=True).first.click()
    dlg(page).get_by_label("Tipo").select_option(label="Prova")
    dlg(page).get_by_label("Título").fill("Prova de Algoritmos")
    dlg(page).get_by_label("Prazo ou data").fill(hoje + "T14:00")
    dlg(page).get_by_role("button", name="Adicionar atividade").click()
    expect(dlg(page)).to_have_count(0)

    page.goto(BASE + "/calendario")
    expect(page.locator("li").get_by_text("Prova de Algoritmos", exact=True)).to_be_visible()
    expect(page.get_by_text("14:00")).to_be_visible()
    page.screenshot(path=shots + "-cal.png", full_page=True)

    # filtro por grupo
    page.get_by_role("button", name="Provas").click()
    expect(page.locator("li").get_by_text("Prova de Algoritmos", exact=True)).to_have_count(0)
    expect(page.locator("li").get_by_text("Simulado BB", exact=True)).to_have_count(0)   # simulado também é "Provas"
    page.get_by_role("button", name="Provas").click()
    expect(page.locator("li").get_by_text("Prova de Algoritmos", exact=True)).to_be_visible()

    # link para a origem
    page.get_by_role("link", name="Abrir Prova de Algoritmos").click()
    expect(page.get_by_role("heading", name="Engenharia de Software")).to_be_visible()

    # ---------- Editar e excluir evento ----------
    page.goto(BASE + "/calendario")
    page.get_by_role("button", name="Excluir Mentoria semanal").click()
    expect(dlg(page)).to_contain_text("todas as ocorrências")
    dlg(page).get_by_role("button", name="Excluir").click()
    expect(page.locator("li").get_by_text("Mentoria semanal", exact=True)).to_have_count(0)

    # ---------- Relatórios vazios (sem sessão) ----------
    page.goto(BASE + "/relatorios")
    expect(page.get_by_text("Nenhum registro neste período")).to_be_visible()
    expect(page.get_by_role("button", name="Exportar CSV")).to_be_disabled()
    page.screenshot(path=shots + "-rel-vazio.png", full_page=True)

    # ---------- Sessão de 10 min vira horas no relatório ----------
    page.goto(BASE + "/pomodoro")
    page.get_by_role("button", name="Iniciar foco").click()
    page.clock.fast_forward("10:00")
    page.get_by_role("button", name="Encerrar foco").click()
    expect(page.get_by_text("Nenhuma sessão ainda")).to_have_count(0)
    page.goto(BASE + "/relatorios")
    expect(page.get_by_text("Nenhum registro neste período")).to_have_count(0)
    expect(page.get_by_text("10 min").first).to_be_visible()
    expect(page.get_by_text("1 dia · média 10 min/dia")).to_be_visible()
    page.get_by_label("Período").select_option(label="Últimos 7 dias")
    expect(page.get_by_text("10 min").first).to_be_visible()
    page.screenshot(path=shots + "-rel.png", full_page=True)

    # ---------- Exportar CSV ----------
    with page.expect_download() as d:
        page.get_by_role("button", name="Exportar CSV").click()
    caminho = d.value.path()
    texto = open(caminho, encoding="utf-8-sig").read()
    assert texto.splitlines()[0] == "dia;minutos_estudados;questoes;acertos;revisoes_flashcards", texto
    assert texto.splitlines()[1] == f"{hoje};10;0;0;0", texto

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        ctx = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow", accept_downloads=True)
        page = ctx.new_page()
        page.set_default_timeout(8000)
        try:
            run(page, ctx, f"./e2e-p5c-{nome}")
        except Exception:
            page.screenshot(path=f"./e2e-falha-{nome}.png", full_page=True)
            print("URL na falha:", page.url)
            raise
        ctx.close()
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
