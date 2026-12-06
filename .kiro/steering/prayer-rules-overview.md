---
inclusion: fileMatch
fileMatchPattern: '{src/rules/**,src/adhan/**,src/iqama-rules/iqama-rules.seed.ts}'
---

# Prayer Time Calculation Rules — Overview

> **Rule system:** Iqama times come from admin-editable rules stored in the database (pipeline: base -> modifiers -> override -> fixed guardrails). See `iqama-rules-system.md` for the model, the five fixed rules, the admin API and the `iqama_clamped` field. This document describes the behaviour of the seed rules (the old `src/rules/*.rule.ts` functions, now removed, produced exactly the same times; the snapshot test guards them).

This document explains the Islamic prayer time (Iqama) calculation rules used in the iqama-engine. These rules transform raw astronomical prayer times (Azan) from the `adhan` library into congregation start times (Iqama) that are practical for the community.

## Azan Calculation Method

- **Through 2026**: NorthAmerica (ISNA, 15°/15°), Shafi'i Asr, and the historical `TwilightAngle` high-latitude rule. The legacy Summer Isha -6 minute period remains in 2026.
- **From 2027-01-01**: NorthAmerica (15°/15°), Shafi'i Asr, `MiddleOfTheNight` high-latitude rule, Fajr floor `03:15`, Dhuhr offset `+2` minutes, Maghrib offset `+1` minute, and Isha cap `23:00`.
- Per-prayer `notBefore` / `notAfter` bounds are inclusive local wall-clock times (`HH:mm`) in the masjid timezone. A bound clamps the computed Azan after its configured offset.
- The API exposes majority/Shafi'i Asr as `asr.azan` and also exposes Hanafi Asr as `asr_hanafi`.
- See `PRAYER_TIMES_GUIDE.md` for calculation background and references.

## Glossary

- **Azan**: The raw astronomical prayer time calculated by the `adhan` library
- **Iqama**: The congregation start time (when the prayer actually begins)
- **DST**: Daylight Saving Time (B.C. stopped clock changes after 2026-03-08; UTC-7 year-round, no rule depends on DST)
- **CeilingToNearest5**: Round up to the nearest 5-minute boundary (e.g., 20:31 → 20:35)
- **FloorToNearest5**: Round down to the nearest 5-minute boundary (e.g., 04:39 → 04:35). Used when rounding up would breach a P0 safety ceiling.
- **CeilingToNearest30**: Round up to the nearest 30-minute boundary (e.g., 15:20 → 15:30, 15:35 → 16:00)

## The Five Prayers

1. **Fajr** (Dawn) — Dynamic calculation with sunrise protection (supports admin overrides)
2. **Dhuhr** (Noon) — Fixed 13:45 year-round (Friday 13:40)
3. **Asr** (Afternoon) — Seasonal fixed times (4 changes per year)
4. **Maghrib** (Sunset) — Simple 5-minute offset
5. **Isha** (Night) — Seasonal scaling based on sunset time

Each prayer uses its own astronomical time for maximum accuracy, with Asr using simplified seasonal times for predictability.

## Where the rules live

Each prayer has one rule in the seed rule set (`src/iqama-rules/iqama-rules.seed.ts`, stored as `IqamaRuleVersion` version 1) and is evaluated by `src/iqama-rules/iqama-rules.evaluator.ts`. The fixed guardrails are in `src/rules/iqama-guardrail.ts`. The FR1-FR5 names below are the original requirement names.

## Rule Priority Guide

- P0: Admin Overrides – Highest priority. Direct overrides set by an admin for specific dates (e.g., Ramadan or special events) take full precedence. The admin is a trusted operator (Imam/masjid manager) who knows the Shariah requirements. The Fajr sunrise ceiling does not apply to the override itself, but the final guardrail (min gap 3 min after Azan; Fajr ≥ 60 min before sunrise) still clamps it and sets `iqama_clamped`.

- P1: Safety & Shariah Constraints – Applies to the **calculated path only** (not overrides). These are non-negotiable boundaries for automated calculations.
  - Example: Fajr Iqama must never overlap with Sunrise (enforced via Safe_Sunrise_Limit = Sunrise - 60 min).
  - Example: Iqama must be at least 3 minutes after Azan (hard guardrail on every path, including admin overrides; violations are raised to the first 5-min mark at or after Azan + 3 and flagged `iqama_clamped: true`).
  - Example: Fajr Iqama must end at least 60 min before sunrise, also for overrides (clamped and flagged the same way).
  - Example: Iqama must not exceed 75 minutes after Azan.

- P2: Seasonal & Calendar Rules – Primary calculation logic. These are the specific prayer rules (FR1–FR5) that dictate how a prayer behaves based on the date (e.g., Asr seasonal fixed times or the fixed Dhuhr time).

