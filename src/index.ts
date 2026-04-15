// 主程序入口 - 导出核心类型和类供外部调用
export {
  type NutritionOrder,
  type MealPlan,
  type DeliveryConfirm,
  type DataLoaderConfig,
  type LoaderResult,
} from './data-loader/index.js';

export {
  type NutritionRule,
  type DietType,
  loadRulesFromJson,
  getRulesForDietType,
  defaultRules,
} from './rules/nutrition-rules.js';

export {
  type Violation,
  type VerificationResult,
  tripleVerify,
} from './verification/triple-verifier.js';

export {
  type ViolationExplain,
  explainAllResults,
  explainViolation,
  generateSuggestions,
} from './verification/violation-explainer.js';

export {
  type VerificationStats,
  computeStats,
} from './verification/stats-calculator.js';

// CLI 入口函数
export { run, createCli } from './cli/index.js';

// 版本信息
export const VERSION = '1.0.0';

// 主程序运行函数
export function main(): void {
  const { run } = require('./cli/index.js');
  run();
}