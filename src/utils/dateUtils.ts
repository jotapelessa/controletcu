/**
 * Utilitários de data garantindo o fuso horário oficial de Brasília (America/Sao_Paulo).
 * Evita o bug de virada prematura do dia às 21h00 BRT causado por toISOString().
 */

export const FUSO_BRASILIA = 'America/Sao_Paulo';

/**
 * Instância singleton compartilhada de Intl.DateTimeFormat em cache.
 * Evita milhares de instanciações custosas durante iterações sobre logs de histórico (ACH-34).
 */
const BRASILIA_FORMATTER = new Intl.DateTimeFormat('fr-CA', {
  timeZone: FUSO_BRASILIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

/**
 * Retorna a data atual em Brasília no formato YYYY-MM-DD.
 */
export function getHojeBrasiliaStr(): string {
  return BRASILIA_FORMATTER.format(new Date());
}

/**
 * Converte qualquer representação de data (ISO, Date, timestamp) para YYYY-MM-DD no fuso de Brasília.
 */
export function formatarDataBrasilia(data: string | Date | number): string {
  if (typeof data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.trim())) {
    return data.trim();
  }
  const d = typeof data === 'string' || typeof data === 'number' ? new Date(data) : data;
  if (!d || isNaN(d.getTime())) return '';
  return BRASILIA_FORMATTER.format(d);
}

/**
 * Verifica se uma data corresponde ao dia informado no fuso de Brasília.
 */
export function isMesmoDiaBrasilia(data1: string | Date, data2Str: string): boolean {
  return formatarDataBrasilia(data1) === data2Str;
}

/**
 * Calcula a diferença em dias corridos entre uma data e a data de referência no fuso de Brasília.
 */
export function calcularDiferencaDiasBrasilia(dataIso: string, hojeStr: string = getHojeBrasiliaStr()): number {
  const dataRef = formatarDataBrasilia(dataIso);
  if (!dataRef) return 0;
  if (dataRef === hojeStr) return 0;
  const d1 = new Date(dataRef + 'T12:00:00');
  const d2 = new Date(hojeStr + 'T12:00:00');
  const diffMs = d2.getTime() - d1.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Retorna o índice do dia atual da semana em Brasília (0 = Segunda, ..., 6 = Domingo).
 * Alinhado com DIAS_SEMANA_NOMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].
 */
export function obterIndiceDiaHojeBrasilia(): number {
  const hojeStr = getHojeBrasiliaStr();
  const [ano, mes, dia] = hojeStr.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia, 12, 0, 0));
  const jsDay = data.getUTCDay(); // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  return jsDay === 0 ? 6 : jsDay - 1;
}

