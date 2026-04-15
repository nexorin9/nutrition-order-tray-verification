#!/bin/bash
# 定时验证脚本示例
# 配合 cron 使用，可设定每日/每周自动执行营养配餐验证
#
# 使用方法：
#   1. 确保脚本有执行权限：chmod +x examples/scheduled-verify.sh
#   2. 添加到 crontab：crontab -e
#   3. 添加定时任务，例如：
#      # 每天早上8点执行验证
#      0 8 * * * /path/to/nutrition-order-tray-verification/examples/scheduled-verify.sh
#
#      # 每周一早上7点执行验证
#      0 7 * * 1 /path/to/nutrition-order-tray-verification/examples/scheduled-verify.sh

# 报告邮件接收人（替换为实际邮箱）
REPORT_EMAIL="nutrition@example hospital.com"

# 配置参数
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
DATA_DIR="${PROJECT_DIR}/data/scheduled"
OUTPUT_DIR="${PROJECT_DIR}/output/scheduled"
RULES_FILE="${PROJECT_DIR}/data/sample-nutrition-rules.json"
LOG_DIR="${PROJECT_DIR}/logs"

# 创建必要目录
mkdir -p "$OUTPUT_DIR" "$LOG_DIR"

# 日志文件
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
LOG_FILE="${LOG_DIR}/scheduled-verify-${TIMESTAMP}.log"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

log_info() {
    log "${BLUE}[INFO]${NC} $1"
}

log_success() {
    log "${GREEN}[SUCCESS]${NC} $1"
}

log_error() {
    log "${RED}[ERROR]${NC} $1"
}

log_warn() {
    log "${YELLOW}[WARN]${NC} $1"
}

echo "========================================" | tee -a "$LOG_FILE"
echo "定时营养配餐验证 - $(date)" | tee -a "$LOG_FILE"
echo "========================================" | tee -a "$LOG_FILE"

# 检查数据文件
if [ ! -d "$DATA_DIR" ]; then
    log_warn "数据目录不存在: $DATA_DIR，将创建目录并退出"
    mkdir -p "$DATA_DIR"
    exit 0
fi

# 查找最新的数据文件
LATEST_NUTRITION=$(find "$DATA_DIR" -name "*nutrition*.csv" -type f | sort -r | head -n1)
LATEST_MEAL=$(find "$DATA_DIR" -name "*meal*.csv" -type f | sort -r | head -n1)
LATEST_DELIVERY=$(find "$DATA_DIR" -name "*delivery*.csv" -type f | sort -r | head -n1)

if [ -z "$LATEST_NUTRITION" ]; then
    log_warn "未找到营养医嘱数据文件"
    exit 0
fi

log_info "使用数据文件："
log_info "  营养医嘱: $(basename "$LATEST_NUTRITION")"
log_info "  配餐记录: $(basename "$LATEST_MEAL")"
log_info "  送餐确认: $(basename "$LATEST_DELIVERY")"

# 执行验证
OUTPUT_FILE="${OUTPUT_DIR}/scheduled-verification-${TIMESTAMP}.html"

log_info "开始验证..."

cd "$PROJECT_DIR" || exit 1

node dist/cli/index.js verify \
    --nutrition "${LATEST_NUTRITION}" \
    --meal-plan "${LATEST_MEAL}" \
    --delivery "${LATEST_DELIVERY}" \
    --rules "$RULES_FILE" \
    --output "$OUTPUT_DIR" \
    --format all \
    >> "$LOG_FILE" 2>&1

if [ $? -eq 0 ]; then
    log_success "验证完成！报告已生成：$(basename "$OUTPUT_FILE")"

    # 可选：发送邮件报告（需要配置邮件服务器）
    # mail -s "[营养配餐验证报告] $(date +%Y-%m-%d)" "$REPORT_EMAIL" < "$LOG_FILE"

    # 可选：清理旧日志（保留最近30天）
    find "$LOG_DIR" -name "scheduled-verify-*.log" -mtime +30 -delete
else
    log_error "验证执行失败，请检查日志：$LOG_FILE"
    exit 1
fi

echo "" | tee -a "$LOG_FILE"
log_info "定时验证任务完成"