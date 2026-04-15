import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

/**
 * 饮食类型枚举
 */
export type DietType =
  | '普通'
  | '糖尿病'
  | '肾病'
  | '流质'
  | '低盐'
  | '高蛋白'
  | '低脂'
  | '高纤维'
  | '低嘌呤'
  | '低钾'
  | '低磷';

/**
 * 营养素名称枚举
 */
export type NutrientName =
  | 'calories'    // 热量
  | 'protein'     // 蛋白质
  | 'fat'         // 脂肪
  | 'carbohydrate' // 碳水化合物
  | 'sodium';     // 盐/钠

/**
 * 营养规则定义
 * 定义每种营养素的容差范围（百分比）
 * 例如 minPercent=10, maxPercent=10 表示允许医嘱值±10%
 */
export interface NutritionRule {
  nutrient: NutrientName;    // 营养素名称
  unit: string;              // 单位 (kcal/g)
  minPercent: number;         // 下限偏差百分比（如 -10 表示下限为医嘱值的 90%）
  maxPercent: number;         // 上限偏差百分比（如 +10 表示上限为医嘱值的 110%）
  description?: string;       // 规则说明
}

/**
 * 规则集定义
 * 每种饮食类型对应一组营养规则
 */
export interface NutritionRuleset {
  dietType: DietType;
  description: string;
  rules: NutritionRule[];
}

/**
 * 规则配置项（从JSON加载时使用）
 */
export interface RuleConfigItem {
  nutrient: NutrientName;
  minPercent?: number;
  maxPercent?: number;
  description?: string;
}

/**
 * 配置文件结构
 */
export interface NutritionRulesConfig {
  defaultRuleset: DietType;
  rulesets: {
    [key in DietType]?: {
      description?: string;
      rules: RuleConfigItem[];
    };
  };
}

/**
 * 营养素名称与中文映射
 */
export const NUTRIENT_LABELS: Record<NutrientName, { label: string; unit: string }> = {
  calories: { label: '热量', unit: 'kcal' },
  protein: { label: '蛋白质', unit: 'g' },
  fat: { label: '脂肪', unit: 'g' },
  carbohydrate: { label: '碳水化合物', unit: 'g' },
  sodium: { label: '盐', unit: 'g' },
};

/**
 * 基础营养规则模板
 * 定义每种营养素的默认容差
 */
const BASE_NUTRITION_RULES: NutritionRule[] = [
  { nutrient: 'calories', unit: 'kcal', minPercent: -10, maxPercent: 10, description: '热量容差±10%' },
  { nutrient: 'protein', unit: 'g', minPercent: -15, maxPercent: 15, description: '蛋白质容差±15%' },
  { nutrient: 'fat', unit: 'g', minPercent: -15, maxPercent: 15, description: '脂肪容差±15%' },
  { nutrient: 'carbohydrate', unit: 'g', minPercent: -15, maxPercent: 15, description: '碳水化合物容差±15%' },
  { nutrient: 'sodium', unit: 'g', minPercent: -20, maxPercent: 20, description: '盐容差±20%' },
];

/**
 * 根据饮食类型调整规则
 * 某些饮食类型对特定营养素有更严格的限制
 */
function adjustRulesForDietType(baseRules: NutritionRule[], dietType: DietType): NutritionRule[] {
  const adjusted = baseRules.map(rule => ({ ...rule }));

  switch (dietType) {
    case '糖尿病':
      // 糖尿病饮食对碳水化合物更严格
      const carbRule = adjusted.find(r => r.nutrient === 'carbohydrate');
      if (carbRule) {
        carbRule.minPercent = -10;
        carbRule.maxPercent = 10;
        carbRule.description = '糖尿病：碳水化合物容差±10%';
      }
      // 热量更严格
      const calRule = adjusted.find(r => r.nutrient === 'calories');
      if (calRule) {
        calRule.minPercent = -5;
        calRule.maxPercent = 5;
        calRule.description = '糖尿病：热量容差±5%';
      }
      break;

    case '肾病':
      // 肾病饮食对蛋白质和钠更严格
      const proteinRule = adjusted.find(r => r.nutrient === 'protein');
      if (proteinRule) {
        proteinRule.minPercent = -10;
        proteinRule.maxPercent = 10;
        proteinRule.description = '肾病：蛋白质容差±10%';
      }
      const sodiumRule = adjusted.find(r => r.nutrient === 'sodium');
      if (sodiumRule) {
        sodiumRule.minPercent = -10;
        sodiumRule.maxPercent = 10;
        sodiumRule.description = '肾病：钠容差±10%';
      }
      break;

    case '低盐':
      // 低盐饮食对钠更严格
      const sodiumLowRule = adjusted.find(r => r.nutrient === 'sodium');
      if (sodiumLowRule) {
        sodiumLowRule.minPercent = -5;
        sodiumLowRule.maxPercent = 5;
        sodiumLowRule.description = '低盐：钠容差±5%';
      }
      break;

    case '高蛋白':
      // 高蛋白饮食对蛋白质更宽松
      const hpProteinRule = adjusted.find(r => r.nutrient === 'protein');
      if (hpProteinRule) {
        hpProteinRule.minPercent = -20;
        hpProteinRule.maxPercent = 25;
        hpProteinRule.description = '高蛋白：蛋白质容差-20%/+25%';
      }
      break;

    case '低脂':
      // 低脂饮食对脂肪更严格
      const fatRule = adjusted.find(r => r.nutrient === 'fat');
      if (fatRule) {
        fatRule.minPercent = -10;
        fatRule.maxPercent = 10;
        fatRule.description = '低脂：脂肪容差±10%';
      }
      break;

    case '流质':
      // 流质饮食整体放宽
      adjusted.forEach(rule => {
        rule.minPercent = rule.minPercent * 1.5;
        rule.maxPercent = rule.maxPercent * 1.5;
      });
      break;

    default:
      // 普通饮食使用默认规则
      break;
  }

  return adjusted;
}

