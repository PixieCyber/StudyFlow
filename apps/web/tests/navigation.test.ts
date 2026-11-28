import { itensMenu } from '@/app/navigation'

describe('navegação', () => {
  it('não repete caminhos', () => {
    const caminhos = itensMenu.map((i) => i.caminho)
    expect(new Set(caminhos).size).toBe(caminhos.length)
  })

  it('tem até 4 itens principais no celular (o quinto é "Mais")', () => {
    expect(itensMenu.filter((i) => i.principalNoCelular).length).toBeLessThanOrEqual(4)
  })
})
