import { resolve } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';

import { detectAndLoad, type NutritionOrder } from './nutrition-order-loader.js';
import { detectAndLoadMealPlan, type MealPlan } from './meal-plan-loader.js';
import { detectAndLoadDelivery, type DeliveryConfirm } from './delivery-confirm-loader.js';
import { parseFlexibleDate } from '../utils/date-parser.js';

export type { NutritionOrder, MealPlan, DeliveryConfirm };
export { parseFlexibleDate } from '../utils/date-parser.js';

// ─── 日期归一化（基于 parseFlexibleDate）───────────────────────────────────────

/**
 * 将多种常见日期格式统一解析为 "YYYY-MM-DD" 字符串。
 * 支持：YYYY-MM-DD、YYYY/MM/DD、DD/MM/YYYY、MM/DD/YYYY、中文格式、Windows 格式
 * 若无法解析则返回原字符串。
 */
export function normalizeDate(raw: string): string {
  if (!raw) return raw;
  const result = parseFlexibleDate(raw);
  return result.success && result.date ? result.date : raw;
}

// ─── 完整性校验 ────────────────────────────────────────────────────────────────

/** 校验结果 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** 校验 NutritionOrder 列表必填字段 */
function validateNutritionOrders(orders: NutritionOrder[]): ValidationResult {
  const errors: string[] = [];
  orders.forEach((o, i) => {
    if (!o.patientId) errors.push(`营养医嘱第 ${i + 1} 行缺少 patientId`);
    if (!o.orderTime) errors.push(`营养医嘱第 ${i + 1} 行缺少 orderTime`);
    if (o.calories <= 0) errors.push(`营养医嘱第 ${i + 1} 行热量值无效（${o.calories}）`);
  });
  return { valid: errors.length === 0, errors };
}

/** 校验 MealPlan 列表必填字段 */
function validateMealPlans(plans: MealPlan[]): ValidationResult {
  const errors: string[] = [];
  plans.forEach((p, i) => {
    if (!p.patientId) errors.push(`配餐记录第 ${i + 1} 行缺少 patientId`);
    if (!p.mealTime) errors.push(`配餐记录第 ${i + 1} 行缺少 mealTime`);
  });
  return { valid: errors.length === 0, errors };
}

/** 校验 DeliveryConfirm 列表必填字段 */
function validateDeliveryConfirms(confirms: DeliveryConfirm[]): ValidationResult {
  const errors: string[] = [];
  confirms.forEach((c, i) => {
    if (!c.patientId) errors.push(`送餐确认第 ${i + 1} 行缺少 patientId`);
    if (!c.deliveryTime) errors.push(`送餐确认第 ${i + 1} 行缺少 deliveryTime`);
  });
  return { valid: errors.length === 0, errors };
}

// ─── 统一加载入口 ──────────────────────────────────────────────────────────────

/** 数据加载配置 */
export interface DataLoaderConfig {
  /** 营养科医嘱文件路径（CSV/Excel/JSON） */
  nutritionOrderPath: string;
  /** 食堂配餐记录文件路径（CSV/Excel/JSON） */
  mealPlanPath: string;
  /** 送餐确认记录文件路径（CSV/Excel/JSON） */
  deliveryConfirmPath: string;
  /** 字段映射配置文件路径（可选，优先使用） */
  fieldMappingConfigPath?: string;
  /** 是否对日期字段执行归一化（默认 true） */
  normalizeDates?: boolean;
  /** 是否执行完整性校验并在发现严重错误时抛出（默认 false，仅警告） */
  strictValidation?: boolean;
}

/** loadAll() 返回结果 */
export interface LoaderResult {
  nutritionOrders: NutritionOrder[];
  mealPlans: MealPlan[];
  deliveryConfirms: DeliveryConfirm[];
  /** 各数据源加载计数 */
  counts: { nutritionOrders: number; mealPlans: number; deliveryConfirms: number };
  /** 完整性校验报告（strictValidation=false 时仅记录，不抛出） */
  validation: {
    nutritionOrders: ValidationResult;
    mealPlans: ValidationResult;
    deliveryConfirms: ValidationResult;
  };
}

/**
 * 并行加载三路数据，执行日期归一化与完整性校验，返回统一的 LoaderResult。
 *
 * @param config DataLoaderConfig
 * @throws 若对应文件不存在，或 strictValidation=true 且存在必填字段缺失，则抛出错误
 */
