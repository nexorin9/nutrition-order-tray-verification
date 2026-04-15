import { Command } from 'commander';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync, mkdirSync } from 'fs';

import { loadAllSync, type DataLoaderConfig } from '../data-loader/index.js';
import { loadRulesFromJson } from '../rules/nutrition-rules.js';
import { tripleVerify } from '../verification/triple-verifier.js';
import { explainAllResults } from '../verification/violation-explainer.js';
import { computeStats, type VerificationStats } from '../verification/stats-calculator.js';
import { generateHtmlReportToFile } from '../reports/html-reporter.js';
import { exportViolationsToCsv, exportStatsToCsv } from '../reports/csv-exporter.js';
import { loadEnv, getEnv, getNutritionOrderPath, getMealPlanPath, getDeliveryConfirmPath, getRulesPath, getDefaultOutputDir } from '../utils/env.js';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── 加载环境变量 ─────────────────────────────────────────────────────────────

// 在 CLI 启动时自动加载 .env 文件
loadEnv();

// ─── 版本信息 ─────────────────────────────────────────────────────────────────

function getVersion(): string {
  const pkgPath = resolve(__dirname, '../../package.json');
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

// ─── 控制台美化 ──────────────────────────────────────────────────────────────

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const BG_RED = '\x1b[41m';
const BG_YELLOW = '\x1b[43m';
const BG_GREEN = '\x1b[42m';

function colorize(text: string, code: string): string {
  return `${code}${text}${RESET}`;
}

function success(text: string): string {
  return colorize(text, GREEN);
}

function warning(text: string): string {
  return colorize(text, YELLOW);
}

function error(text: string): string {
  return colorize(text, RED);
}

function info(text: string): string {
  return colorize(text, CYAN);
}

function bold(text: string): string {
  return colorize(text, BOLD);
}

// ─── 进度显示 ────────────────────────────────────────────────────────────────

let spinnerInterval: ReturnType<typeof setInterval> | null = null;
const spinnerChars = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

function startSpinner(message: string): void {
  let index = 0;
  spinnerInterval = setInterval(() => {
    const spin = spinnerChars[index % spinnerChars.length];
    process.stdout.write(`\r${spin} ${message}`);
    index++;
  }, 80);
}

function stopSpinner(): void {
  if (spinnerInterval) {
    clearInterval(spinnerInterval);
    spinnerInterval = null;
    process.stdout.write('\r');
  }
}

function printProgress(message: string): void {
  startSpinner(message);
}

function clearProgress(): void {
  stopSpinner();
}

// ─── 统计摘要格式化 ──────────────────────────────────────────────────────────

function formatStatsTable(stats: VerificationStats): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(bold('═══════════════════════════════════════════'));
  lines.push(bold('  营养配餐三重验证统计摘要'));
  lines.push(bold('═══════════════════════════════════════════'));
  lines.push('');

  // 整体统计
  lines.push(`  总记录数：    ${bold(stats.totalRecords.toString())}`);
  lines.push(`  违规记录数：  ${stats.violationRecords > 0 ? error(stats.violationRecords.toString()) : success(stats.violationRecords.toString())}`);
  lines.push(`  整体合规率：  ${formatComplianceRate(stats.complianceRate)}`);
  lines.push('');

  // 状态分布
  lines.push(bold('  状态分布：'));
  lines.push(`    ${success('● 合规')}  ${stats.statusStats.pass} 例`);
  lines.push(`    ${warning('● 轻微偏差')}  ${stats.statusStats.warn} 例`);
  lines.push(`    ${stats.statusStats.fail > 0 ? error('● 违规') : '● 违规'}  ${stats.statusStats.fail} 例`);
  lines.push('');

  // 严重程度
  lines.push(bold('  严重程度：'));
  lines.push(`    ${colorize('● 严重违规', RED)}  ${stats.severityStats.critical} 例`);
  lines.push(`    ${colorize('● 超出容差', YELLOW)}  ${stats.severityStats.error} 例`);
  lines.push(`    ${colorize('● 轻微偏差', CYAN)}  ${stats.severityStats.warn} 例`);
  lines.push('');

  // 送餐相关
  lines.push(bold('  送餐问题：'));
  lines.push(`    漏送：${stats.deliveryViolationStats.missingDelivery} 例`);
  lines.push(`    未确认：${stats.deliveryViolationStats.unconfirmedDelivery} 例`);
  lines.push('');

  // 营养素超标率
  if (stats.nutrientViolationRates.length > 0) {
    lines.push(bold('  营养素超标率：'));
    for (const n of stats.nutrientViolationRates) {
      const label = getNutrientLabel(n.nutrient);
      const rateStr = n.violationRate > 0 ? error(`${n.violationRate}%`) : success('0%');
      lines.push(`    ${label}：${rateStr} (${n.violationCount}/${n.totalChecked})`);
    }
    lines.push('');
  }

  // 科室分布
  if (stats.deptDistribution.length > 0) {
    lines.push(bold('  科室分布（按违规数排序）：'));
    for (const d of stats.deptDistribution.slice(0, 5)) {
      const rateStr = d.complianceRate >= 90 ? success(`${d.complianceRate}%`) : d.complianceRate >= 70 ? warning(`${d.complianceRate}%`) : error(`${d.complianceRate}%`);
      lines.push(`    ${d.department}：${rateStr} (违规${d.violationCount}/${d.patientCount})`);
    }
    lines.push('');
  }

  lines.push(bold('═══════════════════════════════════════════'));
  return lines.join('\n');
}

