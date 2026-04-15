import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { readFileSync, existsSync } from 'fs';
import { resolve, extname } from 'path';

/** 食堂配餐记录 */
export interface MealPlan {
  patientId: string;       // 患者ID
  admissionNo: string;     // 住院号
  dishNo: string;         // 菜品编号
  dishName: string;        // 菜品名称
  calories: number;        // 热量 (kcal)
  protein: number;         // 蛋白质 (g)
  fat: number;            // 脂肪 (g)
  carbohydrate: number;    // 碳水化合物 (g)
  sodium: number;         // 盐/钠 (g)
  mealTime: string;       // 配餐时间（ISO 8601 或 YYYY-MM-DD）
  rawDate: string;        // 原始日期字符串（用于对账）
}

/** 食堂配餐字段映射配置 */
export interface MealPlanFieldMappingConfig {
  mealPlan?: {
    patientId?: string;
    admissionNo?: string;
    dishNo?: string;
    dishName?: string;
    calories?: string;
    protein?: string;
    fat?: string;
    carbohydrate?: string;
    sodium?: string;
    mealTime?: string;
  };
}

/** 默认字段映射 */
const DEFAULT_MEAL_PLAN_FIELD_MAPPING: Required<NonNullable<MealPlanFieldMappingConfig['mealPlan']>> = {
  patientId: '患者ID',
  admissionNo: '住院号',
  dishNo: '菜品编号',
  dishName: '菜品名称',
  calories: '热量(kcal)',
  protein: '蛋白质(g)',
  fat: '脂肪(g)',
  carbohydrate: '碳水化合物(g)',
  sodium: '盐(g)',
  mealTime: '配餐时间',
};

/** 加载字段映射配置 */
export function loadMealPlanFieldMapping(configPath?: string): Required<NonNullable<MealPlanFieldMappingConfig['mealPlan']>> {
  if (!configPath) return DEFAULT_MEAL_PLAN_FIELD_MAPPING;
  const absPath = resolve(configPath);
  if (!existsSync(absPath)) return DEFAULT_MEAL_PLAN_FIELD_MAPPING;
  try {
    const raw = JSON.parse(readFileSync(absPath, 'utf-8')) as MealPlanFieldMappingConfig;
    return { ...DEFAULT_MEAL_PLAN_FIELD_MAPPING, ...(raw.mealPlan ?? {}) };
  } catch {
    return DEFAULT_MEAL_PLAN_FIELD_MAPPING;
  }
}

/** 将原始行记录映射为 MealPlan */
function mapMealPlanRow(
  row: Record<string, unknown>,
  mapping: Required<NonNullable<MealPlanFieldMappingConfig['mealPlan']>>,
): MealPlan | null {
  const get = (key: string): string =>
    String(row[key] ?? row[key.trim()] ?? '').trim();

  const patientId = get(mapping.patientId);
  const mealTime = get(mapping.mealTime);

  if (!patientId || !mealTime) return null;

  return {
    patientId,
    admissionNo: get(mapping.admissionNo),
    dishNo: get(mapping.dishNo),
    dishName: get(mapping.dishName),
    calories: parseFloat(get(mapping.calories)) || 0,
    protein: parseFloat(get(mapping.protein)) || 0,
    fat: parseFloat(get(mapping.fat)) || 0,
    carbohydrate: parseFloat(get(mapping.carbohydrate)) || 0,
    sodium: parseFloat(get(mapping.sodium)) || 0,
    mealTime,
    rawDate: mealTime,
  };
}

/** 从 CSV 文件解析食堂配餐记录 */
export function parseMealPlanCsv(
  filePath: string,
  mapping?: Required<NonNullable<MealPlanFieldMappingConfig['mealPlan']>>,
): MealPlan[] {
  const fm = mapping ?? DEFAULT_MEAL_PLAN_FIELD_MAPPING;
  const content = readFileSync(resolve(filePath), 'utf-8');
  const result = Papa.parse<Record<string, unknown>>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h: string) => h.trim(),
  });
  return result.data
    .map((row) => mapMealPlanRow(row, fm))
    .filter((r): r is MealPlan => r !== null);
}

/** 从 Excel 文件解析食堂配餐记录（支持 .xls/.xlsx） */
export function parseMealPlanExcel(
  filePath: string,
  mapping?: Required<NonNullable<MealPlanFieldMappingConfig['mealPlan']>>,
  sheetIndex = 0,
): MealPlan[] {
  const fm = mapping ?? DEFAULT_MEAL_PLAN_FIELD_MAPPING;
  const workbook = XLSX.readFile(resolve(filePath));
  const sheetName = workbook.SheetNames[sheetIndex];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return rows
    .map((row) => mapMealPlanRow(row, fm))
    .filter((r): r is MealPlan => r !== null);
}

/** 从 JSON 文件解析食堂配餐记录 */
export function parseMealPlanJson(
  filePath: string,
  mapping?: Required<NonNullable<MealPlanFieldMappingConfig['mealPlan']>>,
): MealPlan[] {
  const fm = mapping ?? DEFAULT_MEAL_PLAN_FIELD_MAPPING;
  const raw = JSON.parse(readFileSync(resolve(filePath), 'utf-8')) as unknown;
  const rows: Record<string, unknown>[] = Array.isArray(raw) ? raw : [];
  return rows
    .map((row) => mapMealPlanRow(row, fm))
    .filter((r): r is MealPlan => r !== null);
}

/** 根据文件扩展名自动选择解析器 */
export function detectAndLoadMealPlan(
  filePath: string,
  fieldMappingConfigPath?: string,
): MealPlan[] {
  const mapping = loadMealPlanFieldMapping(fieldMappingConfigPath);
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case '.csv':
      return parseMealPlanCsv(filePath, mapping);
    case '.xlsx':
    case '.xls':
      return parseMealPlanExcel(filePath, mapping);
    case '.json':
      return parseMealPlanJson(filePath, mapping);
    default:
      throw new Error(`不支持的文件格式：${ext}，请使用 .csv、.xlsx、.xls 或 .json 文件`);
  }
}