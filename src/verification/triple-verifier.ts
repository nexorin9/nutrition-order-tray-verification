import type { NutritionOrder } from '../data-loader/nutrition-order-loader.js';
import type { MealPlan } from '../data-loader/meal-plan-loader.js';
import type { DeliveryConfirm } from '../data-loader/delivery-confirm-loader.js';
import { type NutrientName, type NutritionRule, checkNutrientCompliance, getRulesForDietType } from '../rules/nutrition-rules.js';

// ─── 类型定义 ──────────────────────────────────────────────────────────────────

/** 违规严重程度 */
export type ViolationSeverity = 'warn' | 'error' | 'critical';

/** 单条违规记录 */
export interface Violation {
  /** 患者ID */
  patientId: string;
  /** 住院号 */
  admissionNo: string;
  /** 科室 */
  department: string;
  /** 违规类型 */
  type: 'nutrition-mismatch' | 'missing-delivery' | 'unconfirmed-delivery';
  /** 营养素名称（nutrition-mismatch 时填写） */
  nutrient?: NutrientName;
  /** 医嘱值 */
  orderedValue?: number;
  /** 配餐值 */
  deliveredValue?: number;
  /** 偏离百分比（正值表示超出，负值表示不足） */
  deviationPercent?: number;
  /** 允许的最小值 */
  minAllowed?: number;
  /** 允许的最大值 */
  maxAllowed?: number;
  /** 严重程度 */
  severity: ViolationSeverity;
  /** 关联日期（YYYY-MM-DD） */
  date: string;
  /** 附加说明 */
  note?: string;
}

/** 综合评级 */
export type OverallStatus = 'pass' | 'warn' | 'fail';

/** 单个患者（某日）验证结果 */
export interface VerificationResult {
  patientId: string;
  admissionNo: string;
  department: string;
  dietType: string;
  date: string;
  violations: Violation[];
  /** 综合评级：pass=全合规，warn=有轻微偏差，fail=严重违规或漏送 */
  overallStatus: OverallStatus;
}

/** 对齐后的三方数据记录 */
interface AlignedRecord {
  key: string;         // patientId + date
  patientId: string;
  admissionNo: string;
  department: string;
  dietType: string;
  date: string;
  order: NutritionOrder | null;
  mealPlan: MealPlan | null;
  delivery: DeliveryConfirm | null;
}

// ─── 数据对齐 ──────────────────────────────────────────────────────────────────

/**
 * 按患者ID + 日期对齐三路数据，返回所有出现的 (patientId, date) 键的对齐结果。
 * 若某路数据缺失，则对应字段为 null。
 */
export function alignByPatientAndTime(
  nutritionOrders: NutritionOrder[],
  mealPlans: MealPlan[],
  deliveryConfirms: DeliveryConfirm[],
): AlignedRecord[] {
  // 建立 Map：key = `${patientId}||${date}`
  const orderMap = new Map<string, NutritionOrder>();
  const mealMap = new Map<string, MealPlan>();
  const deliveryMap = new Map<string, DeliveryConfirm>();

  for (const o of nutritionOrders) {
    const k = makeKey(o.patientId, dateOnly(o.orderTime));
    // 若同一天有多条医嘱，保留最后一条（通常为当天最新医嘱）
    orderMap.set(k, o);
  }

  for (const p of mealPlans) {
    const k = makeKey(p.patientId, dateOnly(p.mealTime));
    mealMap.set(k, p);
  }

  for (const c of deliveryConfirms) {
    const k = makeKey(c.patientId, dateOnly(c.deliveryTime));
    deliveryMap.set(k, c);
  }

  // 收集所有 key（三路合并）
  const allKeys = new Set([...orderMap.keys(), ...mealMap.keys(), ...deliveryMap.keys()]);

  const records: AlignedRecord[] = [];
  for (const key of allKeys) {
    const order = orderMap.get(key) ?? null;
    const meal = mealMap.get(key) ?? null;
    const delivery = deliveryMap.get(key) ?? null;

    // 从任意非空记录中提取患者基本信息
    const base = order ?? meal ?? delivery!;
    const [patientId, date] = key.split('||');

    records.push({
      key,
      patientId,
      admissionNo: base.admissionNo,
      department: (order as NutritionOrder | null)?.department ?? '',
      dietType: (order as NutritionOrder | null)?.dietType ?? '普通',
      date,
      order,
      mealPlan: meal,
      delivery,
    });
  }

  // 按日期 + 患者ID 排序，便于报告呈现
  records.sort((a, b) => a.date.localeCompare(b.date) || a.patientId.localeCompare(b.patientId));

  return records;
}

// ─── 第一重验证：营养医嘱 vs 配餐记录 ──────────────────────────────────────────

/**
 * 第一重验证：比对医嘱营养素与配餐营养素是否在容差范围内。
 * 仅对同时存在医嘱和配餐记录的记录进行比对。
 */