function getNutrientLabel(nutrient: string): string {
  const labels: Record<string, string> = {
    calories: '热量',
    protein: '蛋白质',
    fat: '脂肪',
    carbohydrate: '碳水',
    sodium: '盐',
  };
  return labels[nutrient] || nutrient;
}

function formatComplianceRate(rate: number): string {
  if (rate >= 90) return success(`${rate}%`);
  if (rate >= 70) return warning(`${rate}%`);
  return error(`${rate}%`);
}

// ─── 验证流程 ────────────────────────────────────────────────────────────────

interface VerifyOptions {
  nutrition: string;
  mealPlan: string;
  delivery: string;
  rules?: string;
  output: string;
  format: 'html' | 'csv' | 'all';
  json?: boolean;
}

async function runVerify(options: VerifyOptions): Promise<void> {
  const { nutrition, mealPlan, delivery, rules, output, format, json } = options;

  logger.enter('CLI', 'runVerify');
  printProgress('正在加载数据...');
  logger.info(`加载数据文件: nutrition=${nutrition}, mealPlan=${mealPlan}, delivery=${delivery}`);

  let nutritionRules;
  if (rules && existsSync(resolve(rules))) {
    nutritionRules = loadRulesFromJson(rules);
    logger.debug(`从配置文件加载规则: ${rules}`);
  } else {
    nutritionRules = undefined; // 使用默认规则
    logger.debug('使用内置默认规则');
  }

  // 加载数据
  const config: DataLoaderConfig = {
    nutritionOrderPath: nutrition,
    mealPlanPath: mealPlan,
    deliveryConfirmPath: delivery,
  };

  let loaderResult;
  try {
    loaderResult = loadAllSync(config);
    logger.dataLoaded('营养医嘱', loaderResult.counts.nutritionOrders);
    logger.dataLoaded('配餐记录', loaderResult.counts.mealPlans);
    logger.dataLoaded('送餐确认', loaderResult.counts.deliveryConfirms);
  } catch (err) {
    clearProgress();
    logger.errorWithStack(err instanceof Error ? err : new Error(String(err)), 'loadAllSync');
    console.error(error(`\n数据加载失败：${err instanceof Error ? err.message : String(err)}`));
    process.exit(1);
  }

  printProgress('正在执行三重验证...');
  logger.verificationStart(loaderResult.counts.nutritionOrders);

  // 执行验证
  const verificationResults = tripleVerify(
    loaderResult.nutritionOrders,
    loaderResult.mealPlans,
    loaderResult.deliveryConfirms
  );

  // 生成违规说明
  const explainResults = explainAllResults(verificationResults);

  // 计算统计
  const stats = computeStats(verificationResults);
  logger.verificationComplete(stats.statusStats.pass, stats.statusStats.fail + stats.statusStats.warn);

  clearProgress();

  // 输出统计摘要
  if (json) {
    console.log(JSON.stringify({
      counts: loaderResult.counts,
      stats,
    }, null, 2));
  } else {
    console.log(formatStatsTable(stats));
  }

  // 确保输出目录存在
  const outputDir = resolve(output);
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  // 生成报告
  const timestamp = getTimestamp();

  if (format === 'html' || format === 'all') {
    printProgress('正在生成HTML报告...');
    const htmlPath = resolve(outputDir, `verification-${timestamp}.html`);
    try {
      await generateHtmlReportToFile(verificationResults, stats, explainResults, htmlPath);
      logger.reportGenerated(htmlPath);
      console.log(success(`\n✓ HTML报告已生成：${htmlPath}`));
    } catch (err) {
      logger.errorWithStack(err instanceof Error ? err : new Error(String(err)), 'generateHtmlReport');
      console.error(error(`\n✗ HTML报告生成失败：${err instanceof Error ? err.message : String(err)}`));
    }
  }

  if (format === 'csv' || format === 'all') {
    printProgress('正在导出CSV...');
    try {
      const violationsCsvPath = resolve(outputDir, `violations-${timestamp}.csv`);
      const statsCsvPath = resolve(outputDir, `stats-${timestamp}.csv`);
      exportViolationsToCsv(verificationResults, violationsCsvPath);
      exportStatsToCsv(stats, statsCsvPath);
      logger.info(`CSV导出完成: violations=${violationsCsvPath}, stats=${statsCsvPath}`);
      console.log(success(`✓ CSV已导出：`));
      console.log(`    违规明细：${violationsCsvPath}`);
      console.log(`    统计摘要：${statsCsvPath}`);
    } catch (err) {
      logger.errorWithStack(err instanceof Error ? err : new Error(String(err)), 'exportCsv');
      console.error(error(`\n✗ CSV导出失败：${err instanceof Error ? err.message : String(err)}`));
    }
  }

  clearProgress();
  logger.leave('CLI', 'runVerify');
}

