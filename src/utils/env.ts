/**
 * 环境变量加载器
 * 支持从 .env 文件加载配置，并提供统一的配置访问接口
 */

import { resolve, isAbsolute } from 'path';
import { existsSync, readFileSync } from 'fs';

let envConfig: Record<string, string> = {};

/**
 * 加载 .env 文件
 * @param envPath - 可选的 .env 文件路径，默认为项目根目录的 .env
 */
export function loadEnv(envPath?: string): void {
  // 确定 .env 文件路径
  const defaultEnvPath = resolve(process.cwd(), '.env');
  const targetPath = envPath || defaultEnvPath;

  // 如果文件不存在，直接返回（不报错）
  if (!existsSync(targetPath)) {
    envConfig = {};
    return;
  }

  // 读取并解析 .env 文件
  try {
    const content = readFileSync(targetPath, 'utf-8');
    envConfig = parseEnvFile(content);
  } catch (err) {
    console.warn(`警告：无法读取 .env 文件: ${err instanceof Error ? err.message : String(err)}`);
    envConfig = {};
  }
}

/**
 * 解析 .env 文件内容
 */
function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split('\n');

  for (const line of lines) {
    // 去除首尾空白
    const trimmed = line.trim();

    // 跳过空行和注释
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    // 解析 KEY=VALUE 格式
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex > 0) {
      const key = trimmed.substring(0, eqIndex).trim();
      let value = trimmed.substring(eqIndex + 1).trim();

      // 去除引号
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }

      result[key] = value;
    }
  }

  return result;
}

/**
 * 获取环境变量值
 * @param key - 环境变量名称
 * @param defaultValue - 默认值（当变量不存在时返回）
 */
export function getEnv(key: string, defaultValue?: string): string | undefined {
  // 优先使用进程环境变量
  if (process.env[key] !== undefined) {
    return process.env[key];
  }

  // 其次使用 .env 文件中的值
  if (envConfig[key] !== undefined) {
    return envConfig[key];
  }

  // 返回默认值
  return defaultValue;
}

/**
 * 获取环境变量值（始终返回字符串或默认值）
 */
export function getEnvString(key: string, defaultValue: string): string {
  return getEnv(key, defaultValue) || defaultValue;
}

/**
 * 获取环境变量值作为数字
 */
export function getEnvNumber(key: string, defaultValue: number): number {
  const value = getEnv(key);
  if (value === undefined) {
    return defaultValue;
  }
  const num = Number(value);
  return isNaN(num) ? defaultValue : num;
}

/**
 * 获取环境变量值作为布尔值
 */
export function getEnvBoolean(key: string, defaultValue: boolean): boolean {
  const value = getEnv(key);
  if (value === undefined) {
    return defaultValue;
  }
  return value.toLowerCase() === 'true' || value === '1';
}

/**
 * 检查环境变量是否已设置
 */
export function hasEnv(key: string): boolean {
  return process.env[key] !== undefined || envConfig[key] !== undefined;
}

/**
 * 解析路径环境变量（支持相对路径和绝对路径）
 * @param key - 环境变量名称
 * @param defaultValue - 默认相对路径（基于 process.cwd()）
 */
export function resolveEnvPath(key: string, defaultRelativePath: string): string {
  const value = getEnv(key);
  if (!value) {
    return resolve(process.cwd(), defaultRelativePath);
  }
  // 如果是绝对路径直接返回，否则基于 cwd 解析
  return isAbsolute(value) ? value : resolve(process.cwd(), value);
}

// ══════════════════════════════════════════════════════════════
// 特定配置项的便捷访问函数
// ══════════════════════════════════════════════════════════════

/**
 * 获取营养科医嘱文件路径
 */
export function getNutritionOrderPath(): string | undefined {
  return getEnv('NUTRITION_ORDER_PATH');
}

/**
 * 获取食堂配餐记录文件路径
 */
export function getMealPlanPath(): string | undefined {
  return getEnv('MEAL_PLAN_PATH');
}

/**
 * 获取送餐确认记录文件路径
 */
export function getDeliveryConfirmPath(): string | undefined {
  return getEnv('DELIVERY_CONFIRM_PATH');
}

/**
 * 获取规则配置文件路径
 */
export function getRulesPath(): string | undefined {
  return getEnv('RULES_PATH');
}

/**
 * 获取配置目录路径
 */
export function getConfigDir(): string {
  return getEnvString('CONFIG_DIR', 'config');
}

/**
 * 获取默认输出目录
 */
export function getDefaultOutputDir(): string {
  return getEnvString('DEFAULT_OUTPUT_DIR', 'output');
}

/**
 * 获取日志级别
 */
export function getLogLevel(): 'debug' | 'info' | 'warn' | 'error' {
  const level = getEnv('LOG_LEVEL', 'info');
  if (level === 'debug' || level === 'info' || level === 'warn' || level === 'error') {
    return level;
  }
  return 'info';
}

/**
 * 获取日志目录
 */
export function getLogDir(): string {
  return getEnvString('LOG_DIR', 'logs');
}
