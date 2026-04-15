import { readFileSync, existsSync } from 'fs';
import { resolve, isAbsolute } from 'path';
import { loadRulesFromJson, type NutritionRuleset } from '../rules/nutrition-rules.js';

// ─── 配置路径解析 ───────────────────────────────────────────────────────────

function resolveConfigPath(configPath: string, baseDir?: string): string {
  if (isAbsolute(configPath)) {
    return configPath;
  }
  const base = baseDir ?? resolve(process.cwd(), 'config');
  return resolve(base, configPath);
}

// ─── 字段映射配置 ────────────────────────────────────────────────────────────

export interface FieldMapping {
  nutritionOrder: Record<string, string>;
  mealPlan: Record<string, string>;
  deliveryConfirm: Record<string, string>;
}

export function loadFieldMappings(configPath?: string): FieldMapping | null {
  const path = configPath
    ? resolveConfigPath(configPath)
    : resolveConfigPath('field-mapping.json');

  if (!existsSync(path)) {
    console.warn(`[ConfigManager] 字段映射配置文件不存在: ${path}，使用默认映射`);
    return null;
  }

  try {
    const content = readFileSync(path, 'utf-8');
    return JSON.parse(content) as FieldMapping;
  } catch (err) {
    console.warn(`[ConfigManager] 字段映射配置加载失败: ${err instanceof Error ? err.message : String(err)}，使用默认映射`);
    return null;
  }
}

// ─── 违规说明模板配置 ────────────────────────────────────────────────────────

export interface ViolationTemplate {
  nutrient: string;
  severity: string;
  template: string;
  suggestion: string;
}

export interface ViolationTemplatesConfig {
  templates: ViolationTemplate[];
}

export function loadViolationTemplates(configPath?: string): ViolationTemplatesConfig {
  const path = configPath
    ? resolveConfigPath(configPath)
    : resolveConfigPath('violation-templates.json');

  if (!existsSync(path)) {
    console.warn(`[ConfigManager] 违规说明模板配置文件不存在: ${path}，使用内置默认模板`);
    return getDefaultViolationTemplates();
  }

  try {
    const content = readFileSync(path, 'utf-8');
    return JSON.parse(content) as ViolationTemplatesConfig;
  } catch (err) {
    console.warn(`[ConfigManager] 违规说明模板加载失败: ${err instanceof Error ? err.message : String(err)}，使用内置默认模板`);
    return getDefaultViolationTemplates();
  }
}

function getDefaultViolationTemplates(): ViolationTemplatesConfig {
  return {
    templates: [
      {
        nutrient: 'calories',
        severity: 'critical',
        template: '热量严重超标：医嘱{orderValue}kcal，配餐{mealValue}kcal，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议减少主食和高油脂菜品的分量，增加蔬菜比例',
      },
      {
        nutrient: 'calories',
        severity: 'error',
        template: '热量超出容差：医嘱{orderValue}kcal，配餐{mealValue}kcal，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议适当调整主食分量',
      },
      {
        nutrient: 'calories',
        severity: 'warn',
        template: '热量轻微偏差：医嘱{orderValue}kcal，配餐{mealValue}kcal，在容差范围[{minPercent}%,+{maxPercent}%]边界附近，偏离度{deviation}%',
        suggestion: '注意观察，持续监控',
      },
      {
        nutrient: 'protein',
        severity: 'critical',
        template: '蛋白质严重超标：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议减少肉类、蛋类菜品，增加蔬菜和主食',
      },
      {
        nutrient: 'protein',
        severity: 'error',
        template: '蛋白质超出容差：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议适当减少高蛋白菜品',
      },
      {
        nutrient: 'protein',
        severity: 'warn',
        template: '蛋白质轻微偏差：医嘱{orderValue}g，配餐{mealValue}g，在容差范围[{minPercent}%,+{maxPercent}%]边界附近，偏离度{deviation}%',
        suggestion: '注意观察，持续监控',
      },
      {
        nutrient: 'fat',
        severity: 'critical',
        template: '脂肪严重超标：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议更换低脂菜品，减少油炸食品',
      },
      {
        nutrient: 'fat',
        severity: 'error',
        template: '脂肪超出容差：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议减少高脂菜品，选择蒸煮类食物',
      },
      {
        nutrient: 'fat',
        severity: 'warn',
        template: '脂肪轻微偏差：医嘱{orderValue}g，配餐{mealValue}g，在容差范围[{minPercent}%,+{maxPercent}%]边界附近，偏离度{deviation}%',
        suggestion: '注意观察，持续监控',
      },
      {
        nutrient: 'carbohydrate',
        severity: 'critical',
        template: '碳水化合物严重超标：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议减少主食和甜品类，增加蔬菜比例',
      },
      {
        nutrient: 'carbohydrate',
        severity: 'error',
        template: '碳水化合物超出容差：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议适当减少主食分量',
      },
      {
        nutrient: 'carbohydrate',
        severity: 'warn',
        template: '碳水化合物轻微偏差：医嘱{orderValue}g，配餐{mealValue}g，在容差范围[{minPercent}%,+{maxPercent}%]边界附近，偏离度{deviation}%',
        suggestion: '注意观察，持续监控',
      },
      {
        nutrient: 'sodium',
        severity: 'critical',
        template: '盐严重超标：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议更换低盐菜品，避免咸菜、腊肉等高钠食品',
      },
      {
        nutrient: 'sodium',
        severity: 'error',
        template: '盐超出容差：医嘱{orderValue}g，配餐{mealValue}g，超出容差范围[{minPercent}%,+{maxPercent}%]，偏离度{deviation}%',
        suggestion: '建议减少腌制食品和高盐调味品',
      },
      {
        nutrient: 'sodium',
        severity: 'warn',
        template: '盐轻微偏差：医嘱{orderValue}g，配餐{mealValue}g，在容差范围[{minPercent}%,+{maxPercent}%]边界附近，偏离度{deviation}%',
        suggestion: '注意观察，持续监控',
      },
    ],
  };
}