// ─── 统计流程 ────────────────────────────────────────────────────────────────

interface StatsOptions {
  nutrition: string;
  mealPlan: string;
  delivery: string;
  json?: boolean;
}

function runStats(options: StatsOptions): void {
  const { nutrition, mealPlan, delivery, json } = options;

  printProgress('正在加载数据...');

  const config: DataLoaderConfig = {
    nutritionOrderPath: nutrition,
    mealPlanPath: mealPlan,
    deliveryConfirmPath: delivery,
  };

  let loaderResult;
  try {
    loaderResult = loadAllSync(config);
  } catch (err) {
    clearProgress();
    console.error(error(`\n数据加载失败：${err instanceof Error ? err.message : String(err)}`));
    process.exit(1);
  }

  // 执行验证（仅获取统计）
  const verificationResults = tripleVerify(
    loaderResult.nutritionOrders,
    loaderResult.mealPlans,
    loaderResult.deliveryConfirms
  );

  const stats = computeStats(verificationResults);

  clearProgress();

  if (json) {
    console.log(JSON.stringify({
      counts: loaderResult.counts,
      stats,
    }, null, 2));
  } else {
    console.log(formatStatsTable(stats));
  }
}

// ─── 交互式流程 ─────────────────────────────────────────────────────────────

interface InteractiveAnswers {
  nutrition: string;
  mealPlan: string;
  delivery: string;
  rules: string;
  output: string;
  format: 'html' | 'csv' | 'all';
}

