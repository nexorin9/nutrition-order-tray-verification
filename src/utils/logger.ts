/**
 * 统一日志系统
 * 支持日志级别、日志文件写入、控制台彩色输出
 */

import { appendFileSync, existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { getLogLevel, getLogDir } from './env.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const MAGENTA = '\x1b[35m';
const GRAY = '\x1b[90m';

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: MAGENTA,
  info: CYAN,
  warn: YELLOW,
  error: RED,
};

function colorize(text: string, code: string): string {
  return `${code}${text}${RESET}`;
}

class Logger {
  private level: LogLevel;
  private logDir: string;
  private currentDate: string;

  constructor() {
    this.level = getLogLevel();
    this.logDir = getLogDir();
    this.currentDate = this.getDateString();

    // 确保日志目录存在
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }
  }

  private getDateString(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  }

  private getTimestamp(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  private formatMessage(level: LogLevel, message: string): string {
    const timestamp = this.getTimestamp();
    const levelStr = level.toUpperCase().padEnd(5, ' ');
    return `[${timestamp}] [${levelStr}] ${message}`;
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.level];
  }

  private writeToFile(message: string): void {
    try {
      const logFileName = `verification-${this.currentDate}.log`;
      const logFilePath = resolve(this.logDir, logFileName);
      appendFileSync(logFilePath, message + '\n', 'utf-8');
    } catch (err) {
      // 静默失败，不影响主流程
    }
  }

  private log(level: LogLevel, message: string, ...args: unknown[]): void {
    if (!this.shouldLog(level)) return;

    const fullMessage = args.length > 0 ? `${message} ${args.map(a => String(a)).join(' ')}` : message;
    const formattedMessage = this.formatMessage(level, fullMessage);

    // 控制台彩色输出
    const color = LEVEL_COLORS[level];
    const consoleMessage = level === 'error'
      ? `${colorize('✗ ', RED)}${colorize(formattedMessage, color)}`
      : level === 'warn'
        ? `${colorize('⚠ ', YELLOW)}${colorize(formattedMessage, color)}`
        : level === 'info'
          ? `${colorize('ℹ ', CYAN)}${colorize(formattedMessage, color)}`
          : colorize(formattedMessage, GRAY);

    console.log(consoleMessage);

    // 写入文件
    this.writeToFile(formattedMessage);
  }

  debug(message: string, ...args: unknown[]): void {
    this.log('debug', message, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    this.log('info', message, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    this.log('warn', message, ...args);
  }

  error(message: string, ...args: unknown[]): void {
    this.log('error', message, ...args);
  }

  // 便捷方法：记录函数入口
  enter(scope: string, funcName: string): void {
    this.debug(`[${scope}] → ${funcName}()`);
  }

  // 便捷方法：记录函数出口
  leave(scope: string, funcName: string, result?: unknown): void {
    if (result !== undefined) {
      this.debug(`[${scope}] ← ${funcName}() → ${JSON.stringify(result)}`);
    } else {
      this.debug(`[${scope}] ← ${funcName}()`);
    }
  }

  // 便捷方法：记录数据加载
  dataLoaded(dataType: string, count: number): void {
    this.info(`数据加载完成: ${dataType}, 共 ${count} 条记录`);
  }

  // 便捷方法：记录验证开始/结束
  verificationStart(total: number): void {
    this.info(`开始三重验证, 共 ${total} 条记录`);
  }

  verificationComplete(passed: number, failed: number): void {
    this.info(`验证完成: 合规 ${passed} 例, 违规 ${failed} 例`);
  }

  // 便捷方法：记录报告生成
  reportGenerated(filePath: string): void {
    this.info(`报告已生成: ${filePath}`);
  }

  // 便捷方法：记录错误及堆栈
  errorWithStack(err: Error, context?: string): void {
    const contextMsg = context ? `[${context}] ` : '';
    this.error(`${contextMsg}${err.message}`);
    this.debug(`Stack: ${err.stack}`);
  }
}

// 全局单一实例
export const logger = new Logger();

export default logger;