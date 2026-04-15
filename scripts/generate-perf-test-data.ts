/**
 * 性能测试数据生成脚本
 * 生成1000+条测试数据用于性能评估
 */
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname } from 'path';

const DEPARTMENTS = ['心内科', '肾内科', '内分泌科', '消化内科', '呼吸内科', '神经内科', '肿瘤科', '骨科'];
const DIET_TYPES = ['普通', '糖尿病', '低盐', '流质', '高蛋白', '低脂'];

function generateNutritionOrdersCSV(count: number, filename: string): void {
  const headers = '患者ID,住院号,科室,饮食类型,热量(kcal),蛋白质(g),脂肪(g),碳水化合物(g),盐(g),医嘱时间\n';
  let rows = '';

  for (let i = 1; i <= count; i++) {
    const patientId = `P${String(i).padStart(5, '0')}`;
    const admissionNo = `A${String(10000 + i).padStart(5, '0')}`;
    const department = DEPARTMENTS[i % DEPARTMENTS.length];
    const dietType = DIET_TYPES[i % DIET_TYPES.length];
    const baseCalories = 1500 + (i % 500);
    const baseProtein = 60 + (i % 30);
    const baseFat = 50 + (i % 20);
    const baseCarb = 200 + (i % 80);
    const baseSodium = 4 + (i % 3);

    // 注入部分超标数据（约30%违规率）
    const violates = i % 10 < 3;
    const calories = violates ? Math.round(baseCalories * 1.2) : baseCalories;
    const protein = violates ? Math.round(baseProtein * 0.8) : baseProtein;
    const fat = violates ? Math.round(baseFat * 1.15) : baseFat;
    const carb = violates ? Math.round(baseCarb * 1.1) : baseCarb;
    const sodium = violates ? Math.round(baseSodium * 1.3) : baseSodium;

    const day = String(1 + (i % 28)).padStart(2, '0');
    const date = `2024-03-${day}`;

    rows += `${patientId},${admissionNo},${department},${dietType},${calories},${protein},${fat},${carb},${sodium},${date}\n`;
  }

  const dir = dirname(filename);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(filename, headers + rows, 'utf-8');
  console.log(`Generated: ${filename} (${count} records)`);
}

function generateMealPlansCSV(count: number, filename: string): void {
  // 配餐记录使用 配餐时间 而不是 医嘱时间
  const headers = '患者ID,住院号,菜品编号,菜品名称,热量(kcal),蛋白质(g),脂肪(g),碳水化合物(g),盐(g),配餐时间\n';
  let rows = '';

  for (let i = 1; i <= count; i++) {
    const patientId = `P${String(i).padStart(5, '0')}`;
    const admissionNo = `A${String(10000 + i).padStart(5, '0')}`;
    const dishNo = `D${String(1000 + i).padStart(4, '0')}`;
    const dishName = `套餐${i % 10 + 1}`;
    const baseCalories = 1500 + (i % 500);
    const baseProtein = 60 + (i % 30);
    const baseFat = 50 + (i % 20);
    const baseCarb = 200 + (i % 80);
    const baseSodium = 4 + (i % 3);

    // 注入部分超标数据（约30%违规率），与医嘱略有差异以产生违规
    const violates = i % 10 < 3;
    const calories = violates ? Math.round(baseCalories * 1.25) : Math.round(baseCalories * 1.02);
    const protein = violates ? Math.round(baseProtein * 0.75) : Math.round(baseProtein * 0.98);
    const fat = violates ? Math.round(baseFat * 1.2) : Math.round(baseFat * 1.01);
    const carb = violates ? Math.round(baseCarb * 1.15) : Math.round(baseCarb * 1.03);
    const sodium = violates ? Math.round(baseSodium * 1.35) : Math.round(baseSodium * 1.05);

    const day = String(1 + (i % 28)).padStart(2, '0');
    const date = `2024-03-${day}`;

    rows += `${patientId},${admissionNo},${dishNo},${dishName},${calories},${protein},${fat},${carb},${sodium},${date}\n`;
  }

  const dir = dirname(filename);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(filename, headers + rows, 'utf-8');
  console.log(`Generated: ${filename} (${count} records)`);
}

function generateDeliveryCSV(count: number, filename: string): void {
  const headers = '患者ID,住院号,送餐时间,签收状态,确认方式\n';
  let rows = '';

  // 故意少2条模拟漏送
  for (let i = 1; i <= count; i++) {
    // 跳过P003和P007模拟漏送
    if (i === 3 || i === 7) continue;

    const patientId = `P${String(i).padStart(5, '0')}`;
    const admissionNo = `A${String(10000 + i).padStart(5, '0')}`;
    const day = String(1 + (i % 28)).padStart(2, '0');
    const date = `2024-03-${day}`;

    // 95%正常签收，5%异常
    const status = i % 20 === 0 ? '未签收' : '已签收';
    const method = 'PDA';

    rows += `${patientId},${admissionNo},${date},${status},${method}\n`;
  }

  const dir = dirname(filename);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(filename, headers + rows, 'utf-8');
  console.log(`Generated: ${filename} (${count - 2} records, 2 missing for testing)`);
}

// 生成1000条测试数据
const DATA_COUNT = 1000;
const outDir = 'data/perf-test';

generateNutritionOrdersCSV(DATA_COUNT, `${outDir}/perf-nutrition-orders.csv`);
generateMealPlansCSV(DATA_COUNT, `${outDir}/perf-meal-plans.csv`);
generateDeliveryCSV(DATA_COUNT, `${outDir}/perf-delivery-confirms.csv`);

console.log('\nPerformance test data generation complete!');
console.log(`Total records per file: ${DATA_COUNT}`);
console.log(`Output directory: ${outDir}`);