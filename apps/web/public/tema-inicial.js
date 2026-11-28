// Aplica o tema salvo antes da primeira pintura (evita um flash de tela clara).
// Fica em arquivo próprio para a política de segurança (CSP) poder bloquear scripts inline.
try {
  var t = localStorage.getItem('studyflow:tema')
  if (t === 'escuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark')
} catch (e) {}
