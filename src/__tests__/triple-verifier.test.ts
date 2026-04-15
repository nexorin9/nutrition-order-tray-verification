import { describe, it, expect } from '@jest/globals';
import type { NutritionOrder } from '../data-loader/nutrition-order-loader.js';
import type { MealPlan } from '../data-loader/meal-plan-loader.js';
import type { DeliveryConfirm } from '../data-loader/delivery-confirm-loader.js';
import {
  alignByPatientAndTime,
  verifyNutritionVsMealPlan,
  verifyMealPlanVsDelivery,
  computeOverallStatus,
  tripleVerify,
  type VerificationResult,
} from '../verification/triple-verifier.js';

// 测试数据工厂
function createNutritionOrder(overrides: Partial<NutritionOrder> = {}): NutritionOrder {
  return {
    patientId: 'P001',
    admissionNo: 'A001',
    department: '心内科',
    dietType: '普通',
    calories: 1800,
    protein: 80,
    fat: 60,
    carbohydrate: 250,
    sodium: 5,
    orderTime: '2024-01-15T08:00:00',
    rawDate: '2024-01-15',
    ...overrides,
  } as NutritionOrder;
}

function createMealPlan(overrides: Partial<MealPlan> = {}): MealPlan {
  return {
    patientId: 'P001',
    admissionNo: 'A001',
    dishNo: 'D001',
    dishName: '标准餐',
    calories: 1800,
    protein: 80,
    fat: 60,
    carbohydrate: 250,
    sodium: 5,
    mealTime: '2024-01-15T12:00:00',
    rawDate: '2024-01-15',
    ...overrides,
  } as MealPlan;
}

function createDeliveryConfirm(overrides: Partial<DeliveryConfirm> = {}): DeliveryConfirm {
  return {
    patientId: 'P001',
    admissionNo: 'A001',
    deliveryTime: '2024-01-15T12:30:00',
    confirmStatus: '已签收' as DeliveryConfirm['confirmStatus'],
    confirmMethod: 'PDA' as DeliveryConfirm['confirmMethod'],
    rawDate: '2024-01-15',
    ...overrides,
  } as DeliveryConfirm;
}

