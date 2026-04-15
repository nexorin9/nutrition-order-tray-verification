import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { readFileSync, existsSync } from 'fs';
import { resolve, extname } from 'path';

/** 送餐确认方式 */
export type ConfirmMethod = 'PDA' | '签名' | '电子' | string;

/** 送餐签收状态 */
export type DeliveryStatus = '已签收' | '未签收' | '漏送' | string;

/** 送餐确认记录 */
export interface DeliveryConfirm {
  patientId: string;        // 患者ID
  admissionNo: string;      // 住院号
  deliveryTime: string;     // 送餐时间（ISO 8601 或 YYYY-MM-DD）
  confirmStatus: DeliveryStatus; // 签收状态
  confirmMethod: ConfirmMethod;  // 确认方式（PDA/签名/电子）
  rawDate: string;          // 原始日期字符串（用于对账）
}

/** 送餐确认字段映射配置 */
export interface DeliveryConfirmFieldMappingConfig {
  delivery?: {
    patientId?: string;
    admissionNo?: string;
    deliveryTime?: string;
    confirmStatus?: string;
    confirmMethod?: string;
  };
}

/** 默认字段映射 */
const DEFAULT_DELIVERY_FIELD_MAPPING: Required<NonNullable<DeliveryConfirmFieldMappingConfig['delivery']>> = {
  patientId: '患者ID',
  admissionNo: '住院号',
  deliveryTime: '送餐时间',
  confirmStatus: '签收状态',
  confirmMethod: '确认方式',
};

/** 加载字段映射配置 */
export function loadDeliveryFieldMapping(
  configPath?: string,
): Required<NonNullable<DeliveryConfirmFieldMappingConfig['delivery']>> {
  if (!configPath) return DEFAULT_DELIVERY_FIELD_MAPPING;
  const absPath = resolve(configPath);
  if (!existsSync(absPath)) return DEFAULT_DELIVERY_FIELD_MAPPING;
  try {
    const raw = JSON.parse(readFileSync(absPath, 'utf-8')) as DeliveryConfirmFieldMappingConfig;
    return { ...DEFAULT_DELIVERY_FIELD_MAPPING, ...(raw.delivery ?? {}) };
  } catch {
    return DEFAULT_DELIVERY_FIELD_MAPPING;
  }
}

/** 将原始行记录映射为 DeliveryConfirm */
function mapDeliveryRow(
  row: Record<string, unknown>,
  mapping: Required<NonNullable<DeliveryConfirmFieldMappingConfig['delivery']>>,
): DeliveryConfirm | null {
  const get = (key: string): string =>
    String(row[key] ?? row[key.trim()] ?? '').trim();

  const patientId = get(mapping.patientId);
  const deliveryTime = get(mapping.deliveryTime);

  if (!patientId || !deliveryTime) return null;

  return {
    patientId,
    admissionNo: get(mapping.admissionNo),
    deliveryTime,
    confirmStatus: (get(mapping.confirmStatus) || '已签收') as DeliveryStatus,
    confirmMethod: (get(mapping.confirmMethod) || 'PDA') as ConfirmMethod,
    rawDate: deliveryTime,
  };
}

/** 从 CSV 文件解析送餐确认记录 */
export function parseDeliveryConfirmCsv(
  filePath: string,
  mapping?: Required<NonNullable<DeliveryConfirmFieldMappingConfig['delivery']>>,
): DeliveryConfirm[] {
  const fm = mapping ?? DEFAULT_DELIVERY_FIELD_MAPPING;
  const content = readFileSync(resolve(filePath), 'utf-8');
  const result = Papa.parse<Record<string, unknown>>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h: string) => h.trim(),
  });
  return result.data
    .map((row) => mapDeliveryRow(row, fm))
    .filter((r): r is DeliveryConfirm => r !== null);
}

/** 从 Excel 文件解析送餐确认记录（支持 .xls/.xlsx） */
export function parseDeliveryConfirmExcel(
  filePath: string,
  mapping?: Required<NonNullable<DeliveryConfirmFieldMappingConfig['delivery']>>,
  sheetIndex = 0,
): DeliveryConfirm[] {
  const fm = mapping ?? DEFAULT_DELIVERY_FIELD_MAPPING;
  const workbook = XLSX.readFile(resolve(filePath));
  const sheetName = workbook.SheetNames[sheetIndex];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return rows
    .map((row) => mapDeliveryRow(row, fm))
    .filter((r): r is DeliveryConfirm => r !== null);
}

/** 从 JSON 文件解析送餐确认记录 */
export function parseDeliveryConfirmJson(
  filePath: string,
  mapping?: Required<NonNullable<DeliveryConfirmFieldMappingConfig['delivery']>>,
): DeliveryConfirm[] {
  const fm = mapping ?? DEFAULT_DELIVERY_FIELD_MAPPING;
  const raw = JSON.parse(readFileSync(resolve(filePath), 'utf-8')) as unknown;
  const rows: Record<string, unknown>[] = Array.isArray(raw) ? raw : [];
  return rows
    .map((row) => mapDeliveryRow(row, fm))
    .filter((r): r is DeliveryConfirm => r !== null);
}

/** 根据文件扩展名自动选择解析器 */
export function detectAndLoadDelivery(
  filePath: string,
  fieldMappingConfigPath?: string,
): DeliveryConfirm[] {
  const mapping = loadDeliveryFieldMapping(fieldMappingConfigPath);
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case '.csv':
      return parseDeliveryConfirmCsv(filePath, mapping);
    case '.xlsx':
    case '.xls':
      return parseDeliveryConfirmExcel(filePath, mapping);
    case '.json':
      return parseDeliveryConfirmJson(filePath, mapping);
    default:
      throw new Error(`不支持的文件格式：${ext}，请使用 .csv、.xlsx、.xls 或 .json 文件`);
  }
}

/**
 * 检测缺失的送餐确认记录
 * @param expectedPatientIds 应有送餐记录的患者ID列表（来自配餐记录）
 * @param deliveries 实际送餐确认记录
 * @returns 漏送患者ID列表
 */
export function detectMissingDeliveries(
  expectedPatientIds: string[],
  deliveries: DeliveryConfirm[],
): string[] {
  const confirmedIds = new Set(deliveries.map((d) => d.patientId));
  return expectedPatientIds.filter((id) => !confirmedIds.has(id));
}
