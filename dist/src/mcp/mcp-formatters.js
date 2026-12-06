"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatTime12h = formatTime12h;
exports.explainPrayerAdjustment = explainPrayerAdjustment;
exports.formatScheduleDay = formatScheduleDay;
exports.formatPreviewDays = formatPreviewDays;
exports.formatPreviewConflicts = formatPreviewConflicts;
const iqama_guardrail_1 = require("../rules/iqama-guardrail");
const iqama_rules_types_1 = require("../iqama-rules/iqama-rules.types");
const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
function formatTime12h(hhmm) {
    const match = TIME_24H_RE.exec(hhmm.trim());
    if (!match) {
        return hhmm;
    }
    const hour24 = Number(match[1]);
    const minute = match[2];
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${hour12}:${minute} ${period}`;
}
function explainPrayerAdjustment(prayer, entry, sunrise) {
    if (prayer === 'fajr' && entry.iqama_conflict) {
        const sunriseNote = sunrise
            ? ` (could not end at least 60 minutes before ${formatTime12h(sunrise)} sunrise)`
            : ' (sunrise protection limit could not be met)';
        return `Kept at ${formatTime12h(entry.iqama)} so Fajr stays at least 3 minutes after Azan${sunriseNote}.`;
    }
    if (!entry.iqama_clamped) {
        return undefined;
    }
    if (prayer === 'fajr' && sunrise) {
        const latestAllowed = Math.floor(((0, iqama_guardrail_1.toMin)(sunrise) - iqama_guardrail_1.FAJR_SUNRISE_BUFFER_MIN) / iqama_guardrail_1.IQAMA_STEP_MIN) *
            iqama_guardrail_1.IQAMA_STEP_MIN;
        if ((0, iqama_guardrail_1.toMin)(entry.iqama) <= latestAllowed) {
            return `Adjusted to ${formatTime12h(entry.iqama)} so Fajr ends at least 60 minutes before ${formatTime12h(sunrise)} sunrise.`;
        }
    }
    return `Adjusted to ${formatTime12h(entry.iqama)} to stay at least 3 minutes after Azan on a 5-minute mark.`;
}
function formatScheduleDay(day) {
    const prayers = {};
    for (const prayer of iqama_rules_types_1.PRAYER_NAMES) {
        const entry = day[prayer];
        const adjustedNote = explainPrayerAdjustment(prayer, entry, prayer === 'fajr' ? day.sunrise : undefined);
        prayers[prayer] = {
            azan: entry.azan,
            azan12h: formatTime12h(entry.azan),
            iqama: entry.iqama,
            iqama12h: formatTime12h(entry.iqama),
            ...(entry.azan_customized ? { azanCustomized: true } : {}),
            ...(adjustedNote ? { adjustedNote } : {}),
        };
    }
    return {
        date: day.date,
        dayOfWeek: day.day_of_week,
        hijriDate: day.hijri_date,
        hijriMonth: day.hijri_month,
        hijriDay: day.hijri_day,
        timezone: day.timezone,
        sunrise: day.sunrise,
        sunrise12h: formatTime12h(day.sunrise),
        asrHanafi: day.asr_hanafi,
        asrHanafi12h: formatTime12h(day.asr_hanafi),
        hasOverrides: day.metadata.has_overrides,
        calculationMethod: day.metadata.calculation_method,
        ...(day.qiyam_time
            ? {
                qiyamTime: day.qiyam_time,
                qiyamTime12h: formatTime12h(day.qiyam_time),
            }
            : {}),
        ...(day.eid_prayer_1
            ? {
                eidPrayer1: day.eid_prayer_1,
                eidPrayer1_12h: formatTime12h(day.eid_prayer_1),
            }
            : {}),
        ...(day.eid_prayer_2
            ? {
                eidPrayer2: day.eid_prayer_2,
                eidPrayer2_12h: formatTime12h(day.eid_prayer_2),
            }
            : {}),
        prayers,
    };
}
function formatPreviewDays(days) {
    return days.map((d) => {
        const formattedPrayers = {};
        for (const prayer of iqama_rules_types_1.PRAYER_NAMES) {
            const item = d.prayers[prayer];
            if (!item)
                continue;
            formattedPrayers[prayer] = {
                azan: item.azan,
                azan12h: formatTime12h(item.azan),
                currentIqama: item.current.iqama,
                currentIqama12h: formatTime12h(item.current.iqama),
                proposedIqama: item.proposed.iqama,
                proposedIqama12h: formatTime12h(item.proposed.iqama),
                changed: item.current.iqama !== item.proposed.iqama,
                ...(item.proposed.clamped
                    ? {
                        adjustedNote: prayer === 'fajr'
                            ? `Adjusted to ${formatTime12h(item.proposed.iqama)} by the sunrise or 3-minute Azan guardrail.`
                            : `Adjusted to ${formatTime12h(item.proposed.iqama)} to stay at least 3 minutes after Azan on a 5-minute mark.`,
                    }
                    : {}),
            };
        }
        return {
            date: d.date,
            dayOfWeek: d.day_of_week,
            prayers: formattedPrayers,
        };
    });
}
function formatPreviewConflicts(conflicts) {
    return conflicts.map((c) => ({
        date: c.date,
        prayer: c.prayer,
        azan: c.azan,
        azan12h: formatTime12h(c.azan),
        sunrise: c.sunrise,
        sunrise12h: formatTime12h(c.sunrise),
        iqama: c.iqama,
        iqama12h: formatTime12h(c.iqama),
        explanation: `On ${c.date}, Fajr is kept at ${formatTime12h(c.iqama)} so it remains at least 3 minutes after ${formatTime12h(c.azan)} Azan (cannot end 60 minutes before ${formatTime12h(c.sunrise)} sunrise).`,
    }));
}
//# sourceMappingURL=mcp-formatters.js.map