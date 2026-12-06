import { makeStack, defaultAdhanConfig, TEST_TZ } from '../iqama-rules/testing';
import type { RawPrayerTimes } from '../adhan/adhan.adapter';
import type { DailySchedule } from '../schedule/daily-schedule.interface';
import type { ScheduleBuilderService } from './schedule-builder.service';

const DATES = [
  '2027-01-01',
  '2027-05-21',
  '2027-06-15',
  '2027-07-18',
  '2027-12-21',
] as const;

/**
 * Published Coquitlam 2027 ISNA/UTC-7 reference times from
 * https://manaratislam.com/en/prayer-timetable/canada/british-columbia/coquitlam
 *
 * Values below apply the seeded timetable's Dhuhr +2, Maghrib +1,
 * Fajr >=03:15 and Isha <=23:00 rules to the published reference values.
 * A +/-2 minute tolerance accounts for the reference city's rounded location.
 */
const REFERENCE_TIMES: Record<
  (typeof DATES)[number],
  readonly [string, string, string, string, string, string]
> = {
  '2027-01-01': ['07:29', '09:06', '13:17', '15:06', '17:24', '19:01'],
  '2027-05-21': ['03:15', '05:20', '13:10', '17:20', '20:57', '23:00'],
  '2027-06-15': ['03:15', '05:05', '13:14', '17:30', '21:20', '23:00'],
  '2027-07-18': ['03:21', '05:25', '13:19', '17:31', '21:10', '23:00'],
  '2027-12-21': ['07:25', '09:04', '13:11', '14:58', '17:16', '18:53'],
};

function minutes(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

type WeeklyDay = { date: string; raw: RawPrayerTimes };

describe('Greater Vancouver unified 2027 timetable', () => {
  let builder: ScheduleBuilderService;
  const monthCache = new Map<string, DailySchedule[]>();

  beforeAll(async () => {
    const stack = await makeStack({ adhanConfig: true, unified2027: true });
    builder = stack.builder;
  });

  async function getDay(date: string) {
    const month = date.slice(0, 7);
    let schedules = monthCache.get(month);
    if (!schedules) {
      schedules = await builder.buildMonth(month);
      monthCache.set(month, schedules);
    }
    const schedule = schedules.find((entry) => entry.date === date);
    if (!schedule) throw new Error(`Missing schedule for ${date}`);
    return schedule;
  }

  it.each(DATES)(
    '%s keeps the configured Greater Vancouver Azan order, bounds and dual Asr output',
    async (date) => {
      const schedule = await getDay(date);
      const orderedTimes = [
        schedule.fajr.azan,
        schedule.sunrise,
        schedule.dhuhr.azan,
        schedule.asr.azan,
        schedule.maghrib.azan,
        schedule.isha.azan,
      ];

      for (let index = 0; index < orderedTimes.length - 1; index++) {
        expect(orderedTimes[index]).toMatch(/^\d{2}:\d{2}$/);
        expect(orderedTimes[index] < orderedTimes[index + 1]).toBe(true);
      }

      orderedTimes.forEach((actual, index) => {
        const reference = REFERENCE_TIMES[date][index];
        const difference = Math.abs(minutes(actual) - minutes(reference));
        // On July 18, the requested MiddleOfTheNight high-latitude rule plus
        // Fajr's 03:15 floor yields 03:15, six minutes earlier than this
        // public Coquitlam reference's 03:21. Keep that exception explicit.
        const allowedDifference = date === '2027-07-18' && index === 0 ? 6 : 2;
        if (difference > allowedDifference) {
          throw new Error(
            `${date} ${['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'][index]}: expected ${reference}, received ${actual} (${difference} min delta)`,
          );
        }
      });

      expect(schedule.fajr.azan >= '03:15').toBe(true);
      if (date === '2027-07-18') expect(schedule.fajr.azan).toBe('03:15');
      expect(schedule.isha.azan <= '23:00').toBe(true);
      expect(schedule.dhuhr.azan_customized).toBe(true);
      expect(schedule.maghrib.azan_customized).toBe(true);
      expect(schedule.asr_hanafi).toMatch(/^\d{2}:\d{2}$/);
      expect(schedule.asr_hanafi > schedule.asr.azan).toBe(true);
    },
  );

  it('marks Fajr customized when its configured floor clamps the calculated Azan', async () => {
    const schedule = await getDay('2027-06-15');
    expect(schedule.fajr.azan).toBe('03:15');
    expect(schedule.fajr.azan_customized).toBe(true);
  });

  it('uses resolved and clamped Fajr/Isha Azan times in the Friday–Thursday weekly window', () => {
    const config = defaultAdhanConfig(true);
    const weekly = (
      builder as unknown as {
        buildWeeklyContext: (
          date: string,
          timezone: string,
          adhanConfig: ReturnType<typeof defaultAdhanConfig>,
        ) => WeeklyDay[];
      }
    ).buildWeeklyContext('2027-06-15', TEST_TZ, config);

    expect(weekly).toHaveLength(7);
    expect(weekly[0].date).toBe('2027-06-11');
    expect(weekly[6].date).toBe('2027-06-17');
    for (const day of weekly) {
      expect(day.raw.fajr.format('HH:mm') >= '03:15').toBe(true);
      expect(day.raw.isha.format('HH:mm') <= '23:00').toBe(true);
    }
  });
});
