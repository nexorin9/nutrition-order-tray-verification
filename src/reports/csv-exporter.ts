import { writeFileSync } from 'fs';
import type { VerificationResult } from '../verification/triple-verifier.js';
import type { VerificationStats } from '../verification/stats-calculator.js';
import { NUTRIENT_LABELS } from '../rules/nutrition-rules.js';

// ─── 违规明细导出 ────────────────────────────────────────────────────────────

/**
 * 将违规明细导出为CSV
 * 列：患者ID、住院号、科室、日期、违规类型、营养素、医嘱值、配餐值、偏离度、严重程度
 */
export function exportViolationsToCsv(
  results: VerificationResult[],
  outputPath: string
): void {
  const lines: string[] = [];

  // 表头
  const headers = [
    '患者ID',
    '住院号',
    '科室',
    '日期',
    '饮食类型',
    '违规类型',
    '营养素',
    '医嘱值',
    '配餐值',
    '偏离度(%)',
    '允许范围',
    '严重程度',
    '说明',
  ];
  lines.push(headers.join(','));

  // 数据行
  for (const result of results) {
    for (const violation of result.violations) {
      const nutrientLabel = violation.nutrient ? NUTRIENT_LABELS[violation.nutrient]?.label ?? violation.nutrient : '';

      const row = [
        escapeCsv(violation.patientId),
        escapeCsv(violation.admissionNo),
        escapeCsv(violation.department),
        escapeCsv(violation.date),
        escapeCsv(result.dietType),
        escapeCsv(violationTypeToLabel(violation.type)),
        escapeCsv(nutrientLabel),
        violation.orderedValue?.toString() ?? '',
        violation.deliveredValue?.toString() ?? '',
        violation.deviationPercent?.toFixed(1) ?? '',
        violation.minAllowed !== undefined && violation.maxAllowed !== undefined
          ? `${violation.minAllowed.toFixed(1)}-${violation.maxAllowed.toFixed(1)}`
          : '',
        escapeCsv(violation.severity),
        escapeCsv(violation.note ?? ''),
      ];
      lines.push(row.join(','));
    }
  }

  writeFileSync(outputPath, '\ufeff' + lines.join('\n'), 'utf-8');
}

// ─── 统计摘要导出 ────────────────────────────────────────────────────────────

/**
 * 将统计摘要导出为CSV
 */
export function exportStatsToCsv(
  stats: VerificationStats,
  outputPath: string
): void {
  const lines: string[] = [];

  // 基本统计
  lines.push('营养配餐三重验证统计摘要');
  lines.push('');
  lines.push('项目,数值');
  lines.push(`总记录数,${stats.totalRecords}`);
  lines.push(`违规记录数,${stats.violationRecords}`);
  lines.push(`整体合规率,${stats.complianceRate}%`);
  lines.push('');

  // 状态分布
  lines.push('状态分布');
  lines.push('状态,数量');
  lines.push(`合规,${stats.statusStats.pass}`);
  lines.push(`轻微偏差,${stats.statusStats.warn}`);
  lines.push(`违规,${stats.statusStats.fail}`);
  lines.push('');

  // 严重程度
  lines.push('严重程度分布');
  lines.push('程度,数量');
  lines.push(`严重违规,${stats.severityStats.critical}`);
  lines.push(`超出容差,${stats.severityStats.error}`);
  lines.push(`轻微偏差,${stats.severityStats.warn}`);
  lines.push('');

  // 送餐问题
  lines.push('送餐问题');
  lines.push('问题类型,数量');
  lines.push(`漏送,${stats.deliveryViolationStats.missingDelivery}`);
  lines.push(`未确认,${stats.deliveryViolationStats.unconfirmedDelivery}`);
  lines.push('');

  // 营养素超标率
  lines.push('营养素超标率');
  lines.push('营养素,超标率,违规例数,检测总数');
  for (const n of stats.nutrientViolationRates) {
    const label = NUTRIENT_LABELS[n.nutrient]?.label ?? n.nutrient;
    lines.push(`${label},${n.violationRate}%,${n.violationCount},${n.totalChecked}`);
  }
  lines.push('');

  // 科室分布
  if (stats.deptDistribution.length > 0) {
    lines.push('科室分布（按违规数排序）');
    lines.push('科室,患者数,违规数,合规率');
    for (const d of stats.deptDistribution) {
      lines.push(`${escapeCsv(d.department)},${d.patientCount},${d.violationCount},${d.complianceRate}%`);
    }
    lines.push('');
  }

  // 高发违规类型
  if (stats.topViolations.length > 0) {
    lines.push('高发违规类型');
    lines.push('类型,描述,数量,占比');
    for (const v of stats.topViolations) {
      lines.push(`${escapeCsv(v.type)},${escapeCsv(v.description)},${v.count},${v.percentage}%`);
    }
  }

  writeFileSync(outputPath, '\ufeff' + lines.join('\n'), 'utf-8');
}

