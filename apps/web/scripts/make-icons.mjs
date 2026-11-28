// Gera os ícones PNG do PWA a partir de public/favicon.svg
import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url))
const out = (n) => new URL(`../public/icons/${n}`, import.meta.url).pathname

await sharp(svg).resize(192, 192).png().toFile(out('icon-192.png'))
await sharp(svg).resize(512, 512).png().toFile(out('icon-512.png'))
// Maskable: ícone menor sobre fundo cheio (zona segura de 80%)
const inner = await sharp(svg).resize(360, 360).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#a78bda' } })
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile(out('maskable-512.png'))
console.log('ícones gerados')
