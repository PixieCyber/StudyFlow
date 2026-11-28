import datetime
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"
erros = []
hoje = datetime.date.today().isoformat()

def dlg(page):
    return page.get_by_role("dialog")

def run(page, ctx, shots):
    page.on("pageerror", lambda e: erros.append(str(e)))
    page.on("console", lambda m: m.type == "error" and erros.append(m.text))

    # ---------- Dashboard vazio: nada inventado ----------
    page.goto(BASE + "/")
    expect(page.get_by_text("Ainda não há nada registrado")).to_be_visible()
    expect(page.get_by_text("Nenhum flashcard ainda")).to_be_visible()
    expect(page.get_by_text("Sem sessões registradas")).to_be_visible()
    expect(page.get_by_text("Sem atividade registrada")).to_be_visible()
    page.screenshot(path=shots + "-dash-vazio.png", full_page=True)

    # ---------- Concurso + cronograma com aula para hoje ----------
    page.goto(BASE + "/concursos")
    page.get_by_role("button", name="Novo concurso").first.click()
    dlg(page).get_by_role("textbox", name="Nome", exact=True).fill("Banco do Brasil")
    dlg(page).get_by_role("textbox", name="Instituição").fill("BB")
    dlg(page).get_by_role("textbox", name="Banca").fill("Cesgranrio")
    dlg(page).get_by_role("button", name="Criar concurso").click()
    page.get_by_role("button", name="Novo edital").click()
    dlg(page).get_by_role("textbox").fill("Edital 2026")
    dlg(page).get_by_role("button", name="Criar edital").click()
    page.get_by_role("button", name="Adicionar disciplinas").click()
    dlg(page).get_by_role("textbox").fill("Conhecimentos Bancários")
    dlg(page).get_by_role("button", name="Adicionar (1)").click()
    page.get_by_role("button", name="Adicionar assuntos").first.click()
    dlg(page).get_by_role("textbox").fill("Sistema Financeiro Nacional")
    dlg(page).get_by_role("button", name="Adicionar (1)").click()
    page.get_by_role("link", name="Banco do Brasil").click()
    page.get_by_role("tab", name="Cronogramas").click()
    page.get_by_role("button", name="Criar cronograma").click()
    dlg(page).get_by_role("textbox", name="Nome", exact=True).fill("Cronograma BB")
    dlg(page).get_by_role("button", name="Criar cronograma").click()
    page.get_by_role("button", name="Criar módulo").click()
    dlg(page).get_by_role("textbox", name="Nome", exact=True).fill("B1")
    dlg(page).get_by_role("button", name="Criar módulo").click()
    page.get_by_role("button", name="Disciplina no módulo").click()
    dlg(page).get_by_role("combobox", name="Disciplina do edital").select_option(label="Conhecimentos Bancários")
    dlg(page).get_by_role("button", name="Adicionar").click()
    page.get_by_role("button", name="Adicionar aulas").first.click()
    dlg(page).get_by_role("textbox").fill("Aula de hoje — SFN")
    dlg(page).get_by_role("button", name="Adicionar (1)").click()
    page.get_by_role("button", name="Aula de hoje — SFN", exact=True).click()
    dlg(page).get_by_label("Data prevista").fill(hoje)
    dlg(page).get_by_role("button", name="Salvar aula").click()
    expect(page.get_by_role("dialog")).to_have_count(0)

    # ---------- Questões registradas hoje ----------
    page.goto(BASE + "/questoes")
    page.get_by_role("button", name="Registrar questões").click()
    d = dlg(page)
    d.get_by_role("textbox", name="Questões").fill("20")
    d.get_by_role("textbox", name="Acertos").fill("15")
    d.get_by_role("button", name="Registrar").click()
    expect(page.get_by_role("dialog")).to_have_count(0)   # só segue depois de salvar
    expect(page.get_by_text("75%").first).to_be_visible()

    # ---------- Erro -> flashcard ----------
    page.goto(BASE + "/erros")
    page.get_by_role("button", name="Registrar erro").click()
    d = dlg(page)
    d.get_by_role("textbox", name="Enunciado").fill("Quem preside o Conselho Monetário Nacional?")
    d.get_by_role("textbox", name="Resposta correta").fill("Ministro da Fazenda")
    d.get_by_role("combobox", name="Motivo do erro").select_option(label="Falta de conhecimento")
    d.get_by_role("button", name="Registrar erro").click()
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.get_by_role("button", name="Ações do erro").click()
    page.get_by_role("menuitem", name="Criar flashcard").click()
    expect(page.get_by_text("Flashcard criado no baralho do concurso.")).to_be_visible()

    # ---------- Flashcards: baralho e cartões ----------
    page.goto(BASE + "/flashcards")
    expect(page.get_by_text("Banco do Brasil").first).to_be_visible()  # baralho criado a partir do erro
    expect(page.get_by_text("1 cartão", exact=True)).to_be_visible()
    page.get_by_role("button", name="Novo baralho").click()
    dlg(page).get_by_role("textbox", name="Nome").fill("Direito Constitucional")
    dlg(page).get_by_role("button", name="Criar baralho").click()
    expect(page.get_by_role("heading", name="Direito Constitucional")).to_be_visible()

    def novo_cartao(frente, verso, tags="", baralho="Direito Constitucional"):
        page.get_by_role("button", name="Novo flashcard").click()
        d = dlg(page)
        d.get_by_role("combobox", name="Baralho").select_option(label=baralho)
        d.get_by_role("textbox", name="Frente (pergunta)").fill(frente)
        d.get_by_role("textbox", name="Verso (resposta)").fill(verso)
        if tags:
            d.get_by_role("textbox", name="Tags").fill(tags)
        d.get_by_role("button", name="Criar flashcard").click()
        expect(page.get_by_role("dialog")).to_have_count(0)

    # validação
    page.get_by_role("button", name="Novo flashcard").click()
    dlg(page).get_by_role("button", name="Criar flashcard").click()
    expect(dlg(page).get_by_text("Escolha o baralho.")).to_be_visible()
    expect(dlg(page).get_by_text("Escreva a frente do cartão.")).to_be_visible()
    dlg(page).get_by_role("button", name="Cancelar").click()

    novo_cartao("Qual o prazo do mandado de segurança?", "120 dias", "prazos")
    novo_cartao("O que é habeas corpus?", "Protege a liberdade de locomoção", "remédios")
    novo_cartao("O que é habeas data?", "Acesso e retificação de informações")
    expect(page.get_by_text("Para estudar hoje")).to_be_visible()
    page.screenshot(path=shots + "-flash-baralhos.png", full_page=True)

    # cartões: busca sem acento, favorito, duplicar, filtros
    page.get_by_role("tab", name="Cartões (4)").click()
    page.get_by_role("searchbox", name="Pesquisar flashcards").fill("LIBERDADE de locomocao")
    expect(page.get_by_text("1 de 4 cartões")).to_be_visible()
    page.get_by_role("button", name="Marcar como favorito").click()
    page.get_by_role("button", name="Limpar filtros").click()
    page.get_by_role("checkbox", name="Só favoritos").check()
    expect(page.get_by_text("1 de 4 cartões")).to_be_visible()
    page.get_by_role("checkbox", name="Só favoritos").uncheck()
    page.get_by_role("combobox", name="Filtrar por situação").select_option(label="Novos")
    expect(page.get_by_text("4 de 4 cartões")).to_be_visible()
    page.get_by_role("combobox", name="Filtrar por situação").select_option(label="Todas as situações")
    page.get_by_role("combobox", name="Filtrar por baralho").select_option(label="Direito Constitucional")
    expect(page.get_by_text("3 de 4 cartões")).to_be_visible()
    page.get_by_role("button", name="Ações do flashcard").first.click()
    page.get_by_role("menuitem", name="Duplicar").click()
    expect(page.get_by_text("Flashcard duplicado como novo")).to_be_visible()
    expect(page.get_by_text("4 de 5 cartões")).to_be_visible()
    # editar
    page.get_by_role("button", name="Ações do flashcard").first.click()
    page.get_by_role("menuitem", name="Editar").click()
    dlg(page).get_by_role("textbox", name="Explicação").fill("Art. 5º, LXIX")
    dlg(page).get_by_role("button", name="Salvar").click()
    # excluir a cópia
    page.get_by_role("button", name="Ações do flashcard").first.click()
    page.get_by_role("menuitem", name="Excluir").click()
    dlg(page).get_by_role("button", name="Excluir").click()
    expect(page.get_by_text("3 de 4 cartões")).to_be_visible()
    page.screenshot(path=shots + "-flash-cartoes.png", full_page=True)

    # ---------- Estudar ----------
    page.goto(BASE + "/flashcards")
    expect(page.get_by_text("4 cartões esperam por você")).to_be_visible()
    page.get_by_role("link", name="Estudar agora").click()
    expect(page.get_by_text("Cartão 1 de 4")).to_be_visible()
    expect(page.get_by_test_id("verso")).to_have_count(0)
    page.screenshot(path=shots + "-estudo-pergunta.png", full_page=True)
    page.get_by_role("button", name="Mostrar resposta").click()
    expect(page.get_by_test_id("verso")).to_be_visible()
    # intervalos previstos num cartão novo: errei 1 dia, bom 1 dia, fácil 1 dia
    expect(page.get_by_role("button", name="Errei").get_by_text("1 dia")).to_be_visible()
    page.screenshot(path=shots + "-estudo-resposta.png", full_page=True)
    page.get_by_role("button", name="Errei").click()          # 1º: errei -> volta ao fim
    expect(page.get_by_text("Cartão 2 de 5")).to_be_visible()
    page.keyboard.press("Space")                               # atalho: mostrar resposta
    expect(page.get_by_test_id("verso")).to_be_visible()
    page.keyboard.press("3")                                   # atalho: Bom
    expect(page.get_by_text("Cartão 3 de 5")).to_be_visible()
    page.get_by_role("button", name="Mostrar resposta").click()
    page.get_by_role("button", name="Fácil").click()
    page.get_by_role("button", name="Mostrar resposta").click()
    page.get_by_role("button", name="Difícil").click()
    expect(page.get_by_text("Cartão 5 de 5")).to_be_visible()  # o cartão errado voltou
    page.get_by_role("button", name="Mostrar resposta").click()
    page.get_by_role("button", name="Bom").click()
    expect(page.get_by_role("heading", name="Sessão concluída")).to_be_visible()
    expect(page.get_by_text("5 respostas")).to_be_visible()
    page.screenshot(path=shots + "-estudo-fim.png", full_page=True)
    page.get_by_role("link", name="Voltar aos flashcards").click()
    expect(page.get_by_text("Tudo em dia por hoje")).to_be_visible()

    # histórico: cartão estudado mostra o estado SM-2
    page.get_by_role("tab", name="Cartões (4)").click()
    expect(page.get_by_text("Em dia · amanhã").first).to_be_visible()

    # ---------- Treino livre: não altera o agendamento ----------
    page.get_by_role("tab", name="Baralhos (2)").click()
    page.get_by_role("link", name="Treino livre").click()
    expect(page.get_by_text("Cartão 1 de 4")).to_be_visible()
    page.get_by_role("button", name="Mostrar resposta").click()
    expect(page.get_by_role("button", name="Bom")).to_contain_text("tecla 3")
    page.get_by_role("button", name="Fácil").click()
    page.goto(BASE + "/flashcards")
    expect(page.get_by_text("Tudo em dia por hoje")).to_be_visible()

    # ---------- Estudo sem pendências ----------
    page.goto(BASE + "/flashcards/estudar")
    expect(page.get_by_text("Nada para estudar agora")).to_be_visible()

    # ---------- Dashboard com números reais ----------
    page.goto(BASE + "/")
    expect(page.get_by_text("Ainda não há nada registrado")).to_have_count(0)
    expect(page.get_by_text("Tudo em dia", exact=True)).to_be_visible()
    expect(page.get_by_text("Acerto: 75%")).to_be_visible()
    expect(page.get_by_text("1 dia", exact=True).first).to_be_visible()   # sequência de hoje
    expect(page.get_by_text("Aula de hoje — SFN")).to_be_visible()
    expect(page.get_by_text("Hoje você já fez 5 revisões de flashcards.")).to_be_visible()
    expect(page.get_by_text("1 erro pendente de revisão")).to_be_visible()
    expect(page.get_by_text("Sem sessões registradas")).to_be_visible()   # sem sessão não há horas
    page.screenshot(path=shots + "-dash.png", full_page=True)

    # ---------- Offline ----------
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    ctx.set_offline(True)
    page.goto(BASE + "/flashcards")
    expect(page.get_by_text("Tudo em dia por hoje")).to_be_visible()
    ctx.set_offline(False)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for nome, vp in [("desktop", {"width": 1280, "height": 850}), ("celular", {"width": 390, "height": 844})]:
        ctx = browser.new_context(viewport=vp, locale="pt-BR", service_workers="allow")
        page = ctx.new_page()
        page.set_default_timeout(8000)
        try:
            run(page, ctx, f"./e2e-p3-{nome}")
        except Exception:
            page.screenshot(path=f"./e2e-falha-{nome}.png", full_page=True)
            print("URL na falha:", page.url)
            raise
        ctx.close()
        print(nome, "ok")
    browser.close()
print("erros de console:", erros or "nenhum")
