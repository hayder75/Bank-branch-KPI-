# Regional Director Dashboard Redesign — README

## Purpose

Recreate the dashboard shown in the reference image as a **Regional Director dashboard** inside the existing system.

The goal is to preserve the same **information hierarchy, cards, table structure, rankings, charts, colors, spacing, and overall dashboard composition**.

Do **not** copy the Awash Bank name, logo, or top branding/text from the reference. Use the application's own branding and Regional Director context.

---

# 1. Dashboard Structure

The dashboard consists of:

1. Five KPI cards across the top
2. A left column containing:
   - Summary Insights
   - Underperformance by Region
3. A large center Area Manager performance table
4. A right column containing:
   - Top 5 Area Managers — Below June
   - Top 5 Area Managers — Below Last Month
   - Below Performance Distribution donut charts
5. A bottom footer containing data/date/source information

The largest and most important component should be the **Area Manager performance table**.

---

# 2. Overall Visual Style

Use a clean professional banking/enterprise dashboard style.

### Main visual rules

- Background: very light gray / off-white
- Cards: white
- Card borders: thin light gray
- Corners: slightly rounded
- Primary color: dark navy blue
- June-related data: blue
- Last-month-related data: orange
- Negative / underperformance amounts: red or orange-red
- Text: dark gray / navy
- Secondary text: muted gray
- Tables: compact and information-dense
- Use consistent spacing and alignment throughout

The dashboard should feel like **one analytical workspace**, not a collection of unrelated cards.

---

# 3. Top KPI Cards

Create five cards in a single horizontal row.

## Card 1 — Total Branches

Label:

`TOTAL BRANCHES`

Value:

`1,010`

Use a bank/building-style icon.

No percentage or secondary metric is required.

---

## Card 2 — Below June

Label:

`BELOW JUNE`

Main value:

`470`

Percentage:

`47%`

Secondary text:

`OF TOTAL BRANCHES`

Use a chart/trend-style icon.

---

## Card 3 — Amount Below June

Label:

`AMOUNT BELOW JUNE`

Main value:

`(2,945,665)`

Unit:

`ETB`

Negative amount should be visually emphasized using red.

Use a money/coins/database-style icon.

---

## Card 4 — Below Last Month

Label:

`BELOW LAST MONTH`

Main value:

`559`

Percentage:

`55%`

Secondary text:

`OF TOTAL BRANCHES`

Use a calendar-style icon.

The main value should use the last-month highlight color, preferably orange.

---

## Card 5 — Amount Below Last Month

Label:

`AMOUNT BELOW LAST MONTH`

Main value:

`(3,410,588)`

Unit:

`ETB`

Use red/orange-red for the negative amount.

Use a money/coins/database-style icon.

---

# 4. Summary Insights

Create a card titled:

`SUMMARY INSIGHTS`

The card contains four separate insight rows.

Each row should have an icon on the left and explanatory text on the right.

### Insight 1

`559 branches (55%) are below their last month deposit position.`

### Insight 2

`The total amount below last month is ETB 3,410,588, which is 16% higher than below June.`

### Insight 3

`North West Region (NWR) shows the highest underperformance against last month (69%).`

### Insight 4

`Adama and West Regions have the highest amounts below both June and last month.`

Use simple analytical icons such as:

- trend/chart
- downward trend
- group/people
- pie/chart

---

# 5. Underperformance by Region

Create a card titled:

`UNDERPERFORMANCE BY REGION`

Use three columns:

- REGION
- % BELOW JUNE
- % BELOW LAST MONTH

Use horizontal progress bars for both percentage columns.

### Data

| Region | Below June | Below Last Month |
|---|---:|---:|
| NWR | 47% | 69% |
| North | 56% | 65% |
| West | 57% | 67% |
| Wolayita | 52% | 64% |
| Adama | 60% | 64% |
| SAA | 47% | 51% |
| EAA | 47% | 48% |
| East | 39% | 47% |
| SWR | 35% | 42% |
| NAA | 46% | 53% |
| South | 35% | 46% |
| Dessie | 24% | 44% |

### Bar colors

- June = blue
- Last Month = orange

The bars should be proportional to the actual percentages.

---

# 6. Main Area Manager Performance Table

This is the **largest component** on the dashboard.

Title:

`AREA MANAGERS BELOW JUNE AND LAST MONTH AS OF AUGUST 22, 2026`

Create a dense professional data table.

## Columns

1. Region
2. Area Manager
3. Total No. of Branches
4. Amount Below (ETB) — June
5. No. Branches Below — June
6. % Below Br. — June
7. Amount Below (ETB) — Last Month
8. No. Branches Below — Last Month
9. % Below Br. — Last Month

## Example data

