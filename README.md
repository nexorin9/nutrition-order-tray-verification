# 营养医嘱—配餐—送餐三重验证系统

营养医嘱与配餐执行的双向核查工具，覆盖「营养科医嘱 → 食堂配餐记录 → 患者送餐确认单」三重比对，自动检出营养成分偏差与漏送记录，辅助营养科/医务科主动核查配餐准确性。

## 核心模块

```
营养医嘱数据     食堂配餐记录     送餐确认单
   CSV/Excel        CSV/Excel      CSV/Excel
       │                │               │
       └────────────────┼───────────────┘
                        │
              ┌─────────▼─────────┐
              │  数据加载管理器    │
              │ (统一格式/日期解析)│
              └─────────┬─────────┘
                        │
              ┌─────────▼─────────┐
              │  三重验证引擎     │
              │ ① 医嘱 vs 配餐   │
              │ ② 配餐 vs 送餐   │
              │ ③ 综合评级       │
              └─────────┬─────────┘
                        │
         ┌──────────────┼──────────────┐
         │              │              │
    HTML报告        CSV导出       控制台摘要
  (可视化仪表盘)  (台账导出)    (合规率统计)
```

## 技术栈

- **运行时**：Node.js 18+
- **语言**：TypeScript
- **核心库**：
  - `xlsx` / `papaparse` — Excel/CSV 解析
  - `commander` — CLI 工具框架
  - `ejs` — HTML 报告模板引擎
  - `dotenv` — 环境变量管理

## 安装

```bash
npm install
npm run build
npm link   # 全局注册 CLI 命令（可选）
```

## 使用示例

### 执行三重验证

```bash
# 使用示例数据快速验证
nutrition-order-tray-verification verify \
  --nutrition  data/sample-nutrition-orders.csv \
  --meal-plan  data/sample-meal-plans.csv \
  --delivery   data/sample-delivery-confirms.csv \
  --rules      data/sample-nutrition-rules.json \
  --output     output/ \
  --format     all

# 仅输出统计摘要
nutrition-order-tray-verification stats \
  --nutrition  data/sample-nutrition-orders.csv \
  --meal-plan  data/sample-meal-plans.csv \
  --delivery   data/sample-delivery-confirms.csv

# 交互式引导
nutrition-order-tray-verification interactive
```

### 输出示例

```
验证完成
──────────────────────────────────────
总患者数：20 | 合规：15 | 违规：5
整体合规率：75.0%
漏送患者数：2

高发违规类型 TOP5：
1. 热量超标 (3次)
2. 低盐医嘱/含盐超标 (2次)
3. 送餐确认缺失 (2次)
──────────────────────────────────────
报告已生成：output/verification-20240115-143022.html
台账已导出：output/violations-20240115-143022.csv
```

## 配置说明

### 营养规则配置（data/sample-nutrition-rules.json）

```json
{
  "defaultTolerance": {
    "calories":      { "minPercent": -10, "maxPercent": 10 },
    "protein":       { "minPercent": -15, "maxPercent": 15 },
    "fat":           { "minPercent": -15, "maxPercent": 15 },
    "carbohydrates": { "minPercent": -15, "maxPercent": 15 },
    "sodium":        { "minPercent": -20, "maxPercent": 20 }
  },
  "dietTypes": {
    "低盐": { "sodium": { "minPercent": -30, "maxPercent": 5 } },
    "糖尿病": { "carbohydrates": { "minPercent": -20, "maxPercent": 5 } }
  }
}
```

### 字段映射配置（config/field-mapping.json）

当源数据字段名与默认不一致时，可通过映射配置适配：

```json
{
  "nutritionOrder": {
    "patientId": "病人ID",
    "calories": "热量(kcal)",
    "protein": "蛋白质(g)"
  }
}
```

## 输出说明

| 文件 | 说明 |
|------|------|
| `output/verification-*.html` | 可视化报告（含仪表盘、违规明细表、科室分布图） |
| `output/violations-*.csv` | 违规明细台账（可导入 Excel） |
| `output/stats-*.csv` | 统计摘要（合规率、各营养素超标率） |

## 示例数据

`data/` 目录下包含模拟测试数据：

| 文件 | 内容 |
|------|------|
| `sample-nutrition-orders.csv` | 20条营养科医嘱（含多科室、多饮食类型） |
| `sample-meal-plans.csv` | 20条食堂配餐记录（含部分超标数据） |
| `sample-delivery-confirms.csv` | 18条送餐确认（故意少2条，模拟漏送场景） |
| `sample-nutrition-rules.json` | 容差规则配置示例 |