// ─── 统一入口配置 ────────────────────────────────────────────────────────────

export interface AppConfig {
  nutritionRulesPath?: string;
  fieldMappingsPath?: string;
  violationTemplatesPath?: string;
  defaultOutputDir?: string;
  defaultDietType?: string;
}

export interface FullConfig {
  app: AppConfig;
  nutritionRules: NutritionRuleset | null;
  fieldMappings: FieldMapping | null;
  violationTemplates: ViolationTemplatesConfig;
}

// ─── ConfigManager 类 ────────────────────────────────────────────────────────

export class ConfigManager {
  private appConfig: AppConfig | null = null;
  private nutritionRules: NutritionRuleset | null = null;
  private fieldMappings: FieldMapping | null = null;
  private violationTemplates: ViolationTemplatesConfig | null = null;

  /**
   * 加载统一入口配置文件 config/config.json
   */
  loadConfig(configPath?: string): AppConfig | null {
    const path = configPath
      ? resolveConfigPath(configPath)
      : resolveConfigPath('config.json');

    if (!existsSync(path)) {
      console.warn(`[ConfigManager] 配置文件不存在: ${path}`);
      return null;
    }

    try {
      const content = readFileSync(path, 'utf-8');
      this.appConfig = JSON.parse(content) as AppConfig;
      return this.appConfig;
    } catch (err) {
      console.warn(`[ConfigManager] 配置文件加载失败: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  /**
   * 加载营养规则配置
   */
  loadNutritionRules(rulesPath?: string): NutritionRuleset | null {
    if (this.appConfig?.nutritionRulesPath && !rulesPath) {
      rulesPath = this.appConfig.nutritionRulesPath;
    }

    const path = rulesPath
      ? resolveConfigPath(rulesPath)
      : resolveConfigPath('nutrition-rules.json');

    if (!existsSync(path)) {
      console.warn(`[ConfigManager] 营养规则配置文件不存在: ${path}，使用内置默认规则`);
      return null;
    }

    try {
      // loadRulesFromJson 返回 NutritionRule[]，包装为 NutritionRuleset
      const rules = loadRulesFromJson(path);
      this.nutritionRules = {
        dietType: '普通',
        description: '从配置文件加载的规则集',
        rules,
      };
      return this.nutritionRules;
    } catch (err) {
      console.warn(`[ConfigManager] 营养规则加载失败: ${err instanceof Error ? err.message : String(err)}，使用内置默认规则`);
      return null;
    }
  }

  /**
   * 加载字段映射配置
   */
  loadFieldMappingsConfig(mappingsPath?: string): FieldMapping | null {
    if (this.appConfig?.fieldMappingsPath && !mappingsPath) {
      mappingsPath = this.appConfig.fieldMappingsPath;
    }

    this.fieldMappings = loadFieldMappings(mappingsPath);
    return this.fieldMappings;
  }

  /**
   * 加载违规说明模板配置
   */
  loadViolationTemplatesConfig(templatesPath?: string): ViolationTemplatesConfig {
    if (this.appConfig?.violationTemplatesPath && !templatesPath) {
      templatesPath = this.appConfig.violationTemplatesPath;
    }

    const templates = loadViolationTemplates(templatesPath);
    this.violationTemplates = templates;
    return templates;
  }

  /**
   * 加载全部配置
   */
  loadAll(configPath?: string): FullConfig {
    // 先加载统一入口配置
    this.loadConfig(configPath);

    // 加载各项子配置
    this.nutritionRules = this.loadNutritionRules();
    this.fieldMappings = this.loadFieldMappingsConfig();
    this.violationTemplates = this.loadViolationTemplatesConfig();

    return {
      app: this.appConfig ?? {},
      nutritionRules: this.nutritionRules,
      fieldMappings: this.fieldMappings,
      violationTemplates: this.violationTemplates,
    };
  }

  /**
   * 获取营养规则
   */
  getNutritionRules(): NutritionRuleset | null {
    return this.nutritionRules;
  }

  /**
   * 获取字段映射
   */
  getFieldMappings(): FieldMapping | null {
    return this.fieldMappings;
  }

  /**
   * 获取违规模板
   */
  getViolationTemplates(): ViolationTemplatesConfig {
    return this.violationTemplates ?? getDefaultViolationTemplates();
  }

  /**
   * 获取默认饮食类型
   */
  getDefaultDietType(): string {
    return this.appConfig?.defaultDietType ?? '普通';
  }

  /**
   * 获取默认输出目录
   */
  getDefaultOutputDir(): string {
    return this.appConfig?.defaultOutputDir ?? resolve(process.cwd(), 'output');
  }
}

// ─── 单例导出 ────────────────────────────────────────────────────────────────

let globalConfigManager: ConfigManager | null = null;

export function getConfigManager(): ConfigManager {
  if (!globalConfigManager) {
    globalConfigManager = new ConfigManager();
  }
  return globalConfigManager;
}

export function resetConfigManager(): void {
  globalConfigManager = null;
}
