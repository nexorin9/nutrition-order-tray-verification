/**
 * 性能测试脚本
 * 验证大数据量场景（1000+条记录）处理性能
 */
import { loadAllSync } from '../src/data-loader/index.js';
import { tripleVerify } from '../src/verification/triple-verifier.js';
import { computeStats } from '../src/verification/stats-calculator.js';
import { writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

// 性能测试配置
const DATA_COUNT = 1000;
const dataDir = 'data/perf-test';

// 性能指标收集
interface PerfMetrics {
  dataLoadingMs: number;
  verificationMs: number;
  statsMs: number;
  totalMs: number;
  memoryUsageMB: number;
  recordCount: number;
  violationCount: number;
  complianceRate: number;
}

function getMemoryUsageMB(): number {
  // Node.js process memory usage
  const usage = process.memoryUsage();
  return Math.round(usage.heapUsed / 1024 / 1024 * 100) / 100;
}

function runPerformanceTest(): PerfMetrics {
  console.log('=== 性能测试开始 ===');
  console.log(`测试数据量: ${DATA_COUNT} 条记录\n`);

  const startTotal = performance.now();
  const startMemory = getMemoryUsageMB();

  // 1. 数据加载阶段
  console.log('[1/3] 加载数据...');
  const loadStart = performance.now();
  const result = loadAllSync({
    nutritionOrderPath: `${dataDir}/perf-nutrition-orders.csv`,
    mealPlanPath: `${dataDir}/perf-meal-plans.csv`,
    deliveryConfirmPath: `${dataDir}/perf-delivery-confirms.csv`,
  });
  const loadEnd = performance.now();
  const dataLoadingMs = Math.round(loadEnd - loadStart);
  console.log(`  - 营养医嘱: ${result.counts.nutritionOrders} 条`);
  console.log(`  - 配餐记录: ${result.counts.mealPlans} 条`);
  console.log(`  - 送餐确认: ${result.counts.deliveryConfirms} 条`);
  console.log(`  - 耗时: ${dataLoadingMs} ms`);

  // 2. 验证阶段
  console.log('\n[2/3] 执行三重验证...');
  const verifyStart = performance.now();
  const verificationResults = tripleVerify(
    result.nutritionOrders,
    result.mealPlans,
    result.deliveryConfirms
  );
  const verifyEnd = performance.now();
  const verificationMs = Math.round(verifyEnd - verifyStart);
  console.log(`  - 验证记录数: ${verificationResults.length}`);
  console.log(`  - 违规记录数: ${verificationResults.filter(r => r.violations.length > 0).length}`);
  console.log(`  - 耗时: ${verificationMs} ms`);

  // 3. 统计阶段
  console.log('\n[3/3] 计算统计摘要...');
  const statsStart = performance.now();
  const stats = computeStats(verificationResults);
  const statsEnd = performance.now();
  const statsMs = Math.round(statsEnd - statsStart);
  console.log(`  - 耗时: ${statsMs} ms`);

  const endTotal = performance.now();
  const totalMs = Math.round(endTotal - startTotal);
  const endMemory = getMemoryUsageMB();
  const memoryUsageMB = Math.round((endMemory - startMemory) * 100) / 100;

  const metrics: PerfMetrics = {
    dataLoadingMs,
    verificationMs,
    statsMs,
    totalMs,
    memoryUsageMB: endMemory,
    recordCount: verificationResults.length,
    violationCount: verificationResults.filter(r => r.violations.length > 0).length,
    complianceRate: Math.round((1 - verificationResults.filter(r => r.violations.length > 0).length / verificationResults.length) * 10000) / 100,
  };

  return metrics;
}

function printReport(metrics: PerfMetrics): void {
  console.log('\n=== 性能测试报告 ===');
  console.log(`数据加载: ${metrics.dataLoadingMs} ms`);
  console.log(`验证引擎: ${metrics.verificationMs} ms`);
  console.log(`统计计算: ${metrics.statsMs} ms`);
  console.log(`总耗时:   ${metrics.totalMs} ms`);
  console.log(`内存占用: ${metrics.memoryUsageMB} MB`);
  console.log(`记录数:   ${metrics.recordCount}`);
  console.log(`违规数:   ${metrics.violationCount}`);
  console.log(`合规率:   ${metrics.complianceRate}%`);

  // 性能评估
  console.log('\n=== 性能评估 ===');
  if (metrics.totalMs < 2000) {
    console.log('✓ 优秀: 处理1000条记录在2秒内完成');
  } else if (metrics.totalMs < 5000) {
    console.log('△ 良好: 处理1000条记录在5秒内完成');
  } else if (metrics.totalMs < 10000) {
    console.log('✗ 一般: 处理1000条记录超过5秒，建议优化');
  } else {
    console.log('✗ 需优化: 处理1000条记录超过10秒');
  }

  // 吞吐量
  const throughput = Math.round(metrics.recordCount / (metrics.totalMs / 1000) * 100) / 100;
  console.log(`吞吐量: ${throughput} records/sec`);
}

// 性能测试结果输出到文件
function saveReport(metrics: PerfMetrics): void {
  const report = {
    timestamp: new Date().toISOString(),
    dataCount: DATA_COUNT,
    metrics,
    assessment: {
      totalTimeAcceptable: metrics.totalMs < 5000,
      memoryAcceptable: metrics.memoryUsageMB < 500,
      throughput: Math.round(metrics.recordCount / (metrics.totalMs / 1000) * 100) / 100,
    }
  };

  const outPath = 'logs/perf-test-result.json';
  const dir = dirname(outPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`\n性能报告已保存: ${outPath}`);
}

// 主执行
try {
  const metrics = runPerformanceTest();
  printReport(metrics);
  saveReport(metrics);
} catch (err) {
  console.error('性能测试失败:', err);
  process.exit(1);
}