## 项目结构

```
nutrition-order-tray-verification/
├── src/
│   ├── cli/
│   │   └── index.ts          # CLI 命令行工具（verify/stats/interactive）
│   ├── config/
│   │   └── config-manager.ts  # 配置文件加载管理器
│   ├── data-loader/
│   │   ├── index.ts           # 统一数据加载管理器入口
│   │   ├── nutrition-order-loader.ts  # 营养医嘱数据加载器
│   │   ├── meal-plan-loader.ts        # 食堂配餐记录加载器
│   │   └── delivery-confirm-loader.ts # 送餐确认记录加载器
│   ├── reports/
│   │   ├── html-reporter.ts   # HTML 报告生成器
│   │   └── csv-exporter.ts    # CSV 导出工具
│   ├── rules/
│   │   └── nutrition-rules.ts # 营养成分规则引擎
│   ├── utils/
│   │   ├── env.ts             # 环境变量管理
│   │   ├── logger.ts          # 日志系统
│   │   └── date-parser.ts     # 多语言日期格式解析
│   ├── verification/
│   │   ├── triple-verifier.ts  # 三重验证核心引擎
│   │   ├── violation-explainer.ts # 违规详情归因说明生成器
│   │   └── stats-calculator.ts   # 统计摘要计算器
│   └── index.ts               # 库导出入口
├── __tests__/                  # Jest 单元测试
│   ├── nutrition-rules.test.ts
│   └── triple-verifier.test.ts
├── bin/
│   └── cli.js                 # CLI 可执行入口
├── config/                     # 默认配置文件
│   ├── field-mapping.json     # 字段映射配置
│   ├── nutrition-rules.json   # 营养规则配置
│   └── violation-templates.json # 违规说明模板
├── data/                       # 示例数据
│   ├── sample-nutrition-orders.csv
│   ├── sample-meal-plans.csv
│   ├── sample-delivery-confirms.csv
│   └── sample-nutrition-rules.json
├── examples/                   # 使用示例脚本
├── templates/
│   └── report.ejs             # HTML 报告 EJS 模板
├── .env.example                # 环境变量示例
├── jest.config.js              # Jest 测试配置
├── tsconfig.json               # TypeScript 配置
└── package.json
```

## 示例脚本（examples/）

### 批量验证脚本（batch-verify.sh）

用于对多个日期的营养配餐数据进行批量验证：

```bash
# 给脚本添加执行权限
chmod +x examples/batch-verify.sh

# 创建批量数据目录并放置数据文件
mkdir -p data/batch

# 执行批量验证
./examples/batch-verify.sh
```

### 定时验证脚本（scheduled-verify.sh）

用于配合 cron 设定每日/每周自动执行营养配餐验证：

```bash
# 给脚本添加执行权限
chmod +x examples/scheduled-verify.sh

# 添加到 crontab（每天早上8点执行）
crontab -e
# 添加行：0 8 * * * /path/to/nutrition-order-tray-verification/examples/scheduled-verify.sh
```

## 常见问题

**Q: 数据文件字段名与默认不同怎么办？**
A: 创建 `config/field-mapping.json`，配置字段映射后通过 `--config config/field-mapping.json` 传入。

**Q: 日期格式解析失败？**
A: 支持 `YYYY-MM-DD`、`YYYY/MM/DD`、`DD/MM/YYYY`、`2024年1月15日` 等格式，确认数据中日期字段一致性。

**Q: 可以批量处理多个日期的数据吗？**
A: 可以，数据文件中包含多天记录时自动按日期分组对齐。

**Q: 如何执行自动化定时验证？**
A: 使用 `examples/scheduled-verify.sh` 脚本，配合 cron 实现每日/每周自动执行。

## 故障排查

| 错误 | 原因 | 解决方案 |
|------|------|----------|
| `File not found` | 文件路径不正确 | 检查路径是否存在，建议使用绝对路径 |
| `Missing required field` | 数据缺少必填字段 | 检查 CSV 表头，或配置字段映射 |
| `Date parse failed` | 日期格式不支持 | 统一日期格式为 `YYYY-MM-DD` |
| `No matching records` | 三路数据无共同患者 | 确认患者ID在三份文件中一致 |

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