export function verifyNutritionVsMealPlan(record: AlignedRecord): Violation[] {
  const { order, mealPlan, patientId, admissionNo, department, dietType, date } = record;

  if (!order || !mealPlan) return [];

  const rules = getRulesForDietType(dietType);
  const violations: Violation[] = [];

  const nutrients: Array<{ key: NutrientName; ordered: number; delivered: number }> = [
    { key: 'calories',     ordered: order.calories,     delivered: mealPlan.calories },
    { key: 'protein',      ordered: order.protein,      delivered: mealPlan.protein },
    { key: 'fat',          ordered: order.fat,          delivered: mealPlan.fat },
    { key: 'carbohydrate', ordered: order.carbohydrate, delivered: mealPlan.carbohydrate },
    { key: 'sodium',       ordered: order.sodium,       delivered: mealPlan.sodium },
  ];

  for (const { key, ordered, delivered } of nutrients) {
    const rule = rules.find((r) => r.nutrient === key);
    if (!rule) continue;

    const result = checkNutrientCompliance(ordered, delivered, rule);
    if (!result.compliant) {
      violations.push({
        patientId,
        admissionNo,
        department,
        type: 'nutrition-mismatch',
        nutrient: key,
        orderedValue: ordered,
        deliveredValue: delivered,
        deviationPercent: result.deviationPercent,
        minAllowed: result.minAllowed,
        maxAllowed: result.maxAllowed,
        severity: computeNutrientSeverity(result.deviationPercent, rule),
        date,
      });
    }
  }

  return violations;
}

/** 根据偏离程度和规则容差计算违规严重程度 */
function computeNutrientSeverity(deviationPercent: number, rule: NutritionRule): ViolationSeverity {
  const absDeviation = Math.abs(deviationPercent);
  // 超出容差 2 倍为 critical，1~2 倍为 error，0~1 倍（刚超出）为 warn
  const threshold = Math.max(Math.abs(rule.minPercent), Math.abs(rule.maxPercent));
  if (absDeviation >= threshold * 2) return 'critical';
  if (absDeviation >= threshold * 1.5) return 'error';
  return 'warn';
}

// ─── 第二重验证：配餐记录 vs 送餐确认 ─────────────────────────────────────────

/**
 * 第二重验证：检测漏送（有配餐记录但无送餐确认）和未确认送餐（配餐已送但签收状态异常）。
 */
export function verifyMealPlanVsDelivery(record: AlignedRecord): Violation[] {
  const { mealPlan, delivery, patientId, admissionNo, department, date } = record;

  if (!mealPlan) return [];

  const violations: Violation[] = [];

  // 情况1：有配餐记录但完全无送餐确认 → 漏送
  if (!delivery) {
    violations.push({
      patientId,
      admissionNo,
      department,
      type: 'missing-delivery',
      severity: 'critical',
      date,
      note: '有配餐记录但无送餐确认记录，疑似漏送',
    });
    return violations;
  }

  // 情况2：送餐确认存在但签收状态异常（未签收/漏送）
  const abnormalStatuses = ['未签收', '漏送'];
  if (abnormalStatuses.includes(delivery.confirmStatus)) {
    violations.push({
      patientId,
      admissionNo,
      department,
      type: 'unconfirmed-delivery',
      severity: delivery.confirmStatus === '漏送' ? 'critical' : 'error',
      date,
      note: `送餐签收状态异常：${delivery.confirmStatus}（确认方式：${delivery.confirmMethod}）`,
    });
  }

  return violations;
}

// ─── 综合评级 ──────────────────────────────────────────────────────────────────

/**
 * 根据违规列表计算综合评级：
 *   - 无违规 → pass
 *   - 有 critical/error 违规 → fail
 *   - 仅 warn 违规 → warn
 */
export function computeOverallStatus(violations: Violation[]): OverallStatus {
  if (violations.length === 0) return 'pass';
  const hasSevere = violations.some((v) => v.severity === 'critical' || v.severity === 'error');
  return hasSevere ? 'fail' : 'warn';
}

// ─── 主验证入口 ────────────────────────────────────────────────────────────────

/**
 * 对对齐后的三方数据执行完整三重验证，返回每条记录的验证结果。
 */
export function tripleVerify(
  nutritionOrders: NutritionOrder[],
  mealPlans: MealPlan[],
  deliveryConfirms: DeliveryConfirm[],
): VerificationResult[] {
  const aligned = alignByPatientAndTime(nutritionOrders, mealPlans, deliveryConfirms);

  return aligned.map((record) => {
    const nutritionViolations = verifyNutritionVsMealPlan(record);
    const deliveryViolations = verifyMealPlanVsDelivery(record);
    const allViolations = [...nutritionViolations, ...deliveryViolations];

    return {
      patientId: record.patientId,
      admissionNo: record.admissionNo,
      department: record.department,
      dietType: record.dietType,
      date: record.date,
      violations: allViolations,
      overallStatus: computeOverallStatus(allViolations),
    };
  });
}

// ─── 工具函数 ──────────────────────────────────────────────────────────────────

function makeKey(patientId: string, date: string): string {
  return `${patientId}||${date}`;
}

/** 从日期时间字符串中提取 YYYY-MM-DD 部分 */
function dateOnly(dateTime: string): string {
  if (!dateTime) return '';
  return dateTime.slice(0, 10);
}
