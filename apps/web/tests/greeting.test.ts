import { saudacao } from '@/utils/greeting'

describe('saudacao', () => {
  it('muda conforme o horário', () => {
    expect(saudacao(new Date(2026, 0, 1, 8))).toBe('Bom dia')
    expect(saudacao(new Date(2026, 0, 1, 15))).toBe('Boa tarde')
    expect(saudacao(new Date(2026, 0, 1, 21))).toBe('Boa noite')
  })
})