describe('triple-verifier', () => {
  describe('alignByPatientAndTime', () => {
    it('应该对齐有三方数据的记录', () => {
      const orders = [createNutritionOrder({ patientId: 'P001', orderTime: '2024-01-15T08:00:00' })];
      const meals = [createMealPlan({ patientId: 'P001', mealTime: '2024-01-15T12:00:00' })];
      const deliveries = [createDeliveryConfirm({ patientId: 'P001', deliveryTime: '2024-01-15T12:30:00' })];

      const aligned = alignByPatientAndTime(orders, meals, deliveries);

      expect(aligned).toHaveLength(1);
      expect(aligned[0].patientId).toBe('P001');
      expect(aligned[0].order).not.toBeNull();
      expect(aligned[0].mealPlan).not.toBeNull();
      expect(aligned[0].delivery).not.toBeNull();
    });

    it('应该有医嘱但无配餐时配餐字段为null', () => {
      const orders = [createNutritionOrder({ patientId: 'P001' })];
      const meals: MealPlan[] = [];
      const deliveries: DeliveryConfirm[] = [];

      const aligned = alignByPatientAndTime(orders, meals, deliveries);

      expect(aligned).toHaveLength(1);
      expect(aligned[0].order).not.toBeNull();
      expect(aligned[0].mealPlan).toBeNull();
    });

    it('应该处理多患者多日期数据', () => {
      const orders = [
        createNutritionOrder({ patientId: 'P001', orderTime: '2024-01-15T08:00:00' }),
        createNutritionOrder({ patientId: 'P002', orderTime: '2024-01-15T08:00:00' }),
        createNutritionOrder({ patientId: 'P001', orderTime: '2024-01-16T08:00:00' }),
      ];
      const meals: MealPlan[] = [];
      const deliveries: DeliveryConfirm[] = [];

      const aligned = alignByPatientAndTime(orders, meals, deliveries);

      expect(aligned).toHaveLength(3);
    });

    it('应该按日期和患者ID排序', () => {
      const orders = [
        createNutritionOrder({ patientId: 'P002', orderTime: '2024-01-15T08:00:00' }),
        createNutritionOrder({ patientId: 'P001', orderTime: '2024-01-16T08:00:00' }),
        createNutritionOrder({ patientId: 'P001', orderTime: '2024-01-15T08:00:00' }),
      ];
      const meals: MealPlan[] = [];
      const deliveries: DeliveryConfirm[] = [];

      const aligned = alignByPatientAndTime(orders, meals, deliveries);

      // 按日期排序：2024-01-15 在前，2024-01-16 在后
      // 同日期内按患者ID排序：P001 < P002
      expect(aligned[0].patientId).toBe('P001'); // 2024-01-15, P001
      expect(aligned[1].patientId).toBe('P002'); // 2024-01-15, P002
      expect(aligned[2].patientId).toBe('P001'); // 2024-01-16, P001
    });
  });

  describe('verifyNutritionVsMealPlan', () => {
    it('应该返回空数组当营养素在容差范围内', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: createNutritionOrder({ calories: 1800, protein: 80 }),
        mealPlan: createMealPlan({ calories: 1850, protein: 82 }), // 在容差范围内
        delivery: null,
      };

      const violations = verifyNutritionVsMealPlan(aligned);

      expect(violations).toHaveLength(0);
    });

    it('应该检测到热量超标违规', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: createNutritionOrder({ calories: 1800 }),
        mealPlan: createMealPlan({ calories: 2100 }), // 超出±10%容差
        delivery: null,
      };

      const violations = verifyNutritionVsMealPlan(aligned);

      expect(violations.length).toBeGreaterThan(0);
      const calorieViolation = violations.find(v => v.nutrient === 'calories');
      expect(calorieViolation).toBeDefined();
      expect(calorieViolation?.type).toBe('nutrition-mismatch');
      expect(calorieViolation?.severity).toBe('error');
    });

    it('应该检测到热量不足违规', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: createNutritionOrder({ calories: 1800 }),
        mealPlan: createMealPlan({ calories: 1500 }), // 低于-10%容差
        delivery: null,
      };

      const violations = verifyNutritionVsMealPlan(aligned);

      const calorieViolation = violations.find(v => v.nutrient === 'calories');
      expect(calorieViolation).toBeDefined();
      expect(calorieViolation?.deviationPercent).toBeLessThan(0);
    });

    it('应该检测多种营养素同时违规', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: createNutritionOrder({ calories: 1800, protein: 80, fat: 60 }),
        mealPlan: createMealPlan({ calories: 2200, protein: 50, fat: 90 }), // 多项超标
        delivery: null,
      };

      const violations = verifyNutritionVsMealPlan(aligned);

      expect(violations.length).toBeGreaterThanOrEqual(3);
    });

    it('应该返回空数组当缺少医嘱或配餐', () => {
      const aligned1 = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: null,
        mealPlan: createMealPlan(),
        delivery: null,
      };

      expect(verifyNutritionVsMealPlan(aligned1)).toHaveLength(0);

      const aligned2 = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: createNutritionOrder(),
        mealPlan: null,
        delivery: null,
      };

      expect(verifyNutritionVsMealPlan(aligned2)).toHaveLength(0);
    });

    it('糖尿病饮食应该有更严格的容差', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '内分泌科',
        dietType: '糖尿病',
        date: '2024-01-15',
        order: createNutritionOrder({ calories: 1800, dietType: '糖尿病' }),
        mealPlan: createMealPlan({ calories: 1900 }), // 普通饮食±10%合规，糖尿病±5%违规
        delivery: null,
      };

      const violations = verifyNutritionVsMealPlan(aligned);

      const calorieViolation = violations.find(v => v.nutrient === 'calories');
      expect(calorieViolation).toBeDefined();
    });
  });

  describe('verifyMealPlanVsDelivery', () => {
    it('应该返回空数组当有配餐有确认且状态正常', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: null,
        mealPlan: createMealPlan(),
        delivery: createDeliveryConfirm({ confirmStatus: '已签收' }),
      };

      const violations = verifyMealPlanVsDelivery(aligned);

      expect(violations).toHaveLength(0);
    });

    it('应该检测漏送（有配餐但无确认）', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: null,
        mealPlan: createMealPlan(),
        delivery: null,
      };

      const violations = verifyMealPlanVsDelivery(aligned);

      expect(violations).toHaveLength(1);
      expect(violations[0].type).toBe('missing-delivery');
      expect(violations[0].severity).toBe('critical');
    });

    it('应该检测未签收状态', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: null,
        mealPlan: createMealPlan(),
        delivery: createDeliveryConfirm({ confirmStatus: '未签收' }),
      };

      const violations = verifyMealPlanVsDelivery(aligned);

      expect(violations).toHaveLength(1);
      expect(violations[0].type).toBe('unconfirmed-delivery');
      expect(violations[0].severity).toBe('error');
    });

    it('应该检测漏送状态', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: null,
        mealPlan: createMealPlan(),
        delivery: createDeliveryConfirm({ confirmStatus: '漏送' }),
      };

      const violations = verifyMealPlanVsDelivery(aligned);

      expect(violations).toHaveLength(1);
      expect(violations[0].type).toBe('unconfirmed-delivery');
      expect(violations[0].severity).toBe('critical');
    });

    it('应该返回空数组当无配餐记录', () => {
      const aligned = {
        key: 'P001||2024-01-15',
        patientId: 'P001',
        admissionNo: 'A001',
        department: '心内科',
        dietType: '普通',
        date: '2024-01-15',
        order: null,
        mealPlan: null,
        delivery: createDeliveryConfirm(),
      };

      const violations = verifyMealPlanVsDelivery(aligned);

      expect(violations).toHaveLength(0);
    });
  });

  describe('computeOverallStatus', () => {
    it('应该返回pass当无违规', () => {
      expect(computeOverallStatus([])).toBe('pass');
    });

    it('应该返回fail当有critical违规', () => {
      const violations = [{ patientId: 'P001', admissionNo: 'A001', department: '心内科', type: 'nutrition-mismatch' as const, severity: 'critical' as const, date: '2024-01-15' }];
      expect(computeOverallStatus(violations)).toBe('fail');
    });

    it('应该返回fail当有error违规', () => {
      const violations = [{ patientId: 'P001', admissionNo: 'A001', department: '心内科', type: 'nutrition-mismatch' as const, severity: 'error' as const, date: '2024-01-15' }];
      expect(computeOverallStatus(violations)).toBe('fail');
    });

    it('应该返回warn当仅有warn违规', () => {
      const violations = [{ patientId: 'P001', admissionNo: 'A001', department: '心内科', type: 'nutrition-mismatch' as const, severity: 'warn' as const, date: '2024-01-15' }];
      expect(computeOverallStatus(violations)).toBe('warn');
    });

    it('应该返回fail当混合critical和warn', () => {
      const violations = [
        { patientId: 'P001', admissionNo: 'A001', department: '心内科', type: 'nutrition-mismatch' as const, severity: 'critical' as const, date: '2024-01-15' },
        { patientId: 'P001', admissionNo: 'A001', department: '心内科', type: 'nutrition-mismatch' as const, severity: 'warn' as const, date: '2024-01-15' },
      ];
      expect(computeOverallStatus(violations)).toBe('fail');
    });
  });

  describe('tripleVerify', () => {
    it('应该对三方数据执行完整验证', () => {
      const orders = [createNutritionOrder({ patientId: 'P001' })];
      const meals = [createMealPlan({ patientId: 'P001' })];
      const deliveries = [createDeliveryConfirm({ patientId: 'P001' })];

      const results = tripleVerify(orders, meals, deliveries);

      expect(results).toHaveLength(1);
      expect(results[0].patientId).toBe('P001');
      expect(results[0].overallStatus).toBeDefined();
    });

    it('应该正确处理部分数据缺失场景', () => {
      const orders = [createNutritionOrder({ patientId: 'P001' })];
      const meals: MealPlan[] = [];
      const deliveries: DeliveryConfirm[] = [];

      const results = tripleVerify(orders, meals, deliveries);

      expect(results).toHaveLength(1);
      expect(results[0].violations).toHaveLength(0);
    });

    it('应该检测严重营养违规', () => {
      const orders = [createNutritionOrder({ patientId: 'P001', calories: 1800 })];
      const meals = [createMealPlan({ patientId: 'P001', calories: 2500 })]; // 严重超标
      const deliveries = [createDeliveryConfirm({ patientId: 'P001' })];

      const results = tripleVerify(orders, meals, deliveries);

      const hasViolation = results[0].violations.some(v => v.nutrient === 'calories');
      expect(hasViolation).toBe(true);
    });

    it('应该组合第一重和第二重验证结果', () => {
      const orders = [createNutritionOrder({ patientId: 'P001' })];
      const meals = [createMealPlan({ patientId: 'P001' })];
      const deliveries: DeliveryConfirm[] = []; // 故意无确认，模拟漏送

      const results = tripleVerify(orders, meals, deliveries);

      const hasMissingDelivery = results[0].violations.some(v => v.type === 'missing-delivery');
      expect(hasMissingDelivery).toBe(true);
    });
  });
});