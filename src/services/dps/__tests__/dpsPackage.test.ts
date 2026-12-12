// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { Buffer } from 'buffer'
import * as jk from 'jkurwa'
import { describe, expect, it } from 'vitest'
import {
  assertKeyPairs,
  buildAuthorization,
  buildDpsPackage,
  buildReportRequest,
  createBox,
  fnameFromDeclarHead
} from '../dpsPackage'

// Одноразовые тестовые ключи из npm-пакета jkurwa. Настоящих ключей здесь нет.
const jkurwaMain = createRequire(import.meta.url).resolve('jkurwa')
const jkurwaRoot = jkurwaMain.slice(0, jkurwaMain.lastIndexOf(`${path.sep}jkurwa${path.sep}`) + 7)
const dataDir = path.join(jkurwaRoot, 'test', 'data')
const asset = (file: string) => Buffer.from(readFileSync(path.join(dataDir, file)))
const priv = (file: string) => jk.Priv.from_asn1(asset(file))
const cert = (file: string) => jk.Certificate.from_asn1(asset(file))

const xml = Buffer.from(readFileSync(new URL('./fixtures/test-declaration.xml', import.meta.url)))
// Тестовые сертификаты истекли в 2023, поэтому подписываем временем внутри срока их действия.
const time = 1540236305

const senderBox = () => {
  const box = createBox()
  box.load({ priv: priv('PRIV1.cer'), cert: cert('SELF_SIGNED1.cer') })
  box.load({ priv: priv('Key6929.cer'), cert: cert('SELF_SIGNED_ENC_6929.cer') })
  return box
}

describe('dpsPackage', () => {
  it('builds the file name from DECLARHEAD', () => {
    expect(fnameFromDeclarHead(xml.toString('latin1'))).toBe('26101234567890F0100215100000000151220262610.xml')
    expect(fnameFromDeclarHead('<DECLARHEAD></DECLARHEAD>')).toBeNull()
  })

  it('requires both a sign key and an encrypt key', () => {
    const box = createBox()
    box.load({ priv: priv('PRIV1.cer'), cert: cert('SELF_SIGNED1.cer') })
    expect(() => assertKeyPairs(box)).toThrow('encrypt')
    expect(() => assertKeyPairs(senderBox())).not.toThrow()
  })

  it('builds a package that the receiver unwraps back to the original XML', async () => {
    const fakeDps = cert('SELF_SIGNED_ENC_40A0.cer')
    const fname = 'TEST.xml'
    const { packageBuf, headers } = await buildDpsPackage({
      box: senderBox(),
      xml,
      dpsCert: fakeDps,
      fname,
      rnokpp: '1234567890',
      time
    })
    expect(headers).toMatchObject({ CERTYPE: 'UA1', FILENAME: fname, EDRPOU: '1234567890' })

    // Играем сторону ДПС: снимаем слои тестовым ключом получателя.
    const receiver = createBox()
    receiver.load({ priv: priv('Key40A0.cer'), cert: fakeDps })
    receiver.load({ cert: cert('SELF_SIGNED1.cer') })
    const result = await receiver.unwrap(packageBuf)
    expect(result.error).toBeUndefined()
    expect(Buffer.compare(Buffer.from(result.content ?? []), xml)).toBe(0)

    const request = buildReportRequest(packageBuf, fname)
    expect(request.list[0]).toEqual({ contentBase64: packageBuf.toString('base64'), fname })
  })

  it('signs the tax number for the Authorization header', async () => {
    const auth = await buildAuthorization(senderBox(), '1234567890', time)
    expect(auth).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(auth.length).toBeGreaterThan(100)
  })
})
