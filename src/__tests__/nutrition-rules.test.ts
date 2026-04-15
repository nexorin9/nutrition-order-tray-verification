import { describe, it, expect } from '@jest/globals';
import {
  defaultRules,
  getRulesForDietType,
  isValidDietType,
  checkNutrientCompliance,
  getSupportedDietTypes,
  NUTRIENT_LABELS,
  type NutritionRule,
} from '../rules/nutrition-rules.js';

describe('nutrition-rules', () => {
  describe('defaultRules', () => {
    it('应该有5条默认营养规则', () => {
      expect(defaultRules).toHaveLength(5);
    });

    it('应该包含所有营养素', () => {
      const nutrients = defaultRules.map(r => r.nutrient);
      expect(nutrients).toContain('calories');
      expect(nutrients).toContain('protein');
      expect(nutrients).toContain('fat');
      expect(nutrients).toContain('carbohydrate');
      expect(nutrients).toContain('sodium');
    });

    it('应该有正确的单位', () => {
      expect(defaultRules.find(r => r.nutrient === 'calories')?.unit).toBe('kcal');
      expect(defaultRules.find(r => r.nutrient === 'protein')?.unit).toBe('g');
      expect(defaultRules.find(r => r.nutrient === 'sodium')?.unit).toBe('g');
    });
  });

  describe('NUTRIENT_LABELS', () => {
    it('应该有中文标签映射', () => {
      expect(NUTRIENT_LABELS.calories.label).toBe('热量');
      expect(NUTRIENT_LABELS.protein.label).toBe('蛋白质');
      expect(NUTRIENT_LABELS.fat.label).toBe('脂肪');
      expect(NUTRIENT_LABELS.carbohydrate.label).toBe('碳水化合物');
      expect(NUTRIENT_LABELS.sodium.label).toBe('盐');
    });

    it('应该有正确的单位', () => {
      expect(NUTRIENT_LABELS.calories.unit).toBe('kcal');
      expect(NUTRIENT_LABELS.protein.unit).toBe('g');
    });
  });

  describe('isValidDietType', () => {
    it('应该识别有效的饮食类型', () => {
      expect(isValidDietType('普通')).toBe(true);
      expect(isValidDietType('糖尿病')).toBe(true);
      expect(isValidDietType('肾病')).toBe(true);
      expect(isValidDietType('流质')).toBe(true);
      expect(isValidDietType('低盐')).toBe(true);
    });

    it('应该拒绝无效的饮食类型', () => {
      expect(isValidDietType('未知类型')).toBe(false);
      expect(isValidDietType('')).toBe(false);
      expect(isValidDietType('普通饮食')).toBe(false);
    });
  });

  describe('getRulesForDietType', () => {
    it('普通饮食应该使用默认容差', () => {
      const rules = getRulesForDietType('普通');
      const caloriesRule = rules.find(r => r.nutrient === 'calories');
      expect(caloriesRule?.minPercent).toBe(-10);
      expect(caloriesRule?.maxPercent).toBe(10);
    });

    it('糖尿病饮食应该有更严格的碳水化合物规则', () => {
      const rules = getRulesForDietType('糖尿病');
      const carbRule = rules.find(r => r.nutrient === 'carbohydrate');
      expect(carbRule?.minPercent).toBe(-10);
      expect(carbRule?.maxPercent).toBe(10);
    });

    it('糖尿病饮食应该有更严格的热量规则', () => {
      const rules = getRulesForDietType('糖尿病');
      const calRule = rules.find(r => r.nutrient === 'calories');
      expect(calRule?.minPercent).toBe(-5);
      expect(calRule?.maxPercent).toBe(5);
    });

    it('肾病饮食应该有更严格的蛋白质和钠规则', () => {
      const rules = getRulesForDietType('肾病');
      const proteinRule = rules.find(r => r.nutrient === 'protein');
      const sodiumRule = rules.find(r => r.nutrient === 'sodium');
      expect(proteinRule?.minPercent).toBe(-10);
      expect(sodiumRule?.minPercent).toBe(-10);
    });

    it('低盐饮食应该有更严格的钠规则', () => {
      const rules = getRulesForDietType('低盐');
      const sodiumRule = rules.find(r => r.nutrient === 'sodium');
      expect(sodiumRule?.minPercent).toBe(-5);
      expect(sodiumRule?.maxPercent).toBe(5);
    });

    it('高蛋白饮食应该有更宽松的蛋白质规则', () => {
      const rules = getRulesForDietType('高蛋白');
      const proteinRule = rules.find(r => r.nutrient === 'protein');
      expect(proteinRule?.minPercent).toBe(-20);
      expect(proteinRule?.maxPercent).toBe(25);
    });

    it('未知饮食类型应该使用默认规则', () => {
      const rules = getRulesForDietType('未知类型');
      const calRule = rules.find(r => r.nutrient === 'calories');
      expect(calRule?.minPercent).toBe(-10);
      expect(calRule?.maxPercent).toBe(10);
    });
  });

  describe('checkNutrientCompliance', () => {
    const caloriesRule: NutritionRule = {
      nutrient: 'calories',
      unit: 'kcal',
      minPercent: -10,
      maxPercent: 10,
    };

    it('应该返回合规当值在容差范围内', () => {
      // 医嘱1800kcal，容差±10%，范围1620-1980
      const result = checkNutrientCompliance(1800, 1900, caloriesRule);
      expect(result.compliant).toBe(true);
      expect(result.deviationPercent).toBeCloseTo(5.6, 1);
    });

    it('应该返回不合规当值超出上限', () => {
      // 医嘱1800kcal，配送2100kcal，超出10%上限
      const result = checkNutrientCompliance(1800, 2100, caloriesRule);
      expect(result.compliant).toBe(false);
      expect(result.deviationPercent).toBeCloseTo(16.7, 1);
    });

    it('应该返回不合规当值低于下限', () => {
      // 医嘱1800kcal，配送1500kcal，低于-10%下限
      const result = checkNutrientCompliance(1800, 1500, caloriesRule);
      expect(result.compliant).toBe(false);
      expect(result.deviationPercent).toBeCloseTo(-16.7, 1);
    });

    it('应该正确计算最小和最大允许值', () => {
      const result = checkNutrientCompliance(2000, 1900, caloriesRule);
      expect(result.minAllowed).toBeCloseTo(1800, 1);
      expect(result.maxAllowed).toBeCloseTo(2200, 1);
    });

    it('医嘱值为0时，非零配送应违规', () => {
      const result = checkNutrientCompliance(0, 100, caloriesRule);
      expect(result.compliant).toBe(false);
    });

    it('医嘱值为0时，零配送应合规', () => {
      const result = checkNutrientCompliance(0, 0, caloriesRule);
      expect(result.compliant).toBe(true);
    });

    it('精确匹配时应该合规', () => {
      const result = checkNutrientCompliance(1800, 1800, caloriesRule);
      expect(result.compliant).toBe(true);
      expect(result.deviationPercent).toBe(0);
    });
  });

  describe('getSupportedDietTypes', () => {
    it('应该返回所有支持的饮食类型', () => {
      const dietTypes = getSupportedDietTypes();
      expect(dietTypes).toContain('普通');
      expect(dietTypes).toContain('糖尿病');
      expect(dietTypes).toContain('肾病');
      expect(dietTypes).toHaveLength(11);
    });
  });
});