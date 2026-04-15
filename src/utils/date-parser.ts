/**
 * 多语言日期格式解析工具
 * 支持：
 *   - YYYY-MM-DD、YYYY/MM/DD（ISO 标准）
 *   - DD/MM/YYYY（欧式）
 *   - MM/DD/YYYY（美式）
 *   - 中文格式：2024年1月15日、2024年01月15日
 *   - Windows 格式：DD-MM-YYYY
 *   - ISO 8601 带时间：2024-01-15T08:30:00Z（取日期部分）
 */

export interface ParseResult {
  success: boolean;
  date: string | null;  // YYYY-MM-DD 格式，或 null（解析失败时）
  original: string;
  format?: string;       // 检测到的格式类型
}

/**
 * 解析中文日期格式：2024年1月15日、2024年01月15日
 */
export function parseChineseDate(raw: string): ParseResult {
  const original = raw.trim();

  if (!original) {
    return { success: false, date: null, original };
  }

  // 中文日期：2024年1月15日 或 2024年01月15日
  const cnMatch = original.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);
  if (cnMatch) {
    const [, y, m, d] = cnMatch;
    return {
      success: true,
      date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      original,
      format: 'chinese',
    };
  }

  return { success: false, date: null, original, format: undefined };
}

/**
 * 自动检测并解析多种日期格式
 * 优先级：ISO > Chinese > DD/MM/YYYY > MM/DD/YYYY
 */
export function parseFlexibleDate(raw: string): ParseResult {
  const original = raw.trim();

  if (!original) {
    return { success: false, date: null, original };
  }

  const s = original;

  // 1. ISO / YYYY-MM-DD 或 YYYY/MM/DD（支持时间部分）
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    // 防止 MM/DD/YYYY 被误判为 YYYY-MM-DD（通过数值范围判断）
    // 如果月份>12 或 日期>31，则不是 ISO 格式
    const month = parseInt(m, 10);
    const day = parseInt(d, 10);
    if (month <= 12 && day <= 31) {
      return {
        success: true,
        date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
        original,
        format: 'iso',
      };
    }
  }

  // 2. 中文日期：2024年1月15日
  const cnResult = parseChineseDate(original);
  if (cnResult.success) {
    return { ...cnResult, format: 'chinese' };
  }

  // 3. DD/MM/YYYY（欧式，仅当 / 分隔且第三段为 4 位年份时，且月份 <= 12）
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const month = parseInt(m, 10);
    const day = parseInt(d, 10);
    // 月份 > 12 则不是有效的 DD/MM/YYYY（实际为 MM/DD/YYYY）
    if (month <= 12 && day <= 31) {
      return {
        success: true,
        date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
        original,
        format: 'dd/mm/yyyy',
      };
    }
  }

  // 4. DD-MM-YYYY（Windows 格式，仅月份 <= 12 时有效）
  const dmyDashMatch = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dmyDashMatch) {
    const [, d, m, y] = dmyDashMatch;
    const month = parseInt(m, 10);
    const day = parseInt(d, 10);
    if (month <= 12 && day <= 31) {
      return {
        success: true,
        date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
        original,
        format: 'dd-mm-yyyy',
      };
    }
  }

  // 5. MM/DD/YYYY（美式，作为最后兜底）
  const mdyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdyMatch) {
    const [, m, d, y] = mdyMatch;
    return {
      success: true,
      date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      original,
      format: 'mm/dd/yyyy',
    };
  }

  return { success: false, date: null, original, format: undefined };
}

/**
 * 批量解析日期字符串数组
 */
export function parseDateArray(inputs: string[]): ParseResult[] {
  return inputs.map(parseFlexibleDate);
}

/**
 * 验证日期是否有效（防止 2024-02-30 这类无效日期）
 */
export function isValidDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12) return false;
  if (d < 1 || d > 31) return false;
  const daysInMonth = new Date(y, m, 0).getDate();
  return d <= daysInMonth;
}

/**
 * 增强版 parseFlexibleDate：增加日期有效性校验
 */
export function parseFlexibleDateStrict(raw: string): ParseResult {
  const result = parseFlexibleDate(raw);

  if (!result.success || !result.date) {
    return result;
  }

  const [y, m, d] = result.date.split('-').map(Number);
  if (!isValidDate(y, m, d)) {
    return { success: false, date: null, original: raw, format: result.format };
  }

  return result;
}
