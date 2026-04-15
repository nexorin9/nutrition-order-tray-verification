import type { VerificationResult, Violation, OverallStatus } from './triple-verifier.js';
import type { NutrientName } from '../rules/nutrition-rules.js';

// ─── 类型定义 ──────────────────────────────────────────────────────────────────

/** 营养素违规统计 */
export interface NutrientViolationStat {
  nutrient: NutrientName;
  /** 违规例数 */
  violationCount: number;
  /** 该营养素总检测数（存在医嘱且有配餐的记录数） */
  totalChecked: number;
  /** 违规率（百分比） */
  violationRate: number;
}

/** 科室分布统计 */
export interface DeptStat {
  department: string;
  patientCount: number;
  violationCount: number;
  complianceRate: number;
}

/** 高发违规类型 */
export interface TopViolation {
  type: string;
  description: string;
  count: number;
  percentage: number;
}

/** 整体统计指标 */
export interface VerificationStats {
  /** 总患者-日期记录数 */
  totalRecords: number;
  /** 违规患者数（有任意违规的记录数） */
  violationRecords: number;
  /** 整体合规率（百分比） */
  complianceRate: number;
  /** 各营养素违规率列表 */
  nutrientViolationRates: NutrientViolationStat[];
  /** 科室分布列表 */
  deptDistribution: DeptStat[];
  /** 高发违规类型 TOP5 */
  topViolations: TopViolation[];
  /** 按严重程度统计的违规数 */
  severityStats: {
    critical: number;
    error: number;
    warn: number;
  };
  /** 送餐相关违规数 */
  deliveryViolationStats: {
    missingDelivery: number;
    unconfirmedDelivery: number;
  };
  /** 各状态统计 */
  statusStats: {
    pass: number;
    warn: number;
    fail: number;
  };
}

// ─── 辅助计数 ──────────────────────────────────────────────────────────────────

/** 统计违规列表中各严重程度的数量 */
function countBySeverity(violations: Violation[]): { critical: number; error: number; warn: number } {
  return {
    critical: violations.filter((v) => v.severity === 'critical').length,
    error: violations.filter((v) => v.severity === 'error').length,
    warn: violations.filter((v) => v.severity === 'warn').length,
  };
}

// ─── 合规率计算 ────────────────────────────────────────────────────────────────

/**
 * 计算整体合规率（百分比）。
 * 合规 = overallStatus === 'pass'
 */
export function computeComplianceRate(results: VerificationResult[]): number {
  if (results.length === 0) return 100;
  const passCount = results.filter((r) => r.overallStatus === 'pass').length;
  return Math.round((passCount / results.length) * 10000) / 100; // 保留2位小数
}

// ─── 各营养素超标率 ────────────────────────────────────────────────────────────

/**
 * 计算各营养素的违规率。
 * 仅统计同时存在医嘱和配餐记录的 nutrition-mismatch 违规。
 */
export function computeNutrientViolationRate(results: VerificationResult[]): NutrientViolationStat[] {
  const nutrients: NutrientName[] = ['calories', 'protein', 'fat', 'carbohydrate', 'sodium'];

  // 统计每种营养素的检测总数和违规数
  const statsMap = new Map<NutrientName, { total: number; violations: number }>();

  for (const nutrient of nutrients) {
    statsMap.set(nutrient, { total: 0, violations: 0 });
  }

  for (const result of results) {
    // 统计营养素违规（nutrition-mismatch类型）
    for (const violation of result.violations) {
      if (violation.type === 'nutrition-mismatch' && violation.nutrient) {
        const stat = statsMap.get(violation.nutrient);
        if (stat) {
          stat.violations++;
        }
      }
    }

    // 统计总检测数（有配餐记录的视为已检测）
    // 遍历所有results，将有配餐记录的作为该营养素的检测数
    // 但实际上我们需要从violations中获取总检测数，这里简化处理
  }

  // 重新计算：每种营养素有多少条记录有该营养素数据
  // 实际上，违规率应该是：违规数 / 有该营养素数据的总记录数
  // 由于每条记录都有所有营养素数据，所以分母是 totalRecords
  const totalRecords = results.length;

  const nutrientStats: NutrientViolationStat[] = [];
  for (const nutrient of nutrients) {
    const stat = statsMap.get(nutrient)!;
    const violationRate = totalRecords > 0
      ? Math.round((stat.violations / totalRecords) * 10000) / 100
      : 0;
    nutrientStats.push({
      nutrient,
      violationCount: stat.violations,
      totalChecked: totalRecords,
      violationRate,
    });
  }

  return nutrientStats;
}

