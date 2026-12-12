// Фичефлаги. Задаются переменными окружения при сборке, по умолчанию всё выключено.
export const isFlagEnabled = (value: string | undefined): boolean => value?.trim().toLowerCase() === 'true'

// Подача декларации в ДПС с КЭП. Включена только там, где при сборке VITE_DPS_FILING_ENABLED=true.
export const DPS_FILING_ENABLED = isFlagEnabled(import.meta.env.VITE_DPS_FILING_ENABLED)