- P3: Formatting & Rounding – User Experience. Constraints like CeilingToNearest5 ensure the times are "clean" for the congregation. Applied after the primary time is determined but must still respect P1.

- P4: Default Fallbacks – The Safety Net. If a calculation fails or a specific seasonal rule isn't found, the system falls back to a safe default (e.g., Azan + 10 minutes).

- P5: UI/UX Enhancements – Presentation only. Lowest priority; affects how the time is labeled or displayed (e.g., renaming "Dhuhr" to "Friday"), but does not change the underlying time logic.

## General prayer rules

- P1: Iqama must be after azan at least by 3 minutes (final guardrail in `ScheduleBuilderService` via `rules/iqama-guardrail.ts`, applied after overrides).
- P1: Max_Delay between azan and Iqama = Azan + 75 min.

## Detailed Rule Descriptions

### Fajr (FR3) - Dynamic with Override Support

**Calculation**:

- P0: Admin Overrides — applied instead of FR3 calculation; rounded (P3), then the final guardrail (Azan+3 min floor; Fajr ≤ sunrise − 60 min) clamps it and sets `iqama_clamped`.
- P1: Safe_Sunrise_Limit = Sunrise - 60 min (safety boundary on the calculated path — Iqama must never encroach on sunrise)
- P2: Base_Target = min(Max_Delay, Safe_Sunrise_Limit)
- P2: If Base_Target < Azan + 10 min: Base_Target = Azan + 10 min (floor clamp, itself capped to P1)
- P3: Iqama = CeilingToNearest5(Base_Target)
  - If rounding up would breach Safe_Sunrise_Limit → FloorToNearest5(Safe_Sunrise_Limit) instead
  - Result is always a clean 5-minute boundary; P1 is never breached on the calculated path

**Weekly rule (FR3-W)**:

- Compute the per-day FR3 result for each day in the Friday→Thursday window.
- Take the **latest** per-day result as the candidate weekly time.
- Cap the candidate against the **minimum** Safe_Sunrise_Limit across all 7 days (string comparison on HH:mm).
  - If the cap lands on a non-5-min boundary → FloorToNearest5 of that limit.
  - This guarantees P1 is respected for every day in the week, not just the day with the latest sunrise.

**Admin Overrides (P0)**: Use overrides for fixed times during special periods (Ramadan, summer months). Override values are rounded (P3), then clamped by the final guardrail (`iqama_clamped: true` when changed).

### Dhuhr (FR2) - Fixed 13:45, Friday Jumu'ah adjustment

**Calculation**:

- P2: 1:45 PM (13:45) year-round — no DST detection

