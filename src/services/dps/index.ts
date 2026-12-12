import { DPS_FILING_ENABLED } from '@/config/features'

export type DpsPackageModule = typeof import('./dpsPackage')

// Точка входа для UI. Сервис грузится отдельным чанком только при включённом флаге,
// поэтому на проде, где флаг выключен, jkurwa не скачивается.
export const loadDpsPackage = async (): Promise<DpsPackageModule | null> =>
  DPS_FILING_ENABLED ? import('./dpsPackage') : null
