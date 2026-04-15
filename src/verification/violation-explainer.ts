import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { NUTRIENT_LABELS } from '../rules/nutrition-rules.js';
import type { Violation, VerificationResult, ViolationSeverity } from './triple-verifier.js';

// ─── 类型定义 ──────────────────────────────────────────────────────────────────

/** 单条违规的中文归因说明 */
export interface ViolationExplain {
  /** 关联的违规记录 */
  violation: Violation;
  /** 归因说明文本 */
  description: string;
  /** 整改建议列表 */
  suggestions: string[];
  /** 严重程度中文标签 */
  severityLabel: string;
}

/** 患者验证结果的完整说明 */
export interface VerificationResultExplain {
  patientId: string;
  admissionNo: string;
  department: string;
  dietType: string;
  date: string;
  overallStatus: string;
  overallStatusLabel: string;
  violationExplains: ViolationExplain[];
  /** 汇总说明文本 */
  summary: string;
}

/** 违规说明模板（从配置文件加载） */
interface ViolationTemplates {
  severityLabels?: Record<string, string>;
  nutritionMismatch?: {
    over?: string;
    under?: string;
    suggestions?: Record<string, string[]>;
  };
  missingDelivery?: {
    description?: string;
    suggestions?: string[];
  };
  unconfirmedDelivery?: {
    description?: string;
    suggestions?: string[];
  };
}

// ─── 默认模板 ──────────────────────────────────────────────────────────────────

const DEFAULT_SEVERITY_LABELS: Record<ViolationSeverity, string> = {
  warn: '轻微偏差',
  error: '超出容差',
  critical: '严重违规',
};

const DEFAULT_OVERALL_STATUS_LABELS: Record<string, string> = {
  pass: '合规',
  warn: '轻微偏差',
  fail: '违规',
};

/** 各营养素超标时的默认整改建议 */
const DEFAULT_SUGGESTIONS: Record<string, { over: string[]; under: string[] }> = {
  calories: {
    over: ['建议减少主食分量（米饭/面条减少1/4至1/3）', '减少高热量食材（如油炸食品、糕点）', '与营养科医生复核配餐方案'],
    under: ['建议适当增加主食或蛋白质来源', '核查配餐是否有漏项', '确认患者饮食是否受限'],
  },
  protein: {
    over: ['建议减少高蛋白食材（肉、蛋、豆腐）', '肾病患者尤需严格控制，与临床医生核实', '检查是否超出日摄入配额'],
    under: ['建议增加优质蛋白（鱼、鸡蛋、豆类）', '核查配餐是否漏配蛋白质来源', '关注营养不足患者恢复状况'],
  },
  fat: {
    over: ['建议更换低脂菜品（去皮禽肉、蒸煮代替油炸）', '控制植物油用量', '低脂/心血管患者需立即调整'],
    under: ['适当增加健康脂肪来源（坚果、橄榄油）', '核查配餐是否漏配含脂食材'],
  },
  carbohydrate: {
    over: ['建议减少主食（糖尿病患者严格控制）', '减少含糖饮料和甜品', '与内分泌科医生复核'],
    under: ['适当增加主食摄入量', '核查低碳饮食医嘱是否有特殊说明'],
  },
  sodium: {
    over: ['建议采用低盐烹调（减少食盐、酱油用量）', '避免腌制食品', '高血压/心衰/肾病患者需立即调整配餐'],
    under: ['如为低盐医嘱，不足可接受；否则核查调味是否遗漏', '与临床医嘱对照确认'],
  },
};

// ─── 模板加载 ──────────────────────────────────────────────────────────────────

let loadedTemplates: ViolationTemplates | null = null;

/**
 * 从配置文件加载违规说明模板
 */
export function loadViolationTemplates(configPath?: string): ViolationTemplates {
  if (!configPath) {
    return {};
  }

  const absPath = resolve(configPath);
  if (!existsSync(absPath)) {
    return {};
  }

  try {
    const content = readFileSync(absPath, 'utf-8');
    return JSON.parse(content) as ViolationTemplates;
  } catch {
    return {};
  }
}

/**
 * 设置全局违规说明模板（供 CLI 初始化时调用）
 */
export function setViolationTemplates(templates: ViolationTemplates): void {
  loadedTemplates = templates;
}

// ─── 核心说明生成 ──────────────────────────────────────────────────────────────

/**
 * 生成单条违规的中文归因说明
 */
