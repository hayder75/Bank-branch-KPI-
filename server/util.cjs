// Pure date/split logic — mirrors src/utils/promiseEngine.ts (server-safe JS)
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function fromISODate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function todayISO() {
  return toISODate(new Date());
}
function isSunday(iso) {
  return fromISODate(iso).getDay() === 0;
}
function addDays(iso, n) {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}
function startOfWeek(iso) {
  const dow = fromISODate(iso).getDay();
  return addDays(iso, dow === 0 ? -6 : 1 - dow);
}
function endOfWeek(iso) {
  return addDays(startOfWeek(iso), 5);
}
function startOfMonth(iso) {
  return `${iso.slice(0, 7)}-01`;
}
function endOfMonth(iso) {
  const d = fromISODate(iso);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return `${iso.slice(0, 7)}-${String(last).padStart(2, '0')}`;
}
function eachDay(startISO, endISO) {
  const out = [];
  let cur = startISO;
  let guard = 0;
  while (cur <= endISO && guard < 500) { out.push(cur); cur = addDays(cur, 1); guard++; }
  return out;
}
function workingDaysBetween(startISO, endISO) {
  return eachDay(startISO, endISO).filter(d => !isSunday(d));
}
function resolvePeriodRange(anchorISO, periodType) {
  if (periodType === 'WEEKLY') return { startDate: startOfWeek(anchorISO), endDate: endOfWeek(anchorISO) };
  return { startDate: startOfMonth(anchorISO), endDate: endOfMonth(anchorISO) };
}
function derivePlanStatus(plan, today = todayISO()) {
  return today > plan.endDate ? 'Closed' : 'Open';
}
function roundMoney(v) {
  return Math.round(v / 1000) * 1000;
}

module.exports = {
  toISODate, fromISODate, todayISO, isSunday, addDays,
  startOfWeek, endOfWeek, startOfMonth, endOfMonth,
  eachDay, workingDaysBetween, resolvePeriodRange, derivePlanStatus, roundMoney,
};
