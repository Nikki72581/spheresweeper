import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyDate, dayOffset, completedDates, dailyStats, dailyToOpen } from '../src/daily.ts';

test('UTC dates and leap day rollover', () => {
  assert.equal(dailyDate(new Date('2026-12-13T23:55:00-05:00')), '2026-12-14');
  assert.equal(dayOffset('2028-02-28', 1), '2028-02-29');
  assert.equal(dayOffset('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(completedDates(['2026-02-30', '2026-12-01', '2026-12-01', null]), ['2026-12-01']);
});

test('streaks are unique, tolerate today unfinished, and reset after a missed day', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-03', '2026-12-06', '2026-12-07', '2026-12-30'];
  const stats = dailyStats(dates, '2026-12-08');
  assert.equal(stats.total, 5);
  assert.equal(stats.current, 2);
  assert.equal(stats.longest, 3);
  assert.equal(stats.todayComplete, false);
  assert.equal(stats.calendar.length, 14);
  assert.equal(stats.calendar.at(-1).date, '2026-12-08');
  assert.equal(dailyStats(dates, '2026-12-09').current, 0);
  assert.equal(dailyStats([...dates, '2026-12-08'], '2026-12-08').current, 3);
});


test('an unfinished daily stays open past midnight UTC, for one day', () => {
  const only = (...dates) => (date) => dates.includes(date);
  assert.equal(dailyToOpen('2026-12-16', new Set(), only('2026-12-15')), '2026-12-15');
  assert.equal(dailyToOpen('2026-12-16', new Set(['2026-12-15']), only('2026-12-15')), '2026-12-16');
  assert.equal(dailyToOpen('2026-12-16', new Set(), only()), '2026-12-16');
  assert.equal(dailyToOpen('2026-12-17', new Set(), only('2026-12-15')), '2026-12-17');
});