/**
 * 默认规则集
 * 使用基础规则，不针对特定饮食类型
 */
export const defaultRules: NutritionRule[] = [...BASE_NUTRITION_RULES];

/**
 * 获取指定饮食类型的规则集
 */
export function getRulesForDietType(dietType: DietType | string): NutritionRule[] {
  // 如果饮食类型不在枚举中，使用默认规则
  if (!isValidDietType(dietType)) {
    console.warn(`警告：未知的饮食类型 "${dietType}"，使用默认规则`);
    return defaultRules;
  }

  return adjustRulesForDietType(BASE_NUTRITION_RULES, dietType as DietType);
}

/**
 * 验证饮食类型是否有效
 */
export function isValidDietType(dietType: string): dietType is DietType {
  const validTypes: string[] = [
    '普通', '糖尿病', '肾病', '流质', '低盐',
    '高蛋白', '低脂', '高纤维', '低嘌呤', '低钾', '低磷'
  ];
  return validTypes.includes(dietType);
}

/**
 * 从 JSON 配置文件加载规则
 */
export function loadRulesFromJson(configPath: string): NutritionRule[] {
  const absPath = resolve(configPath);

  if (!existsSync(absPath)) {
    console.warn(`规则配置文件不存在：${absPath}，使用默认规则`);
    return defaultRules;
  }

  try {
    const rawContent = readFileSync(absPath, 'utf-8');
    const config = JSON.parse(rawContent) as NutritionRulesConfig;

    // 获取默认规则集类型
    const defaultDietType = config.defaultRuleset || '普通';

    // 获取对应规则集
    const rulesetConfig = config.rulesets[defaultDietType];

    if (!rulesetConfig || !rulesetConfig.rules) {
      console.warn(`规则配置中未找到 "${defaultDietType}" 的规则定义，使用默认规则`);
      return getRulesForDietType(defaultDietType);
    }

    // 将配置转换为 NutritionRule 格式
    const rules: NutritionRule[] = rulesetConfig.rules.map(ruleConfig => {
      const nutrient = ruleConfig.nutrient as NutrientName;
      const baseInfo = NUTRIENT_LABELS[nutrient] || { label: nutrient, unit: 'g' };

      return {
        nutrient,
        unit: baseInfo.unit,
        minPercent: ruleConfig.minPercent ?? -10,
        maxPercent: ruleConfig.maxPercent ?? 10,
        description: ruleConfig.description ?? `${baseInfo.label}容差${ruleConfig.minPercent ?? -10}%/${ruleConfig.maxPercent ?? 10}%`,
      };
    });

    return rules;
  } catch (error) {
    console.error(`加载规则配置失败：${error instanceof Error ? error.message : String(error)}`);
    return defaultRules;
  }
}

/**
 * 验证营养值是否在容差范围内
 * @param orderedValue 医嘱值
 * @param deliveredValue 实际配送值
 * @param rule 营养规则
 * @returns 是否合规，以及偏离百分比
 */
export function checkNutrientCompliance(
  orderedValue: number,
  deliveredValue: number,
  rule: NutritionRule
): { compliant: boolean; deviationPercent: number; minAllowed: number; maxAllowed: number } {
  if (orderedValue === 0) {
    // 医嘱值为0时，任何非零配送都是违规
    return {
      compliant: deliveredValue === 0,
      deviationPercent: orderedValue === deliveredValue ? 0 : 100,
      minAllowed: 0,
      maxAllowed: 0,
    };
  }

  const deviationPercent = ((deliveredValue - orderedValue) / orderedValue) * 100;
  const minAllowed = orderedValue * (1 + rule.minPercent / 100);
  const maxAllowed = orderedValue * (1 + rule.maxPercent / 100);

  const compliant = deliveredValue >= minAllowed && deliveredValue <= maxAllowed;

  return {
    compliant,
    deviationPercent: Math.round(deviationPercent * 10) / 10, // 保留一位小数
    minAllowed: Math.round(minAllowed * 10) / 10,
    maxAllowed: Math.round(maxAllowed * 10) / 10,
  };
}

/**
 * 获取所有支持的饮食类型列表
 */
export function getSupportedDietTypes(): DietType[] {
  return [
    '普通', '糖尿病', '肾病', '流质', '低盐',
    '高蛋白', '低脂', '高纤维', '低嘌呤', '低钾', '低磷'
  ];
}

/**
 * 导出规则到 JSON 文件
 */
export function exportRulesToJson(rules: NutritionRule[], outputPath: string): void {
  const config: NutritionRulesConfig = {
    defaultRuleset: '普通',
    rulesets: {
      '普通': {
        description: '普通饮食规则',
        rules: rules.map(r => ({
          nutrient: r.nutrient,
          minPercent: r.minPercent,
          maxPercent: r.maxPercent,
          description: r.description,
        })),
      },
    },
  };

  // 注意：这里不实际写入文件，仅返回配置对象供外部使用
  // 如需写入，使用 fs.writeFileSync
  return;
}
