// Минимальные типы для jkurwa и gost89: у пакетов нет своих.
declare module 'jkurwa' {
  import type { Buffer } from 'buffer'

  export type KeyOperation = 'sign' | 'encrypt'

  export interface JkCertificate {
    canUseFor(op: KeyOperation): boolean
  }

  export interface JkMessage {
    as_asn1(): Buffer
    as_transport(headers?: Record<string, string>, addCert?: boolean): Buffer
  }

  export interface JkKeyEntry {
    priv: unknown
    cert: JkCertificate | null
    keyid: string
  }

  export interface JkUnwrapResult {
    error?: string
    content?: Buffer
    pipe: Array<Record<string, unknown>>
  }

  export interface JkLoadInfo {
    priv?: unknown
    cert?: JkCertificate
    keyBuffers?: Buffer[]
    certBuffers?: Buffer[]
    password?: string
  }

  export class Box {
    constructor(opts?: { algo?: unknown })
    keys: JkKeyEntry[]
    load(info: JkLoadInfo): void
    sign(data: Buffer, role?: string, cert?: undefined, opts?: { time?: number }): Promise<JkMessage>
    encrypt(data: Buffer, role: string | undefined, forCert: JkCertificate, opts?: object): JkMessage
    unwrap(data: Buffer): Promise<JkUnwrapResult>
  }

  export const Certificate: { from_asn1(buf: Buffer): JkCertificate }
  export const Priv: { from_asn1(buf: Buffer): unknown }
}

declare module 'gost89' {
  interface Gost89Algos {
    hash: unknown
    hashes?: Record<string, unknown>
    [key: string]: unknown
  }
  const gost89: { compat: { algos(): Gost89Algos } }
  export default gost89
}
