import {readFileSync,writeFileSync} from 'node:fs'
const read = path => readFileSync('dist/' + path, 'utf8')
let source = ''
const html = read('index.html')
  .replace(/<script [^>]+src="\/([^"]+)"><\/script>/, (_, path) => {
    source = read(path).replace(/<\/script/gi, '<\\/script')
    return ''
  })
  .replace(/<link [^>]+href="\/([^"]+)">/, (_, path) => '<style>' + read(path) + '</style>')
if (!source.includes('data:audio/ogg')) throw Error('Missing audio')
let licenses = 'FluidR3\n' + read('FluidR3-MIT.txt')
for (const name of [
  'ajv',
  'fast-deep-equal',
  'fast-uri',
  'json-schema-traverse',
  'require-from-string'
]) {
  const path = 'node_modules/' + name + '/'
  let body
  try {
    body = readFileSync(path + 'LICENSE', 'utf8')
  } catch {
    body = readFileSync(path + 'license', 'utf8')
  }
  licenses += '\n' + name + '\n' + body
}
writeFileSync('dist/LICENSES.txt', licenses)
if (html.includes('/assets/') || !html.includes('<style>')) throw Error('Missing inline style')
writeFileSync(
  'dist/Klavir.html',
  html
    .replace('<head>', () => '<head><!--\n' + licenses + '\n-->')
    .replace('</body>', () => '<script type="module">' + source + '</script></body>')
)