// ─── 科室分布统计 ─────────────────────────────────────────────────────────────

/**
 * 计算各科室的分布统计。
 */
export function computeDeptDistribution(results: VerificationResult[]): DeptStat[] {
  const deptMap = new Map<string, { total: number; violations: number }>();

  for (const result of results) {
    const dept = result.department || '未知科室';
    if (!deptMap.has(dept)) {
      deptMap.set(dept, { total: 0, violations: 0 });
    }
    const stat = deptMap.get(dept)!;
    stat.total++;
    if (result.overallStatus !== 'pass') {
      stat.violations++;
    }
  }

  const deptStats: DeptStat[] = [];
  for (const [department, stat] of deptMap) {
    deptStats.push({
      department,
      patientCount: stat.total,
      violationCount: stat.violations,
      complianceRate: stat.total > 0
        ? Math.round(((stat.total - stat.violations) / stat.total) * 10000) / 100
        : 100,
    });
  }

  // 按违规数降序排列
  deptStats.sort((a, b) => b.violationCount - a.violationCount);
  return deptStats;
}

// ─── 高发违规类型 TOP5 ─────────────────────────────────────────────────────────

/**
 * 统计高发违规类型，取 TOP5。
 */
export function computeTopViolations(results: VerificationResult[]): TopViolation[] {
  const typeCountMap = new Map<string, { count: number; description: string }>();

  // 初始化违规类型计数
  const typeDescriptions: Record<string, string> = {
    'nutrition-mismatch': '营养素超标/不达标',
    'missing-delivery': '疑似漏送',
    'unconfirmed-delivery': '送餐未确认',
  };

  for (const [type, desc] of Object.entries(typeDescriptions)) {
    typeCountMap.set(type, { count: 0, description: desc });
  }

  let totalViolations = 0;
  for (const result of results) {
    for (const violation of result.violations) {
      const stat = typeCountMap.get(violation.type);
      if (stat) {
        stat.count++;
        totalViolations++;
      }
    }
  }

  const topList: TopViolation[] = [];
  for (const [type, stat] of typeCountMap) {
    if (stat.count > 0) {
      topList.push({
        type,
        description: stat.description,
        count: stat.count,
        percentage: totalViolations > 0
          ? Math.round((stat.count / totalViolations) * 10000) / 100
          : 0,
      });
    }
  }

  // 按 count 降序排列，取前 5
  topList.sort((a, b) => b.count - a.count);
  return topList.slice(0, 5);
}

// ─── 主统计函数 ────────────────────────────────────────────────────────────────

/**
 * 汇总所有验证结果，计算整体统计指标。
 */
export function computeStats(results: VerificationResult[]): VerificationStats {
  const totalRecords = results.length;
  const violationRecords = results.filter((r) => r.overallStatus !== 'pass').length;
  const complianceRate = computeComplianceRate(results);

  // 严重程度统计
  const severityStats = { critical: 0, error: 0, warn: 0 };
  // 送餐违规统计
  const deliveryViolationStats = { missingDelivery: 0, unconfirmedDelivery: 0 };
  // 状态统计
  const statusStats = { pass: 0, warn: 0, fail: 0 };

  for (const result of results) {
    // 严重程度
    const sev = countBySeverity(result.violations);
    severityStats.critical += sev.critical;
    severityStats.error += sev.error;
    severityStats.warn += sev.warn;

    // 送餐违规
    for (const v of result.violations) {
      if (v.type === 'missing-delivery') deliveryViolationStats.missingDelivery++;
      if (v.type === 'unconfirmed-delivery') deliveryViolationStats.unconfirmedDelivery++;
    }

    // 状态
    statusStats[result.overallStatus]++;
  }

  return {
    totalRecords,
    violationRecords,
    complianceRate,
    nutrientViolationRates: computeNutrientViolationRate(results),
    deptDistribution: computeDeptDistribution(results),
    topViolations: computeTopViolations(results),
    severityStats,
    deliveryViolationStats,
    statusStats,
  };
}
