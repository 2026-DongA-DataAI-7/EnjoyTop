// Run with node scripts/render-refresh.cjs after installing both workspaces.
const { createElement } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { RotateCw } = require('lucide-react')
const sharp = require('../../backend/node_modules/sharp')
const path = require('node:path')

async function render() {
  const svg = renderToStaticMarkup(createElement(RotateCw, { size: 384, color: '#5655ab' }))
  const source = await sharp(Buffer.from(svg)).png().toBuffer()
  for (const size of [24, 30, 36, 48, 72]) {
    const resized = await sharp(source).resize(size, size, { kernel: 'mitchell' }).png().toBuffer()
    await sharp(resized).blur(0.5).png().toFile(path.join(__dirname, '../src/assets/refresh-' + size + '.png'))
  }
}
render().catch(err => { console.error(err); process.exitCode = 1 })
