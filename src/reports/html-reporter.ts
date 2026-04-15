import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import ejs from 'ejs';
import { NUTRIENT_LABELS } from '../rules/nutrition-rules.js';
import type { VerificationResult, Violation } from '../verification/triple-verifier.js';
import type { VerificationStats } from '../verification/stats-calculator.js';
import type { VerificationResultExplain } from '../verification/violation-explainer.js';

// ─── 类型定义 ──────────────────────────────────────────────────────────────────

/** 报告生成选项 */
export interface HtmlReporterOptions {
  /** 报告标题 */
  title?: string;
  /** 是否包含内联脚本（默认 true） */
  inlineScripts?: boolean;
}

/** 报告数据（传递给模板） */
export interface ReportData {
  /** 报告生成日期 */
  reportDate: string;
  /** 时间戳（用于文件名前缀） */
  timestamp: string;
  /** 所有验证结果（含违规明细） */
  results: VerificationResult[];
  /** 统计汇总 */
  stats: VerificationStats;
  /** 违规归因说明 */
  explainResults: VerificationResultExplain[];
  /** 合规率仪表盘 class */
  complianceCardClass: string;
  /** 合规率圆环 SVG class */
  complianceRingClass: string;
  /** 合规率圆环 stroke-dashoffset 值 */
  complianceRingOffset: number;
  /** 营养素标签映射（模板需要） */
  NUTRIENT_LABELS: typeof NUTRIENT_LABELS;
}

// ─── 工具函数 ──────────────────────────────────────────────────────────────────

/** 生成报告时间戳（格式：YYYYMMDD-HHMMSS） */
function getTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

/** 计算合规率环的 stroke-dashoffset（SVG 圆环） */
function computeRingOffset(complianceRate: number): number {
  // 圆半径 r=32 → 周长 = 2π × 32 ≈ 201.06
  const circumference = 2 * Math.PI * 32;
  const filled = (complianceRate / 100) * circumference;
  return circumference - filled;
}

/** 合规率卡片配色 */
function getComplianceCardClass(complianceRate: number): string {
  if (complianceRate >= 90) return 'success';
  if (complianceRate >= 70) return 'warning';
  return 'danger';
}

/** 合规率圆环配色 */
function getComplianceRingClass(complianceRate: number): string {
  if (complianceRate >= 90) return '';
  if (complianceRate >= 70) return 'warn';
  return 'danger';
}

// ─── 模板渲染 ─────────────────────────────────────────────────────────────────

/**
 * 加载 EJS 模板文件
 */
function loadTemplate(templatePath: string): string {
  return readFileSync(resolve(templatePath), 'utf-8');
}

/**
 * 渲染 EJS 模板
 */
async function renderEjs(templateStr: string, data: ReportData): Promise<string> {
  return ejs.render(templateStr, data, {
    // 本地文件 include（安全：仅限 templates/ 目录）
    views: [resolve(process.cwd(), 'templates')],
  });
}

// ─── 报告生成器 ───────────────────────────────────────────────────────────────

/**
 * 将 VerificationResult 数组转换为便于模板使用的格式
 * 主要把 Violation[] 展平到顶层以便于表格渲染
 */
function flattenResultsForTemplate(results: VerificationResult[]): VerificationResult[] {
  // 直接返回，模板中通过嵌套循环处理
  return results;
}

// ─── 主导出函数 ───────────────────────────────────────────────────────────────

/**
 * 生成 HTML 报告。
 *
 * @param verificationResults  验证结果数组（来自 tripleVerify）
 * @param stats                 统计汇总（来自 computeStats）
 * @param explainResults        违规归因说明数组（来自 explainAllResults）
 * @param options               报告选项
 * @returns HTML 字符串
 */
export async function generateHtmlReport(
  verificationResults: VerificationResult[],
  stats: VerificationStats,
  explainResults: VerificationResultExplain[],
  options: HtmlReporterOptions = {},
): Promise<string> {
  const { title = '营养配餐三重验证报告' } = options;

  const now = new Date();
  const reportDate = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  const reportData: ReportData = {
    reportDate,
    timestamp: getTimestamp(),
    results: flattenResultsForTemplate(verificationResults),
    stats,
    explainResults,
    complianceCardClass: getComplianceCardClass(stats.complianceRate),
    complianceRingClass: getComplianceRingClass(stats.complianceRate),
    complianceRingOffset: computeRingOffset(stats.complianceRate),
    NUTRIENT_LABELS,
  };

  // 加载模板
  const templatePath = resolve(process.cwd(), 'templates', 'report.ejs');
  const templateStr = loadTemplate(templatePath);

  // 渲染
  const html = await renderEjs(templateStr, reportData);
  return html;
}

/**
 * 生成 HTML 报告（同步版本，使用 renderFile Promise 包装）
 */
export function generateHtmlReportSync(
  verificationResults: VerificationResult[],
  stats: VerificationStats,
  explainResults: VerificationResultExplain[],
  options: HtmlReporterOptions = {},
): string {
  const now = new Date();
  const reportDate = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  const reportData: ReportData = {
    reportDate,
    timestamp: getTimestamp(),
    results: flattenResultsForTemplate(verificationResults),
    stats,
    explainResults,
    complianceCardClass: getComplianceCardClass(stats.complianceRate),
    complianceRingClass: getComplianceRingClass(stats.complianceRate),
    complianceRingOffset: computeRingOffset(stats.complianceRate),
    NUTRIENT_LABELS,
  };

  const templatePath = resolve(process.cwd(), 'templates', 'report.ejs');
  // renderFile 返回 Promise，手动用 fs 读模板再用 render 同步方式
  const templateStr = readFileSync(templatePath, 'utf-8');
  return ejs.render(templateStr, reportData);
}

/**
 * 生成报告并写入文件。
 */
export async function generateHtmlReportToFile(
  verificationResults: VerificationResult[],
  stats: VerificationStats,
  explainResults: VerificationResultExplain[],
  outputPath: string,
  options: HtmlReporterOptions = {},
): Promise<void> {
  const { writeFileSync } = await import('fs');
  const html = await generateHtmlReport(verificationResults, stats, explainResults, options);
  writeFileSync(outputPath, html, 'utf-8');
}