export async function loadAll(config: DataLoaderConfig): Promise<LoaderResult> {
  const {
    nutritionOrderPath,
    mealPlanPath,
    deliveryConfirmPath,
    fieldMappingConfigPath,
    normalizeDates = true,
    strictValidation = false,
  } = config;

  // 文件存在性检查
  for (const [label, p] of [
    ['营养科医嘱', nutritionOrderPath],
    ['食堂配餐记录', mealPlanPath],
    ['送餐确认记录', deliveryConfirmPath],
  ] as [string, string][]) {
    if (!existsSync(resolve(p))) {
      throw new Error(`文件不存在：${label} → ${p}`);
    }
  }

  // 并行加载三路数据
  const [rawOrders, rawPlans, rawConfirms] = await Promise.all([
    Promise.resolve(detectAndLoad(nutritionOrderPath, fieldMappingConfigPath)),
    Promise.resolve(detectAndLoadMealPlan(mealPlanPath, fieldMappingConfigPath)),
    Promise.resolve(detectAndLoadDelivery(deliveryConfirmPath, fieldMappingConfigPath)),
  ]);

  // 日期归一化
  const nutritionOrders: NutritionOrder[] = normalizeDates
    ? rawOrders.map((o) => ({
        ...o,
        orderTime: normalizeDate(o.orderTime),
        rawDate: o.rawDate,
      }))
    : rawOrders;

  const mealPlans: MealPlan[] = normalizeDates
    ? rawPlans.map((p) => ({
        ...p,
        mealTime: normalizeDate(p.mealTime),
        rawDate: p.rawDate,
      }))
    : rawPlans;

  const deliveryConfirms: DeliveryConfirm[] = normalizeDates
    ? rawConfirms.map((c) => ({
        ...c,
        deliveryTime: normalizeDate(c.deliveryTime),
        rawDate: c.rawDate,
      }))
    : rawConfirms;

  // 完整性校验
  const validation = {
    nutritionOrders: validateNutritionOrders(nutritionOrders),
    mealPlans: validateMealPlans(mealPlans),
    deliveryConfirms: validateDeliveryConfirms(deliveryConfirms),
  };

  if (strictValidation) {
    const allErrors = [
      ...validation.nutritionOrders.errors,
      ...validation.mealPlans.errors,
      ...validation.deliveryConfirms.errors,
    ];
    if (allErrors.length > 0) {
      throw new Error(`数据完整性校验失败：\n${allErrors.join('\n')}`);
    }
  }

  return {
    nutritionOrders,
    mealPlans,
    deliveryConfirms,
    counts: {
      nutritionOrders: nutritionOrders.length,
      mealPlans: mealPlans.length,
      deliveryConfirms: deliveryConfirms.length,
    },
    validation,
  };
}

/**
 * loadAll() 的同步版本（适合 CLI 环境直接调用）。
 * 内部仍为同步文件 I/O，只是包装为同步接口。
 */
export function loadAllSync(config: DataLoaderConfig): LoaderResult {
  const {
    nutritionOrderPath,
    mealPlanPath,
    deliveryConfirmPath,
    fieldMappingConfigPath,
    normalizeDates = true,
    strictValidation = false,
  } = config;

  // 文件存在性检查
  for (const [label, p] of [
    ['营养科医嘱', nutritionOrderPath],
    ['食堂配餐记录', mealPlanPath],
    ['送餐确认记录', deliveryConfirmPath],
  ] as [string, string][]) {
    if (!existsSync(resolve(p))) {
      throw new Error(`文件不存在：${label} → ${p}`);
    }
  }

  const rawOrders = detectAndLoad(nutritionOrderPath, fieldMappingConfigPath);
  const rawPlans = detectAndLoadMealPlan(mealPlanPath, fieldMappingConfigPath);
  const rawConfirms = detectAndLoadDelivery(deliveryConfirmPath, fieldMappingConfigPath);

  const nutritionOrders: NutritionOrder[] = normalizeDates
    ? rawOrders.map((o) => ({ ...o, orderTime: normalizeDate(o.orderTime) }))
    : rawOrders;

  const mealPlans: MealPlan[] = normalizeDates
    ? rawPlans.map((p) => ({ ...p, mealTime: normalizeDate(p.mealTime) }))
    : rawPlans;

  const deliveryConfirms: DeliveryConfirm[] = normalizeDates
    ? rawConfirms.map((c) => ({ ...c, deliveryTime: normalizeDate(c.deliveryTime) }))
    : rawConfirms;

  const validation = {
    nutritionOrders: validateNutritionOrders(nutritionOrders),
    mealPlans: validateMealPlans(mealPlans),
    deliveryConfirms: validateDeliveryConfirms(deliveryConfirms),
  };

  if (strictValidation) {
    const allErrors = [
      ...validation.nutritionOrders.errors,
      ...validation.mealPlans.errors,
      ...validation.deliveryConfirms.errors,
    ];
    if (allErrors.length > 0) {
      throw new Error(`数据完整性校验失败：\n${allErrors.join('\n')}`);
    }
  }

  return {
    nutritionOrders,
    mealPlans,
    deliveryConfirms,
    counts: {
      nutritionOrders: nutritionOrders.length,
      mealPlans: mealPlans.length,
      deliveryConfirms: deliveryConfirms.length,
    },
    validation,
  };
}

// ─── 便捷工具 ──────────────────────────────────────────────────────────────────

/**
 * 从统一配置文件 (config/field-mapping.json) 或直接字段映射 JSON 中
 * 读取可选的字段映射路径。仅作路径透传，各 loader 内部负责解析。
 */
export function resolveFieldMappingPath(configOrPath?: string): string | undefined {
  if (!configOrPath) return undefined;
  const abs = resolve(configOrPath);
  return existsSync(abs) ? abs : undefined;
}
