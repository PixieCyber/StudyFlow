import datetime, re
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"
erros = []
amanha = (datetime.datetime.now() + datetime.timedelta(days=1)).strftime("%Y-%m-%dT10:00")
ontem = (datetime.datetime.now() - datetime.timedelta(days=1)).strftime("%Y-%m-%dT10:00")

def dlg(page):
    return page.get_by_role("dialog")

def run(page, ctx, shots):
    page.on("pageerror", lambda e: erros.append(str(e)))
    page.on("console", lambda m: m.type == "error" and erros.append(m.text))

    # ---------- Idiomas: vazio ----------
    page.goto(BASE + "/idiomas")
    expect(page.get_by_text("Nenhum idioma ainda")).to_be_visible()
    page.screenshot(path=shots + "-idiomas-vazio.png", full_page=True)

    # ---------- Criar Mandarim ----------
    page.get_by_role("button", name="Novo idioma").first.click()
    dlg(page).get_by_label("Escolher da lista").select_option(label="Mandarim")
    dlg(page).get_by_label("Meta semanal (minutos)").fill("120")
    dlg(page).get_by_role("button", name="Adicionar idioma").click()
    expect(page.get_by_role("heading", name="Mandarim")).to_be_visible()
    expect(page.get_by_text("Nenhuma palavra ainda")).to_be_visible()

    def nova_palavra(palavra, traducao, extra=None):
        page.get_by_role("button", name="Nova palavra").first.click()
        dlg(page).get_by_role("textbox", name=re.compile(r"^Palavra")).fill(palavra)
        dlg(page).get_by_role("textbox", name=re.compile(r"^Tradução")).fill(traducao)
        for rot, val in (extra or {}).items():
            dlg(page).get_by_label(rot).fill(val)
        dlg(page).get_by_role("button", name="Adicionar palavra").click()
        expect(dlg(page)).to_have_count(0)

    nova_palavra("nǐ hǎo", "olá", {"Hanzi (caracteres)": "你好", "Pinyin": "nǐ hǎo"})
    nova_palavra("xièxie", "obrigada", {"Hanzi (caracteres)": "谢谢", "Pinyin": "xièxie"})
    expect(page.get_by_text("2 de 2 palavras")).to_be_visible()
    expect(page.get_by_text("你好")).to_be_visible()
    page.get_by_role("searchbox").fill("obrig")
    expect(page.get_by_text("1 de 2 palavras")).to_be_visible()
    page.get_by_role("searchbox").fill("")
    page.screenshot(path=shots + "-idioma-vocab.png", full_page=True)

    # Palavra sem título/tradução é rejeitada
    page.get_by_role("button", name="Nova palavra").first.click()
    dlg(page).get_by_role("button", name="Adicionar palavra").click()
    expect(dlg(page)).to_be_visible()
    dlg(page).get_by_role("button", name="Cancelar").click()
    expect(dlg(page)).to_have_count(0)

    # ---------- Estudo ----------
    page.get_by_role("link", name="Estudar (2)").click()
    expect(page.get_by_test_id("frente")).to_contain_text(re.compile("你好|谢谢"))
    primeiro = page.get_by_test_id("frente").inner_text()
    page.keyboard.press("Space")
    expect(page.get_by_test_id("verso")).to_contain_text("olá" if "你好" in primeiro else "obrigada")
    page.screenshot(path=shots + "-idioma-estudo.png", full_page=True)
    page.keyboard.press("3")   # bom
    expect(page.get_by_text("Cartão 2 de 2")).to_be_visible()
    page.keyboard.press("Space")
    expect(page.get_by_test_id("verso")).to_be_visible()
    page.keyboard.press("4")   # fácil
    expect(page.get_by_text("Sessão concluída").or_(page.get_by_text("Tudo em dia")).first).to_be_visible()

    # Voltou ao idioma: nada mais pendente
    page.goto(BASE + "/idiomas")
    expect(page.get_by_text("para revisar")).to_have_count(0)

    # Sentido inverso no treino livre
    page.get_by_role("link", name="Abrir").first.click()
    page.get_by_label("Tradução → palavra").check()
    page.get_by_role("link", name="Treino livre").click()
    expect(page.get_by_test_id("frente")).to_contain_text(re.compile("olá|obrigada"))

    # ---------- Notas ----------
    page.goto(BASE + "/idiomas")
    page.get_by_role("link", name="Abrir").first.click()
    page.get_by_role("tab", name="Notas (0)").click()
    page.get_by_role("button", name="Nova nota").first.click()
    dlg(page).get_by_label("Título").fill("Tons")
    dlg(page).get_by_label("Conteúdo").fill("Quatro tons e o neutro.")
    dlg(page).get_by_role("button", name="Criar nota").click()
    expect(page.get_by_text("Quatro tons e o neutro.")).to_be_visible()
    page.get_by_role("tab", name="Progresso").click()
    expect(page.get_by_text("0 de 120 min")).to_be_visible()
    page.screenshot(path=shots + "-idioma-progresso.png", full_page=True)

    # ---------- Faculdade ----------
    page.goto(BASE + "/faculdade")
    expect(page.get_by_text("Nenhuma graduação cadastrada")).to_be_visible()
    page.get_by_role("button", name="Nova graduação").first.click()
    dlg(page).get_by_role("textbox", name="Nome").fill("Engenharia de Software")
    dlg(page).get_by_role("textbox", name="Instituição").fill("Faculdade X")
    dlg(page).get_by_role("button", name="Criar").click()
    expect(page.get_by_role("heading", name="Engenharia de Software")).to_be_visible()

    page.get_by_role("button", name="Nova disciplina").first.click()
    dlg(page).get_by_role("textbox", name="Nome").fill("Algoritmos")
    dlg(page).get_by_role("textbox", name="Professor").fill("Prof. Lima")
    dlg(page).get_by_role("textbox", name="Semestre").fill("2026.2")
    dlg(page).get_by_role("button", name="Adicionar material").click()
    dlg(page).get_by_label("Título do material 1").fill("Apostila")
    dlg(page).get_by_label("Link do material 1").fill("exemplo.com/apostila")
    dlg(page).get_by_role("button", name="Adicionar disciplina").click()
    expect(dlg(page)).to_have_count(0)
    expect(page.get_by_role("link", name="Apostila")).to_have_attribute("href", "https://exemplo.com/apostila")

    def nova_atividade(titulo, tipo, prazo, nota=None):
        page.get_by_role("button", name="Atividade", exact=True).first.click()
        dlg(page).get_by_label("Tipo").select_option(label=tipo)
        dlg(page).get_by_label("Título").fill(titulo)
        dlg(page).get_by_label("Prazo ou data").fill(prazo)
        if nota:
            dlg(page).get_by_label("Nota", exact=True).fill(nota)
        dlg(page).get_by_role("button", name="Adicionar atividade").click()
        expect(dlg(page)).to_have_count(0)

    nova_atividade("Prova 1", "Prova", ontem, "8")
    nova_atividade("Trabalho final", "Trabalho", amanha)
    expect(page.get_by_text("8/10")).to_be_visible()
    expect(page.get_by_text("Média 8", exact=True)).to_have_count(1)  # badge da disciplina
    expect(page.get_by_text("Média geral")).to_be_visible()
    page.screenshot(path=shots + "-curso.png", full_page=True)

    # Nota maior que a máxima é rejeitada
    page.get_by_role("button", name="Atividade", exact=True).first.click()
    dlg(page).get_by_label("Título").fill("Inválida")
    dlg(page).get_by_label("Nota", exact=True).fill("11")
    dlg(page).get_by_role("button", name="Adicionar atividade").click()
    expect(dlg(page).get_by_role("alert")).to_be_visible()
    dlg(page).get_by_role("button", name="Cancelar").click()
    expect(dlg(page)).to_have_count(0)

    # ---------- Dashboard: prazos ----------
    page.goto(BASE + "/")
    expect(page.get_by_text("Trabalho final")).to_be_visible()
    expect(page.get_by_text("Em breve")).to_be_visible()
    page.screenshot(path=shots + "-dash.png", full_page=True)

    # ---------- Concluir pelo prazo ----------
    page.goto(BASE + "/faculdade")
    page.get_by_role("checkbox", name='Marcar "Trabalho final" como concluída').click()
    expect(page.get_by_text("Trabalho final")).to_have_count(0)
    expect(page.get_by_text("Atrasado")).to_be_visible()   # Prova 1 segue pendente
    page.screenshot(path=shots + "-faculdade.png", full_page=True)

    # ---------- Excluir curso em cascata ----------
    page.get_by_role("link", name="Engenharia de Software").click()
    page.get_by_role("button", name="Ações do curso").click()
    page.get_by_role("menuitem", name="Excluir").click()
    expect(dlg(page)).to_contain_text("1 disciplina(s), 2 atividade(s)")
    dlg(page).get_by_role("button", name="Excluir").click()
    expect(page.get_by_text("Nenhuma graduação cadastrada")).to_be_visible()

    # ---------- Excluir idioma em cascata ----------
    page.goto(BASE + "/idiomas")
    page.get_by_role("link", name="Abrir").first.click()
    page.get_by_role("button", name="Ações do idioma").click()
    page.get_by_role("menuitem", name="Excluir").click()
    expect(dlg(page)).to_contain_text("2 palavra(s), 1 nota(s)")
    dlg(page).get_by_role("button", name="Excluir").click()
    expect(page.get_by_text("Nenhum idioma ainda")).to_be_visible()

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        ctx = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow")
        page = ctx.new_page()
        page.set_default_timeout(8000)
        try:
            run(page, ctx, f"./e2e-p5b-{nome}")
        except Exception:
            page.screenshot(path=f"./e2e-falha-{nome}.png", full_page=True)
            print("URL na falha:", page.url)
            raise
        ctx.close()
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