| Region | Area Manager | Total Branches | Amount Below June | Branches Below June | % Below June | Amount Below Last Month | Branches Below Last Month | % Below Last Month |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Adama | mulukenas | 32 | (307,155) | 23 | 72% | (347,253) | 25 | 78% |
| Adama | RABIRADI | 30 | (59,388) | 18 | 60% | (76,608) | 20 | 67% |
| Adama | butaf | 30 | (80,643) | 14 | 47% | (104,063) | 16 | 53% |
| Dessie | Abdulrahman | 23 | (49,572) | 9 | 39% | (87,899) | 14 | 61% |
| Dessie | Eyobk | 23 | (5,988) | 2 | 9% | (26,397) | 6 | 26% |
| EAA | Mengistuen | 35 | (67,277) | 19 | 54% | (63,655) | 18 | 51% |
| EAA | Wakjirac | 34 | (213,246) | 17 | 50% | (140,345) | 15 | 44% |
| EAA | Tadioss | 35 | (117,097) | 13 | 37% | (201,270) | 15 | 43% |
| East | haymanotw | 32 | (219,347) | 15 | 47% | (226,649) | 15 | 47% |
| East | megersaab | 30 | (71,993) | 9 | 30% | (172,704) | 14 | 47% |
| NAA | Sisaya | 30 | (30,817) | 11 | 37% | (24,263) | 18 | 60% |
| NAA | ermiasd | 31 | (148,202) | 17 | 55% | (99,001) | 17 | 55% |
| NAA | tagegu | 30 | (35,803) | 14 | 47% | (28,524) | 18 | 60% |
| North | dagimw | 25 | (20,082) | 14 | 56% | (16,282) | 17 | 64% |
| North | Temesgent | 24 | (20,645) | 16 | 67% | (20,777) | 16 | 67% |
| NWR | aberhamt | 33 | (45,568) | 21 | 64% | (82,776) | 28 | 85% |
| NWR | biriiewa | 33 | (51,750) | 14 | 42% | (78,177) | 22 | 67% |
| SAA | Anaskaneam | 35 | (126,898) | 14 | 40% | (79,337) | 18 | 51% |
| SAA | Demelashg | 34 | (118,778) | 15 | 44% | (104,887) | 13 | 38% |
| SAA | Kindachemu | 35 | (162,985) | 20 | 57% | (132,737) | 19 | 54% |
| South | shamila | 33 | (112,572) | 10 | 30% | (216,108) | 19 | 58% |
| South | habtamau | 33 | (77,157) | 13 | 39% | (40,752) | 13 | 39% |
| South | Yonaste | 33 | (49,540) | 12 | 36% | (86,930) | 17 | 52% |
| SWR | yezgakhenke | 35 | (70,498) | 7 | 20% | (111,427) | 13 | 37% |
| SWR | misganawge | 36 | (182,767) | 18 | 50% | (314,042) | 25 | 69% |
| WAA | Roberam | 34 | (144,000) | 15 | 44% | (80,599) | 12 | 35% |
| WAA | sirayehun | 35 | (69,041) | 17 | 49% | (47,148) | 19 | 54% |
| WAA | Berhanu | 34 | (78,231) | 15 | 44% | (126,458) | 17 | 50% |
| West | Fayssau | 37 | (117,798) | 22 | 59% | (165,909) | 28 | 76% |
| West | aregawo | 36 | (38,932) | 21 | 58% | (28,401) | 21 | 58% |
| Wolayita | ephremm | 25 | (18,413) | 11 | 44% | (35,828) | 16 | 64% |
| Wolayita | dirshayef | 25 | (33,478) | 15 | 60% | (43,385) | 16 | 64% |

Negative amounts should use parentheses, e.g.:

`(307,155)`

These negative amounts should be visually highlighted.

## Total row

Add a dark navy TOTAL row at the bottom:

```text
TOTAL
1,010
(2,945,665)
470
47%
(3,410,588)
559
55%
```

Make the total row visually distinct from normal rows.

---

# 7. Top 5 Area Managers — Below June

Card title:

`TOP 5 AREA MANAGERS – BELOW JUNE`

Subtitle:

`(By Amount Below)`

### Data

| Rank | Area Manager / Region | Amount Below |
|---:|---|---:|
| 1 | mulukenas (Adama) | (307,155) |
| 2 | haymanotw (East) | (219,347) |
| 3 | Wakjirac (EAA) | (213,246) |
| 4 | misganawge (NWR) | (182,767) |
| 5 | Kindachemu (SAA) | (162,985) |

Add horizontal red bars showing the relative size of each negative amount.

Largest negative amount = longest bar.

---

# 8. Top 5 Area Managers — Below Last Month

Card title:

`TOP 5 AREA MANAGERS – BELOW LAST MONTH`

Subtitle:

`(By Amount Below)`

### Data

| Rank | Area Manager / Region | Amount Below |
|---:|---|---:|
| 1 | misganawge (NWR) | (314,042) |
| 2 | mulukenas (Adama) | (347,253) |
| 3 | haymanotw (East) | (226,649) |
| 4 | Tadioss (EAA) | (201,270) |
| 5 | Fayssau (West) | (165,909) |

