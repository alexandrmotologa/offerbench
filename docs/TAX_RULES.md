# Deterministic Tax and Employer Cost Rules

All monetary values inside the domain engine are normalized to `EUR` using configurable workspace FX rates (`EUR`, `USD`, `MDL`, `RON`, `GBP`) before applying jurisdiction rules.

## 1. Moldova IT Park (`MD_IT_PARK`)

- Based on Law 77/2016 single tax payroll treatment for resident IT Park employees.
- Employee net salary equals gross salary (`employeeTaxes = 0`).
- Employer contribution is modeled as `max(grossMonthly * 0.07, 248)` EUR per month, reflecting the 7% single tax rate and the statutory minimum per-employee floor (30% of the national forecast average wage, rounded to 248 EUR/month).
- `employerCostMonthly = grossMonthly + employerTaxMonthly`.

## 2. Moldova Standard (`MD_STANDARD`)

- Employee medical insurance (`CNAM`): `9%` of gross monthly salary.
- Monthly personal exemption: `115` EUR (derived from annual personal allowance).
- Taxable income base: `max(0, grossMonthly - employeeMedical - 115)`.
- Personal income tax (`PIT`): `12%` of taxable base.
- Employee net monthly: `grossMonthly - employeeMedical - pit`.
- Employer social security (`CNAS`): `24%` of gross monthly salary.
- `employerCostMonthly = grossMonthly * 1.24`.

## 3. Romania Standard CIM (`RO_CIM`)

- Employee pension (`CAS`): `25%` of gross monthly salary.
- Employee health (`CASS`): `10%` of gross monthly salary.
- Taxable income base: `grossMonthly - cas - cass` (`65%` of gross).
- Personal income tax (`10%`): `6.5%` of gross monthly salary.
- Employee net monthly: `grossMonthly * 0.585`.
- Employer labor insurance contribution (`CAM`): `2.25%` of gross monthly salary.
- `employerCostMonthly = grossMonthly * 1.0225`.

## 4. Germany Tax Class I (`DE_CLASS_1`)

- Statutory employee social contributions (with monthly assessment ceilings):
  - Pension (`9.3%`) and unemployment (`1.3%`) capped at `8,050` EUR/month gross.
  - Health (`8.15%`) and nursing care (`2.4%`) capped at `5,512.50` EUR/month gross.
- Employer social contributions:
  - Pension (`9.3%`) and unemployment (`1.3%`) capped at `8,050` EUR/month gross.
  - Health (`8.15%`) and nursing care (`1.8%`) capped at `5,512.50` EUR/month gross.
- Annualized progressive income tax (`EStG` Tax Class I approximation):
  - `0%` up to `12,096` EUR annual taxable income (after employee social deduction).
  - Progressive zone 1 (`14%` to `24%`) from `12,096` to `17,443` EUR.
  - Progressive zone 2 (`24%` to `42%`) from `17,443` to `68,480` EUR.
  - `42%` bracket from `68,480` to `277,825` EUR, and `45%` above `277,825` EUR.
  - Solidarity surcharge (`5.5%` of income tax) applied only when annual income tax exceeds `19,950` EUR.

## 5. B2B Contractor (`CONTRACTOR_B2B`)

- `employerCostMonthly = grossInvoiceMonthly` (zero payroll surcharge).
- `employeeNetMonthly = grossInvoiceMonthly * (1 - contractorTaxReservePct / 100)` using a user-configurable reserve rate between `0%` and `60%` (default `15%`).

## 6. Bidirectional Binary Search

Given a target `netMonthly > 0`, the engine checks monotonicity over `[0, upperBound]` (doubling `upperBound` up to `1,000,000` EUR until `forward(upperBound).netMonthly >= targetNet`) and performs 60 binary-search iterations to converge within `0.01` EUR precision.