async function runInteractive(): Promise<void> {
  // 动态导入 inquirer（延迟加载）
  const { default: inquirer } = await import('inquirer');

  console.log(bold('\n═══════════════════════════════════════════'));
  console.log(bold('  营养配餐三重验证 - 交互式引导'));
  console.log(bold('═══════════════════════════════════════════'));
  console.log('');
  console.log('请依次输入数据文件路径（直接回车使用示例数据）');
  console.log('');

  const defaultDataDir = resolve(process.cwd(), 'data');

  const answers = await inquirer.prompt<InteractiveAnswers>([
    {
      type: 'input',
      name: 'nutrition',
      message: '营养科医嘱文件路径：',
      default: resolve(defaultDataDir, 'sample-nutrition-orders.csv'),
      validate: (input) => {
        if (!input) return true; // 允许空，使用默认值
        return existsSync(resolve(input)) ? true : '文件不存在';
      },
    },
    {
      type: 'input',
      name: 'mealPlan',
      message: '食堂配餐记录文件路径：',
      default: resolve(defaultDataDir, 'sample-meal-plans.csv'),
      validate: (input) => {
        if (!input) return true;
        return existsSync(resolve(input)) ? true : '文件不存在';
      },
    },
    {
      type: 'input',
      name: 'delivery',
      message: '送餐确认记录文件路径：',
      default: resolve(defaultDataDir, 'sample-delivery-confirms.csv'),
      validate: (input) => {
        if (!input) return true;
        return existsSync(resolve(input)) ? true : '文件不存在';
      },
    },
    {
      type: 'input',
      name: 'rules',
      message: '规则配置文件路径（可选）：',
      default: resolve(defaultDataDir, 'sample-nutrition-rules.json'),
      validate: (input) => {
        if (!input) return true; // 可选
        return existsSync(resolve(input)) ? true : '文件不存在';
      },
    },
    {
      type: 'input',
      name: 'output',
      message: '输出目录：',
      default: resolve(process.cwd(), 'output'),
    },
    {
      type: 'list',
      name: 'format',
      message: '输出格式：',
      choices: [
        { name: 'HTML报告', value: 'html' },
        { name: 'CSV导出', value: 'csv' },
        { name: 'HTML + CSV（全部）', value: 'all' },
      ],
      default: 'all',
    },
  ]);

  console.log('');
  console.log(info('开始验证...'));
  console.log('');

  await runVerify({
    nutrition: answers.nutrition,
    mealPlan: answers.mealPlan,
    delivery: answers.delivery,
    rules: answers.rules || undefined,
    output: answers.output,
    format: answers.format,
  });
}

// ─── 主程序 ──────────────────────────────────────────────────────────────────

