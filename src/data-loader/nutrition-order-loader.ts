import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { readFileSync, existsSync } from 'fs';
import { resolve, extname } from 'path';

/** 营养科医嘱记录 */
export interface NutritionOrder {
  patientId: string;       // 患者ID
  admissionNo: string;     // 住院号
  department: string;      // 科室
  dietType: string;        // 饮食类型（普通/糖尿病/肾病/流质/低盐/高蛋白）
  calories: number;        // 热量 (kcal)
  protein: number;         // 蛋白质 (g)
  fat: number;             // 脂肪 (g)
  carbohydrate: number;    // 碳水化合物 (g)
  sodium: number;          // 盐/钠 (g)
  orderTime: string;       // 医嘱时间（ISO 8601 或 YYYY-MM-DD）
  rawDate: string;         // 原始日期字符串（用于对账）
}

/** 字段映射配置，键为标准字段名，值为数据文件中的列名 */
export interface FieldMappingConfig {
  nutritionOrder?: {
    patientId?: string;
    admissionNo?: string;
    department?: string;
    dietType?: string;
    calories?: string;
    protein?: string;
    fat?: string;
    carbohydrate?: string;
    sodium?: string;
    orderTime?: string;
  };
}

/** 默认字段映射 */
const DEFAULT_FIELD_MAPPING: Required<NonNullable<FieldMappingConfig['nutritionOrder']>> = {
  patientId: '患者ID',
  admissionNo: '住院号',
  department: '科室',
  dietType: '饮食类型',
  calories: '热量(kcal)',
  protein: '蛋白质(g)',
  fat: '脂肪(g)',
  carbohydrate: '碳水化合物(g)',
  sodium: '盐(g)',
  orderTime: '医嘱时间',
};

/** 加载字段映射配置 */
export function loadFieldMapping(configPath?: string): Required<NonNullable<FieldMappingConfig['nutritionOrder']>> {
  if (!configPath) return DEFAULT_FIELD_MAPPING;
  const absPath = resolve(configPath);
  if (!existsSync(absPath)) return DEFAULT_FIELD_MAPPING;
  try {
    const raw = JSON.parse(readFileSync(absPath, 'utf-8')) as FieldMappingConfig;
    return { ...DEFAULT_FIELD_MAPPING, ...(raw.nutritionOrder ?? {}) };
  } catch {
    return DEFAULT_FIELD_MAPPING;
  }
}

/** 将原始行记录映射为 NutritionOrder */
function mapRow(
  row: Record<string, unknown>,
  mapping: Required<NonNullable<FieldMappingConfig['nutritionOrder']>>,
): NutritionOrder | null {
  const get = (key: string): string =>
    String(row[key] ?? row[key.trim()] ?? '').trim();

  const patientId = get(mapping.patientId);
  const admissionNo = get(mapping.admissionNo);
  const orderTime = get(mapping.orderTime);

  if (!patientId || !orderTime) return null;

  return {
    patientId,
    admissionNo,
    department: get(mapping.department),
    dietType: get(mapping.dietType) || '普通',
    calories: parseFloat(get(mapping.calories)) || 0,
    protein: parseFloat(get(mapping.protein)) || 0,
    fat: parseFloat(get(mapping.fat)) || 0,
    carbohydrate: parseFloat(get(mapping.carbohydrate)) || 0,
    sodium: parseFloat(get(mapping.sodium)) || 0,
    orderTime,
    rawDate: orderTime,
  };
}

/** 从 CSV 文件解析营养医嘱 */
export function parseNutritionOrderCsv(
  filePath: string,
  mapping?: Required<NonNullable<FieldMappingConfig['nutritionOrder']>>,
): NutritionOrder[] {
  const fm = mapping ?? DEFAULT_FIELD_MAPPING;
  const content = readFileSync(resolve(filePath), 'utf-8');
  const result = Papa.parse<Record<string, unknown>>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h: string) => h.trim(),
  });
  return result.data
    .map((row) => mapRow(row, fm))
    .filter((r): r is NutritionOrder => r !== null);
}

/** 从 Excel 文件解析营养医嘱（支持 .xls/.xlsx） */
export function parseNutritionOrderExcel(
  filePath: string,
  mapping?: Required<NonNullable<FieldMappingConfig['nutritionOrder']>>,
  sheetIndex = 0,
): NutritionOrder[] {
  const fm = mapping ?? DEFAULT_FIELD_MAPPING;
  const workbook = XLSX.readFile(resolve(filePath));
  const sheetName = workbook.SheetNames[sheetIndex];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return rows
    .map((row) => mapRow(row, fm))
    .filter((r): r is NutritionOrder => r !== null);
}

/** 从 JSON 文件解析营养医嘱 */
export function parseNutritionOrderJson(
  filePath: string,
  mapping?: Required<NonNullable<FieldMappingConfig['nutritionOrder']>>,
): NutritionOrder[] {
  const fm = mapping ?? DEFAULT_FIELD_MAPPING;
  const raw = JSON.parse(readFileSync(resolve(filePath), 'utf-8')) as unknown;
  const rows: Record<string, unknown>[] = Array.isArray(raw) ? raw : [];
  return rows
    .map((row) => mapRow(row, fm))
    .filter((r): r is NutritionOrder => r !== null);
}

/** 根据文件扩展名自动选择解析器 */
export function detectAndLoad(
  filePath: string,
  fieldMappingConfigPath?: string,
): NutritionOrder[] {
  const mapping = loadFieldMapping(fieldMappingConfigPath);
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case '.csv':
      return parseNutritionOrderCsv(filePath, mapping);
    case '.xlsx':
    case '.xls':
      return parseNutritionOrderExcel(filePath, mapping);
    case '.json':
      return parseNutritionOrderJson(filePath, mapping);
    default:
      throw new Error(`不支持的文件格式：${ext}，请使用 .csv、.xlsx、.xls 或 .json 文件`);
  }
}