// ─── 辅助函数 ───────────────────────────────────────────────────────────────

function escapeCsv(value: string): string {
  if (!value) return '';
  // 如果包含逗号、引号或换行，需要用双引号包裹
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function violationTypeToLabel(type: string): string {
  const labels: Record<string, string> = {
    'nutrition-mismatch': '营养素超标/不达标',
    'missing-delivery': '疑似漏送',
    'unconfirmed-delivery': '送餐未确认',
  };
  return labels[type] ?? type;
}

// ─── 汇总报告导出 ─────────────────────────────────────────────────────────────

/**
 * 导出完整汇总报告（违规明细 + 统计摘要合并为一个CSV，方便存档和追溯）
 */
export function exportSummaryCsv(
  results: VerificationResult[],
  stats: VerificationStats,
  outputPath: string
): void {
  const lines: string[] = [];

  // 标题
  lines.push('营养配餐三重验证汇总报告');
  lines.push(`生成时间,${new Date().toLocaleString('zh-CN')}`);
  lines.push('');

  // 基本统计概览
  lines.push('=== 基本统计 ===');
  lines.push(`总记录数,${stats.totalRecords}`);
  lines.push(`违规记录数,${stats.violationRecords}`);
  lines.push(`整体合规率,${stats.complianceRate}%`);
  lines.push('');

  // 状态分布
  lines.push('=== 状态分布 ===');
  lines.push('状态,数量');
  lines.push(`合规,${stats.statusStats.pass}`);
  lines.push(`轻微偏差,${stats.statusStats.warn}`);
  lines.push(`违规,${stats.statusStats.fail}`);
  lines.push('');

  // 送餐问题
  lines.push('=== 送餐问题 ===');
  lines.push('问题类型,数量');
  lines.push(`疑似漏送,${stats.deliveryViolationStats.missingDelivery}`);
  lines.push(`送餐未确认,${stats.deliveryViolationStats.unconfirmedDelivery}`);
  lines.push('');

  // 严重程度
  lines.push('=== 严重程度 ===');
  lines.push('程度,数量');
  lines.push(`严重违规,${stats.severityStats.critical}`);
  lines.push(`超出容差,${stats.severityStats.error}`);
  lines.push(`轻微偏差,${stats.severityStats.warn}`);
  lines.push('');

  // 营养素超标率
  lines.push('=== 营养素超标率 ===');
  lines.push('营养素,超标率,违规例数,检测总数');
  for (const n of stats.nutrientViolationRates) {
    const label = NUTRIENT_LABELS[n.nutrient]?.label ?? n.nutrient;
    lines.push(`${label},${n.violationRate}%,${n.violationCount},${n.totalChecked}`);
  }
  lines.push('');

  // 科室分布
  if (stats.deptDistribution.length > 0) {
    lines.push('=== 科室分布（按违规数排序） ===');
    lines.push('科室,患者数,违规数,合规率');
    for (const d of stats.deptDistribution) {
      lines.push(`${escapeCsv(d.department)},${d.patientCount},${d.violationCount},${d.complianceRate}%`);
    }
    lines.push('');
  }

  // 高发违规类型
  if (stats.topViolations.length > 0) {
    lines.push('=== 高发违规类型 ===');
    lines.push('类型,描述,数量,占比');
    for (const v of stats.topViolations) {
      lines.push(`${escapeCsv(v.type)},${escapeCsv(v.description)},${v.count},${v.percentage}%`);
    }
    lines.push('');
  }

  // 违规明细（分隔）
  lines.push('=== 违规明细 ===');
  const headers = [
    '患者ID',
    '住院号',
    '科室',
    '日期',
    '饮食类型',
    '违规类型',
    '营养素',
    '医嘱值',
    '配餐值',
    '偏离度(%)',
    '允许范围',
    '严重程度',
    '说明',
  ];
  lines.push(headers.join(','));

  for (const result of results) {
    for (const violation of result.violations) {
      const nutrientLabel = violation.nutrient ? NUTRIENT_LABELS[violation.nutrient]?.label ?? violation.nutrient : '';

      const row = [
        escapeCsv(violation.patientId),
        escapeCsv(violation.admissionNo),
        escapeCsv(violation.department),
        escapeCsv(violation.date),
        escapeCsv(result.dietType),
        escapeCsv(violationTypeToLabel(violation.type)),
        escapeCsv(nutrientLabel),
        violation.orderedValue?.toString() ?? '',
        violation.deliveredValue?.toString() ?? '',
        violation.deviationPercent?.toFixed(1) ?? '',
        violation.minAllowed !== undefined && violation.maxAllowed !== undefined
          ? `${violation.minAllowed.toFixed(1)}-${violation.maxAllowed.toFixed(1)}`
          : '',
        escapeCsv(violation.severity),
        escapeCsv(violation.note ?? ''),
      ];
      lines.push(row.join(','));
    }
  }

  writeFileSync(outputPath, '\ufeff' + lines.join('\n'), 'utf-8');
}
