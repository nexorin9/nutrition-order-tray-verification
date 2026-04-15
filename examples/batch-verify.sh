#!/bin/bash
# 批量验证脚本示例
# 用于对多个日期的营养配餐数据进行批量验证

# 设置颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 配置参数
DATA_DIR="./data/batch"
OUTPUT_DIR="./output/batch"
RULES_FILE="./data/sample-nutrition-rules.json"

# 创建输出目录
mkdir -p "$OUTPUT_DIR"

echo "=========================================="
echo "营养配餐批量验证脚本"
echo "=========================================="

# 获取所有营养医嘱文件
NUTRITION_FILES=$(find "$DATA_DIR" -name "*nutrition*.csv" 2>/dev/null | sort)

if [ -z "$NUTRITION_FILES" ]; then
    echo -e "${YELLOW}警告：未找到营养医嘱数据文件${NC}"
    echo "请确保数据文件放在 $DATA_DIR 目录下"
    exit 0
fi

TOTAL=0
PASSED=0
FAILED=0

for NUTRITION_FILE in $NUTRITION_FILES; do
    TOTAL=$((TOTAL + 1))

    # 提取文件名（不含路径和扩展名）
    BASENAME=$(basename "$NUTRITION_FILE" .csv)

    # 构建对应的配餐和送餐文件路径
    MEAL_FILE="${DATA_DIR}/${BASENAME//nutrition/meal}.csv"
    DELIVERY_FILE="${DATA_DIR}/${BASENAME//nutrition/delivery}.csv"

    # 检查文件是否存在
    if [ ! -f "$MEAL_FILE" ]; then
        echo -e "${YELLOW}[跳过]${NC} $BASENAME - 配餐文件不存在: $MEAL_FILE"
        continue
    fi

    if [ ! -f "$DELIVERY_FILE" ]; then
        echo -e "${YELLOW}[跳过]${NC} $BASENAME - 送餐确认文件不存在: $DELIVERY_FILE"
        continue
    fi

    # 执行验证
    echo -e "\n${GREEN}[验证]${NC} $BASENAME"
    TIMESTAMP=$(date +%Y%m%d-%H%M%S)
    OUTPUT_FILE="${OUTPUT_DIR}/verification-${BASENAME}-${TIMESTAMP}.html"

    node dist/cli/index.js verify \
        --nutrition "$NUTRITION_FILE" \
        --meal-plan "$MEAL_FILE" \
        --delivery "$DELIVERY_FILE" \
        --rules "$RULES_FILE" \
        --output "$OUTPUT_DIR" \
        --format html \
        > "${OUTPUT_DIR}/log-${BASENAME}-${TIMESTAMP}.txt" 2>&1

    if [ $? -eq 0 ]; then
        echo -e "  ${GREEN}✓${NC} 验证完成 → $(basename "$OUTPUT_FILE")"
        PASSED=$((PASSED + 1))
    else
        echo -e "  ${RED}✗${NC} 验证失败"
        FAILED=$((FAILED + 1))
    fi
done

echo ""
echo "=========================================="
echo "批量验证完成"
echo "=========================================="
echo "总计: $TOTAL | 成功: $PASSED | 失败: $FAILED"
echo "输出目录: $OUTPUT_DIR"