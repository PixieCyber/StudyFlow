import sys
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"
erros = []

def run(page, shots):
    page.on("pageerror", lambda e: erros.append(str(e)))
    page.on("console", lambda m: m.type == "error" and erros.append(m.text))
    page.goto(BASE + "/concursos")
    page.get_by_role("button", name="Novo concurso").first.click()
    page.get_by_role("dialog").get_by_role("textbox", name="Nome", exact=True).fill("Banestes 2026")
    page.get_by_role("dialog").get_by_label("Instituição", exact=False).last.fill("Banestes")
    page.get_by_role("dialog").get_by_label("Cargo", exact=False).last.fill("Analista em TI")
    page.get_by_role("dialog").get_by_label("Banca", exact=False).last.fill("Cesgranrio")
    page.get_by_role("dialog").get_by_label("Data da prova", exact=False).last.fill("2027-03-14")
    page.get_by_role("dialog").get_by_role("button", name="Criar concurso").click()
    expect(page.get_by_role("heading", name="Banestes 2026")).to_be_visible()

    # Edital 1
    page.get_by_role("button", name="Novo edital").click()
    page.get_by_role("dialog").get_by_label("Nome do edital", exact=False).last.fill("Edital 1")
    page.get_by_role("dialog").get_by_role("button", name="Criar edital").click()
    expect(page.get_by_role("heading", name="Edital 1")).to_be_visible()
    page.get_by_role("button", name="Adicionar disciplinas").click()
    page.get_by_role("dialog").get_by_label("Disciplinas", exact=False).last.fill("Língua Portuguesa\nConhecimentos Bancários")
    page.get_by_role("dialog").get_by_role("button", name="Adicionar (2)").click()
    # assuntos em lote com subassuntos
    page.get_by_role("button", name="Adicionar assuntos").nth(1).click()
    page.get_by_role("dialog").get_by_label("Assuntos", exact=False).last.fill("1. Sistema Financeiro Nacional\n  - Conselho Monetário Nacional\n  - Banco Central do Brasil\n2. Mercado de câmbio")
    expect(page.get_by_text("Prévia: 2 itens e 2 subassuntos")).to_be_visible()
    page.get_by_role("dialog").get_by_role("button", name="Adicionar (4)").click()
    page.get_by_role("button", name="Adicionar assuntos").nth(0).click()
    page.get_by_role("dialog").get_by_label("Assuntos", exact=False).last.fill("Crase\nConcordância")
    page.get_by_role("dialog").get_by_role("button", name="Adicionar (2)").click()

    # marca CMN
    page.get_by_role("checkbox", name='Marcar "Conselho Monetário Nacional" como concluído').click()
    expect(page.get_by_text("1 de 5 itens estudados")).to_be_visible()
    # marca assunto inteiro (cascata)
    page.get_by_role("checkbox", name='Marcar "Sistema Financeiro Nacional" como concluído').click()
    expect(page.get_by_text("2 de 5 itens estudados")).to_be_visible()
    page.get_by_label('Situação de "Crase"').select_option("revisar")
    expect(page.get_by_text("3 de 5 itens estudados")).to_be_visible()
    page.screenshot(path=shots + "-edital.png", full_page=True)

    # filtro
    page.get_by_role("tab", name="Revisar").click()
    expect(page.get_by_text("Concordância")).to_have_count(0)
    page.get_by_role("tab", name="Todos").click()

    # volta ao concurso e duplica edital
    page.get_by_role("link", name="Banestes 2026").click()
    page.get_by_role("button", name="Ações do edital Edital 1").click()
    page.get_by_role("menuitem", name="Duplicar").click()
    expect(page.get_by_text("Edital 1 (cópia)")).to_be_visible()
    expect(page.get_by_text("0 de 5 itens estudados")).to_be_visible()
    expect(page.get_by_text("3 de 5 itens estudados")).to_be_visible()
    # geral = média (60 + 0) / 2 = 30
    expect(page.get_by_text("30%").first).to_be_visible()
    page.screenshot(path=shots + "-concurso.png", full_page=True)

    # marcar Português no edital cópia não altera Edital 1
    page.get_by_role("link", name="Edital 1 (cópia)").click()
    page.get_by_role("checkbox", name='Marcar "Crase" como concluído').click()
    page.get_by_role("link", name="Banestes 2026").click()
    expect(page.get_by_text("3 de 5 itens estudados")).to_be_visible()
    expect(page.get_by_text("1 de 5 itens estudados")).to_be_visible()

    # persistência offline: recarrega com rede desligada
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.context.set_offline(True)
    page.reload()
    expect(page.get_by_role("heading", name="Banestes 2026")).to_be_visible()
    expect(page.get_by_text("Você está offline")).to_be_visible()
    page.context.set_offline(False)

    # lista, arquivar e excluir com confirmação
    page.goto(BASE + "/concursos")
    expect(page.get_by_text("faltam")).to_be_visible()
    page.screenshot(path=shots + "-lista.png", full_page=True)
    page.get_by_role("button", name="Ações do concurso Banestes 2026").click()
    page.get_by_role("menuitem", name="Arquivar").click()
    expect(page.get_by_text("Nenhum concurso ativo.")).to_be_visible()
    page.get_by_role("tab", name="Arquivados (1)").click()
    page.get_by_role("button", name="Ações do concurso Banestes 2026").click()
    page.get_by_role("menuitem", name="Excluir").click()
    page.get_by_role("dialog").get_by_role("button", name="Excluir", exact=True).click()
    expect(page.get_by_text("Nenhum concurso cadastrado")).to_be_visible()

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        ctx = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow")
        page = ctx.new_page()
        run(page, f"./e2e-{nome}")
        ctx.close()
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