export function explainViolation(violation: Violation): ViolationExplain {
  const templates = loadedTemplates ?? {};
  const severityLabels = { ...DEFAULT_SEVERITY_LABELS, ...templates.severityLabels };

  let description = '';
  let suggestions: string[] = [];

  if (violation.type === 'nutrition-mismatch' && violation.nutrient) {
    const nutrientInfo = NUTRIENT_LABELS[violation.nutrient];
    const label = nutrientInfo?.label ?? violation.nutrient;
    const unit = nutrientInfo?.unit ?? '';

    const ordered = violation.orderedValue?.toFixed(1) ?? '?';
    const delivered = violation.deliveredValue?.toFixed(1) ?? '?';
    const minAllowed = violation.minAllowed?.toFixed(1) ?? '?';
    const maxAllowed = violation.maxAllowed?.toFixed(1) ?? '?';
    const deviationAbs = Math.abs(violation.deviationPercent ?? 0).toFixed(1);
    const direction = (violation.deviationPercent ?? 0) > 0 ? '超出' : '不足';

    description =
      `${label}${direction}：医嘱${ordered}${unit}，配餐${delivered}${unit}，` +
      `允许范围[${minAllowed}–${maxAllowed}]${unit}，偏离度${(violation.deviationPercent ?? 0) > 0 ? '+' : ''}${(violation.deviationPercent ?? 0).toFixed(1)}%（${deviationAbs}%超出容差）`;

    const dirKey = (violation.deviationPercent ?? 0) > 0 ? 'over' : 'under';
    const nutrientSuggestions = DEFAULT_SUGGESTIONS[violation.nutrient];
    if (nutrientSuggestions) {
      suggestions = [...nutrientSuggestions[dirKey]];
    }

    // 覆盖自定义模板建议
    const customSuggestions = templates.nutritionMismatch?.suggestions?.[violation.nutrient];
    if (customSuggestions && customSuggestions.length > 0) {
      suggestions = customSuggestions;
    }
  } else if (violation.type === 'missing-delivery') {
    description =
      templates.missingDelivery?.description ??
      `漏送：患者${violation.patientId}（${violation.date}）有配餐记录但无送餐确认，疑似漏送`;
    suggestions = templates.missingDelivery?.suggestions ?? [
      '核查配餐单是否已送出',
      '联系病区护士确认患者是否收到餐食',
      '在送餐台账中补录确认记录',
      '如已送达请及时补签收',
    ];
  } else if (violation.type === 'unconfirmed-delivery') {
    const statusNote = violation.note ?? '签收状态异常';
    description =
      templates.unconfirmedDelivery?.description ??
      `未确认送达：${statusNote}（患者${violation.patientId}，${violation.date}）`;
    suggestions = templates.unconfirmedDelivery?.suggestions ?? [
      '核查患者是否实际收到餐食',
      '确认签收方式（PDA/手签/电子）是否完成',
      '与送餐员核实并补录送达确认',
    ];
  }

  return {
    violation,
    description,
    suggestions,
    severityLabel: severityLabels[violation.severity] ?? violation.severity,
  };
}

/**
 * 为完整验证结果生成汇总说明
 */
export function explainVerificationResult(result: VerificationResult): VerificationResultExplain {
  const violationExplains = result.violations.map(explainViolation);

  const overallStatusLabel = DEFAULT_OVERALL_STATUS_LABELS[result.overallStatus] ?? result.overallStatus;

  let summary = '';
  if (result.violations.length === 0) {
    summary = `患者${result.patientId}（${result.date}）营养配餐验证通过，各项指标均在容差范围内。`;
  } else {
    const types = [...new Set(result.violations.map(v => v.type))];
    const typeLabels: Record<string, string> = {
      'nutrition-mismatch': '营养素偏差',
      'missing-delivery': '漏送',
      'unconfirmed-delivery': '未确认送达',
    };
    const typeStr = types.map(t => typeLabels[t] ?? t).join('、');
    const criticalCount = result.violations.filter(v => v.severity === 'critical').length;
    const warnCount = result.violations.filter(v => v.severity === 'warn').length;

    summary =
      `患者${result.patientId}（${result.department}，${result.dietType}饮食，${result.date}）` +
      `存在${result.violations.length}项违规（${typeStr}）` +
      (criticalCount > 0 ? `，其中严重违规${criticalCount}项` : '') +
      (warnCount > 0 ? `，轻微偏差${warnCount}项` : '') +
      `，综合评级：${overallStatusLabel}。`;
  }

  return {
    patientId: result.patientId,
    admissionNo: result.admissionNo,
    department: result.department,
    dietType: result.dietType,
    date: result.date,
    overallStatus: result.overallStatus,
    overallStatusLabel,
    violationExplains,
    summary,
  };
}

/**
 * 为多个验证结果批量生成说明
 */
export function explainAllResults(results: VerificationResult[]): VerificationResultExplain[] {
  return results.map(explainVerificationResult);
}

/**
 * 为单条违规生成整改建议（对外快捷接口）
 */
export function generateSuggestions(violation: Violation): string[] {
  return explainViolation(violation).suggestions;
}