export function createCli(): Command {
  const program = new Command();

  program
    .name('nutrition-order-tray-verification')
    .description('营养医嘱—配餐—送餐三重验证系统：对营养科医嘱、食堂配餐记录、患者实际送餐确认单进行三重验证，检测不符清单，输出HTML可视化报告。')
    .version(getVersion());

  // verify 命令
  program
    .command('verify')
    .description('执行完整三重验证流程')
    .option('-n, --nutrition <path>', '营养科医嘱文件路径（CSV/Excel/JSON），可使用 NUTRITION_ORDER_PATH 环境变量')
    .option('-m, --meal-plan <path>', '食堂配餐记录文件路径（CSV/Excel/JSON），可使用 MEAL_PLAN_PATH 环境变量')
    .option('-d, --delivery <path>', '送餐确认记录文件路径（CSV/Excel/JSON），可使用 DELIVERY_CONFIRM_PATH 环境变量')
    .option('-r, --rules <path>', '规则配置文件路径（可选，默认使用内置规则），可使用 RULES_PATH 环境变量')
    .option('-o, --output <dir>', '输出目录', getDefaultOutputDir())
    .option('-f, --format <type>', '输出格式：html/csv/all', 'all')
    .option('--json', '以JSON格式输出统计摘要')
    .action(async (options) => {
      try {
        // 优先使用命令行参数，其次使用环境变量
        const nutrition = options.nutrition || getNutritionOrderPath();
        const mealPlan = options.mealPlan || getMealPlanPath();
        const delivery = options.delivery || getDeliveryConfirmPath();
        const rules = options.rules || getRulesPath();

        // 检查必需参数
        if (!nutrition || !mealPlan || !delivery) {
          console.error(error('\n错误：缺少必需的数据文件路径。'));
          console.error(error('请通过命令行参数或环境变量提供：'));
          console.error(error('  -n, --nutrition  营养科医嘱文件路径'));
          console.error(error('  -m, --meal-plan  食堂配餐记录文件路径'));
          console.error(error('  -d, --delivery   送餐确认记录文件路径'));
          console.error(error('\n或设置环境变量：'));
          console.error(error('  NUTRITION_ORDER_PATH'));
          console.error(error('  MEAL_PLAN_PATH'));
          console.error(error('  DELIVERY_CONFIRM_PATH'));
          process.exit(1);
        }

        await runVerify({
          nutrition,
          mealPlan,
          delivery,
          rules,
          output: options.output,
          format: options.format as 'html' | 'csv' | 'all',
          json: options.json,
        });
      } catch (err) {
        console.error(error(`\n验证失败：${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
      }
    });

  // stats 命令
  program
    .command('stats')
    .description('仅输出统计摘要，不生成报告')
    .option('-n, --nutrition <path>', '营养科医嘱文件路径，可使用 NUTRITION_ORDER_PATH 环境变量')
    .option('-m, --meal-plan <path>', '食堂配餐记录文件路径，可使用 MEAL_PLAN_PATH 环境变量')
    .option('-d, --delivery <path>', '送餐确认记录文件路径，可使用 DELIVERY_CONFIRM_PATH 环境变量')
    .option('--json', '以JSON格式输出')
    .action((options) => {
      try {
        // 优先使用命令行参数，其次使用环境变量
        const nutrition = options.nutrition || getNutritionOrderPath();
        const mealPlan = options.mealPlan || getMealPlanPath();
        const delivery = options.delivery || getDeliveryConfirmPath();

        // 检查必需参数
        if (!nutrition || !mealPlan || !delivery) {
          console.error(error('\n错误：缺少必需的数据文件路径。'));
          console.error(error('请通过命令行参数或环境变量提供：'));
          console.error(error('  -n, --nutrition  营养科医嘱文件路径'));
          console.error(error('  -m, --meal-plan  食堂配餐记录文件路径'));
          console.error(error('  -d, --delivery   送餐确认记录文件路径'));
          console.error(error('\n或设置环境变量：'));
          console.error(error('  NUTRITION_ORDER_PATH'));
          console.error(error('  MEAL_PLAN_PATH'));
          console.error(error('  DELIVERY_CONFIRM_PATH'));
          process.exit(1);
        }

        runStats({
          nutrition,
          mealPlan,
          delivery,
          json: options.json,
        });
      } catch (err) {
        console.error(error(`\n统计失败：${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
      }
    });

  // interactive 命令
  program
    .command('interactive')
    .description('交互式引导输入文件路径')
    .action(async () => {
      try {
        await runInteractive();
      } catch (err) {
        if (err instanceof Error && err.message.includes('inquirer')) {
          console.error(error('\n交互模式需要安装 inquirer：npm install inquirer'));
          process.exit(1);
        }
        console.error(error(`\n交互失败：${err instanceof Error ? err.message : String(err)}`));
        process.exit(1);
      }
    });

  return program;
}

// ─── 工具函数 ────────────────────────────────────────────────────────────────

function getTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

// ─── 入口点 ──────────────────────────────────────────────────────────────────

export function run(): void {
  const program = createCli();
  program.parse(process.argv);
}
