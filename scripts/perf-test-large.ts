/**
 * 大规模性能测试 - 5000条记录
 */
import { loadAllSync } from '../src/data-loader/index.js';
import { tripleVerify } from '../src/verification/triple-verifier.js';
import { computeStats } from '../src/verification/stats-calculator.js';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname } from 'path';

const DATA_COUNT = 5000;
const dataDir = 'data/perf-test-5k';

function getMemoryMB(): number {
  return Math.round(process.memoryUsage().heapUsed / 1024 / 1024 * 100) / 100;
}

function generateData(): void {

  const DEPARTMENTS = ['心内科', '肾内科', '内分泌科', '消化内科', '呼吸内科', '神经内科', '肿瘤科', '骨科'];
  const DIET_TYPES = ['普通', '糖尿病', '低盐', '流质', '高蛋白', '低脂'];

  function genNutritionOrders(): string {
    const h = '患者ID,住院号,科室,饮食类型,热量(kcal),蛋白质(g),脂肪(g),碳水化合物(g),盐(g),医嘱时间\n';
    let rows = '';
    for (let i = 1; i <= DATA_COUNT; i++) {
      const p = `P${String(i).padStart(5,'0')}`;
      const a = `A${String(10000+i).padStart(5,'0')}`;
      const dept = DEPARTMENTS[i % DEPARTMENTS.length];
      const diet = DIET_TYPES[i % DIET_TYPES.length];
      const cal = 1500 + (i % 500);
      const prot = 60 + (i % 30);
      const fat = 50 + (i % 20);
      const carb = 200 + (i % 80);
      const sod = 4 + (i % 3);
      const day = String(1 + (i % 28)).padStart(2, '0');
      rows += `${p},${a},${dept},${diet},${cal},${prot},${fat},${carb},${sod},2024-03-${day}\n`;
    }
    return h + rows;
  }

  function genMealPlans(): string {
    const h = '患者ID,住院号,菜品编号,菜品名称,热量(kcal),蛋白质(g),脂肪(g),碳水化合物(g),盐(g),配餐时间\n';
    let rows = '';
    for (let i = 1; i <= DATA_COUNT; i++) {
      const p = `P${String(i).padStart(5,'0')}`;
      const a = `A${String(10000+i).padStart(5,'0')}`;
      const dno = `D${String(1000+i).padStart(4,'0')}`;
      const cal = Math.round((1500 + (i % 500)) * 1.02);
      const prot = Math.round((60 + (i % 30)) * 0.98);
      const fat = Math.round((50 + (i % 20)) * 1.01);
      const carb = Math.round((200 + (i % 80)) * 1.03);
      const sod = Math.round((4 + (i % 3)) * 1.05);
      const day = String(1 + (i % 28)).padStart(2, '0');
      rows += `${p},${a},${dno},套餐${i%10+1},${cal},${prot},${fat},${carb},${sod},2024-03-${day}\n`;
    }
    return h + rows;
  }

  function genDelivery(): string {
    const h = '患者ID,住院号,送餐时间,签收状态,确认方式\n';
    let rows = '';
    for (let i = 1; i <= DATA_COUNT; i++) {
      if (i % 500 === 3 || i % 500 === 7) continue; // 模拟漏送
      const p = `P${String(i).padStart(5,'0')}`;
      const a = `A${String(10000+i).padStart(5,'0')}`;
      const day = String(1 + (i % 28)).padStart(2, '0');
      const status = i % 20 === 0 ? '未签收' : '已签收';
      rows += `${p},${a},2024-03-${day},${status},PDA\n`;
    }
    return h + rows;
  }

  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  writeFileSync(`${dataDir}/nutrition-orders.csv`, genNutritionOrders());
  writeFileSync(`${dataDir}/meal-plans.csv`, genMealPlans());
  writeFileSync(`${dataDir}/delivery-confirms.csv`, genDelivery());
  console.log(`Generated ${DATA_COUNT} records in ${dataDir}/`);
}

// 生成数据
generateData();

// 运行测试
console.log('\n=== 大规模性能测试 (5000条) ===');
const startMem = getMemoryMB();
const start = performance.now();

const result = loadAllSync({
  nutritionOrderPath: `${dataDir}/nutrition-orders.csv`,
  mealPlanPath: `${dataDir}/meal-plans.csv`,
  deliveryConfirmPath: `${dataDir}/delivery-confirms.csv`,
});

const loadMs = Math.round(performance.now() - start);
const verifyStart = performance.now();
const results = tripleVerify(result.nutritionOrders, result.mealPlans, result.deliveryConfirms);
const verifyMs = Math.round(performance.now() - verifyStart);
const statsStart = performance.now();
const stats = computeStats(results);
const statsMs = Math.round(performance.now() - statsStart);
const totalMs = Math.round(performance.now() - start);
const endMem = getMemoryMB();

console.log(`数据加载: ${loadMs}ms (${result.counts.nutritionOrders}/${result.counts.mealPlans}/${result.counts.deliveryConfirms})`);
console.log(`验证引擎: ${verifyMs}ms`);
console.log(`统计计算: ${statsMs}ms`);
console.log(`总耗时: ${totalMs}ms`);
console.log(`内存增长: ${(endMem - startMem).toFixed(2)}MB`);
console.log(`吞吐量: ${Math.round(DATA_COUNT / (totalMs / 1000))} records/sec`);
console.log(`违规数: ${results.filter(r => r.violations.length > 0).length}`);
console.log(`合规率: ${(100 - results.filter(r => r.violations.length > 0).length / results.length * 100).toFixed(1)}%`);