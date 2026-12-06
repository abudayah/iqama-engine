import { describe, expect, it } from 'vitest';
import type { DailySchedule } from '../schedule/daily-schedule.interface';
import {
  explainPrayerAdjustment,
  formatPreviewConflicts,
  formatPreviewDays,
  formatScheduleDay,
  formatTime12h,
} from './mcp-formatters';

describe('mcp-formatters', () => {
  describe('formatTime12h', () => {
    it('formats midnight, noon, AM, and PM edge cases deterministically', () => {
      expect(formatTime12h('00:00')).toBe('12:00 AM');
      expect(formatTime12h('00:05')).toBe('12:05 AM');
      expect(formatTime12h('05:30')).toBe('5:30 AM');
      expect(formatTime12h('11:59')).toBe('11:59 AM');
      expect(formatTime12h('12:00')).toBe('12:00 PM');
      expect(formatTime12h('12:45')).toBe('12:45 PM');
      expect(formatTime12h('13:45')).toBe('1:45 PM');
      expect(formatTime12h('23:59')).toBe('11:59 PM');
    });

    it('returns non-HH:mm strings unchanged', () => {
      expect(formatTime12h('invalid')).toBe('invalid');
    });
  });

  describe('explainPrayerAdjustment', () => {
    it('explains Fajr conflict in plain English', () => {
      const msg = explainPrayerAdjustment(
        'fajr',
        {
          azan: '03:50',
          iqama: '03:55',
          iqama_clamped: true,
          iqama_conflict: true,
        },
        '04:45',
      );
      expect(msg).toContain('3:55 AM');
      expect(msg).toContain('4:45 AM');
      expect(msg).toContain('3 minutes after Azan');
    });

    it('explains Fajr sunrise clamp in plain English', () => {
      const msg = explainPrayerAdjustment(
        'fajr',
        { azan: '04:00', iqama: '04:15', iqama_clamped: true },
        '05:18',
      );
      expect(msg).toContain('4:15 AM');
      expect(msg).toContain('60 minutes before 5:18 AM sunrise');
    });

    it('explains non-Fajr min-gap clamp in plain English', () => {
      const msg = explainPrayerAdjustment('maghrib', {
        azan: '20:30',
        iqama: '20:35',
        iqama_clamped: true,
      });
      expect(msg).toContain('8:35 PM');
      expect(msg).toContain('3 minutes after Azan');
    });
  });

  describe('formatScheduleDay', () => {
    it('adds 12h clock fields for prayers, sunrise, hanafi asr, qiyam, and eid', () => {
      const day: DailySchedule = {
        date: '2027-03-10',
        timezone: 'America/Vancouver',
        hijri_date: 'Shawwal 1, 1448',
        hijri_day: 1,
        hijri_month: 10,
        day_of_week: 'Wednesday',
        is_dst: false,
        fajr: { azan: '05:10', iqama: '05:30' },
        sunrise: '06:35',
        dhuhr: { azan: '13:20', iqama: '13:45' },
        asr: { azan: '16:40', iqama: '17:00' },
        asr_hanafi: '17:25',
        maghrib: { azan: '19:10', iqama: '19:15' },
        isha: { azan: '20:30', iqama: '20:45' },
        qiyam_time: '00:00',
        eid_prayer_1: '07:30',
        eid_prayer_2: '09:00',
        metadata: { calculation_method: 'NorthAmerica', has_overrides: false },
      };

      const formatted = formatScheduleDay(day);
      expect(formatted.sunrise12h).toBe('6:35 AM');
      expect(formatted.asrHanafi12h).toBe('5:25 PM');
      expect(formatted.qiyamTime12h).toBe('12:00 AM');
      expect(formatted.eidPrayer1_12h).toBe('7:30 AM');
      expect(formatted.eidPrayer2_12h).toBe('9:00 AM');
      expect(formatted.prayers.dhuhr.iqama12h).toBe('1:45 PM');
    });
  });

  describe('preview formatters', () => {
    it('formats preview days and conflicts with 12h strings', () => {
      const days = formatPreviewDays([
        {
          date: '2027-01-01',
          day_of_week: 'Friday',
          prayers: {
            dhuhr: {
              azan: '12:15',
              current: { iqama: '13:45', clamped: false },
              proposed: { iqama: '13:40', clamped: false },
            },
          },
        },
      ]);
      expect(days[0].prayers['dhuhr']).toMatchObject({
        azan12h: '12:15 PM',
        currentIqama12h: '1:45 PM',
        proposedIqama12h: '1:40 PM',
        changed: true,
      });

      const conflicts = formatPreviewConflicts([
        {
          date: '2027-06-15',
          prayer: 'fajr',
          azan: '03:50',
          sunrise: '04:45',
          iqama: '03:55',
        },
      ]);
      expect(conflicts[0].iqama12h).toBe('3:55 AM');
      expect(conflicts[0].explanation).toContain('3:50 AM');
    });
  });
});