**Friday (Jumu'ah) rule**:

- The iqama column shows the **Khutbah start time**, which is 5 minutes before the actual prayer
- P2: Friday: 1:40 PM (`13:45 - 5 min`)
- P5: The UI renames the row label from "Dhuhr" to **"Friday"** on Fridays

### Asr (FR4) - Friday-anchored Seasonal Fixed Times

**Calculation** (the time only changes on the first Friday of the anchor month):

- Spring/Summer (Mar 15 → first Friday of Sep): 6:00 PM (18:00)
- Early Fall (first Friday of Sep → first Friday of Oct): 5:00 PM (17:00)
- Fall (first Friday of Oct → first Friday of Nov): 4:30 PM (16:30)
- Winter (first Friday of Nov → first Friday of Jan): 3:45 PM (15:45)
- Late Winter (first Friday of Jan → Mar 14): 4:00 PM (16:00)

The new time takes effect ON the anchor Friday (same day). The first Friday is
computed at runtime (`firstFridayDate`) so it is correct every year without code
edits; Mar 15 / Mar 14 are fixed calendar boundaries.

**Benefits**: Changes always land on Jumu'ah, easy to announce ("starting this
Friday…"), predictable for the congregation.

### Maghrib (FR1) - Simple Offset

**Calculation**: P2: Iqama = CeilingToNearest5(Azan + 5 min)

### Isha (FR5) - Seasonal Scaling

**Calculation**: Delay scales from 15 min (winter, Azan < 20:00) to 5 min (summer, Azan > 22:00) via linear interpolation over the 20:00→22:00 window, then rounded to the nearest 5-minute boundary.

**Rounding (P3)**: FloorToNearest5 is preferred to bring a late summer Isha time earlier. Falls back to CeilingToNearest5 only if flooring would leave less than 3 minutes after Azan (P1 minimum gap).

## Key Principles

### 1. Accuracy

Each day uses its own astronomical prayer times for maximum accuracy. Prayer times change gradually throughout the year following the sun's position.

### 2. Predictability

Iqama times balance accuracy with predictability:

- **Fajr**: Dynamic calculation with 5-minute rounding
- **Dhuhr**: Fixed time (13:45, Friday 13:40)
- **Asr**: Seasonal fixed times (only 4 changes per year)
- **Maghrib**: 5-minute rounding
- **Isha**: 5-minute rounding with seasonal scaling

This creates clean clock times that are easy to remember and announce.

### 3. Practicality

Rules balance religious requirements with practical concerns:

- **Fajr**: Protect sleep in summer, allow time for work commute in winter (use admin overrides for fixed times)
- **Dhuhr**: Fixed time regardless of astronomical noon
- **Asr**: Seasonal fixed times for easy scheduling (changes only 4 times per year)
- **Maghrib**: Quick start after sunset
- **Isha**: Avoid unreasonably late nights in summer

## Rule Execution Order

1. **Individual Prayer Rules** (FR1-FR5) — Calculate Iqama for each prayer based on that day's Azan
2. **Override Interception** (FR6) — Apply admin overrides if present
3. **Hard guardrails** — Iqama >= Azan + 3 min on every path; Fajr >= 60 min before sunrise; every Iqama on a 5-minute mark (rounded up, or down for FLOOR rules); a changed time sets `iqama_clamped: true`

## Admin Override System

### When to Use Overrides

**Fajr**:

- Ramadan: Fixed time for consistency during fasting month
- Summer months: Lock at specific time (e.g., 4:30 AM)
- Winter: Dynamic calculation usually works well

**Other Prayers**:

- Special events or community needs
- Testing or validation purposes

### How Overrides Work

1. Admin creates override via API
2. Override stored in database with date and prayer
3. System checks for overrides before applying calculation rules
4. If override exists, it's used instead of calculation
5. Critical rule: Iqama can never be earlier than Azan

**Override types**:

- **FIXED** — sets Iqama to an exact HH:mm time
- **OFFSET** — shifts Iqama by ±N minutes relative to Azan (range: -120 to +120, step 5). Negative offsets are supported in the UI but the backend still enforces Iqama ≥ Azan.

**Priority**: Override → Calculation Rule → Azan (minimum)

## When to Modify Rules

**DO modify** when:

- Community feedback indicates a rule is impractical
- Seasonal edge cases are discovered
- New requirements emerge (e.g., Ramadan adjustments)

**DO NOT modify** without:

- Testing across all seasons (summer/winter extremes)
- Consulting the requirements and design documents
- Updating property-based tests
- Ensuring the critical invariant: Iqama >= Azan

## Hijri Calendar Module

The `src/hijri-calendar/` module handles Islamic calendar features that extend the base schedule:

### Qiyam al-Layl (`qiyam_time`)

- Injected into `DailySchedule` on **Hijri days 20–29 of month 9 (Ramadan)** only.
- Day 30 is intentionally excluded (it is Eid eve, not a Qiyam night).
- The start time is stored per Hijri year in `QiyamConfig` and fetched once per `buildMonth` call.
- Field: `qiyam_time?: string` (HH:mm) on `DailySchedule`.

### Eid Prayer Times (`eid_prayer_1`, `eid_prayer_2`)

- Injected on the **astronomical Eid day** (1st Shawwal or 10th Dhul-Hijjah).
- Times come from `SpecialPrayer` records saved by the admin; fallback to 07:00 / 08:30 if none exist.
- Fields: `eid_prayer_1?: string`, `eid_prayer_2?: string` on `DailySchedule`.

### Moon Sighting Override

- Admins can override the Hijri month length (29 or 30 days) via `HijriCalendarController`.
- Affects which Gregorian date is treated as the 1st of the next month.
- Stored in `CalendarOverride` table.

### Friday (Jumu'ah) Rule Added

**Change**: Dhuhr iqama on Fridays shows the Khutbah start time (5 minutes before the actual prayer)

- Friday iqama: `13:40` year-round (was `13:45`; the old DST/standard split was removed)
- UI renames the Dhuhr row to "Friday" on Fridays
- Implemented as a FIXED_TIME rule with a Friday adjustment of -5 (`iqama-rules.seed.ts`) and in `PrayerTable.tsx`

### Asr Rule Simplified, then Friday-anchored

**Original**: Dynamic calculation with CeilingToNearest30(Azan + 15 min) — 13 changes/year.

**Then**: Plain seasonal fixed times (4 fixed calendar boundaries: Mar 15, Sep 16, Nov 16, Jan 16).

**Current**: Friday-anchored seasonal times. Each season begins on the **first
Friday** of its anchor month (Sep/Oct/Nov/Jan), so the Asr Iqama only ever
changes on a Jumu'ah. Mar 15 / Mar 14 remain fixed calendar boundaries. Times:
6:00 PM (spring/summer), 5:00 PM (early fall), 4:30 PM (fall), 3:45 PM (winter),
4:00 PM (late winter). Implemented as a SEASONAL rule with FIRST_FRIDAY segment starts (`iqama-rules.seed.ts`, `firstFriday()` in the evaluator).

### Fajr Rule Enhanced

**Changes**:

1. **P1 strictly enforced at every step on the calculated path** — Safe_Sunrise_Limit (Sunrise - 60 min) is now the hard ceiling applied after the floor clamp and after CeilingToNearest5 rounding. No calculated step can breach it.

2. **FloorToNearest5 on P1 breach** — When CeilingToNearest5 would push the result past Safe_Sunrise_Limit, the system floors down to the nearest 5-minute boundary instead of clamping to the raw limit minute. Result is always a clean 5-min boundary.

3. **Weekly cap uses minimum safeLimit across all 7 days** — The weekly fixed time is capped against the smallest Safe_Sunrise_Limit string across the entire Friday→Thursday window. This prevents a day mid-week with an early sunrise from being silently breached.

4. **Admin overrides (P0) are subject only to the final guardrail** — FIXED and OFFSET overrides for Fajr go through CeilingToNearest5 (P3) and then the final guardrail (Phase 0): Fajr must end ≥ 60 min before sunrise and every prayer ≥ Azan + 3 min.

- Implemented by the Fajr rule in `iqama-rules.seed.ts` (limits, rounding, weekly lock), the evaluator (`evaluateRule`), `override.service.ts` (`applyOverrides`) and `iqama-guardrail.ts`

### Isha Rounding Changed to FloorToNearest5

**Change**: Isha Iqama now prefers `FloorToNearest5` instead of `CeilingToNearest5`.

- **Reason**: In summer (Jun–Jul), Isha Azan is already late (~23:08–23:17). Rounding down brings the Iqama to the earliest clean 5-min boundary, making it more convenient for the congregation.
- **P0 safety net**: If flooring would leave less than 3 minutes between Azan and Iqama, the system falls back to `CeilingToNearest5`.
- **Example**: Azan `23:16` + 5 min gap = `23:21` → floor = `23:20` (gap 4 min ✓, ≥ 3). Old behaviour: `23:25`.
- **Winter unaffected**: In winter, Isha Azan is early (~18:00) with a 15-min gap, so floor and ceiling produce the same or very similar results.
- Implemented by the Isha rule in `iqama-rules.seed.ts` (SCALED_GAP, FLOOR 5, weekly lock) and the evaluator

### High Latitude Rule Added (TwilightAngle)

**Change**: Added `HighLatitudeRule.TwilightAngle` to the adhan adapter.

- **Problem**: At ~49.3°N, the 15° ISNA twilight angle is unreachable in June and July. Without a rule, the library returns an astronomically impossible Isha time (e.g. 23:50 in mid-June vs IslamicFinder's 23:07).
- **Fix**: `TwilightAngle` caps Fajr and Isha to the point where the angle is actually reachable, bringing summer Isha times within ~7–8 min of IslamicFinder.
- **Scope**: June and July only — all other months are unaffected.
- **Authority**: Aligns with FCNA guidance (13° for Canada) and IslamicFinder's observed behaviour.
- Implemented in `src/adhan/adhan.adapter.ts`

### Hijri Calendar Module Added

**New module**: `src/hijri-calendar/` — Ramadan, Eid, and Qiyam management

- `QiyamConfigService` — stores/retrieves Qiyam start time per Hijri year
- `CalendarOverrideService` — stores moon-sighting length overrides
- `HijriCalendarController` — REST endpoints for admin UI
- `ScheduleBuilderService` updated to inject `qiyam_time` and Eid prayer times

**See**: `PRAYER_TIMES_GUIDE.md` for complete documentation

## Testing Philosophy

Each rule should have:

1. **Unit tests** — Concrete examples with known inputs/outputs
2. **Property tests** — Invariants that must hold for all inputs
3. **Integration tests** — End-to-end API validation

### Critical Invariant

**Iqama must always be >= Azan** for all prayers. This is the most important correctness property.


## Multi-masjid ownership and schedule resolution

The engine's first tenant is Masjid al-Hidayah. Tenant-owned timetable inputs are IqamaRuleVersion, Override, SpecialPrayer (Eid prayer slots), and QiyamConfig. Every read, write, overlap check, preview, and schedule build for these records must include the authenticated masjid ID.

AdhanConfigVersion and AdhanConfigPeriod remain platform-wide calculation policy. CalendarOverride remains a platform-wide Hijri month-length decision. Partner administrators can read these governance decisions but cannot change them. Tenant coordinates and IANA timezone are read from the Masjid record; do not accept a tenant ID from request payloads or use the process timezone for prayer dates.

Public legacy schedule/Hijri routes continue to resolve to tenant 1. Partner schedule access resolves the tenant from the hashed API credential. Partner admin writes resolve it from the authenticated admin session, with CSRF validation. Schedule cache and in-flight keys must include tenant ID and global/tenant invalidation epochs.
