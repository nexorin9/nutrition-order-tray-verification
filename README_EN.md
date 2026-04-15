# Nutrition Order — Meal Planning — Delivery Triple Verification System

A bidirectional verification tool for nutrition orders and meal planning execution, covering triple comparison of "Nutrition Department Orders → Canteen Meal Planning Records → Patient Delivery Confirmation Forms". It automatically detects nutrition component deviations and missed delivery records, assisting the nutrition department/medical affairs department in proactively verifying meal planning accuracy.

## Core Modules

```
Nutrition Orders     Canteen Records      Delivery Confirms
   CSV/Excel            CSV/Excel            CSV/Excel
        │                   │                    │
        └───────────────────┼────────────────────┘
                            │
              ┌─────────────▼─────────────┐
              │    Data Loader Manager    │
              │ (Unified Format/Date Parse)│
              └─────────────┬─────────────┘
                            │
              ┌─────────────▼─────────────┐
              │    Triple Verification     │
              │      Engine               │
              │ ① Order vs Meal Plan     │
              │ ② Meal Plan vs Delivery  │
              │ ③ Comprehensive Rating   │
              └─────────────┬─────────────┘
                            │
         ┌──────────────────┼──────────────────┐
         │                  │                  │
    HTML Report         CSV Export      Console Summary
  (Visual Dashboard)  (Ledger Export) (Compliance Rate Stats)
```

## Tech Stack

- **Runtime**: Node.js 18+
- **Language**: TypeScript
- **Core Libraries**:
  - `xlsx` / `papaparse` — Excel/CSV parsing
  - `commander` — CLI tool framework
  - `ejs` — HTML report template engine
  - `dotenv` — Environment variable management

## Installation

```bash
npm install
npm run build
npm link   # Register CLI command globally (optional)
```

## Usage Examples

### Execute Triple Verification

```bash
# Quick verification with sample data
nutrition-order-tray-verification verify \
  --nutrition  data/sample-nutrition-orders.csv \
  --meal-plan  data/sample-meal-plans.csv \
  --delivery   data/sample-delivery-confirms.csv \
  --rules      data/sample-nutrition-rules.json \
  --output     output/ \
  --format     all

# Output statistics summary only
nutrition-order-tray-verification stats \
  --nutrition  data/sample-nutrition-orders.csv \
  --meal-plan  data/sample-meal-plans.csv \
  --delivery   data/sample-delivery-confirms.csv

# Interactive mode
nutrition-order-tray-verification interactive
```

### Output Example

```
Verification Complete
──────────────────────────────────────
Total Patients: 20 | Compliant: 15 | Non-Compliant: 5
Overall Compliance Rate: 75.0%
Missed Deliveries: 2

Top 5 Violation Types:
1. Calorie Over Limit (3 times)
2. Low-Salt Order / Sodium Over Limit (2 times)
3. Missing Delivery Confirmation (2 times)
──────────────────────────────────────
Report generated: output/verification-20240115-143022.html
Ledger exported: output/violations-20240115-143022.csv
```

## Configuration Guide

### Nutrition Rules Configuration (data/sample-nutrition-rules.json)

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

### Field Mapping Configuration (config/field-mapping.json)

When source data field names differ from the defaults, use mapping configuration to adapt:

```json
{
  "nutritionOrder": {
    "patientId": "病人ID",
    "calories": "热量(kcal)",
    "protein": "蛋白质(g)"
  }
}
```

## Output Guide

| File | Description |
|------|-------------|
| `output/verification-*.html` | Visual report (includes dashboard, violation details table, department distribution chart) |
| `output/violations-*.csv` | Violation details ledger (can be imported into Excel) |
| `output/stats-*.csv` | Statistics summary (compliance rate, nutrient over-limit rates) |

## Sample Data

`data/` directory contains mock test data:

| File | Content |
|------|---------|
| `sample-nutrition-orders.csv` | 20 nutrition department orders (multiple departments, diet types) |
| `sample-meal-plans.csv` | 20 canteen meal planning records (partial over-limit data) |
| `sample-delivery-confirms.csv` | 18 delivery confirmations (intentionally 2 less, simulating missed delivery scenario) |
| `sample-nutrition-rules.json` | Tolerance rules configuration example |

