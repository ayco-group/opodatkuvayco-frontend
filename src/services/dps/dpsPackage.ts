// Сборка транспортного пакета для API кабинета ДПС: подпись КЭП, шифрование для ДПС, ещё одна подпись.
// Ничего не отправляет. Работает и в Node (scripts/build-dps-package.ts), и в браузере.
import { Buffer } from 'buffer'
import gost89 from 'gost89'
import * as jk from 'jkurwa'
import type { Box, JkCertificate } from 'jkurwa'

export type DpsTransportHeaders = Record<string, string>

export interface DpsReportRequest {
  list: Array<{ contentBase64: string; fname: string }>
}

export interface BuildPackageOptions {
  box: Box
  xml: Buffer
  dpsCert: JkCertificate
  fname: string
  rnokpp?: string
  // Время подписи в секундах. Должно попадать в срок действия сертификата, иначе подпись не пройдёт проверку.
  time?: number
}

const nowSeconds = () => Math.floor(Date.now() / 1000)

export function createBox(): Box {
  const algo = gost89.compat.algos()
  algo.hashes = { Gost34311: algo.hash, Dstu4145le: algo.hash }
  return new jk.Box({ algo })
}

// КЭП обычно состоит из двух ключей с двумя сертификатами: для подписи и для шифрования. Нужны оба.
export function assertKeyPairs(box: Box): void {
  const complete = box.keys.filter((k) => k.priv && k.cert)
  for (const op of ['sign', 'encrypt'] as const) {
    if (!complete.some((k) => k.cert?.canUseFor(op))) {
      throw new Error(`No key with a certificate for "${op}". Pass both the sign and the crypt certificates.`)
    }
  }
}

// Имя файла по стандарту электронной отчётности (приказ №729), из DECLARHEAD.
// Ширина полей задана по памяти: сверить с приказом до настоящей подачи.
export function fnameFromDeclarHead(xml: string): string | null {
  const tag = (name: string) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1]?.trim() ?? ''
  const pad = (value: string, size: number) => (value || '0').padStart(size, '0')
  const parts = [
    pad(tag('C_REG'), 2),
    pad(tag('C_RAJ'), 2),
    pad(tag('TIN'), 10),
    tag('C_DOC'),
    tag('C_DOC_SUB'),
    pad(tag('C_DOC_VER'), 2),
    tag('C_DOC_STAN') || '1',
    pad(tag('C_DOC_TYPE'), 2),
    pad(tag('C_DOC_CNT'), 7),
    tag('PERIOD_TYPE'),
    pad(tag('PERIOD_MONTH'), 2),
    tag('PERIOD_YEAR'),
    pad(tag('C_STI_ORIG'), 4)
  ]
  return parts.some((part) => !part) ? null : `${parts.join('')}.xml`
}

const sndDate = (date = new Date()) => date.toISOString().replace(/[-T:Z.]/g, '').slice(0, 14)

// Порядок слоёв взят из dstucrypt/agent. Заголовок транспорта только на внешнем слое:
// это ещё надо проверить на API ДПС.
export async function buildDpsPackage({ box, xml, dpsCert, fname, rnokpp, time = nowSeconds() }: BuildPackageOptions) {
  const headers: DpsTransportHeaders = {
    CERTYPE: 'UA1',
    PRG_TYPE: 'OPODATKUVAYKO',
    PRG_VER: '0.1.0',
    SND_DATE: sndDate(),
    FILENAME: fname
  }
  if (rnokpp) headers.EDRPOU = rnokpp

  const signed = await box.sign(xml, undefined, undefined, { time })
  const encrypted = box.encrypt(signed.as_transport(undefined, false), undefined, dpsCert, {})
  const outer = await box.sign(encrypted.as_transport(undefined, true), undefined, undefined, { time })
  return { packageBuf: outer.as_transport(headers, false), headers }
}

// Заголовок Authorization для API кабинета: РНОКПП с внутренней подписью и сертификатом, в Base64.
export async function buildAuthorization(box: Box, rnokpp: string, time = nowSeconds()): Promise<string> {
  const message = await box.sign(Buffer.from(rnokpp, 'utf8'), undefined, undefined, { time })
  return Buffer.from(message.as_asn1()).toString('base64')
}

// Тело для POST /cabinet/public/api/exchange/report. Отправка будет настоящей подачей: тестовой среды у ДПС нет.
export function buildReportRequest(packageBuf: Buffer, fname: string): DpsReportRequest {
  return { list: [{ contentBase64: packageBuf.toString('base64'), fname }] }
}