Use orange horizontal bars.

Larger negative amount = longer bar.

---

# 9. Below Performance Distribution

Create a card titled:

`BELOW PERFORMANCE DISTRIBUTION (BY BRANCHES)`

Inside it, place two donut charts side by side.

---

## Donut Chart 1 — June

Center:

`470`

Secondary text:

`Branches`

Distribution:

| Range | Percentage | Branches |
|---|---:|---:|
| 0 - 25% | 19% | 90 |
| 26 - 50% | 31% | 148 |
| 51 - 75% | 33% | 155 |
| 76 - 100% | 27% | 127 |

Use four distinct shades/segments and a legend.

---

## Donut Chart 2 — Last Month

Center:

`559`

Secondary text:

`Branches`

Distribution:

| Range | Percentage | Branches |
|---|---:|---:|
| 0 - 25% | 6% | 60 |
| 26 - 50% | 29% | 163 |
| 51 - 75% | 34% | 190 |
| 76 - 100% | 21% | 116 |

Use four distinct segments and a legend.

---

# 10. Footer

Create a full-width dark navy footer.

Include:

`Note: Amounts in ETB`

and:

`Data as of August 22, 2026`

and:

`Source: Awash Bank IFB MIS`

IMPORTANT:

For the actual Regional Director system, do NOT use the Awash Bank source text. Replace it with the actual source/system name.

The date should also be dynamically generated from the application's data/reporting date rather than hard-coded when possible.

---

# 11. Recommended React Component Structure

Use a component hierarchy similar to:

```text
RegionalDirectorDashboard
│
├── KPIGrid
│   ├── TotalBranchesCard
│   ├── BelowJuneCard
│   ├── AmountBelowJuneCard
│   ├── BelowLastMonthCard
│   └── AmountBelowLastMonthCard
│
├── DashboardGrid
│
│   ├── LeftColumn
│   │   ├── SummaryInsights
│   │   └── UnderperformanceByRegion
│   │
│   ├── CenterColumn
│   │   └── AreaManagerPerformanceTable
│   │
│   └── RightColumn
│       ├── Top5BelowJune
│       ├── Top5BelowLastMonth
│       └── PerformanceDistribution
│           ├── JuneDonut
│           └── LastMonthDonut
│
└── DashboardFooter
```

---

# 12. Responsive Behavior

The reference is a desktop-first dashboard.

For large screens:

```text
[KPI] [KPI] [KPI] [KPI] [KPI]

[ LEFT ] [       MAIN TABLE       ] [ RIGHT ]
[ LEFT ] [       MAIN TABLE       ] [ RIGHT ]
```

For smaller screens:

1. KPI cards should wrap.
2. Left column should move above the table.
3. Main table should become horizontally scrollable rather than compressing all nine columns.
4. Right-side cards should move below the table.
5. Donut charts should stack vertically if necessary.

Do not destroy the table's readability just to make it fit the screen.

---

# 13. Data Architecture

Do not hard-code dashboard values directly inside visual components in the production implementation.

Prefer data objects such as:

```js
const dashboardSummary = {
  totalBranches: 1010,
  belowJune: 470,
  belowJunePercentage: 47,
  amountBelowJune: -2945665,
  belowLastMonth: 559,
  belowLastMonthPercentage: 55,
  amountBelowLastMonth: -3410588
};
```

Then use reusable components.

Example:

```js
const regionPerformance = [
  {
    region: "NWR",
    belowJune: 47,
    belowLastMonth: 69
  },
  ...
];
```

And:

```js
const areaManagerPerformance = [
  {
    region: "Adama",
    areaManager: "mulukenas",
    totalBranches: 32,
    june: {
      amountBelow: -307155,
      branchesBelow: 23,
      percentageBelow: 72
    },
    lastMonth: {
      amountBelow: -347253,
      branchesBelow: 25,
      percentageBelow: 78
    }
  },
  ...
];
```

This will make the dashboard easy to connect to the real backend/API later.

---

# 14. Important UX Requirement

The Regional Director should be able to understand the situation quickly.

The dashboard should answer these questions immediately:

### Overall

- How many branches are below target?
- What percentage of branches are affected?
- How much money is below the comparison period?

### Regional

- Which regions are performing worst?
- Which regions have deteriorated compared with last month?

### Area Manager

- Which Area Managers have the largest negative amounts?
- How many branches are underperforming under each Area Manager?
- What percentage of their branches are affected?

### Distribution

- Is underperformance concentrated in a small number of branches?
- Or is it widespread across most branches?

---

# 15. Final Design Principle

Do not simply copy the screenshot as a static page.

Recreate the **dashboard concept and visual hierarchy** as a functional Regional Director analytics dashboard:

**KPI summary → regional analysis → detailed Area Manager table → worst performers → performance distribution.**

The dashboard should be data-driven, reusable, responsive, and ready to connect to the real system API.
