// CLI для проверки подачи в ДПС: XML -> подписанный и зашифрованный пакет. Ничего не отправляет.
// Запуск: npm run dps:package -- --xml decl.xml --key Key-6.dat --cert sign.cer --cert crypt.cer --dps-cert dps.cer
// Нужен Node 22.18+ (запускает .ts без сборки).
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { parseArgs } from 'node:util'
import { Buffer } from 'buffer'
import * as jk from 'jkurwa'
import {
  assertKeyPairs,
  buildAuthorization,
  buildDpsPackage,
  buildReportRequest,
  createBox,
  fnameFromDeclarHead
} from '../src/services/dps/dpsPackage.ts'

const HELP = `Usage:
  npm run dps:package -- --xml decl.xml --key Key-6.dat --cert sign.cer --cert crypt.cer \\
       --dps-cert dps-crypt.cer [--rnokpp 1234567890] [--fname NAME.xml] [--out out]
Password: env DPS_KEY_PASSWORD or a hidden prompt (never pass it as an argument).
Self-test: npm test -- dpsPackage`

const { values: args } = parseArgs({
  options: {
    xml: { type: 'string' },
    key: { type: 'string' },
    cert: { type: 'string', multiple: true },
    'dps-cert': { type: 'string' },
    rnokpp: { type: 'string' },
    fname: { type: 'string' },
    out: { type: 'string', default: 'out' },
    help: { type: 'boolean', default: false }
  }
})

const read = (file: string) => Buffer.from(fs.readFileSync(file))

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question)
    const rl = readline.createInterface({ input: process.stdin, terminal: true })
    // Не показываем вводимый пароль: readline пишет в output, а мы его не передали.
    rl.question('', (answer) => {
      rl.close()
      process.stdout.write('\n')
      resolve(answer)
    })
  })
}

async function main() {
  if (args.help) return console.log(HELP)
  if (!args.xml || !args.key || !args['dps-cert']) {
    console.error(HELP)
    process.exit(2)
  }

  const password = process.env.DPS_KEY_PASSWORD || (await askHidden('Key password: '))
  const box = createBox()
  box.load({ keyBuffers: [read(args.key)], certBuffers: (args.cert ?? []).map(read), password })
  assertKeyPairs(box)

  const xml = read(args.xml)
  const fname = args.fname || fnameFromDeclarHead(xml.toString('latin1'))
  if (!fname) throw new Error('Could not build the file name from DECLARHEAD. Pass --fname.')
  const dpsCert = jk.Certificate.from_asn1(read(args['dps-cert']))
  const { packageBuf, headers } = await buildDpsPackage({ box, xml, dpsCert, fname, rnokpp: args.rnokpp })

  const files: Record<string, Buffer | string> = {
    [`${fname}.package`]: packageBuf,
    'report-request.json': JSON.stringify(buildReportRequest(packageBuf, fname), null, 2),
    'headers.json': JSON.stringify(headers, null, 2)
  }
  if (args.rnokpp) files['authorization.txt'] = await buildAuthorization(box, args.rnokpp)

  fs.mkdirSync(args.out, { recursive: true })
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(args.out, name), data)
  console.log(`written to ${args.out}: ${Object.keys(files).join(', ')}`)
  console.log('Nothing was sent. Keep authorization.txt private: it is your signed tax number.')
}

main().catch((error: Error) => {
  console.error(`ERROR: ${error.message}`)
  process.exit(1)
})