## Project Structure

```
nutrition-order-tray-verification/
├── src/
│   ├── cli/
│   │   └── index.ts          # CLI command tool (verify/stats/interactive)
│   ├── config/
│   │   └── config-manager.ts  # Configuration file loader manager
│   ├── data-loader/
│   │   ├── index.ts           # Unified data loader manager entry
│   │   ├── nutrition-order-loader.ts  # Nutrition order data loader
│   │   ├── meal-plan-loader.ts        # Canteen meal planning record loader
│   │   └── delivery-confirm-loader.ts # Delivery confirmation record loader
│   ├── reports/
│   │   ├── html-reporter.ts   # HTML report generator
│   │   └── csv-exporter.ts    # CSV export utility
│   ├── rules/
│   │   └── nutrition-rules.ts # Nutrition component rules engine
│   ├── utils/
│   │   ├── env.ts             # Environment variable management
│   │   ├── logger.ts          # Logging system
│   │   └── date-parser.ts     # Multi-language date format parser
│   ├── verification/
│   │   ├── triple-verifier.ts  # Triple verification core engine
│   │   ├── violation-explainer.ts # Violation details attribution generator
│   │   └── stats-calculator.ts   # Statistics summary calculator
│   └── index.ts               # Library export entry
├── __tests__/                  # Jest unit tests
│   ├── nutrition-rules.test.ts
│   └── triple-verifier.test.ts
├── bin/
│   └── cli.js                 # CLI executable entry
├── config/                     # Default configuration files
│   ├── field-mapping.json     # Field mapping configuration
│   ├── nutrition-rules.json   # Nutrition rules configuration
│   └── violation-templates.json # Violation description templates
├── data/                       # Sample data
│   ├── sample-nutrition-orders.csv
│   ├── sample-meal-plans.csv
│   ├── sample-delivery-confirms.csv
│   └── sample-nutrition-rules.json
├── examples/                   # Usage example scripts
├── templates/
│   └── report.ejs             # HTML report EJS template
├── .env.example                # Environment variables example
├── jest.config.js              # Jest test configuration
├── tsconfig.json               # TypeScript configuration
└── package.json
```

## Example Scripts (examples/)

### Batch Verification Script (batch-verify.sh)

Used for batch verification of nutrition meal planning data across multiple dates:

```bash
# Add execute permission to script
chmod +x examples/batch-verify.sh

# Create batch data directory and place data files
mkdir -p data/batch

# Execute batch verification
./examples/batch-verify.sh
```

### Scheduled Verification Script (scheduled-verify.sh)

Used with cron to set up daily/weekly automatic nutrition meal planning verification:

```bash
# Add execute permission to script
chmod +x examples/scheduled-verify.sh

# Add to crontab (execute at 8am daily)
crontab -e
# Add line: 0 8 * * * /path/to/nutrition-order-tray-verification/examples/scheduled-verify.sh
```

## FAQ

**Q: What if data file field names differ from the defaults?**
A: Create `config/field-mapping.json`, configure field mapping, then pass via `--config config/field-mapping.json`.

**Q: Date format parsing failed?**
A: Supports `YYYY-MM-DD`, `YYYY/MM/DD`, `DD/MM/YYYY`, `2024年1月15日` and other formats. Ensure date field consistency across your data.

**Q: Can I batch process data from multiple dates?**
A: Yes, when data files contain multi-day records, they are automatically grouped and aligned by date.

**Q: How to execute automated scheduled verification?**
A: Use the `examples/scheduled-verify.sh` script with cron for daily/weekly automatic execution.

## Troubleshooting

| Error | Cause | Solution |
|-------|-------|----------|
| `File not found` | Incorrect file path | Check if path exists, use absolute path recommended |
| `Missing required field` | Data missing required fields | Check CSV headers, or configure field mapping |
| `Date parse failed` | Unsupported date format | Standardize date format to `YYYY-MM-DD` |
| `No matching records` | No matching patients across three data sources | Confirm patient IDs are consistent across all three files |

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
