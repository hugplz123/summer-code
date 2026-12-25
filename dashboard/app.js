const $ = id => document.getElementById(id);
const fmt = (n, digits = 1) => n == null || !Number.isFinite(n)
  ? "—" : n.toLocaleString("zh-CN", { maximumFractionDigits: digits });
const fmtRatio = n => n == null || !Number.isFinite(Number(n))
  ? "—" : Number(n).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
const percent = n => n == null || !Number.isFinite(n) ? "—" : `${fmt(n * 100)}%`;
const percent2 = n => n == null || !Number.isFinite(n)
  ? "—" : `${n.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0);
const compactDate = date => String(date).replaceAll("-", "");
const shortDate = date => String(date).slice(5);
const DATA_TIMEZONE = "UTC+0";
const DISPLAY_TIME_ZONE =
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

function timeZoneOffsetLabel(date = new Date(), timeZone = DISPLAY_TIME_ZONE) {
  const offset = (
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  }).formatToParts(date).find(part => part.type === "timeZoneName")?.value
  || "GMT"
  ).replace("GMT", "UTC");
  if (offset === "UTC") return "UTC+0";
  return offset
    .replace(/^UTC([+-])0(\d):00$/, "UTC$1$2")
    .replace(/^UTC([+-])00:00$/, "UTC+0");
}

const DISPLAY_TIMEZONE_LABEL = timeZoneOffsetLabel();
const TIMEZONE_SCOPE =
  `${DISPLAY_TIMEZONE_LABEL} · ${DISPLAY_TIME_ZONE}`;

function utcHourDate(hour) {
  const text = String(hour ?? "").padStart(10, "0");
  if (!/^\d{10}$/.test(text)) return null;
  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(4, 6));
  const day = Number(text.slice(6, 8));
  const hourIndex = Number(text.slice(8, 10));
  const date = new Date(Date.UTC(year, month - 1, day, hourIndex));
  return Number.isNaN(date.getTime()) ? null : date;
}

function localDateParts(date, includeSeconds = false) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" } : {}),
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(
    parts
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value]),
  );
}

function localDateLabel(date) {
  const parts = localDateParts(date);
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : "—";
}

function hourLabel(hour) {
  const date = utcHourDate(hour);
  const parts = localDateParts(date);
  return parts
    ? `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${timeZoneOffsetLabel(date)}`
    : `${String(hour)} ${DISPLAY_TIMEZONE_LABEL}`;
}

function hourOnlyLabel(hour) {
  const date = utcHourDate(hour);
  const parts = localDateParts(date);
  return parts
    ? `${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${timeZoneOffsetLabel(date)}`
    : `${String(hour)} ${DISPLAY_TIMEZONE_LABEL}`;
}

function chartHourLabel(hour) {
  const date = utcHourDate(hour);
  const parts = localDateParts(date);
  return parts ? `${parts.month}-${parts.day} ${parts.hour}:00` : String(hour);
}

function localHourClockLabel(hour) {
  const parts = localDateParts(utcHourDate(hour));
  return parts ? `${parts.hour}:${parts.minute}` : String(hour).slice(-2);
}

function utcHourIndex(date, index) {
  return Number(`${compactDate(date)}${String(index).padStart(2, "0")}`);
}

function utcDateStringFromHour(hour) {
  const text = String(hour ?? "").padStart(10, "0");
  return /^\d{10}$/.test(text)
    ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
    : "";
}

function utcHourKeyFromDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return Number([
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
    String(date.getUTCHours()).padStart(2, "0"),
  ].join(""));
}

function localWallClockHourKey(localDate, localHour) {
  const [year, month, day] = String(localDate).split("-").map(Number);
  if (!year || !month || !day) return null;
  return utcHourKeyFromDate(new Date(year, month - 1, day, localHour));
}

function localDayRangeLabel(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  if (!year || !month || !day) return String(date);
  const start = new Date(Date.UTC(year, month - 1, day, 0));
  const end = new Date(Date.UTC(year, month - 1, day + 1, 0));
  const startParts = localDateParts(start);
  const endParts = localDateParts(end);
  if (!startParts || !endParts) return String(date);
  const startDate = `${startParts.year}-${startParts.month}-${startParts.day}`;
  const endDate = `${endParts.year}-${endParts.month}-${endParts.day}`;
  const range =
    `${startDate} ${startParts.hour}:00–${endDate} ${endParts.hour}:00`;
  return `${range} ${timeZoneOffsetLabel(start)}`;
}

function compactLocalDayRange(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  if (!year || !month || !day) return String(date);
  const startDate = new Date(Date.UTC(year, month - 1, day, 0));
  const endDate = new Date(Date.UTC(year, month - 1, day + 1, 0));
  const start = localDateParts(startDate);
  const end = localDateParts(endDate);
  if (!start || !end) return String(date);
  return `${start.month}-${start.day} ${start.hour}:00–`
    + `${end.month}-${end.day} ${end.hour}:00 ${timeZoneOffsetLabel(startDate)}`;
}

function localUtcDayStartShort(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  if (!year || !month || !day) return String(date);
  const parts = localDateParts(new Date(Date.UTC(year, month - 1, day, 0)));
  return parts ? `${parts.month}-${parts.day}` : shortDate(date);
}

function applyDisplayTimezoneLabels() {
  $("timezone-badge").textContent = `近 7 天 · ${TIMEZONE_SCOPE}`;
  $("date-label-text").textContent = `日期 · ${DISPLAY_TIMEZONE_LABEL}`;
  $("hour-label-text").textContent = `小时 · ${DISPLAY_TIMEZONE_LABEL}`;
  $("combined-trend-start-date-text").textContent =
    `开始日期 · 浏览器本地（${DISPLAY_TIMEZONE_LABEL}）`;
  $("combined-trend-end-date-text").textContent =
    `结束日期 · 浏览器本地（${DISPLAY_TIMEZONE_LABEL}）`;
  $("combined-trend-start-hour-text").textContent =
    `开始小时 · 浏览器本地（${DISPLAY_TIMEZONE_LABEL}）`;
  $("combined-trend-end-hour-text").textContent =
    `结束小时 · 浏览器本地（${DISPLAY_TIMEZONE_LABEL}）`;
  $("timezone-footer").textContent =
    `展示时间按浏览器本地时区（${TIMEZONE_SCOPE}）；UTC 小时仅用于数据存储。`;
  $("date").title = `按浏览器本地时区 ${TIMEZONE_SCOPE} 展示 UTC 数据日`;
  $("hour").title = `按浏览器本地时区 ${TIMEZONE_SCOPE} 展示小时`;
}

const expectedHoursPerDay = 24;
const MACHINE_POWER_FIELDS = [
  "machine_hour_peak_power_w",
  "machine_hour_peak_hour",
  "machine_hour_peak_ip",
  "machine_hour_peak_model",
  "machine_hour_peak_work_mode",
  "machine_hour_peak_hashrate_ths",
  "machine_hour_peak_ratio_w_per_th",
  "machine_hour_peak_temperature_c",
  "machine_hour_peak_rejected_rate",
  "machine_daily_avg_peak_power_w",
  "machine_daily_avg_peak_ip",
  "machine_daily_avg_peak_model",
  "machine_daily_avg_peak_work_mode",
  "machine_daily_avg_peak_valid_hours",
  "machine_daily_avg_peak_hour",
  "machine_daily_avg_peak_hashrate_ths",
  "machine_daily_avg_peak_ratio_w_per_th",
  "machine_daily_avg_peak_temperature_c",
  "machine_daily_avg_peak_rejected_rate",
  "warehouse_machine_avg_power_w",
  "machine_hour_sample_count",
];
const palette = ["#3f8273", "#557fa4", "#bd9147", "#937190", "#b56e55", "#72906d", "#80795f", "#5f8790"];
let catalog, sites = [], warehouses = [], dates = [], hours = [], currentRows = [];
let selectedDate, dayData, detailData, detailContext, detailSummaryRow;
let level = "template_rows";
let requestVersion = 0, dayRequestVersion = 0, trendMode = "daily";
let trendMetric = "ratio", environmentView = "environment";
let environmentMeasure = "temperature";
let trendState = null, humidityTrendState = null;
let loadFilter = "all";
let distributionWarehouseId = null;
let powerLimitFilter = "all", detailPowerLimitW = null;
let meterTrendState = null;
let meterTrendRequestVersion = 0;
let warehouseEnvironmentState = null;
let warehouseEnvironmentMeasure = "temperature";
let warehouseEnvironmentRequestVersion = 0;
let singleAnalysisMetric = "temperature";
let singleAnalysisMode = "hourly";
const singleAnalysisSelectedIds = new Set();
const singleAnalysisHiddenIds = new Set();
let singleAnalysisState = null;
let singleAnalysisRequestVersion = 0;
let singleAnalysisContextKey = "";
let singleAnalysisLoadingKey = "";
let singleAnalysisAutoSelectPending = false;
let singleAnalysisSevenDayState = null;
let singleAnalysisSevenDayLoadingKey = "";
let singleAnalysisSevenDayRequestVersion = 0;
let combinedTrendMode = "daily";
let combinedTrendScope = "site";
let combinedTrendWarehouseId = "";
let combinedTrendState = null;
let combinedTrendHoverIndex = null;
let combinedTrendRequestVersion = 0;
let detailDragState = null;
let coverageDialogRequestVersion = 0;
let coverageBadgeRequestVersion = 0;
let coverageDialogState = null;
let coverageDialogFilter = null;
const hourCache = new Map();
const dayTrendCache = new Map();
const combinedTrendSiteCache = new Map();
const coverageBadgeCache = new Map();
const singleAnalysisSummaryCache = new Map();
const detailSummaryCache = new Map();
const detailMachineCache = new Map();
const detailColumnOrder = {};
const detailSortState = {
  machine_rows: { key: "avg_power_w", direction: "desc" },
};

function iconize() {
  if (window.lucide) window.lucide.createIcons();
}

function calculationScopeHTML(text) {
  return `<span class="calculation-scope"><b>口径</b><span>${esc(text)}</span></span>`;
}

function calculationTextHTML(text) {
  const value = String(text ?? "");
  return value.startsWith("口径：")
    ? calculationScopeHTML(value.slice(3))
    : esc(value);
}

function metricNoteHTML(note, className = "metric-note") {
  const text = String(note ?? "");
  return `<div class="${className}${text.startsWith("口径：") ? " has-scope" : ""}">${calculationTextHTML(text)}</div>`;
}

function calculationContextHTML(scope, detail = "") {
  return `<span class="calculation-context">${
    scope ? calculationScopeHTML(scope) : ""
  }${detail ? `<span class="calculation-context-detail">${esc(detail)}</span>` : ""}</span>`;
}

function metric(label, value, unit, note = "") {
  return `<div class="metric"><div class="metric-label">${esc(label)}</div><div class="metric-value">${esc(value)}<span class="unit">${esc(unit)}</span></div>${metricNoteHTML(note)}</div>`;
}

function overviewMetric(label, value, unit, comparison, options = {}) {
  return `<div class="overview-stat" data-metric="${esc(options.key || "")}">
    <div class="overview-label"><span>${esc(label)}</span>${
      options.scope ? `<em>${esc(options.scope)}</em>` : ""
    }</div>
    <div class="overview-primary">
      <div class="overview-value">${esc(value)}<small>${esc(unit)}</small></div>
      ${comparison}
    </div>
    ${options.meta ? `<div class="overview-stat-meta">${options.meta}</div>` : ""}
  </div>`;
}

function overviewSupportMetric(label, value, unit, note, key) {
  const noteText = String(note ?? "");
  const noteHTML = noteText.startsWith("口径：")
    ? calculationScopeHTML(noteText.slice(3))
    : esc(noteText);
  return `<div class="overview-support-item" data-metric="${esc(key)}">
    <span>${esc(label)}</span>
    <strong>${esc(value)}<small>${esc(unit)}</small></strong>
    <em>${noteHTML}</em>
  </div>`;
}

function powerMarginHTML(value, theory, subject = "矿箱理论功率") {
  if (!finite(value) || !finite(theory) || Number(theory) <= 0) {
    return `<div class="overview-margin unavailable">
      <span>${esc(subject)}余量</span>
      <strong>—</strong>
      <em>暂无可对照的${esc(subject)}</em>
    </div>`;
  }
  const delta = Number(theory) - Number(value);
  const over = delta < 0;
  return `<div class="overview-margin${over ? " over" : ""}">
    <span>${over ? `超出${esc(subject)}` : `${esc(subject)}余量`}</span>
    <strong>${delta < 0 ? "−" : "+"}${fmt(Math.abs(delta))}<small>kW</small></strong>
    <em>对照${esc(subject)} ${fmt(theory)} kW</em>
  </div>`;
}

function ratio(rows) {
  const hashrate = sum(rows, "power_ratio_valid_hashrate_sum_ths");
  return hashrate > 0 ? sum(rows, "power_ratio_valid_power_sum_w") / hashrate : null;
}

function finiteSum(rows, key) {
  const values = rows
    .map(row => Number(row[key]))
    .filter(Number.isFinite);
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function finiteCount(rows, key) {
  return rows.filter(row => finite(row[key])).length;
}

function weightedSampleMean(rows, field, normalize = value => value) {
  let count = 0;
  let sum = 0;
  for (const row of rows) {
    const sample = row.metric_samples?.[field];
    if (!sample || !finite(sample.count) || !finite(sample.sum)
      || Number(sample.count) <= 0) continue;
    const normalizedSum = normalize(Number(sample.sum));
    if (!finite(normalizedSum)) continue;
    count += Number(sample.count);
    sum += Number(normalizedSum);
  }
  return count > 0 ? sum / count : null;
}

function mergeDetailRows(sourceRows, groupKeys) {
  const groups = new Map();
  for (const row of sourceRows) {
    const key = groupKeys.map(field => String(row[field] ?? "未记录")).join("\u001f");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()].map(rows => {
    const merged = { ...rows[0] };
    merged.machine_count = rows.reduce(
      (total, row) => total + (Number(row.machine_count) || 0), 0,
    );
    merged.power_ratio_sample_count = rows.reduce(
      (total, row) => total + (Number(row.power_ratio_sample_count) || 0), 0,
    );
    merged.power_ratio_valid_power_sum_w = rows.reduce(
      (total, row) => total + (Number(row.power_ratio_valid_power_sum_w) || 0), 0,
    );
    merged.power_ratio_valid_hashrate_sum_ths = rows.reduce(
      (total, row) => total + (Number(row.power_ratio_valid_hashrate_sum_ths) || 0), 0,
    );
    merged.avg_hashrate_ths = weightedSampleMean(rows, "hashrate_ths");
    merged.avg_power_w = weightedSampleMean(rows, "power_w");
    merged.power_ratio_avg_w_per_th = weightedSampleMean(
      rows, "power_ratio_w_per_th",
    );
    merged.rejected_rate_avg = weightedSampleMean(rows, "rejected_rate");
    merged.temperature_avg_c = weightedSampleMean(
      rows, "temperature_c", machineTemperature,
    );
    merged.power_ratio_overall_w_per_th =
      merged.power_ratio_valid_hashrate_sum_ths > 0
        ? merged.power_ratio_valid_power_sum_w
          / merged.power_ratio_valid_hashrate_sum_ths
        : null;
    for (const field of [
      "rejected_rate_max", "rejected_rate_min",
      "temperature_max_c", "temperature_min_c",
      "power_ratio_max_w_per_th", "power_ratio_min_w_per_th",
    ]) {
      const values = rows.map(row =>
        field.startsWith("temperature")
          ? machineTemperature(row[field])
          : Number(row[field])
      ).filter(Number.isFinite);
      if (!values.length) {
        merged[field] = null;
      } else if (field.includes("_max")) {
        merged[field] = Math.max(...values);
      } else {
        merged[field] = Math.min(...values);
      }
    }
    return merged;
  });
}

function ratioCoverage(row) {
  return row.machine_count ? row.power_ratio_sample_count / row.machine_count : null;
}

function finite(value) {
  return value != null && Number.isFinite(Number(value));
}

function machineTemperature(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= 125
    ? number : null;
}

function powerGap(row) {
  const actual = Number(row.actual_power_kw);
  const theory = Number(row.theoretical_power_kw);
  if (!Number.isFinite(actual) || !Number.isFinite(theory)) return null;
  return {
    value: theory - actual,
    over: theory < actual,
  };
}

function warehouseActualMargin(row) {
  const theory = warehouseTheoreticalPower(row);
  const actual = finite(row?.actual_power_kw)
    ? Number(row.actual_power_kw)
    : outageInference(row) ? 0 : null;
  return Number.isFinite(theory) && Number.isFinite(actual)
    ? theory - actual : null;
}

function configuredPowerLimit(warehouse) {
  const configured = Number(warehouse?.unit_power_limit_w);
  if (Number.isFinite(configured) && configured > 0) return configured;
  return String(warehouse?.data_center_name ?? "").trim().toLowerCase()
    === "nimrod01" ? 3500 : 4000;
}

function machinePowerState(machine, limit = detailPowerLimitW) {
  const power = Number(machine?.avg_power_w);
  const ceiling = Number(limit);
  if (!Number.isFinite(power) || !Number.isFinite(ceiling) || ceiling <= 0) {
    return null;
  }
  return {
    power,
    limit: ceiling,
    ratio: power / ceiling,
    over: power > ceiling,
  };
}

function matchesPowerLimitFilter(machine) {
  if (powerLimitFilter === "all") return true;
  const state = machinePowerState(machine);
  if (!state) return false;
  if (powerLimitFilter === "over100") return state.ratio > 1;
  if (powerLimitFilter === "range95to100") {
    return state.ratio >= 0.95 && state.ratio <= 1;
  }
  if (powerLimitFilter === "below95") return state.ratio < 0.95;
  return false;
}

function syncTimeLabel(value) {
  if (!value) return "未记录";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    hour12: false, timeZone: DISPLAY_TIME_ZONE,
  }) + ` ${timeZoneOffsetLabel(date)}`;
}

function timestampLabel(value, includeSeconds = false) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = localDateParts(date, includeSeconds);
  if (!parts) return String(value);
  const seconds = includeSeconds ? `:${parts.second}` : "";
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}${seconds} ${timeZoneOffsetLabel(date)}`;
}

function machineSampleLabel(row) {
  return row?.machine_recorded_at
    ? timestampLabel(row.machine_recorded_at, true)
    : "未记录";
}

function machinePowerStatsFromRow(row) {
  return Object.fromEntries(
    MACHINE_POWER_FIELDS
      .filter(key => row?.[key] != null)
      .map(key => [key, row[key]]),
  );
}

function machineDayPowerStats(payload) {
  const byIp = new Map();
  let hourPeak = null;
  let sampleCount = 0;
  let warehousePowerSum = 0;
  for (const [hourKey, data] of Object.entries(payload?.hours || {})) {
    const hour = Number(hourKey);
    const hourlyByIp = new Map();
    for (const machine of data.machine_rows || []) {
      const power = Number(machine.avg_power_w);
      if (!finite(power)) continue;
      const ip = String(machine.ip || "IP 未记录");
      const previous = hourlyByIp.get(ip);
      if (!previous || power > Number(previous.avg_power_w)) {
        hourlyByIp.set(ip, machine);
      }
    }
    for (const [ip, machine] of hourlyByIp) {
      const power = Number(machine.avg_power_w);
      sampleCount += 1;
      warehousePowerSum += power;
      if (!hourPeak || power > Number(hourPeak.machine.avg_power_w)) {
        hourPeak = { hour, ip, machine };
      }
      if (!byIp.has(ip)) {
        byIp.set(ip, {
          ip,
          powerSum: 0,
          validHours: new Set(),
          representative: machine,
          peakHour: hour,
          peakPower: power,
        });
      }
      const machineDay = byIp.get(ip);
      machineDay.powerSum += power;
      machineDay.validHours.add(hour);
      if (power > machineDay.peakPower) {
        machineDay.representative = machine;
        machineDay.peakHour = hour;
        machineDay.peakPower = power;
      }
    }
  }
  const dailyAveragePeak = [...byIp.values()].reduce((best, machine) => {
    const averagePowerW = machine.powerSum / machine.validHours.size;
    const candidate = { ...machine, averagePowerW };
    return !best || averagePowerW > best.averagePowerW ? candidate : best;
  }, null);
  return {
    hourPeak,
    dailyAveragePeak,
    warehouseAverageW: sampleCount ? warehousePowerSum / sampleCount : null,
    sampleCount,
  };
}

function currentSite() {
  return sites.find(site => site.data_center_id === $("site").value);
}

function isTemporaryWarehouse(warehouse) {
  return Boolean(
    warehouse?.temporary_site_name
    || warehouse?.actual_site_name
  );
}

function isSummaryWarehouse(warehouse) {
  return !isTemporaryWarehouse(warehouse);
}

function siteWarehousesForSite(site = currentSite(), summaryOnly = false) {
  return warehouses.filter(warehouse =>
    warehouse.data_center_id === site?.data_center_id
    && (!summaryOnly || isSummaryWarehouse(warehouse))
  );
}

function isSummaryWarehouseRow(row, site = currentSite()) {
  const centerId = row?.data_center_id ?? site?.data_center_id;
  const warehouse = warehouses.find(item =>
    item.data_center_id === centerId
    && item.warehouse_id === row?.warehouse_id
  );
  return !warehouse || isSummaryWarehouse(warehouse);
}

function larkRecordFor(warehouse, date = selectedDate) {
  return warehouse?.lark_power_by_date?.[date] || null;
}

function larkRecordUsesRunningPower(record) {
  return Boolean(record && (
    Object.hasOwn(record, "running_power_kw")
    || Object.hasOwn(record, "running_machine_count")
  ));
}

function larkRunningPower(record) {
  if (!record) return null;
  return larkRecordUsesRunningPower(record)
    ? record.running_power_kw
    : record.mounted_power_kw;
}

function larkRunningMachines(record) {
  if (!record) return null;
  return larkRecordUsesRunningPower(record)
    ? record.running_machine_count
    : record.mounted_machine_count;
}

function larkCapacityCountLabel(record) {
  return "在架";
}

function warehouseTheoreticalPower(row) {
  for (const value of [
    row?.lark_power?.power_limit_kw,
    row?.theoretical_power_kw,
  ]) {
    const power = Number(value);
    if (Number.isFinite(power) && power > 0) return power;
  }
  return null;
}

function dailyFor(date, site = currentSite()) {
  return (site?.daily_summary || []).find(item => item.date === date);
}

function siteTheoreticalPower(item = dailyFor(selectedDate), site = currentSite()) {
  const date = item?.date || selectedDate;
  const larkTotal = Number(site?.lark_power_by_date?.[date]?.power_limit_kw);
  if (Number.isFinite(larkTotal) && larkTotal > 0) return larkTotal;
  const configured = Number(item?.configured_theoretical_power_kw);
  if (Number.isFinite(configured)) return configured;
  const observed = item?.hours_with_data ?? item?.hours?.length;
  const legacyTotal = Number(item?.theoretical_power_kw);
  return Number.isFinite(legacyTotal) && observed
    ? legacyTotal / observed : null;
}

function warehouseHours(warehouseId, date = selectedDate, site = currentSite()) {
  const coverage = site?.warehouse_hours_by_date?.[date];
  if (coverage) {
    const recorded = coverage[warehouseId];
    return Array.isArray(recorded) ? recorded.length : 0;
  }
  const dailyCount = dailyFor(date, site)?.warehouse_hour_counts?.[warehouseId];
  if (Number.isFinite(Number(dailyCount))) return Number(dailyCount);
  return new Set(
    (dayData?.warehouse_rows || [])
      .filter(row => row.data_center_id === site?.data_center_id
        && row.warehouse_id === warehouseId
        && String(row.hour).startsWith(compactDate(date)))
      .map(row => row.hour),
  ).size;
}

function outageInference(row) {
  if (!row?.missing) return null;
  const expected = Number(
    dailyFor(selectedDate, currentSite())?.expected_hours
      ?? expectedHoursPerDay,
  ) || expectedHoursPerDay;
  const observed = warehouseHours(row.warehouse_id);
  if (row.inferred_outage === true || (
    row.inferred_outage !== false && observed > 0 && observed < expected
  )) {
    return {
      observed,
      expected,
      missingHours: Math.max(0, expected - observed),
    };
  }
  return null;
}

function warehousesWithDataOnDate(site = currentSite(), date = selectedDate) {
  const coverage = site?.warehouse_hours_by_date?.[date];
  if (!coverage) return null;
  return new Set(
    Object.entries(coverage)
      .filter(([, recordedHours]) =>
        Array.isArray(recordedHours) && recordedHours.length
      )
      .map(([warehouseId]) => warehouseId),
  );
}

function larkPowerSnapshot(site = currentSite(), date = selectedDate) {
  const rows = siteWarehousesForSite(site, true)
    .map(warehouse => larkRecordFor(warehouse, date))
    .filter(Boolean);
  const siteSnapshot = site?.lark_power_by_date?.[date];
  const available = Boolean(siteSnapshot?.available && rows.length);
  const recordSchema = siteSnapshot?.record_schema
    || (rows.some(larkRecordUsesRunningPower)
      ? "running_power_v2"
      : "legacy_capacity_v1");
  const usesRunningPower = recordSchema === "running_power_v2";
  const mountedPowerKey = usesRunningPower
    ? "running_power_kw" : "mounted_power_kw";
  const mountedMachineKey = usesRunningPower
    ? "running_machine_count" : "mounted_machine_count";
  const mountedMachines = available
    ? finiteSum(rows, mountedMachineKey) : null;
  const mountedPower = available ? finiteSum(rows, mountedPowerKey) : null;
  const totalSlots = available ? finiteSum(rows, "total_slots") : null;
  return {
    available,
    recordSchema,
    snapshotDate: available ? date : null,
    syncedAt: available ? siteSnapshot?.synced_at : null,
    matched: rows.length,
    mountedPower,
    mountedPowerCount: available ? finiteCount(rows, mountedPowerKey) : 0,
    mountedMachines,
    mountedMachineCount: available
      ? finiteCount(rows, mountedMachineKey) : 0,
    runningPower: mountedPower,
    runningPowerCount: available ? finiteCount(rows, mountedPowerKey) : 0,
    runningMachines: mountedMachines,
    runningMachineCount: available
      ? finiteCount(rows, mountedMachineKey) : 0,
    totalSlots,
    reservedPower: available
      ? finiteSum(rows, "reserved_power_kw") : null,
    reservedPowerCount: available
      ? finiteCount(rows, "reserved_power_kw") : 0,
    occupiedSlots: available
      ? finiteSum(rows, "occupied_slots") : null,
    powerLimit: available ? finiteSum(rows, "power_limit_kw") : null,
  };
}

function hasMachineData(row) {
  return Boolean(
    row?.machine_data_available === true
    || finite(row?.actual_power_kw)
    || Number(row?.machine_count) > 0
  );
}

function hasMeterData(row) {
  return finite(row?.meter_power_kw);
}

function meterLoadRatio(row) {
  const meterPower = Number(row?.meter_power_kw);
  const theoryPower = Number(row?.theoretical_power_kw);
  if (!Number.isFinite(meterPower) || !Number.isFinite(theoryPower)
    || theoryPower <= 0) return null;
  return meterPower / theoryPower;
}

function loadClass(row) {
  if (!row) return "no_hour";
  if (outageInference(row)) return "below";
  if (row.missing) return "no_hour";
  const machineLoad = Number(row.load_ratio);
  const load = finite(machineLoad) ? machineLoad : meterLoadRatio(row);
  if (!finite(load)) return "unclassified";
  if (load > 1) return "over";
  return "below";
}

function loadClassLabel(classification, row) {
  if (outageInference(row)) return "本小时停电推断";
  const meterOnly = hasMeterData(row) && !hasMachineData(row);
  const load = meterOnly ? meterLoadRatio(row) : Number(row?.load_ratio);
  const prefix = meterOnly ? "电表" : "";
  return {
    over: `${prefix}高于矿箱理论功率`,
    below: load === 1
      ? `${prefix}达到矿箱理论功率`
      : `${prefix}低于矿箱理论功率`,
    no_hour: "本小时矿箱数据缺失",
    unclassified: "矿箱理论功率缺失",
  }[classification] || "未分类";
}

function coverageLabel(observed, expected = expectedHoursPerDay) {
  return `${observed ?? "—"}/${expected ?? expectedHoursPerDay} 小时`;
}

function coverageParts(daily, site = currentSite()) {
  const observed = daily?.hours_with_data ?? daily?.hours?.length;
  const expected = daily?.expected_hours ?? expectedHoursPerDay;
  const totalWarehouses = daily?.warehouse_count
    ?? site?.warehouse_count
    ?? daily?.warehouses_with_data
    ?? site?.warehouses_with_data;
  const completeWarehouses = daily?.complete_warehouse_count
    ?? Object.values(daily?.warehouse_hour_counts || {})
      .filter(count => count >= expected).length;
  return { observed, expected, completeWarehouses, totalWarehouses };
}

function hourCoverageLabel(hour) {
  return chartHourLabel(hour);
}

function incompleteWarehouseRows(site = currentSite(), date = selectedDate) {
  if (!site) return [];
  const daily = dailyFor(date, site);
  const expected = Number(daily?.expected_hours ?? expectedHoursPerDay)
    || expectedHoursPerDay;
  const coverage = site.warehouse_hours_by_date?.[date] || {};
  const datePrefix = compactDate(date);
  return siteWarehousesForSite(site, true)
    .map(warehouse => {
      const recordedHours = Array.isArray(coverage[warehouse.warehouse_id])
        ? [...new Set(coverage[warehouse.warehouse_id].map(Number))]
        : [];
      const coveredHours = new Set(recordedHours);
      const missingHours = Array.from({ length: expected }, (_, index) =>
        Number(`${datePrefix}${String(index).padStart(2, "0")}`)
      ).filter(hour => !coveredHours.has(hour));
      return {
        ...warehouse,
        observedHours: expected - missingHours.length,
        expectedHours: expected,
        missingHours,
      };
    })
    .filter(warehouse => warehouse.missingHours.length > 0)
    .sort((left, right) =>
      left.observedHours - right.observedHours
      || left.warehouse_name.localeCompare(
        right.warehouse_name, undefined, { numeric: true },
      )
    );
}

function missingHoursHTML(warehouse) {
  if (warehouse.missingHours.length === warehouse.expectedHours) {
    return `<span class="coverage-missing-range">${hourCoverageLabel(
      warehouse.missingHours[0],
    )} 至 ${hourCoverageLabel(
      warehouse.missingHours.at(-1),
    )}，缺失全部 ${warehouse.expectedHours} 小时</span>`;
  }
  return warehouse.missingHours
    .map(hour => `<span class="coverage-missing-hour">${hourCoverageLabel(hour)}</span>`)
    .join("");
}

function coverageSourceState(label, coveredHours, expectedHourList, key) {
  const coveredSet = new Set(coveredHours);
  const missingHours = expectedHourList.filter(hour => !coveredSet.has(hour));
  return {
    key,
    label,
    coveredHours: expectedHourList.length - missingHours.length,
    expectedHours: expectedHourList.length,
    missingHours,
  };
}

function sourceCoverageForDay(payload, site = currentSite(), date = selectedDate) {
  const prefix = compactDate(date);
  const expectedHours = Number(
    dailyFor(date, site)?.expected_hours ?? expectedHoursPerDay,
  ) || expectedHoursPerDay;
  const expectedHourList = Array.from({ length: expectedHours }, (_, index) =>
    utcHourIndex(date, index)
  );
  const rowsByWarehouse = new Map();
  for (const row of payload?.warehouse_rows || []) {
    if (row.data_center_id !== site?.data_center_id
      || !String(row.hour ?? "").startsWith(prefix)) {
      continue;
    }
    if (!rowsByWarehouse.has(row.warehouse_id)) {
      rowsByWarehouse.set(row.warehouse_id, []);
    }
    rowsByWarehouse.get(row.warehouse_id).push(row);
  }

  const siteWarehouses = siteWarehousesForSite(site, true);
  const all = siteWarehouses.map(warehouse => {
    const rows = rowsByWarehouse.get(warehouse.warehouse_id) || [];
    const hoursWhere = predicate => rows
      .filter(predicate)
      .map(row => Number(row.hour));
    const sources = [
      coverageSourceState(
        "矿机上报",
        hoursWhere(hasMachineData),
        expectedHourList,
        "machine",
      ),
      coverageSourceState(
        "电表数据",
        hoursWhere(hasMeterData),
        expectedHourList,
        "meter",
      ),
      coverageSourceState(
        "矿箱温度",
        hoursWhere(row => finite(row.container_environment_temperature_c)),
        expectedHourList,
        "temperature",
      ),
      coverageSourceState(
        "矿箱湿度",
        hoursWhere(row => finite(row.container_environment_humidity_percent)),
        expectedHourList,
        "humidity",
      ),
    ];
    const missingSources = sources.filter(source =>
      source.missingHours.length > 0
    );
    return {
      ...warehouse,
      sources,
      missingSources,
      missingHoursTotal: sources.reduce(
        (total, source) => total + source.missingHours.length,
        0,
      ),
      complete: missingSources.length === 0,
    };
  });
  const incomplete = all
    .filter(warehouse => !warehouse.complete)
    .sort((left, right) =>
      right.missingHoursTotal - left.missingHoursTotal
      || left.warehouse_name.localeCompare(
        right.warehouse_name, undefined, { numeric: true },
      )
    );
  const sourceMissing = key => all.filter(warehouse =>
    warehouse.sources.find(source => source.key === key)?.missingHours.length
  ).length;
  return {
    date,
    expectedHours,
    all,
    incomplete,
    completeCount: all.length - incomplete.length,
    totalCount: all.length,
    machineMissingCount: sourceMissing("machine"),
    meterMissingCount: sourceMissing("meter"),
    temperatureMissingCount: sourceMissing("temperature"),
    humidityMissingCount: sourceMissing("humidity"),
  };
}

function loadCoverageBadgeState(site, date) {
  const cacheKey = `${site?.data_center_id}/${date}`;
  if (coverageBadgeCache.has(cacheKey)) {
    return coverageBadgeCache.get(cacheKey);
  }
  const promise = loadDayTrend(site.data_center_id, date)
    .then(payload => sourceCoverageForDay(payload, site, date));
  coverageBadgeCache.set(cacheKey, promise);
  promise.catch(() => coverageBadgeCache.delete(cacheKey));
  return promise;
}

async function updateCoverageBadge(daily, site) {
  const date = selectedDate;
  const requestVersion = ++coverageBadgeRequestVersion;
  try {
    const state = await loadCoverageBadgeState(site, date);
    if (requestVersion !== coverageBadgeRequestVersion
      || currentSite()?.data_center_id !== site.data_center_id
      || selectedDate !== date) {
      return;
    }
    const element = $("coverage");
    const complete = state.completeCount === state.totalCount;
    const ratio = element.querySelector("[data-coverage-ratio]");
    const status = element.querySelector(".coverage-copy-main > strong");
    if (ratio) ratio.textContent = `${state.completeCount}/${state.totalCount}`;
    if (status) status.textContent = complete ? "四类数据完整" : "四类数据不完整";
    element.classList.toggle("complete", complete);
    element.classList.toggle("incomplete", !complete);
    element.dataset.complete = complete ? "true" : "false";
  } catch (error) {
    if (requestVersion !== coverageBadgeRequestVersion) return;
    const ratio = $("coverage").querySelector("[data-coverage-ratio]");
    if (ratio) ratio.textContent = `—/${daily?.warehouse_count ?? site.warehouse_count ?? "—"}`;
    console.error(error);
  }
}

function coverageDialogLoading(site, date) {
  coverageDialogState = null;
  $("coverage-dialog-title").textContent =
    `${site?.data_center_name || ""} · 矿箱完整性`;
  $("coverage-dialog-meta").textContent =
    `${localDayRangeLabel(date)} · UTC 数据日 ${date} · `
    + "正在汇总矿机、电表、矿箱温度与矿箱湿度四项小时数据…";
  $("coverage-dialog-summary").innerHTML = "";
  $("coverage-dialog-content").innerHTML = `
    <div class="coverage-dialog-loading">
      <span class="loading-spinner" aria-hidden="true"></span>
      <strong>正在核对四类小时数据</strong>
      <span>矿机上报、电表、矿箱温度、矿箱湿度</span>
    </div>`;
}

const COVERAGE_SOURCE_FILTERS = [
  { key: "machine", label: "矿机数据缺失" },
  { key: "meter", label: "电表数据缺失" },
  { key: "temperature", label: "矿箱温度缺失" },
  { key: "humidity", label: "矿箱湿度缺失" },
];

function coverageFilterRows(state, sourceKey) {
  return state.all
    .map(warehouse => ({
      warehouse,
      source: warehouse.sources.find(source => source.key === sourceKey),
    }))
    .filter(row => row.source?.missingHours.length)
    .sort((left, right) =>
      right.source.missingHours.length - left.source.missingHours.length
      || left.warehouse.warehouse_name.localeCompare(
        right.warehouse.warehouse_name, undefined, { numeric: true },
      )
    );
}

function renderCoverageDialogContent(state) {
  if (!state.incomplete.length) {
    $("coverage-dialog-content").innerHTML = `
      <div class="coverage-all-complete">
        <i data-lucide="circle-check"></i>
        <strong>全部矿箱数据完整</strong>
        <span>${localDayRangeLabel(state.date)} 的 ${state.totalCount} 个矿箱均覆盖矿机、电表、温度和湿度 ${state.expectedHours} 小时。</span>
      </div>`;
    return;
  }
  if (!coverageDialogFilter) {
    $("coverage-dialog-content").innerHTML = `
      <div class="coverage-filter-prompt">
        <i data-lucide="mouse-pointer-click"></i>
        <strong>选择上方一类缺失数据查看矿箱</strong>
      </div>`;
    return;
  }

  const config = COVERAGE_SOURCE_FILTERS.find(item =>
    item.key === coverageDialogFilter
  );
  const rows = coverageFilterRows(state, coverageDialogFilter);
  if (!rows.length) {
    $("coverage-dialog-content").innerHTML = `
      <div class="coverage-filter-empty">
        <i data-lucide="circle-check"></i>
        <strong>${esc(config?.label || "该类数据")}：无缺失矿箱</strong>
      </div>`;
    return;
  }
  const missingHoursTotal = rows.reduce(
    (total, row) => total + row.source.missingHours.length,
    0,
  );
  $("coverage-dialog-content").innerHTML = `
    <div class="coverage-filter-heading">
      <strong>${esc(config?.label || "数据缺失")}</strong>
      <span>${rows.length} 个矿箱 · 共缺失 ${missingHoursTotal} 个小时</span>
    </div>
    <div class="coverage-warehouse-grid">${rows.map(({ warehouse, source }) => `
      <article class="coverage-warehouse-item" data-state="partial">
        <div class="coverage-warehouse-head">
          <strong>${esc(warehouse.warehouse_name)}</strong>
          <em>缺失 ${source.missingHours.length} 小时</em>
        </div>
        <div class="coverage-source-list">
          <section class="coverage-source-item" data-source="${source.key}">
            <div class="coverage-source-head">
              <strong>${esc(source.label)}</strong>
              <span>覆盖 ${source.coveredHours}/${source.expectedHours} 小时</span>
            </div>
            <div class="coverage-missing-hours">${missingHoursHTML(source)}</div>
          </section>
        </div>
      </article>`).join("")}</div>`;
}

function renderSourceCoverageDialog(state, site = currentSite()) {
  coverageDialogState = state;
  $("coverage-dialog-title").textContent =
    `${site?.data_center_name || ""} · 矿箱完整性`;
  $("coverage-dialog-meta").textContent =
    `${localDayRangeLabel(state.date)} · UTC 数据日 ${state.date} · `
    + `四类数据均完整 ${state.completeCount}/${state.totalCount} 箱 · `
    + "完整指矿机、电表、矿箱温度和矿箱湿度均覆盖全部小时";
  $("coverage-dialog-summary").innerHTML = `
    <div><span>四类数据完整</span><strong>${state.completeCount}/${state.totalCount}</strong></div>
    <div><span>存在数据缺失</span><strong>${state.incomplete.length}</strong></div>
    ${COVERAGE_SOURCE_FILTERS.map(item => {
      const count = {
        machine: state.machineMissingCount,
        meter: state.meterMissingCount,
        temperature: state.temperatureMissingCount,
        humidity: state.humidityMissingCount,
      }[item.key];
      const active = coverageDialogFilter === item.key;
      return `
        <button type="button" class="coverage-summary-filter${active ? " is-active" : ""}${count ? "" : " is-empty"}"
          data-coverage-filter="${item.key}" aria-pressed="${active}"
          title="${active ? "取消筛选" : `查看${item.label}矿箱`}">
          <span><i data-lucide="list-filter" aria-hidden="true"></i>${item.label}</span><strong>${count}</strong>
        </button>`;
    }).join("")}`;

  renderCoverageDialogContent(state);
}

async function openCoverageDialog() {
  const site = currentSite();
  if (!site) return;
  const date = selectedDate;
  const requestVersion = ++coverageDialogRequestVersion;
  coverageDialogFilter = null;
  coverageDialogLoading(site, date);
  if (!$("coverage-dialog").open) $("coverage-dialog").showModal();
  iconize();
  try {
    const payload = await loadDayTrend(site.data_center_id, date);
    if (requestVersion !== coverageDialogRequestVersion
      || !$("coverage-dialog").open
      || currentSite()?.data_center_id !== site.data_center_id
      || selectedDate !== date) {
      return;
    }
    renderSourceCoverageDialog(
      sourceCoverageForDay(payload, site, date),
      site,
    );
    iconize();
  } catch (error) {
    if (requestVersion !== coverageDialogRequestVersion
      || !$("coverage-dialog").open) {
      return;
    }
    $("coverage-dialog-meta").textContent =
      `${localDayRangeLabel(date)} · UTC 数据日 ${date} · 数据读取失败`;
    $("coverage-dialog-summary").innerHTML = "";
    $("coverage-dialog-content").innerHTML = `
      <div class="coverage-dialog-error">
        <strong>无法读取当日矿箱小时数据</strong>
        <span>请关闭弹窗后重试。</span>
      </div>`;
    console.error(error);
  }
}

function siteCoverageLabel(daily, site = currentSite()) {
  const { observed, expected, completeWarehouses, totalWarehouses } =
    coverageParts(daily, site);
  return `运行 ${coverageLabel(observed, expected)} · 矿机上报覆盖 ${completeWarehouses ?? "—"}/${totalWarehouses ?? "—"} 箱`;
}

function populateSiteSelector() {
  $("site").innerHTML = sites.map(site =>
    `<option value="${esc(site.data_center_id)}">${esc(site.data_center_name)}</option>`
  ).join("");
  const preferred = sites.find(site => site.data_center_name === "WhiteOak01");
  $("site").value = (preferred || sites[0]).data_center_id;
}

function populateDates(preferredDate) {
  dates = [...(currentSite()?.available_dates || [])];
  $("date").innerHTML = dates.map(date => {
    const daily = dailyFor(date);
    const { observed, expected, completeWarehouses, totalWarehouses } =
      coverageParts(daily);
    const fullTitle =
      `UTC 数据日 ${date} · ${localDayRangeLabel(date)} · `
      + `运行 ${coverageLabel(observed, expected)} · `
      + `矿机上报覆盖 ${completeWarehouses ?? "—"}/${totalWarehouses ?? "—"} 箱`;
    return `<option value="${esc(date)}" title="${esc(fullTitle)}">${esc(compactLocalDayRange(date))}</option>`;
  }).join("");
  if (!dates.length) return;
  $("date").value = preferredDate && dates.includes(preferredDate)
    ? preferredDate : dates[dates.length - 1];
  selectedDate = $("date").value;
}

function populateHours() {
  const site = currentSite();
  hours = [...(
    site?.display_hours_by_date?.[selectedDate]
    || site?.hours_by_date?.[selectedDate]
    || []
  )].sort();
  $("hour").innerHTML = hours.map(hour =>
    `<option value="${hour}">${hourLabel(hour)}</option>`
  ).join("");
  if (hours.length) $("hour").value = hours[hours.length - 1];
}

function loadHour(siteId, date, hour) {
  const cacheKey = `${siteId}/${date}/${hour}`;
  if (hourCache.has(cacheKey)) return hourCache.get(cacheKey);
  const version = encodeURIComponent(
    catalog.data_version || catalog.exported_at || catalog.latest_date,
  );
  const promise = fetchGzipJson(
    `data/hours/${siteId}-${compactDate(date)}-${String(hour % 100).padStart(2, "0")}.json.gz?v=${version}`
  );
  hourCache.set(cacheKey, promise);
  promise.catch(() => hourCache.delete(cacheKey));
  return promise;
}

function setLoading(active, text = "") {
  const loading = $("loading");
  loading.hidden = !active;
  if (text) $("loading-text").textContent = text;
  $("cards").setAttribute("aria-busy", active ? "true" : "false");
  document.querySelector("main").classList.toggle("is-loading", active);
}

function groupDistribution(items, nameKey, emptyLabel) {
  const grouped = new Map();
  for (const item of items || []) {
    const count = Number(item.machine_count || 0);
    if (!(count > 0)) continue;
    let label = item[nameKey];
    let missing = false;
    if (nameKey === "template_name" && !item.template_id) {
      label = "算力组数据缺失";
      missing = true;
    } else if (nameKey === "template_name") {
      label ||= "算力组名称未匹配";
    } else {
      label ||= "档位数据缺失";
      missing = !item.work_mode;
    }
    const key = `${missing ? "missing" : "value"}\u001f${label}`;
    const existing = grouped.get(key);
    if (existing) existing.count += count;
    else grouped.set(key, { label, count, missing });
  }
  const categories = [...grouped.values()]
    .map((item, index) => ({
      ...item,
      color: palette[index % palette.length],
    }))
    .sort((a, b) => b.count - a.count)
    .map((item, index) => ({
      ...item,
      color: palette[index % palette.length],
    }));
  const total = categories.reduce((value, item) => value + item.count, 0);
  const validCategoryCount = categories.filter(item => !item.missing).length;
  return { categories, total, emptyLabel, validCategoryCount };
}

function donutGradient(distribution) {
  let offset = 0;
  return distribution.categories.map(item => {
    const start = offset;
    offset += item.count / distribution.total * 100;
    return `${item.color} ${start.toFixed(4)}% ${offset.toFixed(4)}%`;
  }).join(", ");
}

function distributionChartHTML(title, distribution, kind) {
  const sectionStart = `<section class="distribution-chart" data-distribution="${kind}" data-total="${distribution.total}">`;
  if (!distribution.total) {
    return `${sectionStart}
      <h4>${title}</h4>
      <div class="distribution-chart-empty">${esc(distribution.emptyLabel)}</div>
    </section>`;
  }
  if (distribution.categories.length === 1 && distribution.categories[0].missing) {
    const item = distribution.categories[0];
    return `${sectionStart}
      <h4>${title}</h4>
      <div class="distribution-chart-empty is-missing">
        <strong>${esc(item.label)}</strong>
        <span>${fmt(item.count, 0)} 台矿机未提供算力组 ID</span>
      </div>
    </section>`;
  }
  if (distribution.categories.length === 1) {
    const item = distribution.categories[0];
    return `${sectionStart}
      <h4>${title}</h4>
      <div class="distribution-single" style="--segment-color:${item.color}">
        <span><i></i><b>${esc(item.label)}</b></span>
        <strong>${fmt(item.count, 0)}<small>台</small></strong>
        <em>占本箱 ${fmt(item.count / distribution.total * 100)}%</em>
      </div>
    </section>`;
  }
  return `${sectionStart}
    <h4>${title}</h4>
    <div class="distribution-donut-wrap">
      <div class="distribution-donut"
        style="--distribution-segments:conic-gradient(${donutGradient(distribution)})"
        role="img"
        aria-label="${title}，${distribution.categories.length} 类，共 ${distribution.total} 台矿机">
        <div class="distribution-donut-center">
          <strong>${fmt(distribution.total, 0)}</strong>
          <span>台矿机</span>
        </div>
      </div>
    </div>
    <div class="distribution-chart-legend">
      ${distribution.categories.map(item => `<div title="${esc(item.label)}：${fmt(item.count, 0)} 台，${fmt(item.count / distribution.total * 100)}%">
        <i style="--segment-color:${item.color}"></i>
        <span>${esc(item.label)}</span>
        <strong>${fmt(item.count, 0)}</strong>
        <em>${fmt(item.count / distribution.total * 100)}%</em>
      </div>`).join("")}
    </div>
  </section>`;
}

function templateSummaryHTML(row, templates, workModes) {
  const groups = templates.categories
    .filter(item => !item.missing)
    .sort((a, b) => b.count - a.count);
  if (!groups.length) {
    return `<span class="distribution-summary-line is-muted">${esc(templates.emptyLabel)}</span>`;
  }
  const primary = groups[0];
  const remainingMachineCount = groups
    .slice(1)
    .reduce((total, item) => total + item.count, 0);
  const tooltipId = `template-summary-${
    String(row.warehouse_id || "unknown").replace(/[^a-zA-Z0-9_-]/g, "")
  }`;
  return `<span class="distribution-template-summary">
    <span class="distribution-summary-line">
      <span class="template-summary" tabindex="0"
        aria-describedby="${tooltipId}">
        <span class="template-summary-prefix">算力组</span>
        <span class="template-summary-name">${esc(primary.label)}</span>
        <span class="template-summary-primary-count">${fmt(primary.count, 0)} 台</span>
        ${remainingMachineCount ? `<b class="template-summary-more" title="其余算力组合计 ${fmt(remainingMachineCount, 0)} 台">+${fmt(remainingMachineCount, 0)}</b>` : ""}
        <span class="template-summary-popover" id="${tooltipId}" role="tooltip">
          <strong>算力组 <em>${groups.length} 组</em></strong>
          ${groups.map(item => `<span class="template-summary-popover-row">
            <span>${esc(item.label)}</span>
            <b>${fmt(item.count, 0)} 台</b>
          </span>`).join("")}
        </span>
      </span>
      <span class="distribution-summary-tail"> · ${fmt(workModes.validCategoryCount, 0)} 个档位 · ${fmt(row.machine_count, 0)} 台矿机</span>
    </span>
  </span>`;
}

function distributionTriggerHTML(row) {
  const templates = groupDistribution(
    row.templates, "template_name", "当前小时未记录算力组",
  );
  const workModes = groupDistribution(
    row.work_modes, "work_mode", "当前小时未记录档位",
  );
  const hasDistribution = templates.total > 0 || workModes.total > 0;
  const machineHoursAvailable = hasMachineData(row);
  return `<div class="distribution-trigger">
    <div class="distribution-trigger-copy">
      <span>箱内配置分布</span>
      ${machineHoursAvailable
        ? templateSummaryHTML(row, templates, workModes)
        : `<span class="distribution-summary-line is-muted">无矿机小时数据</span>`}
    </div>
    <button type="button" data-distribution-id="${esc(row.warehouse_id)}"${hasDistribution ? "" : " disabled"} title="${hasDistribution ? "查看算力组和档位分布" : "当前小时没有分布数据"}">
      <i data-lucide="chart-pie"></i>${hasDistribution ? "查看分布" : "暂无分布"}
    </button>
  </div>`;
}

function openDistribution(id) {
  const warehouse = warehouses.find(item =>
    item.data_center_id === currentSite()?.data_center_id
    && item.warehouse_id === id
  );
  const row = currentRows.find(item => item.warehouse_id === id);
  if (!warehouse || !row || row.missing) return;
  const templates = groupDistribution(
    row.templates, "template_name", "当前小时未记录算力组",
  );
  const workModes = groupDistribution(
    row.work_modes, "work_mode", "当前小时未记录档位",
  );
  distributionWarehouseId = id;
  $("distribution-title").textContent = `${warehouse.warehouse_name} · 箱内配置分布`;
  $("distribution-meta").textContent =
    `${warehouse.data_center_name} · ${hourLabel(row.hour)} · 当前小时汇总`;
  $("distribution-summary").innerHTML = `
    <div><span>矿机总数</span><strong>${fmt(row.machine_count, 0)}</strong></div>
    <div><span>算力组</span><strong>${templates.validCategoryCount}</strong></div>
    <div><span>档位</span><strong>${workModes.validCategoryCount}</strong></div>`;
  $("distribution-charts").innerHTML =
    distributionChartHTML("算力组分布", templates, "template_name")
    + distributionChartHTML("档位分布", workModes, "work_mode");
  $("distribution-detail").disabled = !detailAvailable();
  $("distribution-detail").title = detailAvailable()
    ? "打开该矿箱的算力组、型号、档位和单机明细"
    : "历史日期只保留矿箱汇总";
  $("distribution").showModal();
  iconize();
}

function detailAvailable() {
  return (catalog.detail_dates || []).includes(selectedDate);
}

function renderCoverage(daily, site, lark) {
  const expected = daily?.expected_hours ?? expectedHoursPerDay;
  const observed = daily?.hours_with_data ?? daily?.hours?.length ?? hours.length;
  const { totalWarehouses } = coverageParts(daily, site);
  const partialWarehouses = daily?.incomplete_warehouse_count || 0;
  const warehousesWithoutData = daily?.warehouses_without_data || 0;
  const minimumHours = daily?.min_warehouse_hours;
  const complete = daily?.is_fully_complete
    ?? (observed === expected && partialWarehouses === 0);
  const primaryDetails = [
    site.data_center_name,
    `场地 ${coverageLabel(observed, expected)}有数据`,
  ];
  if (partialWarehouses) {
    primaryDetails.push(
      `${partialWarehouses} 个矿箱小时不完整${
        minimumHours == null ? "" : `，最少 ${minimumHours} h`
      }`,
    );
  }
  if (warehousesWithoutData) {
    primaryDetails.push(`${warehousesWithoutData} 个矿箱当日无数据`);
  }
  const secondaryDetails = [`展示时区 ${TIMEZONE_SCOPE}`];
  if (finite(daily?.meter_covered_warehouses)) {
    secondaryDetails.push(
      `电表覆盖 ${daily.meter_covered_warehouses}/${daily.meter_total_warehouses ?? totalWarehouses} 箱`,
    );
  }
  secondaryDetails.push(lark.available
    ? "容量快照已匹配"
    : "当日容量快照缺失");
  const element = $("coverage");
  element.className = `coverage-note ${
    complete ? "complete" : "incomplete"
  }`;
  element.dataset.complete = complete ? "true" : "false";
  element.innerHTML = `
    <div class="coverage-copy">
      <div class="coverage-copy-main">
        <strong>${complete ? "数据完整" : "数据不完整"}</strong>
        <span>${esc(primaryDetails.join(" · "))}</span>
      </div>
      <small>${esc(secondaryDetails.join(" · "))}</small>
    </div>
    <div class="coverage-actions">
      <div class="coverage-ratio">
        <span>四类数据完整</span>
        <strong data-coverage-ratio>—/${esc(totalWarehouses ?? "—")}</strong>
      </div>
      <button type="button" class="coverage-detail-button" data-open-coverage aria-haspopup="dialog" title="查看矿机、电表、温度和湿度的小时缺失情况">
        查看四类数据完整性
        <i data-lucide="list-checks"></i>
      </button>
    </div>`;
  updateCoverageBadge(daily, site);
}

function larkPanelHTML(row) {
  const lark = row.lark_power;
  if (!lark) {
    return `<div class="lark-power-panel unmatched snapshot-missing">
      <div class="lark-panel-head">
        <span>容量与负荷</span>
        <b>当日无快照</b>
      </div>
      <div class="lark-unmatched">${esc(localDayRangeLabel(selectedDate))} 没有当日在架与占位容量记录，未使用其他日期替代。</div>
    </div>`;
  }
  const capacityFields = [
    larkRunningPower(lark),
    lark.reserved_power_kw,
    larkRunningMachines(lark),
    lark.occupied_slots,
    lark.power_limit_kw,
  ];
  const presentFields = capacityFields.filter(finite).length;
  const status = presentFields === capacityFields.length
    ? "已匹配" : presentFields ? "部分缺失" : "字段缺失";
  const theory = warehouseTheoreticalPower(row);
  const actualPower = finite(row?.actual_power_kw)
    ? Number(row.actual_power_kw)
    : null;
  const capacityShare = value => (
    finite(actualPower) && finite(value) && Number(value) > 0
      ? actualPower / Number(value) * 100
      : null
  );
  const capacityRow = (label, value, note) => {
    const noteHTML = note
      ? `<div class="capacity-note">${esc(note)}</div>`
      : "";
    if (!finite(value)) {
      return `<div class="capacity-row missing">
        <span>${label}</span><strong>容量字段缺失</strong>
        ${noteHTML}
      </div>`;
    }
    const share = capacityShare(value);
    const shareLabel = label === "在架功率" ? "在架" : "占位";
    const shareText = finite(share) ? `${fmt(share)}%` : "—";
    const shareTitle = finite(actualPower)
      ? Number(value) > 0
        ? `矿箱小时实际功率 ${fmt(actualPower)} kW ÷ ${label} ${fmt(value)} kW = ${shareText}`
        : `${label}为 0 kW，无法计算矿箱小时实际功率占比`
      : `当前小时缺少矿箱小时实际功率，无法计算实际/${shareLabel}占比`;
    const shareHTML = `<span class="capacity-share"
      data-share-percent="${finite(share) ? esc(share) : ""}"
      data-actual-power-kw="${finite(actualPower) ? esc(actualPower) : ""}"
      data-denominator-kw="${esc(value)}"
      title="${esc(shareTitle)}">（实际/${shareLabel} ${shareText}）</span>`;
    if (!finite(theory) || Number(theory) <= 0) {
      return `<div class="capacity-row">
        <span>${label}</span><strong>${fmt(value)}<small>kW</small>${shareHTML}</strong>
        <em>缺少矿箱理论功率</em>
        ${noteHTML}
      </div>`;
    }
    const width = Math.max(0, Math.min(100, Number(value) / Number(theory) * 100));
    const margin = Number(theory) - Number(value);
    const over = margin < 0;
    return `<div class="capacity-row${over ? " over" : ""}">
      <div class="capacity-copy">
        <span>${label}</span>
        <strong>${fmt(value)}<small>kW</small>${shareHTML}</strong>
        <em>${over
          ? `超出矿箱理论功率 ${fmt(Math.abs(margin))}`
          : `矿箱理论功率余量 ${fmt(margin)}`} kW</em>
      </div>
      <div class="capacity-track" title="${label} ${fmt(value)} kW，矿箱理论功率 ${fmt(theory)} kW">
        <i style="width:${width}%"></i>
      </div>
      ${noteHTML}
    </div>`;
  };
  const capacityRows = capacityRow(
    "在架功率",
    larkRunningPower(lark),
    `在架 ${larkRunningMachines(lark) ?? "—"} / 占位 ${lark.occupied_slots ?? "—"} 台`,
  ) + capacityRow(
    "占位功率",
    lark.reserved_power_kw,
    `占位 ${lark.occupied_slots ?? "—"} 个机位`,
  );
  return `<div class="lark-power-panel">
    <div class="lark-panel-head">
      <span>矿箱容量刻度 · 矿箱理论功率 ${finite(theory) ? `${fmt(theory)} kW` : "未配置"}</span>
      <b>${status}</b>
    </div>
    <div class="capacity-grid">
      ${capacityRows}
    </div>
  </div>`;
}

function machinePowerHTML(row) {
  const metrics = [
    {
      key: "hour-peak",
      label: "单机小时峰值功率",
      value: row.machine_hour_peak_power_w,
      note: finite(row.machine_hour_peak_power_w)
        ? `最高 ${hourOnlyLabel(row.machine_hour_peak_hour)} · ${row.machine_hour_peak_ip || "IP 未记录"}`
        : "当日无有效矿机小时样本",
    },
    {
      key: "daily-average-peak",
      label: "矿箱内矿机当日平均功率峰值",
      value: row.machine_daily_avg_peak_power_w,
      note: finite(row.machine_daily_avg_peak_power_w)
        ? `${fmt(row.machine_daily_avg_peak_valid_hours, 0)} 小时平均 · 最高 ${hourOnlyLabel(row.machine_daily_avg_peak_hour)}`
        : "当日暂无有效矿机小时样本",
    },
    {
      key: "warehouse-machine-average",
      label: "矿箱内矿机小时平均功率",
      value: row.warehouse_machine_avg_power_w,
      note: finite(row.machine_hour_sample_count)
        ? `本小时 ${fmt(row.machine_hour_sample_count, 0)} 台有效`
        : "当日暂无有效矿机小时样本",
    },
  ];
  return `<div class="machine-power-metrics" aria-label="矿机功率指标">
    ${metrics.map(item => `<div class="machine-power-metric" data-machine-power="${item.key}">
      <span>${esc(item.label)}</span>
      <strong>${fmt(item.value)}<small>W</small></strong>
      <div class="machine-power-note" title="${esc(item.note)}">${esc(item.note)}</div>
    </div>`).join("")}
  </div>`;
}

function meterPowerHTML(row) {
  const trendButton = `<button type="button" class="meter-trend-button"
    data-meter-trend-id="${esc(row.warehouse_id)}"
    data-meter-trend-name="${esc(row.warehouse_name)}">
    <i data-lucide="chart-line"></i>查看当日电表功率趋势
  </button>`;
  if (!hasMeterData(row)) {
    return `<div class="meter-power-panel unavailable">
      <div class="meter-power-copy">
        <span>矿箱电表小时实测功率</span>
        <time class="meter-power-time">采样时间未记录</time>
        <strong>—</strong>
      </div>
      <div class="meter-power-context">
        <span>本小时没有对应电表记录</span>
      </div>
      ${trendButton}
    </div>`;
  }

  const meterPower = Number(row.meter_power_kw);
  const theoryPower = Number(row.theoretical_power_kw);
  const theoryAvailable = Number.isFinite(theoryPower) && theoryPower > 0;
  const loadRatio = theoryAvailable ? meterPower / theoryPower * 100 : null;
  const loadWidth = finite(loadRatio)
    ? Math.max(0, Math.min(100, loadRatio))
    : 0;
  const zeroText = meterPower === 0 ? "电表已采集，实测为 0 kW" : "";
  const sampleTime = row.meter_recorded_at
    ? timestampLabel(row.meter_recorded_at, true)
    : "采样时间未记录";

  return `<div class="meter-power-panel" data-meter-power="${esc(meterPower)}">
    <div class="meter-power-copy">
      <span>矿箱电表小时实测功率 <em>电表实测</em></span>
      <time class="meter-power-time">采样时间 ${esc(sampleTime)}</time>
      <strong>${fmt(meterPower)}<small>kW</small></strong>
    </div>
    <div class="meter-power-context">
      ${zeroText ? `<em class="meter-zero">${esc(zeroText)}</em>` : ""}
      ${trendButton}
    </div>
    ${theoryAvailable ? `<div class="meter-power-scale${loadRatio > 100 ? " over-theory" : ""}">
      <div class="meter-power-track" data-meter-load-ratio="${loadRatio.toFixed(2)}" title="电表实测 ${fmt(meterPower)} kW；矿箱理论功率 ${fmt(theoryPower)} kW；占矿箱理论功率 ${fmt(loadRatio)}%">
        <i style="width:${fmt(loadWidth, 2)}%"></i>
        <b aria-hidden="true"></b>
      </div>
      <div class="meter-power-scale-labels">
        <span>0 kW</span>
        <strong>${fmt(loadRatio)}% 理论功率</strong>
        <em>100% · ${fmt(theoryPower)} kW</em>
      </div>
    </div>` : ""}
  </div>`;
}

function cardCoverageHTML(observed, expected = expectedHoursPerDay) {
  const expectedHours = Number(expected) || expectedHoursPerDay;
  const observedHours = Number(observed) || 0;
  const complete = observedHours >= expectedHours;
  const width = Math.max(0, Math.min(100, observedHours / expectedHours * 100));
  return `<div class="card-coverage ${complete ? "complete" : "incomplete"}">
    <span>矿箱当日功率小时覆盖</span>
    <div class="card-coverage-track" title="当日覆盖 ${esc(coverageLabel(observedHours, expectedHours))}">
      <i style="width:${width}%"></i>
    </div>
    <strong>${esc(coverageLabel(observedHours, expectedHours))}</strong>
  </div>`;
}

function environmentReadingsHTML(row) {
  const siteSample = row.site_environment_sampled_at
    ? timestampLabel(row.site_environment_sampled_at) : "未记录";
  const containerSample = row.container_environment_sampled_at
    ? timestampLabel(row.container_environment_sampled_at) : "未记录";
  return `<div class="environment-readings">
    <div class="environment-reading">
      <span>场地环境温湿度</span>
      <div class="environment-reading-values">
        <strong>${fmt(row.site_environment_temperature_c)}<small>°C</small></strong>
        <em>${fmt(row.site_environment_humidity_percent)}<small>%</small></em>
      </div>
      <time title="场地环境采样 ${esc(siteSample)}"><span>采样时间</span>${esc(siteSample)}</time>
    </div>
    <div class="environment-reading">
      <span>矿箱环境温湿度</span>
      <div class="environment-reading-values">
        <strong>${fmt(row.container_environment_temperature_c)}<small>°C</small></strong>
        <em>${fmt(row.container_environment_humidity_percent)}<small>%</small></em>
      </div>
      <time title="矿箱环境采样 ${esc(containerSample)}"><span>采样时间</span>${esc(containerSample)}</time>
    </div>
  </div>`;
}

function cardHTML(row) {
  const observedHours = warehouseHours(row.warehouse_id);
  const outage = outageInference(row);
  const theoreticalPower = warehouseTheoreticalPower(row);
  const machineSample = machineSampleLabel(row);
  if (theoreticalPower != null) {
    row = { ...row, theoretical_power_kw: theoreticalPower };
  }
  if (outage) {
    const theory = warehouseTheoreticalPower(row);
    row = {
      ...row,
      inferred_outage: true,
      actual_power_kw: 0,
      load_ratio: Number.isFinite(theory) && theory > 0 ? 0 : null,
      machine_count: 0,
      power_ratio_overall_w_per_th: null,
      power_ratio_sample_count: 0,
      models: [],
      templates: [],
      work_modes: [],
    };
  }
  const classification = loadClass(row);
  if (row.missing && !outage) {
    return `<article class="warehouse-card missing-card" data-warehouse-id="${esc(row.warehouse_id)}" data-load-class="no_hour">
      <div class="card-head"><div class="card-title"><strong>${esc(row.warehouse_name)}</strong><span class="status status-no_hour">本小时矿箱数据缺失</span></div></div>
      ${cardCoverageHTML(observedHours)}
      ${environmentReadingsHTML(row)}
      <div class="missing-state">
        <strong>暂无上报数据</strong>
        <span>本小时没有矿箱数据，不代表矿箱实际功率为 0 kW。</span>
      </div>
      ${meterPowerHTML(row)}
      ${machinePowerHTML(row)}
    </article>`;
  }
  const hasTheory = finite(row.theoretical_power_kw) && finite(row.load_ratio);
  const overload = hasTheory && row.load_ratio > 1;
  const gap = powerGap(row);
  const actualPowerAvailable = finite(row.actual_power_kw);
  const machineDataAvailable = hasMachineData(row);
  const meterDataAvailable = hasMeterData(row);
  const meterOnly = meterDataAvailable && !machineDataAvailable;
  const environmentOnly = Boolean(
    row.environment_data_available
    && !machineDataAvailable
    && !meterDataAvailable
  );
  const zeroPower = actualPowerAvailable && Number(row.actual_power_kw) === 0;
  const powerMissing = machineDataAvailable && !actualPowerAvailable;
  const loadPercent = hasTheory
    ? Math.max(0, Math.min(100, Number(row.load_ratio) * 100)) : null;
  const installedMachines = larkRunningMachines(row.lark_power);
  const reportingMismatch = finite(installedMachines)
    && Number(installedMachines) !== Number(row.machine_count);
  const capacityCountLabel = larkCapacityCountLabel(row.lark_power);
  const reportingBadge = finite(installedMachines)
    ? `<span class="reporting ${reportingMismatch ? "warn" : "ok"}">上报 ${row.machine_count} / ${capacityCountLabel} ${installedMachines} 台</span>`
    : "";
  const statusText = environmentOnly
    ? "本小时功率数据缺失"
    : meterOnly
    ? "矿机小时数据缺失"
    : loadClassLabel(classification, row);
  const details = environmentOnly
    ? `<button type="button" disabled title="本小时只有温湿度数据，没有功率明细">无功率明细</button>`
    : outage
    ? `<button type="button" disabled title="本小时为停电推断，没有单机明细">本小时无明细</button>`
    : meterOnly
    ? `<button type="button" disabled title="本小时只有电表数据，没有矿机明细">仅电表数据</button>`
    : detailAvailable()
    ? `<button type="button" data-detail-id="${esc(row.warehouse_id)}" aria-label="查看 ${esc(row.warehouse_name)} 详情">详情<i data-lucide="arrow-up-right"></i></button>`
    : `<button type="button" disabled title="历史日期仅保留矿箱汇总，明细保留最新一天">仅汇总</button>`;
  const cardClasses = [
    "warehouse-card",
    outage ? "inferred-outage-card" : "",
    environmentOnly ? "environment-only-card" : "",
    overload ? "overload" : "",
    classification === "below" ? "below-theory" : "",
    meterOnly ? "meter-only-card" : "",
    hasTheory ? "" : "actual-only",
  ].filter(Boolean).join(" ");
  return `<article class="${cardClasses}" data-warehouse-id="${esc(row.warehouse_id)}" data-load-class="${esc(classification)}">
    <div class="card-head">
      <div class="card-title"><strong>${esc(row.warehouse_name)}</strong><span class="status status-${outage ? "outage" : esc(classification)}">${esc(statusText)}</span></div>
      ${details}
    </div>
    ${cardCoverageHTML(observedHours)}
    ${environmentReadingsHTML(row)}
    <div class="power-block">
      <div class="power-label">矿箱小时实际功率<time class="power-time">采样时间 ${esc(machineSample)}</time>${outage
        ? `<span class="inferred-outage-badge">停电推断</span>`
        : environmentOnly
          ? `<span class="reporting meter-only">本小时功率数据缺失</span>`
        : !machineDataAvailable
          ? `<span class="reporting meter-only">矿机数据缺失</span>`
          : ""}${reportingBadge}</div>
      <div class="power-line">
        <span class="actual-power${machineDataAvailable ? "" : " unavailable"}">${machineDataAvailable ? fmt(row.actual_power_kw) : "—"}${machineDataAvailable ? "<small>kW</small>" : ""}</span>
        ${environmentOnly
          ? `<span class="power-unavailable">本小时只有温湿度数据，不推断停电或 0 kW</span>`
          : !machineDataAvailable
          ? `<span class="power-unavailable">本小时仅展示电表实测</span>`
          : hasTheory
            ? `<span class="power-reference">矿箱理论功率 ${fmt(row.theoretical_power_kw)} kW</span>`
            : ""}
      </div>
      ${outage ? `<div class="inferred-outage-note">本小时没有矿箱小时记录；该矿箱当日有 ${esc(coverageLabel(outage.observed, outage.expected))}，按部分小时缺失规则推断为停电，实际功率按 0 kW 展示。</div>` : ""}
      ${!outage && zeroPower ? `<div class="zero-power-note">本小时有上报数据，实际功率为 0 kW</div>` : ""}
      ${powerMissing ? `<div class="power-missing-note">本小时有矿机上报记录，但矿机小时汇总功率缺失</div>` : ""}
      ${hasTheory ? `<div class="power-comparison${gap?.over ? " over" : ""}">
        <div class="power-comparison-track"
          title="矿箱小时实际功率 ${fmt(row.actual_power_kw)} kW，矿箱理论功率 ${fmt(row.theoretical_power_kw)} kW，占矿箱理论功率 ${fmt(row.load_ratio * 100)}%">
          <i style="width:${fmt(loadPercent, 2)}%"></i>
        </div>
        <div class="power-comparison-labels">
          <span>占矿箱理论功率 ${fmt(row.load_ratio * 100)}%</span>
          <strong>${gap
            ? gap.value === 0
              ? "达到矿箱理论功率"
              : gap.over
                ? `超出矿箱理论功率 ${fmt(Math.abs(gap.value))} kW`
                : `矿箱理论功率余量 ${fmt(gap.value)} kW`
            : "差值不可用"}</strong>
        </div>
      </div>` : ""}
      ${meterPowerHTML(row)}
    </div>
    ${larkPanelHTML(row)}
    <div class="card-glance">
      <div class="glance-item">
        <span>矿箱小时整体功耗比</span>
        <strong>${fmtRatio(row.power_ratio_overall_w_per_th)}<small>W/TH</small></strong>
      </div>
      <div class="glance-item">
        <span>本小时运行矿机数量</span>
        <strong>${machineDataAvailable
          ? `${row.machine_count}<small>台</small>`
          : `<span class="unavailable-value">—</span>`}</strong>
      </div>
    </div>
    ${distributionTriggerHTML(row)}
    ${machinePowerHTML(row)}
  </article>`;
}

function render() {
  if (!dayData || dayData.date !== selectedDate) return;
  const centerId = $("site").value;
  const site = currentSite();
  const hour = Number($("hour").value);
  const siteWarehouses = siteWarehousesForSite(site, false);
  const summarySiteWarehouses = siteWarehousesForSite(site, true);
  const temporarySiteWarehouses = siteWarehouses.filter(isTemporaryWarehouse);
  const summaryWarehouseIds = new Set(
    summarySiteWarehouses.map(warehouse => warehouse.warehouse_id),
  );
  const configuredIds = new Set(
    siteWarehouses.map(warehouse => warehouse.warehouse_id),
  );
  currentRows = dayData.warehouse_rows.filter(row =>
    row.data_center_id === centerId
    && row.hour === hour
    && configuredIds.has(row.warehouse_id)
  );
  const summaryCurrentRows = currentRows.filter(row =>
    summaryWarehouseIds.has(row.warehouse_id)
  );
  const machineRows = summaryCurrentRows.filter(hasMachineData);
  const meterRows = summaryCurrentRows.filter(hasMeterData);
  const activeWarehouseCount = summarySiteWarehouses.length;
  const machineCount = sum(machineRows, "machine_count");
  const actualPower = finiteSum(machineRows, "actual_power_kw");
  const meterPower = finiteSum(meterRows, "meter_power_kw");
  const theoryPower = siteTheoreticalPower(dailyFor(selectedDate, site))
    ?? sum(summaryCurrentRows, "theoretical_power_kw");
  const validSamples = sum(machineRows, "power_ratio_sample_count");
  const lark = larkPowerSnapshot(site, selectedDate);
  const machineReportedBoxes = new Set(
    machineRows.map(row => row.warehouse_id),
  ).size;
  const meterCoveredBoxes = new Set(
    meterRows.map(row => row.warehouse_id),
  ).size;
  const larkMatched = lark.matched;
  const larkRunning = lark.runningPower;
  const larkReserved = lark.reservedPower;
  const larkCountLabel = "在架";
  const daily = dailyFor(selectedDate, site);
  const observedHours = daily?.hours_with_data ?? daily?.hours?.length ?? hours.length;
  const expectedHours = daily?.expected_hours ?? expectedHoursPerDay;
  const currentHourLabel = hourLabel(hour);
  $("brand-mark").textContent = site.data_center_name.charAt(0).toUpperCase();
  $("brand-name").textContent = site.data_center_name;
  const trendLabel = trendMetric === "ratio"
    ? "矿箱整体功耗比趋势"
    : trendMetric === "environment"
      ? "环境与矿机温度趋势"
      : "矿箱功率趋势";
  $("trend-title").textContent = `${site.data_center_name} ${trendLabel}`;
  $("trend").setAttribute("aria-label", `${site.data_center_name} ${trendLabel}`);
  const temporaryWarehouseLabel = temporarySiteWarehouses
    .map(warehouse => warehouse.warehouse_name)
    .join("、");
  const warehouseCoverage = temporaryWarehouseLabel
    ? `汇总 ${activeWarehouseCount} 个矿箱 · 另展示 ${temporaryWarehouseLabel}`
    : `${activeWarehouseCount} 个矿箱`;
  $("meta").textContent = `当前 ${selectedDate}（UTC 数据日）· 浏览器本地 ${localDayRangeLabel(selectedDate)} · ${siteCoverageLabel(daily, site)} · ${warehouseCoverage}`;
  document.title = `${site.data_center_name} · 矿箱负荷 · ${DISPLAY_TIMEZONE_LABEL}`;
  renderCoverage(daily, site, lark);
  $("notice").innerHTML = `
    <div class="notice-line">
      <b>时区</b>
      <span>按浏览器时区 ${esc(TIMEZONE_SCOPE)} 展示，数据仍按 UTC 小时存储。</span>
    </div>
    <div class="notice-line">
      <b>电表</b>
      <span>取对应 UTC 小时最接近整点的一条读数。</span>
    </div>
    <div class="notice-line">
      <b>容量</b>
      <span>${lark.available
        ? `使用当日在架功率与占位功率，更新于 ${esc(syncTimeLabel(lark.syncedAt))}。`
        : "当日无在架与占位容量快照，不沿用其他日期。"}</span>
    </div>`;
  $("metrics").innerHTML = `<div class="overview-power-grid">
      ${overviewMetric(
        "矿箱小时实际功率", fmt(actualPower), "kW",
        powerMarginHTML(actualPower, theoryPower),
        {
          key: "actual",
          scope: currentHourLabel,
          meta: `矿机数据覆盖 <b>${machineReportedBoxes}/${activeWarehouseCount}</b> 箱 · 上报矿机 <b>${fmt(machineCount, 0)}${lark.available && finite(lark.runningMachines) ? `/${larkCountLabel} ${fmt(lark.runningMachines, 0)}` : ""}</b> 台`,
        },
      )}
      ${overviewMetric(
        "矿箱电表小时实测功率", fmt(meterPower), "kW",
        powerMarginHTML(meterPower, theoryPower),
        {
          key: "meter",
          scope: currentHourLabel,
          meta: `电表数据覆盖 <b>${meterCoveredBoxes}/${activeWarehouseCount}</b> 箱`,
        },
      )}
      ${overviewMetric(
        "在架功率",
        fmt(larkRunning), "kW",
        powerMarginHTML(larkRunning, theoryPower),
        {
          key: "mounted",
          scope: lark.available ? "当日容量数据" : "当日缺失",
          meta: lark.available
            ? `容量数据覆盖 ${lark.mountedPowerCount}/${larkMatched} 箱${finite(lark.runningMachines) ? ` · ${larkCountLabel} <b>${fmt(lark.runningMachines, 0)}</b> 台` : ""}`
            : "当日在架与占位容量数据缺失",
        },
      )}
      ${overviewMetric(
        "占位功率", fmt(larkReserved), "kW",
        powerMarginHTML(larkReserved, theoryPower),
        {
          key: "reserved",
          scope: lark.available ? "当日容量数据" : "当日缺失",
          meta: lark.available
            ? `容量数据覆盖 ${lark.reservedPowerCount}/${larkMatched} 箱${finite(lark.occupiedSlots) ? ` · 占位 <b>${fmt(lark.occupiedSlots, 0)}</b> 个机位` : ""}`
            : "当日在架与占位容量数据缺失",
        },
      )}
    </div>
    <div class="overview-support">
      ${overviewSupportMetric(
        "场地当日小时覆盖", `${observedHours ?? "—"}/${expectedHours}`, "小时",
        `当前小时 ${hourLabel(hour)}`, "hour-coverage",
      )}
      ${overviewSupportMetric(
        "场地小时整体功耗比", fmtRatio(ratio(summaryCurrentRows)), "W/TH",
        `口径：当前小时有效矿机功耗汇总 ÷ 有效算力汇总 · ${fmt(machineCount, 0)} 台 · 有效样本 ${validSamples}`,
        "ratio",
      )}
    </div>`;

  const search = $("search").value.trim().toLowerCase();
  let rows = siteWarehouses.map(warehouse => {
    const measured = currentRows.find(
      row => row.warehouse_id === warehouse.warehouse_id,
    );
    const larkPower = larkRecordFor(warehouse, selectedDate);
    return measured
      ? { ...warehouse, ...measured, lark_power: larkPower }
      : (() => {
        const dayMachineRow = dayData.warehouse_rows.find(row =>
          row.data_center_id === warehouse.data_center_id
          && row.warehouse_id === warehouse.warehouse_id
        );
        const missingRow = {
          ...warehouse,
          ...machinePowerStatsFromRow(dayMachineRow),
          lark_power: larkPower,
          hour,
          missing: true,
          theoretical_power_kw: warehouseTheoreticalPower(warehouse),
        };
        missingRow.inferred_outage = Boolean(outageInference(missingRow));
        return missingRow;
      })();
  });
  rows = rows.filter(row => JSON.stringify([
    row.warehouse_name, row.models, row.work_modes, row.templates,
    row.lark_power,
  ]).toLowerCase().includes(search));
  if (loadFilter !== "all") {
    rows = rows.filter(row => loadClass(row) === loadFilter);
  }
  const sort = $("sort").value;
  const sortKey = {
    power: "actual_power_kw",
    meter: "meter_power_kw",
  }[sort];
  const sortDirection = document.querySelector(
    'input[name="sort-order"]:checked',
  )?.value === "desc" ? "desc" : "asc";
  const byNameAsc = (a, b) => a.warehouse_name.localeCompare(
    b.warehouse_name, undefined, { numeric: true },
  );
  rows.sort((a, b) => {
    if (sort === "name") {
      const aUnavailable = a.missing && !outageInference(a);
      const bUnavailable = b.missing && !outageInference(b);
      if (aUnavailable !== bUnavailable) return aUnavailable ? 1 : -1;
      const direction = sortDirection === "asc" ? 1 : -1;
      return byNameAsc(a, b) * direction;
    }
    const aOutage = Boolean(outageInference(a));
    const bOutage = Boolean(outageInference(b));
    const aValue = sort === "available"
      ? warehouseActualMargin(a)
      : aOutage && sort === "power" ? 0 : a[sortKey];
    const bValue = sort === "available"
      ? warehouseActualMargin(b)
      : bOutage && sort === "power" ? 0 : b[sortKey];
    const aMissing = (a.missing && !aOutage) || !finite(aValue);
    const bMissing = (b.missing && !bOutage) || !finite(bValue);
    if (aMissing !== bMissing) return aMissing ? 1 : -1;
    if (aMissing) return byNameAsc(a, b);
    const difference = Number(aValue) - Number(bValue);
    return (sortDirection === "asc" ? difference : -difference)
      || byNameAsc(a, b);
  });

  const visibleSummaryCount = rows.filter(row =>
    !isTemporaryWarehouse(row)
  ).length;
  const visibleTemporaryLabel = rows
    .filter(isTemporaryWarehouse)
    .map(row => row.warehouse_name)
    .join("、");
  const countSummary = visibleTemporaryLabel
    ? ` · 另展示 ${visibleTemporaryLabel}`
    : "";
  $("count").textContent =
    `${site.data_center_name} · ${visibleSummaryCount} 个矿箱${countSummary}`;
  $("detail-note").textContent = detailAvailable()
    ? "当前日期支持下钻到算力组、型号、档位和单机（含功耗上限）"
    : "该日期只保留矿箱汇总；单机明细需当日导出";
  $("empty").hidden = rows.length > 0;
  $("cards").innerHTML = rows.map(cardHTML).join("");
  iconize();
  renderTrend();
  ensureSingleAnalysisData();
}

function dailySeries() {
  const site = currentSite();
  return site.daily_summary.map(item => {
    const observed = item.hours_with_data ?? item.hours?.length;
    const expected = item.expected_hours ?? expectedHoursPerDay;
    const meterHours = item.meter_hours_with_data
      ?? item.meter_hour_count
      ?? observed;
    const complete = item.is_fully_complete ?? (
      item.is_complete ?? observed === expected
    );
    return {
      key: item.date,
      label: `${localUtcDayStartShort(item.date)}${complete ? "" : "*"}`,
      periodLabel: `${localDayRangeLabel(item.date)} · 当日有效小时平均`,
      ratio: item.power_ratio_overall_w_per_th,
      actualPower: finite(item.actual_power_kw) && observed
        ? item.actual_power_kw / observed : null,
      meterPower: finite(item.meter_hour_sum_kw) && meterHours
        ? item.meter_hour_sum_kw / meterHours : null,
      meterPeakPower: finite(item.meter_hour_peak_kw)
        ? Number(item.meter_hour_peak_kw) : null,
      meterPeakHour: finite(item.meter_hour_peak_hour)
        ? Number(item.meter_hour_peak_hour) : null,
      siteEnvironmentTemperature:
        finite(item.site_environment_temperature_avg_c)
          ? Number(item.site_environment_temperature_avg_c) : null,
      siteEnvironmentHumidity:
        finite(item.site_environment_humidity_avg_percent)
          ? Number(item.site_environment_humidity_avg_percent) : null,
      containerEnvironmentTemperature:
        finite(item.container_environment_temperature_avg_c)
          ? Number(item.container_environment_temperature_avg_c) : null,
      containerEnvironmentHumidity:
        finite(item.container_environment_humidity_avg_percent)
          ? Number(item.container_environment_humidity_avg_percent) : null,
      machineTemperature:
        machineTemperature(item.machine_temperature_avg_c),
      environmentAvailable: Boolean(item.environment_hours_with_data),
      powerAvailable: Boolean(observed),
      theoreticalPower: siteTheoreticalPower(item),
      runningPower: larkPowerSnapshot(site, item.date).runningPower,
      detail: item,
      complete,
      missing: false,
    };
  });
}

function hourlyFallbackSummary(rows) {
  const machineRows = rows.filter(row =>
    finite(row.actual_power_kw) || Number(row.machine_count) > 0
  );
  const averageField = (sourceRows, key, normalize = value => value) => {
    const values = sourceRows
      .map(row => Number(row[key]))
      .map(normalize)
      .filter(Number.isFinite);
    return values.length
      ? values.reduce((total, value) => total + value, 0) / values.length
      : null;
  };
  const validPower = finiteSum(
    machineRows,
    "power_ratio_valid_power_sum_w",
  );
  const validHashrate = finiteSum(
    machineRows,
    "power_ratio_valid_hashrate_sum_ths",
  );
  const siteEnvironmentTemperature = averageField(
    rows,
    "site_environment_temperature_c",
  );
  const siteEnvironmentHumidity = averageField(
    rows,
    "site_environment_humidity_percent",
  );
  const containerEnvironmentTemperature = averageField(
    rows,
    "container_environment_temperature_c",
  );
  const containerEnvironmentHumidity = averageField(
    rows,
    "container_environment_humidity_percent",
  );
  return {
    actual_power_kw: machineRows.length
      ? finiteSum(machineRows, "actual_power_kw") : null,
    meter_hour_sum_kw: finiteSum(rows, "meter_power_kw"),
    power_ratio_overall_w_per_th: validHashrate > 0
      ? validPower / validHashrate : null,
    machine_count: machineRows.reduce(
      (total, row) => total + (Number(row.machine_count) || 0),
      0,
    ),
    power_ratio_sample_count: machineRows.reduce(
      (total, row) => total + (Number(row.power_ratio_sample_count) || 0),
      0,
    ),
    site_environment_temperature_c: siteEnvironmentTemperature,
    site_environment_humidity_percent: siteEnvironmentHumidity,
    container_environment_temperature_c: containerEnvironmentTemperature,
    container_environment_humidity_percent: containerEnvironmentHumidity,
    machine_temperature_c: averageField(
      machineRows, "temperature_avg_c", machineTemperature,
    ),
    environment_data_available: [
      siteEnvironmentTemperature,
      siteEnvironmentHumidity,
      containerEnvironmentTemperature,
      containerEnvironmentHumidity,
    ].some(value => value != null),
  };
}

function hourlySeries() {
  const site = currentSite();
  const daily = dailyFor(selectedDate);
  const lark = larkPowerSnapshot(site, selectedDate);
  const theoryPower = siteTheoreticalPower();
  const powerHours = new Set(
    (site?.hours_by_date?.[selectedDate] || []).map(Number),
  );
  const summaries = new Map(
    (dayData.hourly_summary || []).map(item => [Number(item.hour), item]),
  );
  const rowsByHour = new Map();
  for (const row of dayData.warehouse_rows || []) {
    if (row.data_center_id !== site?.data_center_id
      || !isSummaryWarehouseRow(row, site)) {
      continue;
    }
    const hour = Number(row.hour);
    if (!rowsByHour.has(hour)) rowsByHour.set(hour, []);
    rowsByHour.get(hour).push(row);
  }
  const meterPeakPower = finite(daily?.meter_hour_peak_kw)
    ? Number(daily.meter_hour_peak_kw) : null;
  const meterPeakHour = finite(daily?.meter_hour_peak_hour)
    ? Number(daily.meter_hour_peak_hour) : null;
  return Array.from({ length: expectedHoursPerDay }, (_, index) => {
    const hour = Number(`${compactDate(selectedDate)}${String(index).padStart(2, "0")}`);
    const summary = summaries.get(hour);
    const hourRows = rowsByHour.get(hour) || [];
    const fallback = hourlyFallbackSummary(hourRows);
    const hasPower = powerHours.has(hour);
    return {
      key: String(hour),
      label: localHourClockLabel(hour),
      periodLabel: hourLabel(hour),
      ratio: summary?.power_ratio_overall_w_per_th
        ?? fallback.power_ratio_overall_w_per_th,
      actualPower: hasPower
        ? summary?.actual_power_kw ?? fallback.actual_power_kw
        : null,
      meterPower: summary?.meter_hour_sum_kw
        ?? fallback.meter_hour_sum_kw,
      meterPeakPower,
      meterPeakHour,
      siteEnvironmentTemperature:
        summary?.site_environment_temperature_c
          ?? fallback.site_environment_temperature_c,
      siteEnvironmentHumidity:
        summary?.site_environment_humidity_percent
          ?? fallback.site_environment_humidity_percent,
      containerEnvironmentTemperature:
        summary?.container_environment_temperature_c
          ?? fallback.container_environment_temperature_c,
      containerEnvironmentHumidity:
        summary?.container_environment_humidity_percent
          ?? fallback.container_environment_humidity_percent,
      machineTemperature: machineTemperature(summary?.machine_temperature_c)
        ?? fallback.machine_temperature_c,
      environmentAvailable: Boolean(
        summary?.environment_data_available
          ?? fallback.environment_data_available,
      ),
      powerAvailable: hasPower,
      theoreticalPower: theoryPower,
      runningPower: lark.available ? lark.runningPower : null,
      detail: {
        machine_count: summary?.machine_count
          ?? fallback.machine_count,
        power_ratio_sample_count: summary?.power_ratio_sample_count
          ?? fallback.power_ratio_sample_count,
      },
      missing: !hasPower,
    };
  });
}

function combinedTrendPanelDefinitions(scope = combinedTrendScope) {
  const siteScope = scope !== "warehouse";
  return [
    {
      key: "temperature",
      label: "温度",
      unit: "°C",
      height: 96,
      digits: 1,
      minSpan: 1,
      paddingRatio: 0.14,
    },
    {
      key: "humidity",
      label: "湿度",
      unit: "%",
      height: 76,
      digits: 0,
      minSpan: 2,
      paddingRatio: 0.14,
      min: 0,
      max: 100,
    },
    {
      key: "power",
      label: siteScope ? "负荷" : "单箱功率",
      unit: siteScope ? "MW" : "kW",
      height: 102,
      digits: 2,
      minSpan: siteScope ? 0.1 : 1,
      paddingRatio: 0.1,
      min: 0,
    },
    {
      key: "ratio",
      label: "功耗比",
      unit: "W/TH",
      height: 80,
      digits: 2,
      minSpan: 0.3,
      paddingRatio: 0.16,
      min: 0,
    },
  ];
}

function combinedTrendDefinitionsForScope(scope = combinedTrendScope) {
  const siteScope = scope !== "warehouse";
  const powerFactor = siteScope ? 0.001 : 1;
  return [
    {
      key: "siteTemperature",
      panel: "temperature",
      label: "场地环境温度",
      unit: "°C",
      className: "site-environment",
      value: item => item.siteTemperature,
    },
    {
      key: "containerTemperature",
      panel: "temperature",
      label: siteScope ? "矿箱环境温度均值" : "所选矿箱环境温度",
      unit: "°C",
      className: "container-environment",
      value: item => item.containerTemperature,
    },
    {
      key: "machineTemperature",
      panel: "temperature",
      label: siteScope ? "矿箱内矿机温度均值" : "所选矿箱内矿机温度",
      unit: "°C",
      className: "machine-temperature",
      value: item => item.machineTemperature,
    },
    {
      key: "siteHumidity",
      panel: "humidity",
      label: "场地环境湿度",
      unit: "%",
      className: "site-environment-humidity",
      value: item => item.siteHumidity,
    },
    {
      key: "containerHumidity",
      panel: "humidity",
      label: siteScope ? "矿箱环境湿度均值" : "所选矿箱环境湿度",
      unit: "%",
      className: "container-environment-humidity",
      value: item => item.containerHumidity,
    },
    {
      key: "actualPower",
      panel: "power",
      label: siteScope ? "矿机上报场地负荷" : "单箱矿机上报功率",
      unit: siteScope ? "MW" : "kW",
      className: "actual",
      value: item => item.actualPower == null
        ? null : Number(item.actualPower) * powerFactor,
    },
    {
      key: "meterPower",
      panel: "power",
      label: siteScope ? "电表场地负荷" : "单箱电表实测功率",
      unit: siteScope ? "MW" : "kW",
      className: "meter",
      value: item => item.meterPower == null
        ? null : Number(item.meterPower) * powerFactor,
    },
    {
      key: "ratio",
      panel: "ratio",
      label: siteScope ? "场地整体功耗比" : "所选矿箱功耗比",
      unit: "W/TH",
      className: "ratio",
      value: item => item.ratio,
    },
  ];
}

function combinedTrendWarehousesForSite(site = currentSite()) {
  return warehouses
    .filter(warehouse =>
      warehouse.data_center_id === site?.data_center_id
    )
    .sort((left, right) =>
      String(left.warehouse_name || left.warehouse_id).localeCompare(
        String(right.warehouse_name || right.warehouse_id),
        undefined,
        { numeric: true },
      )
    );
}

function populateCombinedTrendWarehouses(site = currentSite()) {
  const select = $("combined-trend-warehouse");
  const siteWarehouses = combinedTrendWarehousesForSite(site);
  const previous = combinedTrendWarehouseId;
  select.innerHTML = siteWarehouses.map(warehouse =>
    `<option value="${esc(warehouse.warehouse_id)}">${esc(warehouse.warehouse_name || warehouse.warehouse_id)}</option>`
  ).join("");
  const preferred = siteWarehouses.find(warehouse =>
    String(warehouse.warehouse_id) === String(previous)
  ) || siteWarehouses[0];
  combinedTrendWarehouseId = preferred
    ? String(preferred.warehouse_id)
    : "";
  select.value = combinedTrendWarehouseId;
  select.disabled = !siteWarehouses.length;
  return siteWarehouses;
}

function combinedTrendWarehouseName(warehouseId = combinedTrendWarehouseId) {
  return combinedTrendWarehousesForSite().find(warehouse =>
    String(warehouse.warehouse_id) === String(warehouseId)
  )?.warehouse_name || "未选择矿箱";
}

function syncCombinedTrendScopeControls() {
  document.querySelectorAll("[data-combined-scope]").forEach(button => {
    button.setAttribute(
      "aria-pressed",
      button.dataset.combinedScope === combinedTrendScope ? "true" : "false",
    );
  });
  const warehouseMode = combinedTrendScope === "warehouse";
  $("combined-trend-warehouse-wrap").hidden = !warehouseMode;
  $("combined-trend-warehouse").setAttribute(
    "aria-label",
    warehouseMode ? "组合趋势矿箱" : "组合趋势矿箱（仅单箱视角使用）",
  );
}

function finiteAverage(values) {
  const valid = values
    .map(Number)
    .filter(Number.isFinite);
  return valid.length
    ? valid.reduce((total, value) => total + value, 0) / valid.length
    : null;
}

function uniqueFiniteAverage(values) {
  return finiteAverage([...new Set(
    values
      .map(Number)
      .filter(Number.isFinite),
  )]);
}

function combinedUtcDates(startDate, endDate) {
  const [startYear, startMonth, startDay] = String(startDate).split("-").map(Number);
  const [endYear, endMonth, endDay] = String(endDate).split("-").map(Number);
  if (!startYear || !startMonth || !startDay || !endYear || !endMonth || !endDay) {
    return [];
  }
  const cursor = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const end = new Date(Date.UTC(endYear, endMonth - 1, endDay));
  const result = [];
  while (cursor <= end && result.length < 370) {
    result.push([
      cursor.getUTCFullYear(),
      String(cursor.getUTCMonth() + 1).padStart(2, "0"),
      String(cursor.getUTCDate()).padStart(2, "0"),
    ].join("-"));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

function combinedHourSnapshot(hour, rows) {
  const validRows = rows.filter(row => Number(row.hour) === Number(hour));
  const actualPowerRows = validRows.filter(row => finite(row.actual_power_kw));
  const meterPowerRows = validRows.filter(row => finite(row.meter_power_kw));
  const ratioRows = validRows.filter(row =>
    finite(row.power_ratio_valid_power_sum_w)
    && finite(row.power_ratio_valid_hashrate_sum_ths)
  );
  const ratioPowerW = ratioRows.reduce(
    (total, row) => total + Number(row.power_ratio_valid_power_sum_w),
    0,
  );
  const ratioHashrateThs = ratioRows.reduce(
    (total, row) => total + Number(row.power_ratio_valid_hashrate_sum_ths),
    0,
  );
  return {
    key: String(hour),
    hour: Number(hour),
    timestamp: utcHourDate(hour),
    siteTemperature: uniqueFiniteAverage(
      validRows.map(row => row.site_environment_temperature_c),
    ),
    siteHumidity: uniqueFiniteAverage(
      validRows.map(row => row.site_environment_humidity_percent),
    ),
    containerTemperature: finiteAverage(
      validRows.map(row => row.container_environment_temperature_c),
    ),
    containerHumidity: finiteAverage(
      validRows.map(row => row.container_environment_humidity_percent),
    ),
    machineTemperature: finiteAverage(
      validRows.map(row => machineTemperature(row.temperature_avg_c)),
    ),
    actualPower: actualPowerRows.length
      ? actualPowerRows.reduce(
        (total, row) => total + Number(row.actual_power_kw),
        0,
      )
      : null,
    meterPower: meterPowerRows.length
      ? meterPowerRows.reduce(
        (total, row) => total + Number(row.meter_power_kw),
        0,
      )
      : null,
    ratio: ratioRows.length && ratioHashrateThs > 0
      ? ratioPowerW / ratioHashrateThs
      : null,
    ratioPowerW: ratioRows.length ? ratioPowerW : null,
    ratioHashrateThs: ratioRows.length ? ratioHashrateThs : null,
    warehouseCount: new Set(
      validRows.map(row => row.warehouse_id).filter(Boolean),
    ).size,
  };
}

function combinedDailySnapshot(date, hourlySnapshots) {
  const valid = hourlySnapshots.filter(item => item.warehouseCount > 0);
  const [year, month, day] = String(date).split("-").map(Number);
  const ratioSamples = valid.filter(item =>
    finite(item.ratioPowerW) && finite(item.ratioHashrateThs)
  );
  const ratioPowerW = ratioSamples.reduce(
    (total, item) => total + Number(item.ratioPowerW),
    0,
  );
  const ratioHashrateThs = ratioSamples.reduce(
    (total, item) => total + Number(item.ratioHashrateThs),
    0,
  );
  return {
    key: date,
    timestamp: new Date(year, month - 1, day, 12),
    siteTemperature: finiteAverage(
      valid.map(item => item.siteTemperature),
    ),
    siteHumidity: finiteAverage(
      valid.map(item => item.siteHumidity),
    ),
    containerTemperature: finiteAverage(
      valid.map(item => item.containerTemperature),
    ),
    containerHumidity: finiteAverage(
      valid.map(item => item.containerHumidity),
    ),
    machineTemperature: finiteAverage(
      valid.map(item => item.machineTemperature),
    ),
    actualPower: finiteAverage(valid.map(item => item.actualPower)),
    meterPower: finiteAverage(valid.map(item => item.meterPower)),
    ratio: ratioSamples.length && ratioHashrateThs > 0
      ? ratioPowerW / ratioHashrateThs
      : null,
    ratioPowerW: ratioSamples.length ? ratioPowerW : null,
    ratioHashrateThs: ratioSamples.length ? ratioHashrateThs : null,
    warehouseCount: valid.reduce(
      (maximum, item) => Math.max(maximum, item.warehouseCount),
      0,
    ),
    validHours: valid.length,
  };
}

function combinedTrendSeries(
  payloads,
  dates,
  scope = combinedTrendScope,
  warehouseId = combinedTrendWarehouseId,
) {
  const payloadByDate = new Map(payloads.map(item => [item.date, item.payload]));
  const hourlyByDate = new Map();
  for (const date of dates) {
    const rows = payloadByDate.get(date)?.warehouse_rows || [];
    const scopedRows = scope === "warehouse"
      ? rows.filter(row =>
        warehouseId != null
        && String(row.warehouse_id) === String(warehouseId)
      )
      : rows.filter(row => isSummaryWarehouseRow(row));
    hourlyByDate.set(
      date,
      Array.from({ length: expectedHoursPerDay }, (_, index) =>
        combinedHourSnapshot(utcHourIndex(date, index), scopedRows)
      ),
    );
  }
  const hourly = dates.flatMap(date => hourlyByDate.get(date) || []);
  const hourlyByLocalDate = new Map();
  for (const item of hourly) {
    const localDate = localDateLabel(item.timestamp);
    if (!hourlyByLocalDate.has(localDate)) {
      hourlyByLocalDate.set(localDate, []);
    }
    hourlyByLocalDate.get(localDate).push(item);
  }
  const daily = [...hourlyByLocalDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([localDate, snapshots]) =>
      combinedDailySnapshot(localDate, snapshots)
    );
  return { daily, hourly };
}

function combinedAvailableLocalDates() {
  const available = [
    ...(currentSite()?.available_dates || dates || []),
  ].sort();
  const localDates = new Set();
  for (const date of available) {
    for (let hour = 0; hour < expectedHoursPerDay; hour += 1) {
      const localDate = localDateLabel(utcHourDate(utcHourIndex(date, hour)));
      if (localDate !== "—") localDates.add(localDate);
    }
  }
  return [...localDates].sort();
}

function combinedLocalHourOptions(localDate) {
  const availableUtcDates = new Set(
    currentSite()?.available_dates || dates || [],
  );
  const options = [];
  const seen = new Set();
  for (let localHour = 0; localHour < expectedHoursPerDay; localHour += 1) {
    const hour = localWallClockHourKey(localDate, localHour);
    if (hour == null || seen.has(hour)
      || !availableUtcDates.has(utcDateStringFromHour(hour))) {
      continue;
    }
    seen.add(hour);
    options.push({ hour, localHour });
  }
  return options;
}

function populateCombinedTrendHourSelect(selectId, localDate, edge) {
  const select = $(selectId);
  const previousLocalHour =
    select.selectedOptions[0]?.dataset.localHour || select.dataset.localHour;
  const options = combinedLocalHourOptions(localDate);
  select.innerHTML = options.map(option =>
    `<option value="${option.hour}" data-local-hour="${option.localHour}">${String(option.localHour).padStart(2, "0")}:00</option>`
  ).join("");
  const preferred = options.find(option =>
    String(option.localHour) === String(previousLocalHour)
  );
  const fallback = edge === "end" ? options.at(-1) : options[0];
  const selected = preferred || fallback;
  if (selected) {
    select.value = String(selected.hour);
    select.dataset.localHour = String(selected.localHour);
  } else {
    delete select.dataset.localHour;
  }
  select.disabled = !options.length;
}

function populateCombinedTrendHours() {
  populateCombinedTrendHourSelect(
    "combined-trend-start-hour",
    $("combined-trend-start").value,
    "start",
  );
  populateCombinedTrendHourSelect(
    "combined-trend-end-hour",
    $("combined-trend-end").value,
    "end",
  );
}

function syncCombinedTrendModeControls() {
  const hourly = combinedTrendMode === "hourly";
  $("combined-trend-start-hour-wrap").hidden = !hourly;
  $("combined-trend-end-hour-wrap").hidden = !hourly;
}

function combinedSelectedTimeRange() {
  const startDate = $("combined-trend-start").value;
  const endDate = $("combined-trend-end").value;
  if (!startDate || !endDate) return null;
  if (combinedTrendMode === "hourly") {
    const startHour = Number($("combined-trend-start-hour").value);
    const endHour = Number($("combined-trend-end-hour").value);
    if (!Number.isFinite(startHour) || !Number.isFinite(endHour)) return null;
    return { startDate, endDate, startHour, endHour };
  }
  const startOptions = combinedLocalHourOptions(startDate);
  const endOptions = combinedLocalHourOptions(endDate);
  if (!startOptions.length || !endOptions.length) return null;
  return {
    startDate,
    endDate,
    startHour: startOptions[0].hour,
    endHour: endOptions.at(-1).hour,
  };
}

function normalizeCombinedTrendSelection(changedEdge) {
  if (combinedTrendMode !== "hourly") return;
  const startDate = $("combined-trend-start").value;
  const endDate = $("combined-trend-end").value;
  const startHour = Number($("combined-trend-start-hour").value);
  const endHour = Number($("combined-trend-end-hour").value);
  if (!startDate || !endDate || !Number.isFinite(startHour)
    || !Number.isFinite(endHour)) {
    return;
  }
  if (startDate < endDate
    || (startDate === endDate && startHour <= endHour)) {
    return;
  }
  if (changedEdge === "end") {
    const options = combinedLocalHourOptions(startDate);
    if (options.length) {
      $("combined-trend-start-hour").value = String(options[0].hour);
    }
    return;
  }
  const options = combinedLocalHourOptions(endDate);
  if (options.length) {
    $("combined-trend-end-hour").value = String(options.at(-1).hour);
  }
}

function populateCombinedTrendDates() {
  const available = combinedAvailableLocalDates();
  const startSelect = $("combined-trend-start");
  const endSelect = $("combined-trend-end");
  if (!available.length) {
    startSelect.innerHTML = "";
    endSelect.innerHTML = "";
    $("combined-trend-start-hour").innerHTML = "";
    $("combined-trend-end-hour").innerHTML = "";
    return;
  }
  const previousStart = startSelect.value;
  const previousEnd = endSelect.value;
  const options = available.map(date =>
    `<option value="${esc(date)}">${esc(date)}</option>`
  ).join("");
  startSelect.innerHTML = options;
  endSelect.innerHTML = options;
  const defaultEnd = available.includes(previousEnd)
    ? previousEnd : available[available.length - 1];
  const defaultStart = available.includes(previousStart)
    ? previousStart : available[Math.max(0, available.length - 7)];
  startSelect.value = defaultStart <= defaultEnd ? defaultStart : defaultEnd;
  endSelect.value = defaultEnd;
  populateCombinedTrendHours();
}

function combinedSelectedDates() {
  const range = combinedSelectedTimeRange();
  if (!range) return [];
  const available = new Set(currentSite()?.available_dates || dates || []);
  return combinedUtcDates(
    utcDateStringFromHour(range.startHour),
    utcDateStringFromHour(range.endHour),
  ).filter(date => available.has(date));
}

function setCombinedTrendLoading(message) {
  $("combined-trend-meta").textContent = message;
  $("combined-trend-note").textContent = "";
  $("combined-trend-tooltip").hidden = true;
  const svg = $("combined-trend-chart");
  const width = Math.max(320, svg.parentElement.clientWidth);
  svg.setAttribute("viewBox", `0 0 ${width} 220`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", 220);
  svg.innerHTML = `<text class="combined-trend-state" x="${width / 2}" y="110" text-anchor="middle">${esc(message)}</text>`;
  combinedTrendState = null;
}

async function loadCombinedTrendDayWithRetry(siteId, date) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await loadDayTrend(siteId, date);
    } catch (error) {
      lastError = error;
      dayTrendCache.delete(`${siteId}/${date}`);
      if (attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }
  }
  throw lastError;
}

async function loadCombinedTrendFallback(siteId, dates, token) {
  const payloads = new Array(dates.length);
  let nextIndex = 0;
  let completed = 0;
  let succeeded = 0;
  const workerCount = Math.min(3, dates.length);
  async function worker() {
    while (nextIndex < dates.length) {
      const index = nextIndex;
      nextIndex += 1;
      const date = dates[index];
      try {
        payloads[index] = {
          date,
          payload: await loadCombinedTrendDayWithRetry(siteId, date),
          error: null,
        };
        succeeded += 1;
      } catch (error) {
        console.error(error);
        payloads[index] = { date, payload: null, error };
      }
      completed += 1;
      if (token === combinedTrendRequestVersion) {
        setCombinedTrendLoading(
          `正在读取组合趋势 ${completed}/${dates.length} 天 · 已成功 ${succeeded} 天`,
        );
      }
    }
  }
  await Promise.all(
    Array.from({ length: workerCount }, () => worker()),
  );
  return payloads;
}

async function loadCombinedTrend() {
  const site = currentSite();
  const siteId = site?.data_center_id;
  const startDate = $("combined-trend-start").value;
  const endDate = $("combined-trend-end").value;
  const selectedDates = combinedSelectedDates();
  if (!siteId || !startDate || !endDate || !selectedDates.length) {
    setCombinedTrendLoading("当前场地没有可用的组合趋势数据");
    return;
  }
  const requestKey = `${siteId}/${selectedDates.join(",")}`;
  if (combinedTrendState?.requestKey === requestKey
    && combinedTrendState?.payloads
    && combinedTrendState.payloads.every(item => item.payload)) {
    renderCombinedTrend();
    return;
  }
  const token = ++combinedTrendRequestVersion;
  combinedTrendHoverIndex = null;
  setCombinedTrendLoading(
    `正在读取 ${site.data_center_name} 的轻量组合趋势…`,
  );
  let payloads = null;
  try {
    const compact = await loadCombinedTrendSite(siteId);
    if (token !== combinedTrendRequestVersion) return;
    const compactDays = compact?.days || {};
    payloads = selectedDates.map(date => ({
      date,
      payload: Array.isArray(compactDays[date])
        ? { warehouse_rows: compactDays[date] }
        : null,
      error: null,
    }));
    const missingDates = payloads
      .filter(item => !item.payload)
      .map(item => item.date);
    if (missingDates.length) {
      setCombinedTrendLoading(
        `轻量数据缺少 ${missingDates.length} 天，正在限量回退读取…`,
      );
      const fallback = await loadCombinedTrendFallback(
        siteId, missingDates, token,
      );
      const fallbackByDate = new Map(
        fallback.map(item => [item.date, item]),
      );
      payloads = payloads.map(item =>
        item.payload ? item : fallbackByDate.get(item.date) || item
      );
    }
  } catch (error) {
    if (token !== combinedTrendRequestVersion) return;
    console.warn("轻量组合趋势读取失败，改用逐日数据", error);
    payloads = await loadCombinedTrendFallback(
      siteId, selectedDates, token,
    );
  }
  if (token !== combinedTrendRequestVersion) return;
  if (!payloads) {
    combinedTrendState = {
      requestKey,
      siteId,
      siteName: site.data_center_name,
      startDate,
      endDate,
      dates: selectedDates,
      payloads: selectedDates.map(date => ({
        date,
        payload: null,
        error: null,
      })),
    };
    renderCombinedTrend();
    return;
  }
  combinedTrendState = {
    requestKey,
    siteId,
    siteName: site.data_center_name,
    startDate,
    endDate,
    dates: selectedDates,
    payloads,
  };
  renderCombinedTrend();
}

function trendNumber(definition, item) {
  const value = definition.value(item);
  return value == null || !Number.isFinite(Number(value)) ? null : Number(value);
}

function chartNumber(definition, item) {
  const value = definition.chartValue
    ? definition.chartValue(item)
    : definition.value(item);
  return value == null || !Number.isFinite(Number(value))
    ? null : Number(value);
}

function chartSegments(points) {
  const segments = [];
  let current = [];
  for (const point of points) {
    if (point) {
      current.push(point);
    }
    else if (current.length) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);
  return segments;
}

function chartPath(points) {
  return points.map((point, index) =>
    `${index ? "L" : "M"}${point[0].toFixed(1)},${point[1].toFixed(1)}`
  ).join(" ");
}

function chartLegendHTML(definitions) {
  return definitions.map(definition =>
    `<span><i class="${definition.className}"></i>${esc(definition.label)}</span>`
  ).join("");
}

function combinedNiceStep(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  const fraction = value / magnitude;
  const niceFraction = fraction <= 1
    ? 1
    : fraction <= 2
      ? 2
      : fraction <= 2.5
        ? 2.5
        : fraction <= 5
          ? 5 : 10;
  return niceFraction * magnitude;
}

function combinedTrendScale(panel, values) {
  const valid = values.filter(value => Number.isFinite(value));
  if (!valid.length) return null;
  const low = Math.min(...valid);
  const high = Math.max(...valid);
  const baseSpan = Math.max(
    high - low,
    panel.minSpan,
    Math.max(Math.abs(high) * 0.01, 0.01),
  );
  let paddedLow = low - baseSpan * panel.paddingRatio;
  let paddedHigh = high + baseSpan * panel.paddingRatio;
  if (panel.min != null) paddedLow = Math.max(panel.min, paddedLow);
  if (panel.max != null) paddedHigh = Math.min(panel.max, paddedHigh);
  const step = combinedNiceStep(Math.max(
    (paddedHigh - paddedLow) / 3,
    10 ** -panel.digits,
  ));
  let min = Math.floor(paddedLow / step) * step;
  let max = Math.ceil(paddedHigh / step) * step;
  if (panel.min != null) min = Math.max(panel.min, min);
  if (panel.max != null) max = Math.min(panel.max, max);
  if (max <= min) max = min + step;
  const ticks = [];
  for (let value = min; value <= max + step * 0.001; value += step) {
    ticks.push(Number(value.toFixed(6)));
    if (ticks.length > 12) break;
  }
  return { min, max, step, ticks };
}

function combinedTrendItemDate(item, mode) {
  return mode === "daily" ? item.timestamp : utcHourDate(item.hour);
}

function combinedTrendFullLabel(item, mode) {
  const date = combinedTrendItemDate(item, mode);
  if (mode === "daily") return `${localDateLabel(date)}（浏览器本地日期）`;
  return hourLabel(Number(item.hour));
}

function combinedTrendLabelIndexes(series, mode, plotW) {
  if (!series.length) return [];
  const maxLabels = Math.max(2, Math.floor(plotW / (mode === "daily" ? 76 : 92)));
  if (series.length <= maxLabels) {
    return series.map((_, index) => index);
  }
  return [...new Set(Array.from({ length: maxLabels }, (_, index) =>
    Math.round(index * (series.length - 1) / (maxLabels - 1))
  ))];
}

function combinedTrendLegendHTML() {
  const panels = combinedTrendState?.panels || combinedTrendPanelDefinitions();
  const definitions = combinedTrendState?.definitions
    || combinedTrendDefinitionsForScope();
  return panels.map(panel => {
    const panelDefinitions = definitions.filter(item =>
      item.panel === panel.key
    );
    return `<span class="combined-trend-legend-group">
      <b>${esc(panel.label)}</b>
      ${panelDefinitions.map(definition =>
        `<span class="combined-trend-legend-item"><i class="${definition.className}"></i>${esc(definition.label)}</span>`
      ).join("")}
    </span>`;
  }).join("");
}

function combinedTrendTooltipHTML(item, mode, pointHit = null) {
  const definitions = combinedTrendState?.definitions
    || combinedTrendDefinitionsForScope();
  const readingValue = (definition, digits = 1) => {
    const value = trendNumber(definition, item);
    const number = value == null
      ? "—"
      : Number(value).toLocaleString("zh-CN", {
        maximumFractionDigits: digits,
      });
    return `${number} ${definition.unit}`;
  };
  const reading = (definition, digits = 1) => {
    return `<span>${esc(definition.label)}</span><b>${esc(readingValue(definition, digits))}</b>`;
  };
  if (pointHit) {
    const definition = pointHit.definition;
    return `<div class="combined-trend-tooltip-head">
        <strong>${esc(combinedTrendFullLabel(item, mode))}</strong>
        <span>单点数据</span>
      </div>
      <div class="combined-trend-tooltip-single ${esc(definition.className)}">
        <i></i>
        <span>${esc(definition.label)}</span>
        <b>${esc(readingValue(
          definition,
          definition.panel === "ratio" ? 2 : 1,
        ))}</b>
      </div>`;
  }
  return `<div class="combined-trend-tooltip-head">
      <strong>${esc(combinedTrendFullLabel(item, mode))}</strong>
      <span>该时间点全部系列 · ${mode === "daily" ? "有效小时等权平均" : "该 UTC 小时汇总"}</span>
    </div>
    <div class="combined-trend-tooltip-section">
      <em>温度</em>
      ${definitions.filter(definition => definition.panel === "temperature")
        .map(definition => reading(definition, 1)).join("")}
    </div>
    <div class="combined-trend-tooltip-section">
      <em>湿度</em>
      ${definitions.filter(definition => definition.panel === "humidity")
        .map(definition => reading(definition, 1)).join("")}
    </div>
    <div class="combined-trend-tooltip-section">
      <em>${combinedTrendState?.scope === "warehouse" ? "单箱功率" : "场地负荷"}</em>
      ${definitions.filter(definition => definition.panel === "power")
        .map(definition => reading(definition, 1)).join("")}
    </div>
    <div class="combined-trend-tooltip-section">
      <em>整体功耗比</em>
      ${definitions.filter(definition => definition.panel === "ratio")
        .map(definition => reading(definition, 2)).join("")}
    </div>`;
}

function clearCombinedTrendHover() {
  combinedTrendHoverIndex = null;
  const tooltip = $("combined-trend-tooltip");
  tooltip.hidden = true;
  tooltip.classList.remove("is-point", "is-axis");
  $("combined-trend-chart").style.cursor = "";
  const layer = document.querySelector("#combined-trend-hover-layer");
  if (layer) layer.innerHTML = "";
}

function combinedTrendPointFromEvent(event) {
  if (!combinedTrendState?.pointsByDefinition) return null;
  return nearestChartPoint(
    $("combined-trend-chart"),
    combinedTrendState,
    combinedTrendState.pointsByDefinition,
    event,
  );
}

function showCombinedTrendHover(index, pointHit = null) {
  const state = combinedTrendState;
  if (!state?.series?.length || !Number.isInteger(index)
    || index < 0 || index >= state.series.length) {
    clearCombinedTrendHover();
    return;
  }
  combinedTrendHoverIndex = index;
  $("combined-trend-chart").style.cursor = pointHit ? "pointer" : "default";
  const item = state.series[index];
  const x = state.x(index);
  const hoverLines = pointHit ? "" : state.panelLayouts.map(panelLayout =>
    `<line class="combined-trend-hover-line" x1="${x}" x2="${x}" y1="${panelLayout.plotTop}" y2="${panelLayout.plotBottom}"/>`
  ).join("");
  const definitions = state.definitions
    || combinedTrendDefinitionsForScope(state.scope || combinedTrendScope);
  const activeDefinitions = pointHit ? [pointHit.definition] : definitions;
  const hoverPoints = activeDefinitions.map(definition => {
    const value = trendNumber(definition, item);
    const panelLayout = state.panelLayouts.find(panel =>
      panel.key === definition.panel
    );
    const scale = state.scales.get(definition.panel);
    if (value == null || !panelLayout || !scale) return "";
    const y = state.y(panelLayout, scale, value);
    return `<circle class="combined-trend-hover-halo ${definition.className}" cx="${x}" cy="${y}" r="8"/>
      <circle class="combined-trend-hover-point ${definition.className}" cx="${x}" cy="${y}" r="4"/>`;
  }).join("");
  const layer = document.querySelector("#combined-trend-hover-layer");
  if (layer) layer.innerHTML = `${hoverLines}${hoverPoints}`;
  const tooltip = $("combined-trend-tooltip");
  tooltip.classList.toggle("is-point", Boolean(pointHit));
  tooltip.classList.toggle("is-axis", !pointHit);
  tooltip.innerHTML = combinedTrendTooltipHTML(item, state.mode, pointHit);
  const chartRect = $("combined-trend-chart").getBoundingClientRect();
  const tooltipWidth = Math.min(285, chartRect.width - 16);
  const left = Math.max(
    tooltipWidth / 2 + 8,
    Math.min(chartRect.width - tooltipWidth / 2 - 8, x / state.width * chartRect.width),
  );
  tooltip.style.left = `${left}px`;
  tooltip.style.top = "10px";
  tooltip.hidden = false;
}

function combinedTrendIndexFromEvent(event) {
  if (!combinedTrendState?.series?.length) return null;
  const rect = $("combined-trend-chart").getBoundingClientRect();
  const x = (event.clientX - rect.left)
    * combinedTrendState.width / Math.max(1, rect.width);
  const index = Math.round(
    (x - combinedTrendState.pad.left)
      / Math.max(1, combinedTrendState.plotW)
      * (combinedTrendState.series.length - 1),
  );
  return Math.max(0, Math.min(combinedTrendState.series.length - 1, index));
}

function renderCombinedTrend() {
  const svg = $("combined-trend-chart");
  const tooltip = $("combined-trend-tooltip");
  if (!combinedTrendState?.payloads) {
    setCombinedTrendLoading("当前场地没有可用的组合趋势数据");
    return;
  }
  clearCombinedTrendHover();
  const mode = combinedTrendMode;
  const scope = combinedTrendScope;
  const selectedRange = combinedSelectedTimeRange();
  if (!selectedRange) {
    setCombinedTrendLoading("当前时间范围没有可用的小时选项");
    return;
  }
  const grouped = combinedTrendSeries(
    combinedTrendState.payloads,
    combinedTrendState.dates,
    scope,
    combinedTrendWarehouseId,
  );
  const series = mode === "daily"
    ? grouped.daily.filter(item =>
      item.key >= selectedRange.startDate && item.key <= selectedRange.endDate
    )
    : grouped.hourly.filter(item =>
      item.hour >= selectedRange.startHour && item.hour <= selectedRange.endHour
    );
  const successfulPayloads = combinedTrendState.payloads.filter(item =>
    item.payload
  ).length;
  const failedDates = combinedTrendState.payloads
    .filter(item => !item.payload)
    .map(item => item.date);
  const scenario = combinedTrendState;
  const panels = combinedTrendPanelDefinitions(scope);
  const definitions = combinedTrendDefinitionsForScope(scope);
  const warehouseName = combinedTrendWarehouseName();
  $("combined-trend-title").textContent =
    scope === "warehouse"
      ? `${scenario.siteName} · ${warehouseName} · 单箱功率与温湿度联动`
      : `${scenario.siteName} · 场地负荷与温湿度联动`;
  const rangeLabel = mode === "daily"
    ? `${selectedRange.startDate} 至 ${selectedRange.endDate} · ${DISPLAY_TIMEZONE_LABEL}`
    : `${hourLabel(selectedRange.startHour)} 至 ${hourLabel(selectedRange.endHour)}`;
  const scopeLabel = scope === "warehouse"
    ? `单箱 ${warehouseName}`
    : "全场";
  $("combined-trend-meta").textContent =
    `${scopeLabel} · ${mode === "daily" ? "按天" : "按小时"} · ${rangeLabel} · 底层数据 ${successfulPayloads}/${scenario.dates.length} 天已载入`
    + (failedDates.length ? ` · ${failedDates.length} 天读取失败` : "");
  combinedTrendState = {
    ...scenario,
    scope,
    warehouseId: scope === "warehouse" ? combinedTrendWarehouseId : "",
    warehouseName: scope === "warehouse" ? warehouseName : "",
    panels,
    definitions,
  };
  $("combined-trend-legend").innerHTML = combinedTrendLegendHTML();
  const width = Math.max(320, svg.parentElement.clientWidth);
  const pad = { left: 58, right: 18 };
  const plotW = Math.max(120, width - pad.left - pad.right);
  const panelLayouts = [];
  let cursor = 18;
  for (const panel of panels) {
    const plotTop = cursor + 16;
    const plotBottom = plotTop + panel.height;
    panelLayouts.push({
      ...panel,
      plotTop,
      plotBottom,
      headerY: cursor + 7,
    });
    cursor = plotBottom + 18;
  }
  const height = cursor + 28;
  const x = index => pad.left + (series.length === 1
    ? plotW / 2
    : plotW * index / Math.max(1, series.length - 1));
  const valuesByPanel = new Map(panels.map(panel => [
    panel.key,
    definitions
      .filter(definition => definition.panel === panel.key)
      .flatMap(definition =>
        series.map(item => trendNumber(definition, item))
          .filter(value => value != null)
      ),
  ]));
  const scales = new Map(panels.map(panel => [
    panel.key,
    combinedTrendScale(panel, valuesByPanel.get(panel.key) || []),
  ]));
  const y = (panelLayout, scale, value) =>
    panelLayout.plotBottom - (
      (value - scale.min) / Math.max(scale.step * 0.001, scale.max - scale.min)
    ) * (panelLayout.plotBottom - panelLayout.plotTop);
  const anyValue = scales.size
    && [...scales.values()].some(Boolean);
  if (!anyValue) {
    svg.setAttribute("viewBox", `0 0 ${width} 220`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", 220);
    svg.innerHTML = `<text class="combined-trend-state" x="${width / 2}" y="110" text-anchor="middle">当前范围没有可绘制的组合趋势数据</text>`;
    $("combined-trend-note").textContent =
      `已载入 ${successfulPayloads}/${scenario.dates.length} 天，但没有可用的温湿度或功率字段。`
      + (failedDates.length
        ? ` 读取失败：${failedDates.join("、")}，重新选择时间范围可重试。`
        : "");
    combinedTrendState = {
      ...scenario,
      scope,
      warehouseId: scope === "warehouse" ? combinedTrendWarehouseId : "",
      warehouseName: scope === "warehouse" ? warehouseName : "",
      panels,
      definitions,
      series: [],
    };
    return;
  }
  const panelMarkup = panelLayouts.map((panelLayout, panelIndex) => {
    const scale = scales.get(panelLayout.key);
    const separator = panelIndex
      ? `<line class="combined-trend-panel-separator" x1="8" x2="${width - 8}" y1="${panelLayout.headerY - 10}" y2="${panelLayout.headerY - 10}"/>`
      : "";
    if (!scale) {
      return `${separator}
        <text class="combined-trend-panel-title" x="8" y="${panelLayout.headerY}">${esc(panelLayout.label)}<tspan class="combined-trend-panel-unit" dx="4">${esc(panelLayout.unit)}</tspan></text>
        <text class="combined-trend-state-inline" x="${pad.left + plotW / 2}" y="${(panelLayout.plotTop + panelLayout.plotBottom) / 2}" text-anchor="middle">暂无数据</text>`;
    }
    const grid = scale.ticks.map(value => {
      const yPos = y(panelLayout, scale, value);
      return `<line class="combined-trend-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${yPos}" y2="${yPos}"/>
        <text class="combined-trend-axis" x="${pad.left - 8}" y="${yPos + 3}" text-anchor="end">${fmt(value, panelLayout.digits)}</text>`;
    }).join("");
    return `${separator}
      <text class="combined-trend-panel-title" x="8" y="${panelLayout.headerY}">${esc(panelLayout.label)}<tspan class="combined-trend-panel-unit" dx="4">${esc(panelLayout.unit)}</tspan></text>
      ${grid}`;
  }).join("");
  const pointsByDefinition = new Map(definitions.map(definition => {
    const panelLayout = panelLayouts.find(panel =>
      panel.key === definition.panel
    );
    const scale = scales.get(definition.panel);
    return [definition.key, series.map((item, index) => {
      const value = trendNumber(definition, item);
      return value == null || !panelLayout || !scale
        ? null : [x(index), y(panelLayout, scale, value)];
    })];
  }));
  const showMarkers = series.length <= 32;
  const seriesMarkup = definitions.map(definition => {
    const segments = chartSegments(pointsByDefinition.get(definition.key));
    const paths = segments.map(segment => segment.length > 1
      ? `<path class="combined-trend-line ${definition.className}" d="${chartPath(segment)}"/>`
      : "").join("");
    const points = segments.flatMap(segment =>
      (showMarkers || segment.length === 1 ? segment : [])
        .map(([pointX, pointY]) =>
          `<circle class="combined-trend-point ${definition.className}" cx="${pointX}" cy="${pointY}" r="${showMarkers ? 2.5 : 2.2}"/>`
        )
    ).join("");
    return `${paths}${points}`;
  }).join("");
  const labelIndexes = combinedTrendLabelIndexes(series, mode, plotW);
  const xLabels = labelIndexes.map((index, labelIndex) => {
    const item = series[index];
    const date = combinedTrendItemDate(item, mode);
    const parts = localDateParts(date);
    if (!parts) return "";
    const textAnchor = labelIndex === 0
      ? "start"
      : labelIndex === labelIndexes.length - 1
        ? "end" : "middle";
    return mode === "daily"
      ? `<text class="combined-trend-x-label" x="${x(index)}" y="${height - 9}" text-anchor="${textAnchor}">${esc(parts.month)}-${esc(parts.day)}</text>`
      : `<text class="combined-trend-x-label" x="${x(index)}" y="${height - 22}" text-anchor="${textAnchor}"><tspan x="${x(index)}">${esc(parts.month)}-${esc(parts.day)}</tspan><tspan x="${x(index)}" dy="11">${esc(parts.hour)}:00</tspan></text>`;
  }).join("");
  const panelBottom = panelLayouts.at(-1)?.plotBottom || height - 32;
  const hitSurface = `<rect class="combined-trend-hit-surface" x="${pad.left}" y="${panelLayouts[0]?.plotTop || 0}" width="${plotW}" height="${Math.max(1, panelBottom - (panelLayouts[0]?.plotTop || 0))}" tabindex="0" role="application" aria-label="温湿度与功率组合趋势。使用左右方向键逐点查看，按 Escape 清除选中。"/>`;
  combinedTrendState = {
    ...scenario,
    scope,
    warehouseId: scope === "warehouse" ? combinedTrendWarehouseId : "",
    warehouseName: scope === "warehouse" ? warehouseName : "",
    panels,
    definitions,
    series,
    mode,
    width,
    height,
    pad,
    plotW,
    panelLayouts,
    scales,
    pointsByDefinition,
    x,
    y,
  };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  const chartScopeTitle = scope === "warehouse"
    ? `${scenario.siteName} ${warehouseName} 单箱功率与温湿度`
    : `${scenario.siteName} 场地负荷与温湿度`;
  svg.innerHTML = `<title>${esc(chartScopeTitle)}组合趋势</title>
    <desc>${mode === "daily" ? "每个点代表一个浏览器本地日期。" : "每个点代表一个浏览器本地小时。"}横轴按浏览器本地时区显示；缺失数据断线。</desc>
    ${panelMarkup}
    ${seriesMarkup}
    <g id="combined-trend-hover-layer" aria-hidden="true"></g>
    ${xLabels}
    ${hitSurface}`;
  const temperatureDefinitions = definitions.filter(definition =>
    definition.panel === "temperature"
  );
  const humidityDefinitions = definitions.filter(definition =>
    definition.panel === "humidity"
  );
  const powerDefinitions = definitions.filter(definition =>
    definition.panel === "power"
  );
  const ratioDefinitions = definitions.filter(definition =>
    definition.panel === "ratio"
  );
  const seriesHasAny = panelDefinitions => series.filter(item =>
    panelDefinitions.some(definition =>
      trendNumber(definition, item) != null
    )
  ).length;
  const temperatureCoverage = seriesHasAny(temperatureDefinitions);
  const humidityCoverage = seriesHasAny(humidityDefinitions);
  const powerCoverage = seriesHasAny(powerDefinitions);
  const ratioCoverage = seriesHasAny(ratioDefinitions);
  const powerCoverageLabel = scope === "warehouse" ? "单箱功率" : "场地负荷";
  const coverageText = `温度 ${temperatureCoverage}/${series.length} · 湿度 ${humidityCoverage}/${series.length} · ${powerCoverageLabel} ${powerCoverage}/${series.length} · 功耗比 ${ratioCoverage}/${series.length}`;
  const unitNote = scope === "warehouse"
    ? "单箱功率单位为 kW"
    : "场地负荷单位为 MW";
  $("combined-trend-note").textContent = mode === "daily"
    ? `每个点代表一个浏览器本地日期。温度、湿度和${scope === "warehouse" ? "单箱功率" : "场地负荷"}为有效小时等权平均；整体功耗比按当日全部有效小时功耗汇总 ÷ 有效算力汇总。${unitNote}。缺失值断线，不补 0。有效点：${coverageText}。展示时区 ${TIMEZONE_SCOPE}。`
    : `每个点代表一个浏览器本地小时。${scope === "warehouse" ? "单箱功率取所选矿箱的小时值" : "场地负荷为该小时矿箱字段汇总"}，整体功耗比 = 该小时有效功耗汇总 ÷ 有效算力汇总。${unitNote}。缺失小时断线，不补 0。有效点：${coverageText}。展示时区 ${TIMEZONE_SCOPE}。`;
  if (failedDates.length) {
    $("combined-trend-note").textContent +=
      ` 读取失败：${failedDates.join("、")}，重新选择时间范围可重试。`;
  }
  tooltip.hidden = true;
}

function humidityDefinitions() {
  return [
    {
      key: "siteEnvironmentHumidity",
      label: "场地环境湿度",
      className: "site-environment-humidity",
      unit: "%",
      value: item => item.siteEnvironmentHumidity,
    },
    {
      key: "containerEnvironmentHumidity",
      label: "矿箱环境湿度",
      className: "container-environment-humidity",
      unit: "%",
      value: item => item.containerEnvironmentHumidity,
    },
  ];
}

function renderTrend() {
  if (!dayData || dayData.date !== selectedDate) return;
  const series = trendMode === "daily" ? dailySeries() : hourlySeries();
  const dailyMode = trendMode === "daily";
  const environmentMode = trendMetric === "environment";
  const machineTemperatureMode = environmentMode
    && environmentView === "machine-temperature";
  const environmentTemperatureMode = environmentMode
    && environmentView === "environment"
    && environmentMeasure === "temperature";
  const humidityMode = environmentMode
    && environmentView === "environment"
    && environmentMeasure === "humidity";
  const mainTemperatureMode = environmentMode && !humidityMode;
  const humidityWrap = $("environment-humidity-wrap");
  $("environment-switch-row").hidden = !environmentMode;
  document.querySelectorAll("[data-environment-view]").forEach(button => {
    const pressed = button.dataset.environmentView === environmentView;
    button.setAttribute("aria-pressed", pressed ? "true" : "false");
  });
  const measureSwitch = $("environment-measure-switch");
  measureSwitch.hidden = !environmentMode || environmentView !== "environment";
  document.querySelectorAll("[data-environment-measure]").forEach(button => {
    const pressed = button.dataset.environmentMeasure === environmentMeasure;
    button.setAttribute("aria-pressed", pressed ? "true" : "false");
  });
  $("chart-wrap").hidden = humidityMode;
  humidityWrap.hidden = !humidityMode;
  $("temperature-chart-legend").hidden = !mainTemperatureMode;
  if (!mainTemperatureMode) {
    trendState = null;
    $("chart-tooltip").hidden = true;
  }
  if (!humidityMode) {
    humidityTrendState = null;
    $("environment-humidity-trend").innerHTML = "";
    $("environment-humidity-tooltip").hidden = true;
  }
  if (humidityMode) {
    const selectedKey = dailyMode ? selectedDate : String($("hour").value);
    const selected = series.find(item => item.key === selectedKey);
    const periodText = dailyMode
      ? `${selected?.label || ""} · 当日有效小时等权平均`
      : hourLabel(Number(selected?.key));
    const scopeLabel = dailyMode ? "近 7 天日均" : "当日逐小时";
    const environmentCoverage = series.filter(item =>
      item.environmentAvailable
    ).length;
    $("trend-title").textContent =
      `${currentSite().data_center_name} 环境温湿度 · 环境湿度 · ${scopeLabel}`;
    $("trend").setAttribute("aria-label", "场地与矿箱环境湿度趋势");
    $("chart-note").textContent = dailyMode
      ? `近 7 个 UTC 数据日 · 每天 1 个点 · 场地和矿箱均为当日有效小时等权平均 · 横轴日期按浏览器本地时段起点展示 · 缺失日期不补 0 · 展示时区 ${TIMEZONE_SCOPE} · 有效数据日 ${environmentCoverage}/${series.length}`
      : `${localDayRangeLabel(selectedDate)} 当日逐小时湿度 · 包含场地环境湿度和矿箱环境湿度 · 固定展示 24 个小时点，缺失小时断线 · 展示时区 ${TIMEZONE_SCOPE} · 环境覆盖 ${coverageLabel(environmentCoverage)}`;
    $("trend-summary").innerHTML = `
      <div class="trend-stat">
        <span class="trend-stat-label">${dailyMode ? "当前日期" : "当前小时"}场地环境湿度</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.siteEnvironmentHumidity)}</span>
          <span class="trend-stat-unit">%</span>
        </span>
        <span class="trend-stat-context">${esc(periodText)}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">${dailyMode ? "当前日期" : "当前小时"}矿箱环境湿度</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.containerEnvironmentHumidity)}</span>
          <span class="trend-stat-unit">%</span>
        </span>
        <span class="trend-stat-context">${esc(periodText)}</span>
      </div>`;
    $("trend").innerHTML = "";
    renderHumidityTrend(series, dailyMode, selectedKey);
    return;
  }
  const definitions = trendMetric === "ratio"
    ? [{
        key: "ratio",
        label: "矿箱整体功耗比",
        className: "ratio",
        unit: "W/TH",
        value: item => item.ratio,
        chartValue: item => item.ratio,
        primary: true,
        area: true,
      }]
    : environmentMode
      ? machineTemperatureMode
        ? [{
            key: "machineTemperature",
            label: "矿箱内矿机温度",
            className: "machine-temperature",
            unit: "°C",
            value: item => item.machineTemperature,
            chartValue: item => item.machineTemperature,
          }]
        : [
            {
              key: "siteEnvironmentTemperature",
              label: "场地环境温度",
              className: "site-environment",
              unit: "°C",
              value: item => item.siteEnvironmentTemperature,
              chartValue: item => item.siteEnvironmentTemperature,
            },
            {
              key: "containerEnvironmentTemperature",
              label: "矿箱环境温度",
              className: "container-environment",
              unit: "°C",
              value: item => item.containerEnvironmentTemperature,
              chartValue: item => item.containerEnvironmentTemperature,
            },
          ]
    : [
        {
          key: "meter",
          label: dailyMode
            ? "当日电表平均功率"
            : "电表小时实测功率",
          className: "meter",
          unit: "kW",
          value: item => item.meterPower,
          chartValue: item => item.meterPower,
          anchor: true,
        },
        {
          key: "peak",
          label: dailyMode
            ? "当日电表最大功率"
            : "当日电表最大功率（整日峰值）",
          className: "peak",
          unit: "kW",
          value: item => item.meterPeakPower,
          chartValue: item => item.meterPeakPower,
        },
        {
          key: "actual",
          label: dailyMode
            ? "当日矿箱平均功率"
            : "矿箱小时实际功率",
          className: "actual",
          unit: "kW",
          value: item => item.actualPower,
          chartValue: item => item.actualPower,
        },
      ];
  if (environmentMode) {
    $("temperature-chart-legend").innerHTML = chartLegendHTML(definitions);
  }
  const primary = definitions.find(definition => definition.anchor)
    || definitions[0];
  const scopeLabel = dailyMode ? "近 7 天日均" : "当日逐小时";
  const titleLabel = trendMetric === "ratio"
    ? `矿箱整体功耗比 · ${scopeLabel}`
    : machineTemperatureMode
      ? `矿机温度 · ${scopeLabel}`
      : environmentTemperatureMode
        ? `环境温湿度 · 环境温度 · ${scopeLabel}`
      : `矿箱功率 · ${scopeLabel}`;
  $("trend-title").textContent = `${currentSite().data_center_name} ${titleLabel}`;
  $("trend").setAttribute(
    "aria-label",
    `${currentSite().data_center_name} ${titleLabel}`,
  );
  const incompleteDays = series.filter(item =>
    trendMode === "daily" && !item.complete
  ).length;
  if (trendMetric === "ratio") {
    $("chart-note").textContent = dailyMode
      ? `近 7 个 UTC 数据日 · 每天 1 个点 · 横轴日期按浏览器本地时段起点展示 · 当天全部有效小时样本功耗加权 · W/TH${incompleteDays ? " · * 存在小时或矿箱缺口" : ""}`
      : `${localDayRangeLabel(selectedDate)} 当日逐小时 · 每个点为对应 UTC 小时的整体功耗比 · W/TH · 展示时区 ${TIMEZONE_SCOPE} · 当日覆盖 ${coverageLabel(hours.length)} · 灰色带为数据缺失小时`;
  }
  else if (machineTemperatureMode) {
    const machineTemperatureCoverage = series.filter(item =>
      finite(item.machineTemperature)
    ).length;
    $("chart-note").textContent = dailyMode
      ? `近 7 个 UTC 数据日 · 每天 1 个点 · 矿机温度为当日有效小时等权平均 · 横轴日期按浏览器本地时段起点展示 · 缺失日期不补 0 · 展示时区 ${TIMEZONE_SCOPE} · 有效数据日 ${machineTemperatureCoverage}/${series.length}`
      : `${localDayRangeLabel(selectedDate)} 当日逐小时矿机温度 · 仅汇总矿箱内矿机温度 · 固定展示 24 个小时点，缺失小时断线 · 展示时区 ${TIMEZONE_SCOPE} · 矿机温度覆盖 ${coverageLabel(machineTemperatureCoverage)}`;
  }
  else if (environmentTemperatureMode) {
    const environmentCoverage = series.filter(item =>
      item.environmentAvailable
    ).length;
    $("chart-note").textContent = dailyMode
      ? `近 7 个 UTC 数据日 · 每天 1 个点 · 对比场地环境温度与矿箱环境温度，均为当日有效小时等权平均 · 横轴日期按浏览器本地时段起点展示 · 缺失日期不补 0 · 展示时区 ${TIMEZONE_SCOPE} · 有效数据日 ${environmentCoverage}/${series.length}`
      : `${localDayRangeLabel(selectedDate)} 当日逐小时环境温度 · 对比场地环境温度与矿箱环境温度 · 固定展示 24 个小时点，缺失小时断线 · 展示时区 ${TIMEZONE_SCOPE} · 环境覆盖 ${coverageLabel(environmentCoverage)}`;
  }
  else {
    $("chart-note").textContent = dailyMode
      ? `近 7 个 UTC 数据日 · 每天 1 个点 · 横轴日期按浏览器本地时段起点展示 · 矿箱和电表均为当日有效小时平均，最大功率为当日电表小时峰值 · kW${incompleteDays ? " · * 存在小时或矿箱缺口" : ""}`
      : `${localDayRangeLabel(selectedDate)} 当日逐小时 · 矿箱实际功率为矿机小时平均功耗汇总，电表为对应 UTC 小时实测值，当日电表最大功率为整日参考 · kW · 展示时区 ${TIMEZONE_SCOPE} · 当日覆盖 ${coverageLabel(hours.length)} · 灰色带为数据缺失小时`;
  }
  const selectedKey = trendMode === "daily" ? selectedDate : String($("hour").value);
  const allValues = definitions.flatMap(definition =>
    series.map(item => chartNumber(definition, item))
      .filter(value => value != null)
  );
  if (!allValues.length) {
    $("trend-summary").textContent = trendMetric === "ratio"
      ? "当前范围没有可计算的整体功耗比样本"
      : environmentMode
        ? "当前范围没有可用的温度数据"
        : "当前范围没有可用的功率数据";
    $("trend").innerHTML = "";
    trendState = null;
    return;
  }
  const svg = $("trend");
  const width = Math.max(300, svg.parentElement.clientWidth);
  const height = 218;
  const pad = { left: 43, right: 14, top: 20, bottom: 27 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const ratioMode = trendMetric === "ratio";
  const scaleValues = ratioMode || environmentMode
    ? allValues
    : allValues.filter(value => value > 0);
  const valuesInScale = scaleValues.length ? scaleValues : allValues;
  const low = Math.min(...valuesInScale);
  const high = Math.max(...valuesInScale);
  const span = Math.max(
    high - low,
    ratioMode ? 0.5 : Math.max(Math.abs(high) * 0.01, 6),
  );
  const paddingRatio = ratioMode ? 0.28 : environmentMode ? 0.22 : 0.18;
  const minValue = environmentMode
    ? low - span * paddingRatio
    : Math.max(0, low - span * paddingRatio);
  const maxValue = high + span * paddingRatio;
  const x = index => pad.left + (series.length === 1
    ? plotW / 2 : plotW * index / (series.length - 1));
  const y = value => pad.top + plotH * (1 - (value - minValue) / (maxValue - minValue));
  const selected = series.find(item => item.key === selectedKey);
  const currentLabel = dailyMode ? "当前日期" : "当前小时";
  const selectedCoverage = trendMode === "daily"
    && selected?.detail?.expected_hours
    ? ` · ${siteCoverageLabel(selected.detail)}`
    : "";
  const primaryValues = series.map(item => trendNumber(primary, item))
    .filter(value => value != null);
  const average = primaryValues.length
    ? primaryValues.reduce((total, value) => total + value, 0)
      / primaryValues.length
    : null;
  if (ratioMode) {
    const averageLabel = trendMode === "daily"
      ? `近 7 天逐日功耗比均值${incompleteDays ? "（含不完整日）" : ""}`
      : "当日矿箱整体功耗比均值";
    const averageContext = calculationScopeHTML(
      trendMode === "daily"
        ? "各有效日整体功耗比等权平均"
        : "各有效小时整体功耗比等权平均",
    );
    const selectedContext = calculationContextHTML(
      trendMode === "daily"
        ? "当日全部有效矿机小时样本功耗加权"
        : "该小时有效矿机功耗汇总 ÷ 有效算力汇总",
      `${selected?.label || ""}${selectedCoverage}`,
    );
    $("trend-summary").innerHTML = `
      <div class="trend-stat">
        <span class="trend-stat-label">${currentLabel}矿箱整体功耗比</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmtRatio(selected?.ratio)}</span>
          <span class="trend-stat-unit">W/TH</span>
        </span>
        <span class="trend-stat-context">${selectedContext}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">${averageLabel}</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmtRatio(average)}</span>
          <span class="trend-stat-unit">W/TH</span>
        </span>
        <span class="trend-stat-context">${averageContext}</span>
      </div>`;
  }
  else if (machineTemperatureMode) {
    const periodText = dailyMode
      ? `${selected?.label || ""} · 当日有效小时等权平均`
      : hourLabel(Number(selected?.key));
    const scope = dailyMode
      ? "各有效小时矿机温度等权平均"
      : "该小时箱内有效矿机温度算术平均";
    $("trend-summary").innerHTML = `
      <div class="trend-stat">
        <span class="trend-stat-label">矿机温度</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.machineTemperature)}</span>
          <span class="trend-stat-unit">°C</span>
        </span>
        <span class="trend-stat-context">${calculationContextHTML(scope, periodText)}</span>
      </div>`;
  }
  else if (environmentTemperatureMode) {
    const periodText = dailyMode
      ? `${selected?.label || ""} · 当日有效小时等权平均`
      : hourLabel(Number(selected?.key));
    const siteScope = dailyMode
      ? "当日有效小时场地环境温度算术平均"
      : "该 UTC 小时场地环境原始采样值";
    const containerScope = dailyMode
      ? "当日有效小时矿箱环境温度算术平均"
      : "该 UTC 小时矿箱环境原始采样值";
    $("trend-summary").innerHTML = `
      <div class="trend-stat">
        <span class="trend-stat-label">场地环境温度</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.siteEnvironmentTemperature)}</span>
          <span class="trend-stat-unit">°C</span>
        </span>
        <span class="trend-stat-context">${calculationContextHTML(
          siteScope,
          periodText,
        )}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">矿箱环境温度</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.containerEnvironmentTemperature)}</span>
          <span class="trend-stat-unit">°C</span>
        </span>
        <span class="trend-stat-context">${calculationContextHTML(
          containerScope,
          periodText,
        )}</span>
      </div>`;
  }
  else {
    const meterLabel = dailyMode ? "当日电表平均功率" : "当前小时电表功率";
    const actualLabel = dailyMode ? "当日矿箱平均功率" : "当前小时矿箱实际功率";
    const peakLabel = dailyMode ? "当日电表最大功率" : "当日电表最大功率";
    const periodText = dailyMode
      ? `${selected?.label || ""} · 当日有效小时平均`
      : hourLabel(Number(selected?.key));
    const actualContext = dailyMode
      ? calculationScopeHTML("当日有效小时矿箱功率算术平均")
      : calculationScopeHTML("该小时各矿机小时平均功耗按矿箱汇总");
    const peakHourText = finite(selected?.meterPeakHour)
      ? `峰值 ${hourOnlyLabel(Number(selected.meterPeakHour))}`
      : "峰值小时未记录";
    $("trend-summary").innerHTML = `
      <div class="trend-stat">
        <span class="trend-stat-label">${meterLabel}</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.meterPower)}</span>
          <span class="trend-stat-unit">kW</span>
        </span>
        <span class="trend-stat-context">${dailyMode
          ? calculationContextHTML("当日有效小时电表功率算术平均", periodText)
          : esc(periodText)}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">${peakLabel}</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.meterPeakPower)}</span>
          <span class="trend-stat-unit">kW</span>
        </span>
        <span class="trend-stat-context">${esc(peakHourText)}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">${actualLabel}</span>
        <span class="trend-stat-reading">
          <span class="trend-stat-value">${fmt(selected?.actualPower)}</span>
          <span class="trend-stat-unit">kW</span>
        </span>
        <span class="trend-stat-context">${actualContext}</span>
      </div>`;
  }
  const grid = [0, 1, 2, 3].map(index => {
    const value = maxValue - (maxValue - minValue) * index / 3;
    const yPos = pad.top + plotH * index / 3;
    return `<line class="chart-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${yPos}" y2="${yPos}"/>
      <text class="chart-axis" x="0" y="${yPos + 3}">${ratioMode ? fmtRatio(value) : environmentMode ? `${fmt(value)} °C` : `${fmt(value)} kW`}</text>`;
  }).join("");
  const meanY = ratioMode && finite(average) ? y(average) : null;
  const labelEvery = series.length > 12 ? 4 : 1;
  const labels = series.map((item, index) => index % labelEvery === 0
    ? `<text class="chart-hour" x="${x(index)}" y="${height - 7}" text-anchor="middle" data-chart-key="${esc(item.key)}">${esc(item.label)}</text>` : "").join("");
  const hitWidth = plotW / Math.max(series.length, 1);
  const missingBands = trendMode === "hourly" ? series.map((item, index) => {
    const isMissing = machineTemperatureMode
      ? !finite(item.machineTemperature)
      : environmentTemperatureMode
        ? !item.environmentAvailable
        : item.missing;
    if (!isMissing) return "";
    const left = Math.max(pad.left, x(index) - hitWidth / 2);
    const right = Math.min(width - pad.right, x(index) + hitWidth / 2);
    return `<rect class="chart-missing-band" x="${left}" y="${pad.top}" width="${Math.max(1, right - left)}" height="${plotH}"/>`;
  }).join("") : "";
  const pointsByDefinition = new Map(definitions.map(definition => [
    definition.key,
    series.map((item, index) => {
      const value = chartNumber(definition, item);
      return value == null ? null : [x(index), y(value)];
    }),
  ]));
  const hits = series.map((item, index) => {
    const detail = item.detail || {};
    const dateText = dailyMode
      ? item.periodLabel
      : hourLabel(Number(item.key));
    const coverage = trendMode === "daily" && detail.expected_hours
      ? ` · ${siteCoverageLabel(detail)}`
      : "";
    const valueText = ratioMode
      ? `矿箱整体功耗比 ${fmtRatio(item.ratio)} W/TH`
      : machineTemperatureMode
        ? `矿机温度 ${fmt(item.machineTemperature)} °C`
      : environmentTemperatureMode
        ? `场地环境温度 ${fmt(item.siteEnvironmentTemperature)} °C，矿箱环境温度 ${fmt(item.containerEnvironmentTemperature)} °C`
      : dailyMode
        ? `当日电表平均功率 ${fmt(item.meterPower)} kW，当日矿箱平均功率 ${fmt(item.actualPower)} kW，当日电表最大功率 ${fmt(item.meterPeakPower)} kW${finite(item.meterPeakHour) ? `（${hourOnlyLabel(Number(item.meterPeakHour))}）` : ""}`
        : `电表小时实测功率 ${fmt(item.meterPower)} kW，矿箱小时实际功率 ${fmt(item.actualPower)} kW，当日电表最大功率 ${fmt(item.meterPeakPower)} kW${finite(item.meterPeakHour) ? `（${hourOnlyLabel(Number(item.meterPeakHour))}）` : ""}`;
    const missingText = item.missing ? "，矿箱数据缺失" : "";
    const markers = definitions.map(definition => {
      const point = pointsByDefinition.get(definition.key)?.[index];
      return point
        ? `<circle class="chart-point ${definition.className}" cx="${point[0]}" cy="${point[1]}" r="3.4"/>`
        : "";
    }).join("");
    return `<g class="chart-hit-group">
      <rect class="chart-hit" x="${x(index) - hitWidth / 2}" y="${pad.top}" width="${hitWidth}" height="${plotH}" tabindex="0" role="button" data-chart-key="${esc(item.key)}" aria-label="${esc(dateText)}，${esc(valueText)}${esc(coverage)}${esc(missingText)}，点击查看"></rect>
      ${markers}
    </g>`;
  }).join("");
  const currentIndex = series.findIndex(item => item.key === selectedKey);
  const currentPoints = currentIndex < 0 ? "" : definitions.map(definition => {
    const point = pointsByDefinition.get(definition.key)?.[currentIndex];
    return point
      ? `<circle class="chart-current ${definition.className}" cx="${point[0]}" cy="${point[1]}" r="4"/>`
      : "";
  }).join("");
  const selection = currentIndex < 0 ? ""
    : `<line class="chart-selection" x1="${x(currentIndex)}" x2="${x(currentIndex)}" y1="${pad.top}" y2="${pad.top + plotH}"/>`;
  const linePaths = definitions.slice().sort((a, b) =>
    Number(Boolean(a.anchor)) - Number(Boolean(b.anchor))
  ).map(definition => {
    const points = pointsByDefinition.get(definition.key);
    const segments = chartSegments(points);
    const paths = segments.map(segment =>
      segment.length > 1
        ? `<path class="chart-line ${definition.className}" d="${chartPath(segment)}"/>`
        : ""
    ).join("");
    const singletonPoints = segments
      .filter(segment => segment.length === 1)
      .map(([point]) =>
        `<circle class="chart-series-point ${definition.className}" cx="${point[0]}" cy="${point[1]}" r="3.2"/>`
      )
      .join("");
    return `${paths}${singletonPoints}`;
  }).join("");
  trendState = {
    series, definitions, primary, width, height, pad, minValue, maxValue,
    plotW, plotH, metric: trendMetric, mode: trendMode,
    environmentGroup: environmentMode ? environmentView : null,
    environmentMeasure: environmentMode ? environmentMeasure : null,
    pointsByDefinition, x, y,
  };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.innerHTML = `<defs>
      <linearGradient id="ratioFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#147960" stop-opacity=".16"/><stop offset="1" stop-color="#147960" stop-opacity="0"/></linearGradient>
    </defs>
    ${missingBands}${grid}${meanY == null ? "" : `<line class="chart-mean" x1="${pad.left}" x2="${width - pad.right}" y1="${meanY}" y2="${meanY}"/>`}
    ${selection}
    ${linePaths}
    <g id="trend-hover-layer" aria-hidden="true"></g>
    ${hits}${currentPoints}${labels}`;
}

function renderHumidityTrend(series, dailyMode, selectedKey) {
  const svg = $("environment-humidity-trend");
  const tooltip = $("environment-humidity-tooltip");
  const definitions = humidityDefinitions();
  $("humidity-chart-legend").innerHTML = chartLegendHTML(definitions);
  const values = definitions.flatMap(definition =>
    series.map(item => trendNumber(definition, item))
      .filter(value => value != null)
  );
  const width = Math.max(300, svg.parentElement.clientWidth);
  const height = 218;
  if (!values.length) {
    humidityTrendState = null;
    tooltip.hidden = true;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.innerHTML = `<text class="chart-empty" x="${width / 2}" y="${height / 2}" text-anchor="middle">${dailyMode ? "近 7 天暂无可用湿度数据" : "当日暂无可用湿度数据"}</text>`;
    return;
  }

  const pad = { left: 43, right: 14, top: 20, bottom: 27 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, Math.max(Math.abs(high) * 0.01, 1));
  const minValue = Math.max(0, low - span * 0.22);
  const maxValue = Math.min(100, high + span * 0.22);
  const x = index => pad.left + plotW * index / Math.max(series.length - 1, 1);
  const y = value => pad.top + plotH
    * (1 - (value - minValue) / Math.max(0.001, maxValue - minValue));
  const grid = [0, 1, 2, 3].map(index => {
    const value = maxValue - (maxValue - minValue) * index / 3;
    const yPos = pad.top + plotH * index / 3;
    return `<line class="chart-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${yPos}" y2="${yPos}"/>
      <text class="chart-axis" x="0" y="${yPos + 3}">${fmt(value)} %</text>`;
  }).join("");
  const labelEvery = series.length > 12 ? 4 : 1;
  const labels = series.map((item, index) => index % labelEvery === 0
    ? `<text class="chart-hour" x="${x(index)}" y="${height - 7}" text-anchor="middle" data-chart-key="${esc(item.key)}">${esc(item.label)}</text>`
    : "").join("");
  const hitWidth = plotW / Math.max(series.length, 1);
  const missingBands = series.map((item, index) => {
    if (item.environmentAvailable) return "";
    const left = Math.max(pad.left, x(index) - hitWidth / 2);
    const right = Math.min(width - pad.right, x(index) + hitWidth / 2);
    return `<rect class="chart-missing-band" x="${left}" y="${pad.top}" width="${Math.max(1, right - left)}" height="${plotH}"/>`;
  }).join("");
  const pointsByDefinition = new Map(definitions.map(definition => [
    definition.key,
    series.map((item, index) => {
      const value = chartNumber(definition, item);
      return value == null ? null : [x(index), y(value)];
    }),
  ]));
  const hits = series.map((item, index) => {
    const dateText = dailyMode ? item.periodLabel : hourLabel(Number(item.key));
    const valueText = item.environmentAvailable
      ? `场地环境湿度 ${fmt(item.siteEnvironmentHumidity)}%，矿箱环境湿度 ${fmt(item.containerEnvironmentHumidity)}%`
      : "环境湿度数据缺失";
    const markers = definitions.map(definition => {
      const point = pointsByDefinition.get(definition.key)?.[index];
      return point
        ? `<circle class="chart-point ${definition.className}" cx="${point[0]}" cy="${point[1]}" r="3.4"/>`
        : "";
    }).join("");
    return `<g class="chart-hit-group">
      <rect class="chart-hit" x="${x(index) - hitWidth / 2}" y="${pad.top}" width="${hitWidth}" height="${plotH}" tabindex="0" role="button" data-chart-key="${esc(item.key)}" aria-label="${esc(dateText)}，${esc(valueText)}，点击查看"></rect>
      ${markers}
    </g>`;
  }).join("");
  const linePaths = definitions.map(definition => {
    const segments = chartSegments(pointsByDefinition.get(definition.key));
    const paths = segments.map(segment => segment.length > 1
      ? `<path class="chart-line ${definition.className}" d="${chartPath(segment)}"/>`
      : "").join("");
    const singletonPoints = segments.filter(segment => segment.length === 1)
      .map(([point]) =>
        `<circle class="chart-series-point ${definition.className}" cx="${point[0]}" cy="${point[1]}" r="3.2"/>`
      ).join("");
    return `${paths}${singletonPoints}`;
  }).join("");
  const currentIndex = series.findIndex(item => item.key === selectedKey);
  const selection = currentIndex < 0 ? ""
    : `<line class="chart-selection" x1="${x(currentIndex)}" x2="${x(currentIndex)}" y1="${pad.top}" y2="${pad.top + plotH}"/>`;
  const currentPoints = currentIndex < 0 ? "" : definitions.map(definition => {
    const point = pointsByDefinition.get(definition.key)?.[currentIndex];
    return point
      ? `<circle class="chart-current ${definition.className}" cx="${point[0]}" cy="${point[1]}" r="4"/>`
      : "";
  }).join("");
  humidityTrendState = {
    series, definitions, width, height, pad, minValue, maxValue,
    plotW, plotH, mode: trendMode, metric: "humidity",
    pointsByDefinition, x, y,
  };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.innerHTML = `${missingBands}${grid}${selection}${linePaths}
    <g id="environment-humidity-hover-layer" aria-hidden="true"></g>
    ${hits}${currentPoints}${labels}`;
}

function chartPointerPosition(svg, state, event) {
  const rect = svg.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    rect,
    x: (event.clientX - rect.left) * state.width / rect.width,
    y: (event.clientY - rect.top) * state.height / rect.height,
    scaleX: state.width / rect.width,
    scaleY: state.height / rect.height,
  };
}

function nearestChartPoint(svg, state, pointsByDefinition, event) {
  const pointer = chartPointerPosition(svg, state, event);
  if (!pointer) return null;
  const toleranceX = 9 * pointer.scaleX;
  const toleranceY = 9 * pointer.scaleY;
  let nearest = null;
  for (const definition of state.definitions) {
    const points = pointsByDefinition.get(definition.key) || [];
    points.forEach((point, index) => {
      if (!point) return;
      const dx = Math.abs(point[0] - pointer.x) / Math.max(1, toleranceX);
      const dy = Math.abs(point[1] - pointer.y) / Math.max(1, toleranceY);
      const distance = Math.hypot(dx, dy);
      if (distance > 1 || (nearest && nearest.distance <= distance)) return;
      nearest = {
        definition,
        index,
        x: point[0],
        y: point[1],
        distance,
      };
    });
  }
  return nearest;
}

function nearestPointLayer(svg, state, layers, event) {
  const pointer = chartPointerPosition(svg, state, event);
  if (!pointer) return null;
  const toleranceX = 9 * pointer.scaleX;
  const toleranceY = 9 * pointer.scaleY;
  let nearest = null;
  for (const layer of layers) {
    layer.points.forEach((point, index) => {
      if (!point) return;
      const dx = Math.abs(point[0] - pointer.x) / Math.max(1, toleranceX);
      const dy = Math.abs(point[1] - pointer.y) / Math.max(1, toleranceY);
      const distance = Math.hypot(dx, dy);
      if (distance > 1 || (nearest && nearest.distance <= distance)) return;
      nearest = {
        ...layer,
        index,
        x: point[0],
        y: point[1],
        distance,
      };
    });
  }
  return nearest;
}

function chartHoverLayerHTML(state, index, pointHit) {
  if (!Number.isInteger(index) || index < 0 || index >= state.series.length) {
    return "";
  }
  const x = state.x(index);
  const line = pointHit ? "" : `<line class="chart-hover-line"
      x1="${x}" x2="${x}" y1="${state.pad.top}"
      y2="${state.pad.top + state.plotH}"/>`;
  const definitions = pointHit
    ? [pointHit.definition]
    : state.definitions;
  const points = definitions.map(definition => {
    const point = state.pointsByDefinition.get(definition.key)?.[index];
    if (!point) return "";
    return `<circle class="chart-hover-halo ${definition.className}"
        cx="${point[0]}" cy="${point[1]}" r="8"/>
      <circle class="chart-hover-point ${definition.className}"
        cx="${point[0]}" cy="${point[1]}" r="4"/>`;
  }).join("");
  return `${line}${points}`;
}

function chartReadingText(definition, item) {
  const value = chartNumber(definition, item);
  return definition.key === "ratio"
    ? `${fmtRatio(value)} ${definition.unit}`
    : `${fmt(value)} ${definition.unit}`;
}

function chartTooltipRowsHTML(definitions, item) {
  return definitions.map(definition => `
    <div class="chart-tooltip-row ${definition.className}">
      <i></i><span>${esc(definition.label)}</span>
      <b>${esc(chartReadingText(definition, item))}</b>
    </div>`).join("");
}

function positionChartTooltip(svg, tooltip, anchorX, anchorY) {
  tooltip.hidden = false;
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";
  const displayedWidth = svg.getBoundingClientRect().width || svg.clientWidth;
  const tooltipWidth = tooltip.offsetWidth;
  const left = Math.max(
    tooltipWidth / 2 + 8,
    Math.min(displayedWidth - tooltipWidth / 2 - 8, anchorX),
  );
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${Math.max(12, anchorY)}px`;
}

function clearTrendHover(svg, tooltip, layerId) {
  tooltip.hidden = true;
  tooltip.classList.remove("is-point", "is-axis");
  svg.style.cursor = "";
  const layer = svg.querySelector(`#${layerId}`);
  if (layer) layer.innerHTML = "";
}

function showHumidityTooltip(event) {
  if (!humidityTrendState) return;
  const svg = $("environment-humidity-trend");
  const tooltip = $("environment-humidity-tooltip");
  const state = humidityTrendState;
  const pointHit = nearestChartPoint(
    svg,
    state,
    state.pointsByDefinition,
    event,
  );
  const pointer = chartPointerPosition(svg, state, event);
  if (!pointer) return;
  const index = pointHit?.index ?? Math.round(
    (pointer.x - state.pad.left)
      / Math.max(1, state.plotW)
      * (state.series.length - 1),
  );
  if (index < 0 || index >= state.series.length) {
    clearTrendHover(
      svg,
      tooltip,
      "environment-humidity-hover-layer",
    );
    return;
  }
  const item = state.series[index];
  const dateText = state.mode === "daily"
    ? item.periodLabel
    : hourLabel(Number(item.key));
  svg.style.cursor = pointHit ? "pointer" : "default";
  const layer = svg.querySelector("#environment-humidity-hover-layer");
  if (layer) layer.innerHTML = chartHoverLayerHTML(state, index, pointHit);
  tooltip.classList.toggle("is-point", Boolean(pointHit));
  tooltip.classList.toggle("is-axis", !pointHit);
  if (pointHit) {
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong>
        <span>单点数据</span>
      </div>
      ${chartTooltipRowsHTML([pointHit.definition], item)}`;
  }
  else if (!item.environmentAvailable) {
    const missingScope = state.mode === "daily"
      ? "该数据日没有环境温湿度小时记录，曲线在此断开"
      : "该小时没有环境温湿度小时记录，曲线在此断开";
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong>
        <span>环境湿度数据缺失</span>
      </div>
      <p class="chart-tooltip-message">${esc(missingScope)}</p>`;
  }
  else {
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong>
        <span>该时间点全部系列</span>
      </div>
      ${chartTooltipRowsHTML(state.definitions, item)}`;
  }
  const anchorX = (pointHit?.x ?? state.x(index)) / state.width
    * pointer.rect.width;
  const anchorY = pointHit
    ? pointHit.y / state.height * pointer.rect.height - 10
    : 10;
  positionChartTooltip(svg, tooltip, anchorX, anchorY);
}

function showTooltip(event) {
  if (!trendState) return;
  const svg = $("trend");
  const tooltip = $("chart-tooltip");
  const state = trendState;
  const pointHit = nearestChartPoint(
    svg,
    state,
    state.pointsByDefinition,
    event,
  );
  const pointer = chartPointerPosition(svg, state, event);
  if (!pointer) return;
  const { series, primary } = state;
  const index = pointHit?.index ?? Math.round(
    (pointer.x - state.pad.left)
      / Math.max(1, state.plotW)
      * (series.length - 1),
  );
  if (index < 0 || index >= series.length) {
    clearTrendHover(svg, tooltip, "trend-hover-layer");
    return;
  }
  const item = series[index];
  const detail = item.detail || {};
  const dateText = state.mode === "daily"
    ? item.periodLabel
    : hourLabel(Number(item.key));
  const coverage = trendMode === "daily" && detail.expected_hours
    ? ` · ${siteCoverageLabel(detail)}`
    : "";
  const machineTemperatureMode = state.metric === "environment"
    && state.environmentGroup === "machine-temperature";
  const environmentTemperatureMode = state.metric === "environment"
    && state.environmentGroup === "environment"
    && state.environmentMeasure === "temperature";
  const missingScope = state.mode === "daily"
    ? "该数据日"
    : "该小时";
  svg.style.cursor = pointHit ? "pointer" : "default";
  const layer = svg.querySelector("#trend-hover-layer");
  if (layer) layer.innerHTML = chartHoverLayerHTML(state, index, pointHit);
  tooltip.classList.toggle("is-point", Boolean(pointHit));
  tooltip.classList.toggle("is-axis", !pointHit);
  if (pointHit) {
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong>
        <span>单点数据${esc(coverage)}</span>
      </div>
      ${chartTooltipRowsHTML([pointHit.definition], item)}`;
  }
  else if (machineTemperatureMode && !finite(item.machineTemperature)) {
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong><span>矿机温度数据缺失</span>
      </div><p class="chart-tooltip-message">${esc(missingScope)}没有可用的矿箱内矿机温度汇总</p>`;
  }
  else if (environmentTemperatureMode && !item.environmentAvailable) {
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong><span>环境温度数据缺失</span>
      </div><p class="chart-tooltip-message">${esc(missingScope)}没有被环境温湿度小时记录覆盖</p>`;
  }
  else if (item.missing && state.metric !== "environment") {
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong><span>矿箱数据缺失</span>
      </div><p class="chart-tooltip-message">${esc(missingScope)}没有被矿机小时汇总覆盖，不代表功率为 0 kW</p>`;
  }
  else {
    const meta = state.metric === "ratio"
      ? `该时间点全部系列 · 样本 ${detail.power_ratio_sample_count ?? "—"} / ${detail.machine_count ?? "—"}`
      : `该时间点全部系列${coverage}`;
    tooltip.innerHTML = `<div class="chart-tooltip-head">
        <strong>${esc(dateText)}</strong><span>${esc(meta)}</span>
      </div>
      ${chartTooltipRowsHTML(state.definitions, item)}`;
  }
  const anchorX = (pointHit?.x ?? state.x(index)) / state.width
    * pointer.rect.width;
  const anchorY = pointHit
    ? pointHit.y / state.height * pointer.rect.height - 10
    : 10;
  positionChartTooltip(svg, tooltip, anchorX, anchorY);
}

async function selectDate(date, preferredHour) {
  const token = ++dayRequestVersion;
  const siteId = currentSite()?.data_center_id;
  const previousDate = selectedDate;
  const previousHour = $("hour").value;
  selectedDate = date;
  $("date").value = date;
  populateHours();
  if (preferredHour != null) {
    const candidate = [...hours].reverse().find(hour => hour <= preferredHour);
    if (candidate) $("hour").value = candidate;
  }
  const daily = dailyFor(date);
  $("meta").textContent = `正在读取 ${date}（UTC 数据日）· 浏览器本地 ${localDayRangeLabel(date)} · ${siteCoverageLabel(daily)} · ${currentSite().warehouses_with_data} 个矿箱`;
  const hour = Number($("hour").value);
  setLoading(true, `正在加载 ${hourLabel(hour)} 的数据，请稍候…`);
  try {
    const payload = await loadHour(siteId, date, hour);
    if (token !== dayRequestVersion) return;
    dayData = payload;
    setLoading(false);
    render();
  } catch (error) {
    if (token !== dayRequestVersion) return;
    if (previousDate) {
      selectedDate = previousDate;
      $("date").value = previousDate;
      populateHours();
      if (previousHour && hours.includes(Number(previousHour))) {
        $("hour").value = previousHour;
      }
    }
    setLoading(false);
    $("meta").textContent = "当日数据读取失败";
    $("notice").textContent = "日期数据加载超时或暂时无法读取，请检查网络后重新选择该日期。";
    console.error(error);
  }
}

async function selectHour(hour) {
  const token = ++dayRequestVersion;
  const siteId = currentSite()?.data_center_id;
  const previousHour = Number($("hour").value);
  $("hour").value = hour;
  setLoading(true, `正在加载 ${hourLabel(hour)} 的数据，请稍候…`);
  try {
    const payload = await loadHour(siteId, selectedDate, hour);
    if (token !== dayRequestVersion) return;
    dayData = payload;
    setLoading(false);
    render();
  } catch (error) {
    if (token !== dayRequestVersion) return;
    $("hour").value = previousHour;
    setLoading(false);
    $("notice").textContent = "该小时数据加载超时或暂时无法读取，请检查网络后重试。";
    console.error(error);
  }
}

function bindTrendChart(svg, tooltip, showTooltipHandler) {
  const hoverLayerId = svg.id === "trend"
    ? "trend-hover-layer"
    : "environment-humidity-hover-layer";
  svg.addEventListener("pointermove", showTooltipHandler);
  svg.addEventListener("pointerleave", () => {
    clearTrendHover(svg, tooltip, hoverLayerId);
  });
  svg.addEventListener("click", async event => {
    const target = event.target.closest("[data-chart-key]");
    if (!target) return;
    clearTrendHover(svg, tooltip, hoverLayerId);
    if (trendMode === "daily") {
      await selectDate(target.dataset.chartKey, Number($("hour").value));
    } else {
      await selectHour(Number(target.dataset.chartKey));
    }
  });
  svg.addEventListener("keydown", async event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target.closest("[data-chart-key]");
    if (!target) return;
    event.preventDefault();
    if (trendMode === "daily") {
      await selectDate(target.dataset.chartKey, Number($("hour").value));
    } else {
      await selectHour(Number(target.dataset.chartKey));
    }
  });
}

function bindChart() {
  bindTrendChart($("trend"), $("chart-tooltip"), showTooltip);
  bindTrendChart(
    $("environment-humidity-trend"),
    $("environment-humidity-tooltip"),
    showHumidityTooltip,
  );
}

async function fetchGzipJson(url, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw Error("数据读取失败");
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    if (typeof DecompressionStream === "undefined") {
      throw Error("浏览器不支持压缩数据读取");
    }
    const stream = new Blob([buffer]).stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  } catch (error) {
    if (error.name === "AbortError") {
      throw Error("数据加载超时，请重试");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function loadDayTrend(siteId, date) {
  const cacheKey = `${siteId}/${date}`;
  if (dayTrendCache.has(cacheKey)) return dayTrendCache.get(cacheKey);
  const version = encodeURIComponent(
    catalog?.data_version || catalog?.exported_at || catalog?.latest_date,
  );
  const promise = fetchGzipJson(
    `data/days/${siteId}-${compactDate(date)}.json.gz?v=${version}`,
  );
  dayTrendCache.set(cacheKey, promise);
  promise.catch(() => dayTrendCache.delete(cacheKey));
  return promise;
}

function loadCombinedTrendSite(siteId) {
  if (combinedTrendSiteCache.has(siteId)) {
    return combinedTrendSiteCache.get(siteId);
  }
  const version = encodeURIComponent(
    catalog?.data_version || catalog?.exported_at || catalog?.latest_date,
  );
  const promise = fetchGzipJson(
    `data/combined-trend/${siteId}.json.gz?v=${version}`,
  );
  combinedTrendSiteCache.set(siteId, promise);
  promise.catch(() => combinedTrendSiteCache.delete(siteId));
  return promise;
}

function loadSingleAnalysisSummary(siteId) {
  if (singleAnalysisSummaryCache.has(siteId)) {
    return singleAnalysisSummaryCache.get(siteId);
  }
  const version = encodeURIComponent(
    catalog?.data_version || catalog?.exported_at || catalog?.latest_date,
  );
  const promise = fetchGzipJson(
    `data/single-analysis/${siteId}.json.gz?v=${version}`,
  );
  singleAnalysisSummaryCache.set(siteId, promise);
  promise.catch(() => singleAnalysisSummaryCache.delete(siteId));
  return promise;
}

function meterTrendHours(dayPayload, warehouseId, date) {
  const expectedDate = compactDate(date);
  const slots = Array.from({ length: expectedHoursPerDay }, () => null);
  const [year, month, day] = date.split("-").map(Number);
  for (const row of dayPayload?.warehouse_rows || []) {
    const hourText = String(row.hour ?? "");
    if (row.warehouse_id !== warehouseId
      || !hourText.startsWith(expectedDate)) {
      continue;
    }
    const hourIndex = Number(hourText.slice(-2));
    const meterPower = finite(row.meter_power_kw)
      ? Number(row.meter_power_kw) : null;
    const actualPower = finite(row.actual_power_kw)
      ? Number(row.actual_power_kw) : null;
    if (hourIndex < 0 || hourIndex >= expectedHoursPerDay
      || (meterPower == null && actualPower == null)) continue;
    const exactHourMs = Date.UTC(year, month - 1, day, hourIndex);
    const recordedAtMs = Date.parse(row.meter_recorded_at);
    const distance = Number.isFinite(recordedAtMs)
      ? Math.abs(recordedAtMs - exactHourMs) : Number.POSITIVE_INFINITY;
    const previous = slots[hourIndex];
    if (previous && previous.distance <= distance) continue;
    slots[hourIndex] = {
      hour: Number(row.hour),
      hourIndex,
      meterPower,
      recordedAt: row.meter_recorded_at || null,
      sampleLabel: row.meter_recorded_at
        ? timestampLabel(row.meter_recorded_at, true) : null,
      actualPower,
      distance,
    };
  }
  return slots;
}

function renderMeterTrendLoading(message) {
  $("meter-trend-summary").innerHTML =
    `<p class="meter-trend-state">${esc(message)}</p>`;
  $("meter-trend-note").textContent = "";
  $("meter-trend-tooltip").hidden = true;
  const svg = $("meter-trend-chart");
  svg.innerHTML = `<text class="meter-trend-empty" x="50%" y="48%" text-anchor="middle">${esc(message)}</text>`;
}

function renderMeterTrendSummary(state) {
  const averageNote = state.sampleCount
    ? `口径：有效 ${state.sampleCount}/${expectedHoursPerDay} 小时电表功率算术平均`
    : "当日无有效电表小时";
  const peakNote = state.peakPoint
    ? `峰值 ${hourOnlyLabel(state.peakPoint.hour)}`
    : "峰值小时未记录";
  const actualNote = state.actualSampleCount
    ? `口径：有效 ${state.actualSampleCount}/${expectedHoursPerDay} 小时矿箱功率算术平均`
    : "当日无有效实际功率小时";
  $("meter-trend-summary").innerHTML = `
    <div class="meter-trend-stat" data-meter-trend-stat="average">
      <span><i class="meter-trend-swatch average"></i>当日电表平均功率</span>
      <strong>${fmt(state.averagePower)}<small>kW</small></strong>
      <em>${calculationTextHTML(averageNote)}</em>
    </div>
    <div class="meter-trend-stat" data-meter-trend-stat="peak">
      <span><i class="meter-trend-swatch peak"></i>当日电表最大功率</span>
      <strong>${fmt(state.peakPower)}<small>kW</small></strong>
      <em>${esc(peakNote)}</em>
    </div>
    <div class="meter-trend-stat" data-meter-trend-stat="actual">
      <span><i class="meter-trend-swatch actual"></i>矿箱小时实际功率</span>
      <strong>${fmt(state.averageActualPower)}<small>kW</small></strong>
      <em>${calculationTextHTML(actualNote)}</em>
    </div>`;
}

function renderMeterTrendChart(state) {
  const svg = $("meter-trend-chart");
  const tooltip = $("meter-trend-tooltip");
  const definitions = [
    {
      key: "meter",
      label: "电表小时实测功率",
      className: "meter",
      unit: "kW",
    },
    {
      key: "actual",
      label: "矿箱小时实际功率",
      className: "actual",
      unit: "kW",
    },
  ];
  const meterValues = state.hours
    .filter(Boolean)
    .map(point => point.meterPower)
    .filter(value => Number.isFinite(Number(value)));
  const actualValues = state.hours
    .filter(Boolean)
    .map(point => point.actualPower)
    .filter(value => Number.isFinite(Number(value)));
  if (!meterValues.length && !actualValues.length) {
    tooltip.hidden = true;
    tooltip.classList.remove("is-point", "is-axis");
    svg.style.cursor = "";
    svg.innerHTML = `<text class="meter-trend-empty" x="50%" y="48%" text-anchor="middle">当日没有可绘制的功率小时数据</text>`;
    return;
  }
  const width = Math.max(320, svg.parentElement.clientWidth);
  const height = 286;
  const pad = { left: 56, right: 18, top: 20, bottom: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const scaleValues = [
    ...meterValues,
    ...actualValues,
    state.peakPower,
  ].map(Number).filter(Number.isFinite);
  const rawLow = Math.min(...scaleValues);
  const rawHigh = Math.max(...scaleValues);
  const scaleSpan = rawHigh - rawLow || Math.max(rawHigh * 0.05, 1);
  const minValue = rawLow === 0 ? 0 : Math.max(0, rawLow - scaleSpan * 0.1);
  const maxValue = rawHigh + scaleSpan * 0.1;
  const x = index => pad.left + plotW * index / (expectedHoursPerDay - 1);
  const y = value => pad.top
    + plotH * (1 - (Number(value) - minValue) / (maxValue - minValue));
  const grid = [0, 1, 2, 3].map(index => {
    const value = maxValue - (maxValue - minValue) * index / 3;
    const yPos = pad.top + plotH * index / 3;
    return `<line class="meter-trend-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${yPos}" y2="${yPos}"/>
      <text class="meter-trend-axis" x="0" y="${yPos + 3}">${fmt(value)} kW</text>`;
  }).join("");
  const missingBands = state.hours.map((point, index) => {
    if (point) return "";
    const half = plotW / (expectedHoursPerDay - 1) / 2;
    return `<rect class="meter-trend-missing" x="${Math.max(pad.left, x(index) - half)}"
      y="${pad.top}" width="${Math.max(1, half * 2)}" height="${plotH}"/>`;
  }).join("");
  const references = finite(state.peakPower)
    ? `<line class="meter-trend-reference peak" x1="${pad.left}" x2="${width - pad.right}"
      y1="${y(state.peakPower)}" y2="${y(state.peakPower)}">
      <title>当日电表最大功率 ${fmt(state.peakPower)} kW</title></line>`
    : "";
  const pointsByDefinition = new Map([
    ["meter", state.hours.map((point, index) =>
      point && finite(point.meterPower)
        ? [x(index), y(point.meterPower)] : null
    )],
    ["actual", state.hours.map((point, index) =>
      point && finite(point.actualPower)
        ? [x(index), y(point.actualPower)] : null
    )],
  ]);
  const meterPoints = pointsByDefinition.get("meter");
  const actualPoints = pointsByDefinition.get("actual");
  const meterPaths = chartSegments(meterPoints).map(segment =>
    segment.length > 1
      ? `<path class="meter-trend-line meter" d="${chartPath(segment)}"/>`
      : ""
  ).join("");
  const actualPaths = chartSegments(actualPoints).map(segment =>
    segment.length > 1
      ? `<path class="meter-trend-line actual" d="${chartPath(segment)}"/>`
      : ""
  ).join("");
  const pointMarks = state.hours.map((point, index) => point
    ? `${finite(point.meterPower)
      ? `<circle class="meter-trend-point meter" cx="${x(index)}" cy="${y(point.meterPower)}" r="3">
          <title>${fmt(point.meterPower)} kW · 采样时间 ${point.sampleLabel}</title>
        </circle>`
      : ""}${finite(point.actualPower)
      ? `<circle class="meter-trend-point actual" cx="${x(index)}" cy="${y(point.actualPower)}" r="2.6">
          <title>矿箱小时实际功率 ${fmt(point.actualPower)} kW</title>
        </circle>`
      : ""}`
    : "").join("");
  const hourForIndex = index => Number(
    `${compactDate(state.date)}${String(index).padStart(2, "0")}`,
  );
  const hitWidth = plotW / Math.max(expectedHoursPerDay - 1, 1);
  const hits = state.hours.map((point, index) => {
    const left = Math.max(pad.left, x(index) - hitWidth / 2);
    const right = Math.min(width - pad.right, x(index) + hitWidth / 2);
    const description = point
      ? [
          finite(point.meterPower)
            ? `电表小时实测功率 ${fmt(point.meterPower)} kW，采样时间 ${point.sampleLabel}`
            : "",
          finite(point.actualPower)
            ? `矿箱小时实际功率 ${fmt(point.actualPower)} kW`
            : "",
        ].filter(Boolean).join("，")
      : "该小时无电表和矿机小时功率数据";
    return `<rect class="meter-trend-hit" data-meter-trend-hour="${index}"
      x="${left}" y="${pad.top}" width="${Math.max(1, right - left)}"
      height="${plotH}" tabindex="0" role="button"
      aria-label="${esc(`${hourLabel(hourForIndex(index))}，${description}`)}"></rect>`;
  }).join("");
  const selectedIndex = Number.isInteger(state.hoveredHourIndex)
    ? state.hoveredHourIndex : null;
  const selectedPoint = selectedIndex == null
    ? null : state.hours[selectedIndex];
  const hoveredDefinition = definitions.find(definition =>
    definition.key === state.hoveredSeriesKey
  );
  const selectedLine = selectedIndex == null || hoveredDefinition ? ""
    : `<line class="meter-trend-selected-line" x1="${x(selectedIndex)}"
      x2="${x(selectedIndex)}" y1="${pad.top}" y2="${pad.top + plotH}"/>`;
  const selectedDefinitions = hoveredDefinition ? [hoveredDefinition] : definitions;
  const selectedValue = (definition, point) => definition.key === "meter"
    ? point?.meterPower : point?.actualPower;
  const selectedMarks = selectedIndex == null ? "" : selectedDefinitions.map(definition => {
    const value = selectedValue(definition, selectedPoint);
    if (!finite(value)) return "";
    return `<circle class="meter-trend-hover-halo ${definition.className}"
        cx="${x(selectedIndex)}" cy="${y(value)}" r="8"/>
      <circle class="meter-trend-hover-point ${definition.className}"
        cx="${x(selectedIndex)}" cy="${y(value)}" r="4"/>`;
  }).join("");
  const tickHours = [0, 6, 12, 18, 23];
  const labels = tickHours.map(index =>
    `<text class="meter-trend-hour" x="${x(index)}" y="${height - 8}"
      text-anchor="${index === 0 ? "start" : index === 23 ? "end" : "middle"}">${localHourClockLabel(hourForIndex(index))}</text>`
  ).join("");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.innerHTML = `${missingBands}${grid}${references}${actualPaths}${meterPaths}${pointMarks}
    ${selectedLine}${selectedMarks}${labels}${hits}`;
  state.definitions = definitions;
  state.pointsByDefinition = pointsByDefinition;
  state.x = x;
  state.y = y;
  state.width = width;
  state.height = height;
  state.pad = pad;
  state.plotW = plotW;
  state.plotH = plotH;

  if (selectedIndex == null) {
    tooltip.hidden = true;
    tooltip.classList.remove("is-point", "is-axis");
    return;
  }
  tooltip.classList.toggle("is-point", Boolean(hoveredDefinition));
  tooltip.classList.toggle("is-axis", !hoveredDefinition);
  if (selectedPoint) {
    const pointReading = definition =>
      `<div class="meter-trend-tooltip-row ${definition.className}">
        <i></i><span>${esc(definition.label)}</span>
        <b>${finite(selectedValue(definition, selectedPoint))
          ? `${fmt(selectedValue(definition, selectedPoint))} kW` : "—"}</b>
      </div>`;
    tooltip.innerHTML = `<div class="meter-trend-tooltip-head">
        <strong>${esc(hourLabel(hourForIndex(selectedIndex)))}</strong>
        <span>${hoveredDefinition ? "单点数据" : "该小时全部系列"}</span>
      </div>
      ${selectedDefinitions.map(pointReading).join("")}
      ${selectedPoint.meterPower != null
        ? `<div class="meter-trend-tooltip-time">电表采样 ${esc(selectedPoint.sampleLabel)}</div>`
        : ""}`;
  } else {
    tooltip.innerHTML = `<div class="meter-trend-tooltip-head">
        <strong>${esc(hourLabel(hourForIndex(selectedIndex)))}</strong>
        <span>该小时无功率数据</span>
      </div>`;
  }
  tooltip.hidden = false;
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";
  const displayedWidth = svg.getBoundingClientRect().width || width;
  const displayedHeight = svg.getBoundingClientRect().height || height;
  const tooltipWidth = tooltip.offsetWidth;
  const tooltipHeight = tooltip.offsetHeight;
  const anchorX = x(selectedIndex) * displayedWidth / width;
  const anchorDefinition = hoveredDefinition || definitions[0];
  const anchorValue = selectedValue(anchorDefinition, selectedPoint);
  const anchorY = (finite(anchorValue)
    ? y(anchorValue)
    : pad.top + plotH / 2) * displayedHeight / height;
  const preferredLeft = anchorX + tooltipWidth + 28 < displayedWidth
    ? anchorX + 12 : anchorX - tooltipWidth - 12;
  tooltip.style.left = `${Math.max(
    10, Math.min(displayedWidth - tooltipWidth - 10, preferredLeft),
  )}px`;
  tooltip.style.top = `${Math.max(
    10,
    Math.min(
      displayedHeight - tooltipHeight - 10,
      anchorY - tooltipHeight / 2,
    ),
  )}px`;
}

function renderMeterTrend(state) {
  $("meter-trend-title").textContent =
    `${state.warehouseName} · 当日电表功率趋势`;
  $("meter-trend-meta").textContent =
    `${state.siteName} · ${localDayRangeLabel(state.date)} · UTC 数据日 ${state.date} · 展示时区 ${TIMEZONE_SCOPE} · 采样时间标在数据点中`;
  $("meter-trend-chart").setAttribute(
    "aria-label",
    `${state.siteName} ${state.warehouseName} ${state.date} 当日电表功率趋势`,
  );
  renderMeterTrendSummary(state);
  renderMeterTrendChart(state);
  $("meter-trend-note").textContent =
    `当日电表平均功率按有效小时算术平均；矿箱小时实际功率为矿机小时平均功耗按矿箱汇总；缺失小时不补 0，折线在该小时断开。`;
}

function openMeterTrend(warehouseId, warehouseName) {
  const site = currentSite();
  if (!site || !warehouseId) return;
  const warehouse = warehouses.find(item =>
    item.data_center_id === site.data_center_id
    && item.warehouse_id === warehouseId
  );
  const requestVersion = ++meterTrendRequestVersion;
  meterTrendState = {
    siteName: site.data_center_name,
    date: selectedDate,
    warehouseId,
    warehouseName: warehouse?.warehouse_name || warehouseName,
  };
  $("meter-trend-title").textContent =
    `${meterTrendState.warehouseName} · 当日电表功率趋势`;
  $("meter-trend-meta").textContent =
    `${site.data_center_name} · ${localDayRangeLabel(selectedDate)} · UTC 数据日 ${selectedDate}`;
  renderMeterTrendLoading("正在读取当日电表数据…");
  if (!$("meter-trend").open) $("meter-trend").showModal();
  iconize();
  loadDayTrend(site.data_center_id, selectedDate)
    .then(dayPayload => {
      if (requestVersion !== meterTrendRequestVersion || !$("meter-trend").open) {
        return;
      }
      const hours = meterTrendHours(
        dayPayload,
        meterTrendState.warehouseId,
        meterTrendState.date,
      );
      const meterPoints = hours.filter(point => finite(point?.meterPower));
      const actualPoints = hours.filter(point => finite(point?.actualPower));
      const peakPoint = meterPoints.reduce((best, point) =>
        !best || point.meterPower > best.meterPower ? point : best
      , null);
      meterTrendState = {
        ...meterTrendState,
        hours,
        hoveredHourIndex: null,
        sampleCount: meterPoints.length,
        averagePower: meterPoints.length
          ? meterPoints.reduce((total, point) => total + point.meterPower, 0)
            / meterPoints.length
          : null,
        actualSampleCount: actualPoints.length,
        averageActualPower: actualPoints.length
          ? actualPoints.reduce((total, point) => total + point.actualPower, 0)
            / actualPoints.length
          : null,
        peakPoint,
        peakPower: peakPoint?.meterPower ?? null,
      };
      renderMeterTrend(meterTrendState);
    })
    .catch(error => {
      if (requestVersion !== meterTrendRequestVersion || !$("meter-trend").open) {
        return;
      }
      renderMeterTrendLoading("电表数据读取失败，请关闭后重试");
      $("meter-trend-note").textContent =
        "电表小时数据未加载，当前不会用 0 kW 代替缺失数据。";
      console.error(error);
    });
}

function closeMeterTrend() {
  meterTrendRequestVersion++;
  $("meter-trend-tooltip").hidden = true;
  if ($("meter-trend").open) $("meter-trend").close();
}

function utcHourText(hour) {
  const text = String(hour ?? "");
  if (!/^\d{10}$/.test(text)) return `${text || "—"} UTC+0`;
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)} `
    + `${text.slice(8, 10)}:00 UTC+0`;
}

function warehouseEnvironmentSlots(dayPayload, date) {
  const prefix = compactDate(date);
  const site = currentSite();
  const warehouseMap = new Map(
    warehouses
      .filter(item => item.data_center_id === site?.data_center_id)
      .map(item => [item.warehouse_id, item.warehouse_name]),
  );
  const samples = new Map();
  for (const row of dayPayload?.warehouse_rows || []) {
    const hourText = String(row.hour ?? "");
    if (!row.warehouse_id || !hourText.startsWith(prefix)) continue;
    const hourIndex = Number(hourText.slice(-2));
    if (!Number.isInteger(hourIndex)
      || hourIndex < 0 || hourIndex >= expectedHoursPerDay) continue;
    const temperature = finite(row.container_environment_temperature_c)
      ? Number(row.container_environment_temperature_c) : null;
    const humidity = finite(row.container_environment_humidity_percent)
      ? Number(row.container_environment_humidity_percent) : null;
    if (temperature == null && humidity == null) continue;
    const warehouseName = row.warehouse_name
      || row.container_no
      || warehouseMap.get(row.warehouse_id)
      || row.warehouse_id;
    warehouseMap.set(row.warehouse_id, warehouseName);
    const sampledAt = row.container_environment_sampled_at
      || row.sampled_at_utc
      || null;
    const sampledAtMs = Date.parse(sampledAt);
    const candidate = {
      warehouseId: row.warehouse_id,
      warehouseName,
      hour: Number(row.hour),
      hourIndex,
      temperature,
      humidity,
      sampledAt,
      sampledAtMs: Number.isFinite(sampledAtMs) ? sampledAtMs : null,
    };
    const key = `${row.warehouse_id}/${hourIndex}`;
    const previous = samples.get(key);
    if (previous && (
      candidate.sampledAtMs == null
      || (previous.sampledAtMs != null
        && previous.sampledAtMs >= candidate.sampledAtMs)
    )) continue;
    samples.set(key, candidate);
  }

  const slots = Array.from({ length: expectedHoursPerDay }, () => null);
  for (const sample of samples.values()) {
    if (!slots[sample.hourIndex]) {
      slots[sample.hourIndex] = {
        hourIndex: sample.hourIndex,
        hour: sample.hour,
        entries: [],
      };
    }
    slots[sample.hourIndex].entries.push(sample);
  }
  for (const slot of slots) {
    slot?.entries.sort((a, b) =>
      a.warehouseName.localeCompare(b.warehouseName, "zh-CN", {
        numeric: true,
        sensitivity: "base",
      }));
  }
  return {
    hours: slots,
    warehouses: [...warehouseMap.entries()]
      .map(([warehouseId, warehouseName]) => ({
        warehouseId,
        warehouseName,
      }))
      .sort((a, b) =>
        a.warehouseName.localeCompare(b.warehouseName, "zh-CN", {
          numeric: true,
          sensitivity: "base",
        })),
  };
}

function warehouseEnvironmentValue(entry, measure = warehouseEnvironmentMeasure) {
  const value = measure === "humidity" ? entry?.humidity : entry?.temperature;
  return finite(value) ? Number(value) : null;
}

function warehouseEnvironmentUnit(measure = warehouseEnvironmentMeasure) {
  return measure === "humidity" ? "%" : "°C";
}

function warehouseEnvironmentLabel(measure = warehouseEnvironmentMeasure) {
  return measure === "humidity" ? "矿箱环境湿度" : "矿箱环境温度";
}

function warehouseEnvironmentColor(index, total = 40) {
  const hue = Math.round((index * 137.508 + 18) % 360);
  const lightness = 34 + (index % 3) * 6;
  const saturation = total > 24 ? 42 : 50;
  return `hsl(${hue} ${saturation}% ${lightness}%)`;
}

function renderWarehouseEnvironmentLoading(message) {
  $("warehouse-environment-summary").innerHTML =
    `<p class="warehouse-environment-state">${esc(message)}</p>`;
  $("warehouse-environment-note").textContent = "";
  $("warehouse-environment-tooltip").hidden = true;
  $("warehouse-environment-chart").innerHTML =
    `<text class="warehouse-environment-empty" x="50%" y="48%" text-anchor="middle">${esc(message)}</text>`;
}

function renderWarehouseEnvironmentSummary(state) {
  const validSamples = state.hours.flatMap(slot =>
    (slot?.entries || []).filter(entry =>
      warehouseEnvironmentValue(entry, state.measure) != null
    )
  );
  const activeWarehouses = new Set(
    validSamples.map(entry => entry.warehouseId),
  );
  const validHours = state.hours.filter(slot =>
    (slot?.entries || []).some(entry =>
      warehouseEnvironmentValue(entry, state.measure) != null
    )
  ).length;
  $("warehouse-environment-summary").innerHTML = `
    <div class="warehouse-environment-stat">
      <span>${esc(warehouseEnvironmentLabel(state.measure))}有效小时</span>
      <strong>${validHours}<small>/ ${expectedHoursPerDay} 小时</small></strong>
      <em>固定 UTC 小时槽；缺失小时不补 0</em>
    </div>
    <div class="warehouse-environment-stat">
      <span>有 ${esc(warehouseEnvironmentLabel(state.measure))}数据的矿箱</span>
      <strong>${activeWarehouses.size}<small>/ ${state.warehouses.length} 个</small></strong>
      <em>按矿箱去重统计</em>
    </div>
    <div class="warehouse-environment-stat">
      <span>有效矿箱小时原始采样</span>
      <strong>${validSamples.length}<small>条</small></strong>
      <em>每个矿箱每小时保留一条有效原始采样</em>
    </div>`;
}

function renderWarehouseEnvironmentTooltip(
  state,
  svg,
  width,
  height,
  pad,
  plotH,
  x,
  y,
) {
  const tooltip = $("warehouse-environment-tooltip");
  const selectedIndex = Number.isInteger(state.hoveredHourIndex)
    ? state.hoveredHourIndex : null;
  if (selectedIndex == null) {
    tooltip.hidden = true;
    tooltip.classList.remove("is-point", "is-axis");
    return;
  }
  const slot = state.hours[selectedIndex];
  const entries = (slot?.entries || [])
    .filter(entry => warehouseEnvironmentValue(entry, state.measure) != null)
    .sort((a, b) =>
      warehouseEnvironmentValue(b, state.measure)
        - warehouseEnvironmentValue(a, state.measure)
    );
  const hour = slot?.hour
    ?? Number(`${compactDate(state.date)}${String(selectedIndex).padStart(2, "0")}`);
  const pointEntry = state.hoveredWarehouseId
    ? entries.find(entry => entry.warehouseId === state.hoveredWarehouseId)
    : null;
  tooltip.classList.toggle("is-point", Boolean(pointEntry));
  tooltip.classList.toggle("is-axis", !pointEntry);
  if (!entries.length) {
    tooltip.innerHTML = `<div class="warehouse-environment-tooltip-head">该 UTC 小时无${esc(warehouseEnvironmentLabel(state.measure))}数据</div>
      <div class="warehouse-environment-tooltip-time">${esc(utcHourText(hour))}</div>
      <div class="warehouse-environment-tooltip-local">浏览器本地 ${esc(hourLabel(hour))}</div>`;
  } else if (pointEntry) {
    const unit = warehouseEnvironmentUnit(state.measure);
    const warehouseIndex = state.warehouses.findIndex(item =>
      item.warehouseId === pointEntry.warehouseId
    );
    const color = warehouseEnvironmentColor(
      Math.max(0, warehouseIndex),
      state.warehouses.length,
    );
    const sample = pointEntry.sampledAt
      ? timestampLabel(pointEntry.sampledAt, true)
      : "采样时间未记录";
    tooltip.innerHTML = `
      <div class="warehouse-environment-tooltip-head">
        <strong>${esc(utcHourText(hour))}</strong>
        <span>矿箱${esc(warehouseEnvironmentLabel(state.measure))} · 单点</span>
      </div>
      <div class="warehouse-environment-tooltip-single">
        <i style="background:${color}"></i>
        <span>${esc(pointEntry.warehouseName)}</span>
        <b>${fmt(warehouseEnvironmentValue(pointEntry, state.measure))} ${unit}</b>
      </div>
      <div class="warehouse-environment-tooltip-local">采样 ${esc(sample)}</div>`;
  } else {
    const unit = warehouseEnvironmentUnit(state.measure);
    const highest = entries[0];
    const lowest = entries[entries.length - 1];
    const rows = entries.map(entry => {
      const warehouseIndex = state.warehouses.findIndex(item =>
        item.warehouseId === entry.warehouseId
      );
      const color = warehouseEnvironmentColor(
        Math.max(0, warehouseIndex),
        state.warehouses.length,
      );
      const sample = entry.sampledAt
        ? timestampLabel(entry.sampledAt, true)
        : "采样时间未记录";
      return `<div class="warehouse-environment-tooltip-item">
        <span><i style="background:${color}"></i><b>${esc(entry.warehouseName)}</b></span>
        <strong>${fmt(warehouseEnvironmentValue(entry, state.measure))} ${unit}</strong>
        <small>采样 ${esc(sample)}</small>
      </div>`;
    }).join("");
    tooltip.innerHTML = `
      <div class="warehouse-environment-tooltip-head">UTC 小时</div>
      <div class="warehouse-environment-tooltip-time">${esc(utcHourText(hour))}</div>
      <div class="warehouse-environment-tooltip-local">浏览器本地 ${esc(hourLabel(hour))}</div>
      <div class="warehouse-environment-tooltip-extremes">
        <span>最高 ${esc(highest.warehouseName)} <b>${fmt(warehouseEnvironmentValue(highest, state.measure))} ${unit}</b></span>
        <span>最低 ${esc(lowest.warehouseName)} <b>${fmt(warehouseEnvironmentValue(lowest, state.measure))} ${unit}</b></span>
      </div>
      <div class="warehouse-environment-tooltip-list">${rows}</div>`;
  }
  tooltip.hidden = false;
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";
  const displayedWidth = svg.getBoundingClientRect().width || width;
  const displayedHeight = svg.getBoundingClientRect().height || height;
  const tooltipWidth = tooltip.offsetWidth;
  const tooltipHeight = tooltip.offsetHeight;
  const selectedValues = entries
    .map(entry => warehouseEnvironmentValue(entry, state.measure))
    .filter(value => value != null);
  const anchorValue = pointEntry
    ? warehouseEnvironmentValue(pointEntry, state.measure)
    : selectedValues.length
    ? selectedValues.reduce((total, value) => total + value, 0)
      / selectedValues.length
    : null;
  const anchorX = x(selectedIndex) * displayedWidth / width;
  const anchorY = (anchorValue == null ? pad.top + plotH / 2 : y(anchorValue))
    * displayedHeight / height;
  const preferredLeft = anchorX + tooltipWidth + 28 < displayedWidth
    ? anchorX + 12 : anchorX - tooltipWidth - 12;
  tooltip.style.left = `${Math.max(
    10,
    Math.min(displayedWidth - tooltipWidth - 10, preferredLeft),
  )}px`;
  tooltip.style.top = `${Math.max(
    10,
    Math.min(
      displayedHeight - tooltipHeight - 10,
      anchorY - tooltipHeight / 2,
    ),
  )}px`;
}

function renderWarehouseEnvironmentChart(state) {
  const svg = $("warehouse-environment-chart");
  const values = state.hours.flatMap(slot =>
    (slot?.entries || [])
      .map(entry => warehouseEnvironmentValue(entry, state.measure))
      .filter(value => value != null)
  );
  if (!values.length) {
    $("warehouse-environment-tooltip").hidden = true;
    $("warehouse-environment-tooltip").classList.remove("is-point", "is-axis");
    svg.style.cursor = "";
    svg.innerHTML =
      `<text class="warehouse-environment-empty" x="50%" y="48%" text-anchor="middle">当日没有可绘制的${esc(warehouseEnvironmentLabel(state.measure))}数据</text>`;
    return;
  }
  const width = Math.max(320, svg.parentElement.clientWidth);
  const height = 390;
  const pad = { left: 58, right: 20, top: 22, bottom: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const minimumSpan = state.measure === "humidity" ? 5 : 1.5;
  const span = Math.max(high - low, minimumSpan);
  const minValue = low - span * 0.14;
  const maxValue = high + span * 0.14;
  const x = index => pad.left + plotW * index / (expectedHoursPerDay - 1);
  const y = value => pad.top
    + plotH * (1 - (value - minValue) / (maxValue - minValue));
  const unit = warehouseEnvironmentUnit(state.measure);
  const grid = [0, 1, 2, 3, 4].map(index => {
    const value = maxValue - (maxValue - minValue) * index / 4;
    const yPos = pad.top + plotH * index / 4;
    return `<line class="warehouse-environment-grid"
        x1="${pad.left}" x2="${width - pad.right}"
        y1="${yPos}" y2="${yPos}"/>
      <text class="warehouse-environment-axis" x="0" y="${yPos + 3}">${fmt(value)} ${unit}</text>`;
  }).join("");
  const missingBands = state.hours.map((slot, index) => {
    const hasValue = (slot?.entries || []).some(entry =>
      warehouseEnvironmentValue(entry, state.measure) != null
    );
    if (hasValue) return "";
    const half = plotW / (expectedHoursPerDay - 1) / 2;
    return `<rect class="warehouse-environment-missing"
      x="${Math.max(pad.left, x(index) - half)}" y="${pad.top}"
      width="${Math.max(1, half * 2)}" height="${plotH}"/>`;
  }).join("");
  const pointLayers = state.warehouses.map((warehouse, index) => {
    const points = state.hours.map((slot, hourIndex) => {
      const entry = (slot?.entries || []).find(item =>
        item.warehouseId === warehouse.warehouseId
      );
      const value = warehouseEnvironmentValue(entry, state.measure);
      return value == null ? null : [x(hourIndex), y(value)];
    });
    return {
      warehouse,
      color: warehouseEnvironmentColor(index, state.warehouses.length),
      points,
    };
  });
  const paths = pointLayers.map(layer =>
    chartSegments(layer.points).map(segment =>
      segment.length > 1
        ? `<path class="warehouse-environment-line"
            d="${chartPath(segment)}" style="stroke:${layer.color}"/>`
        : ""
    ).join("")
  ).join("");
  const hourForIndex = index => Number(
    `${compactDate(state.date)}${String(index).padStart(2, "0")}`,
  );
  const tokenWidth = plotW / (expectedHoursPerDay - 1);
  const hits = state.hours.map((slot, index) => {
    const entries = (slot?.entries || []).filter(entry =>
      warehouseEnvironmentValue(entry, state.measure) != null
    );
    const left = Math.max(pad.left, x(index) - tokenWidth / 2);
    const right = Math.min(width - pad.right, x(index) + tokenWidth / 2);
    const description = entries.length
      ? `${entries.length} 个矿箱有${warehouseEnvironmentLabel(state.measure)}原始采样`
      : `该小时无${warehouseEnvironmentLabel(state.measure)}数据`;
    return `<rect class="warehouse-environment-hit"
      data-warehouse-environment-hour="${index}"
      x="${left}" y="${pad.top}" width="${Math.max(1, right - left)}"
      height="${plotH}" tabindex="0" role="button"
      aria-label="${esc(`${utcHourText(hourForIndex(index))}，${description}`)}"/>`;
  }).join("");
  const selectedIndex = Number.isInteger(state.hoveredHourIndex)
    ? state.hoveredHourIndex : null;
  const hoveredLayer = pointLayers.find(layer =>
    layer.warehouse.warehouseId === state.hoveredWarehouseId
  );
  const selectedLine = selectedIndex == null || hoveredLayer ? ""
    : `<line class="warehouse-environment-selected-line"
        x1="${x(selectedIndex)}" x2="${x(selectedIndex)}"
        y1="${pad.top}" y2="${pad.top + plotH}"/>`;
  const selectedLayers = hoveredLayer ? [hoveredLayer] : pointLayers;
  const selectedPoints = selectedIndex == null ? ""
    : selectedLayers.map(layer => {
        const point = layer.points[selectedIndex];
        if (!point) return "";
        return `<circle class="warehouse-environment-hover-halo"
            cx="${point[0]}" cy="${point[1]}" r="8"
            style="stroke:${layer.color}"/>
          <circle class="warehouse-environment-hover-point"
            cx="${point[0]}" cy="${point[1]}" r="4"
            style="fill:${layer.color}"/>`;
      }).join("");
  const tickHours = [0, 6, 12, 18, 23];
  const labels = tickHours.map(index =>
    `<text class="warehouse-environment-hour" x="${x(index)}" y="${height - 10}"
      text-anchor="${index === 0 ? "start" : index === 23 ? "end" : "middle"}">${localHourClockLabel(hourForIndex(index))}</text>`
  ).join("");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.innerHTML = `${missingBands}${grid}${paths}
    ${selectedLine}${selectedPoints}${labels}${hits}`;
  state.width = width;
  state.height = height;
  state.pad = pad;
  state.plotW = plotW;
  state.plotH = plotH;
  state.x = x;
  state.y = y;
  state.pointLayers = pointLayers;
  renderWarehouseEnvironmentTooltip(
    state,
    svg,
    width,
    height,
    pad,
    plotH,
    x,
    y,
  );
}

function renderWarehouseEnvironment(state) {
  $("warehouse-environment-title").textContent =
    `${state.siteName} · 矿箱温湿度逐小时对比`;
  $("warehouse-environment-meta").textContent =
    `${localDayRangeLabel(state.date)} · UTC 数据日 ${state.date} · 展示时区 ${TIMEZONE_SCOPE} · 每箱一条线`;
  document.querySelectorAll("[data-warehouse-environment-measure]").forEach(button => {
    button.setAttribute(
      "aria-pressed",
      button.dataset.warehouseEnvironmentMeasure === state.measure
        ? "true" : "false",
    );
  });
  renderWarehouseEnvironmentSummary(state);
  renderWarehouseEnvironmentChart(state);
  $("warehouse-environment-note").textContent =
    `每个点为对应 UTC 小时的矿箱环境原始采样值，不按小时求平均；固定展示 24 个小时点，缺失小时不补 0，折线在该小时断开。悬浮或点击小时可查看该小时全部矿箱、最高/最低值和各自采样时间。`;
}

function openWarehouseEnvironment() {
  const site = currentSite();
  if (!site) return;
  const requestVersion = ++warehouseEnvironmentRequestVersion;
  warehouseEnvironmentState = {
    siteId: site.data_center_id,
    siteName: site.data_center_name,
    date: selectedDate,
    measure: warehouseEnvironmentMeasure,
    hours: Array.from({ length: expectedHoursPerDay }, () => null),
    warehouses: [],
    hoveredHourIndex: null,
    hoveredWarehouseId: null,
  };
  $("warehouse-environment-title").textContent =
    `${site.data_center_name} · 矿箱温湿度逐小时对比`;
  $("warehouse-environment-meta").textContent =
    `${localDayRangeLabel(selectedDate)} · UTC 数据日 ${selectedDate}`;
  renderWarehouseEnvironmentLoading("正在读取矿箱温湿度数据…");
  if (!$("warehouse-environment").open) $("warehouse-environment").showModal();
  iconize();
  loadDayTrend(site.data_center_id, selectedDate)
    .then(dayPayload => {
      if (requestVersion !== warehouseEnvironmentRequestVersion
        || !$("warehouse-environment").open) return;
      const parsed = warehouseEnvironmentSlots(dayPayload, selectedDate);
      warehouseEnvironmentState = {
        ...warehouseEnvironmentState,
        ...parsed,
        measure: warehouseEnvironmentMeasure,
        hoveredHourIndex: null,
        hoveredWarehouseId: null,
      };
      renderWarehouseEnvironment(warehouseEnvironmentState);
    })
    .catch(error => {
      if (requestVersion !== warehouseEnvironmentRequestVersion
        || !$("warehouse-environment").open) return;
      renderWarehouseEnvironmentLoading("矿箱温湿度读取失败，请关闭后重试");
      $("warehouse-environment-note").textContent =
        "温湿度小时数据未加载，不会用 0 代替缺失采样。";
      console.error(error);
    });
}

function closeWarehouseEnvironment() {
  warehouseEnvironmentRequestVersion++;
  $("warehouse-environment-tooltip").hidden = true;
  if ($("warehouse-environment").open) $("warehouse-environment").close();
  warehouseEnvironmentState = null;
}

function singleAnalysisContext(site = currentSite(), date = selectedDate) {
  return site?.data_center_id && date
    ? `${site.data_center_id}/${date}` : "";
}

function singleAnalysisMetricDefinition(metric = singleAnalysisMetric) {
  const definitions = {
    temperature: {
      key: "temperature",
      label: "矿箱环境温度",
      dailyLabel: "当日环境温度均值",
      unit: "°C",
      minimumSpan: 1.5,
    },
    humidity: {
      key: "humidity",
      label: "矿箱环境湿度",
      dailyLabel: "当日环境湿度均值",
      unit: "%",
      minimumSpan: 5,
    },
    power: {
      key: "power",
      label: "矿箱功率",
      dailyLabel: "当日矿箱平均功率",
      unit: "kW",
      minimumSpan: 10,
    },
    ratio: {
      key: "ratio",
      label: "矿箱小时整体功耗比",
      dailyLabel: "当日加权整体功耗比",
      unit: "W/TH",
      minimumSpan: 1,
    },
  };
  return definitions[metric] || definitions.temperature;
}

function singleAnalysisSupportsSevenDay(metric = singleAnalysisMetric) {
  return metric === "temperature" || metric === "humidity";
}

function singleAnalysisSeries(metric = singleAnalysisMetric) {
  const definition = singleAnalysisMetricDefinition(metric);
  if (metric === "power") {
    return [
      {
        key: "actual",
        hourlyLabel: "矿箱小时实际功率",
        dailyLabel: "当日矿箱平均功率",
        tooltipLabel: "上报",
        unit: "kW",
        dash: false,
        sampleKey: "machineSampleAt",
      },
      {
        key: "meter",
        hourlyLabel: "矿箱电表小时实测功率",
        dailyLabel: "当日电表平均功率",
        tooltipLabel: "电表",
        unit: "kW",
        dash: true,
        sampleKey: "meterSampleAt",
      },
    ];
  }
  return [{
    key: "value",
    hourlyLabel: definition.label,
    dailyLabel: definition.dailyLabel,
    unit: definition.unit,
    dash: false,
    sampleKey: metric === "ratio" ? "machineSampleAt" : "environmentSampleAt",
  }];
}

function singleAnalysisHourlyValue(entry, metric, seriesKey) {
  if (!entry) return null;
  const field = metric === "temperature"
    ? entry.temperature
    : metric === "humidity"
      ? entry.humidity
      : metric === "ratio"
        ? entry.ratio
        : seriesKey === "meter"
          ? entry.meterPowerKw : entry.actualPowerKw;
  return finite(field) ? Number(field) : null;
}

function singleAnalysisDailyValue(warehouse, metric, seriesKey) {
  const daily = warehouse?.daily;
  if (!daily) return null;
  const field = metric === "temperature"
    ? daily.temperature
    : metric === "humidity"
      ? daily.humidity
      : metric === "ratio"
        ? daily.ratio
        : seriesKey === "meter"
          ? daily.meterPowerKw : daily.actualPowerKw;
  return finite(field) ? Number(field) : null;
}

function singleAnalysisValidHourCount(warehouse, metric, seriesKey) {
  const daily = warehouse?.daily;
  if (!daily) return 0;
  if (metric === "power") {
    return seriesKey === "meter"
      ? daily.meterHours : daily.actualPowerHours;
  }
  if (metric === "ratio") return daily.ratioHours;
  return metric === "humidity" ? daily.humidityHours : daily.temperatureHours;
}

function singleAnalysisWarehouseHasData(warehouse) {
  if (Array.isArray(warehouse?.hours)
    && warehouse.hours.some(entry => entry && [
      entry.temperature,
      entry.humidity,
      entry.actualPowerKw,
      entry.meterPowerKw,
      entry.ratio,
    ].some(value => finite(value)))) {
    return true;
  }
  return ["temperature", "humidity", "actualPowerKw", "meterPowerKw", "ratio"]
    .some(key => finite(warehouse?.daily?.[key]));
}

function singleAnalysisBuildWarehouse(warehouseId, warehouseName) {
  return {
    warehouseId,
    warehouseName,
    hours: Array.from({ length: expectedHoursPerDay }, () => null),
    daily: {
      temperature: null,
      humidity: null,
      actualPowerKw: null,
      meterPowerKw: null,
      ratio: null,
      temperatureHours: 0,
      humidityHours: 0,
      actualPowerHours: 0,
      meterHours: 0,
      ratioHours: 0,
    },
  };
}

function singleAnalysisAverage(values) {
  const valid = values.filter(value => finite(value)).map(Number);
  return valid.length
    ? valid.reduce((total, value) => total + value, 0) / valid.length : null;
}

function singleAnalysisPayloadState(payload, site, date) {
  const prefix = compactDate(date);
  const warehouseMap = new Map();
  for (const warehouse of warehouses.filter(item =>
    item.data_center_id === site.data_center_id
  )) {
    warehouseMap.set(
      warehouse.warehouse_id,
      singleAnalysisBuildWarehouse(
        warehouse.warehouse_id,
        warehouse.warehouse_name,
      ),
    );
  }
  for (const row of payload?.warehouse_rows || []) {
    const hourText = String(row.hour ?? "");
    if (row.data_center_id !== site.data_center_id
      || !hourText.startsWith(prefix)) {
      continue;
    }
    const hourIndex = Number(hourText.slice(-2));
    if (!Number.isInteger(hourIndex)
      || hourIndex < 0 || hourIndex >= expectedHoursPerDay) {
      continue;
    }
    if (!warehouseMap.has(row.warehouse_id)) {
      warehouseMap.set(
        row.warehouse_id,
        singleAnalysisBuildWarehouse(
          row.warehouse_id,
          row.warehouse_name || row.warehouse_id,
        ),
      );
    }
    const warehouse = warehouseMap.get(row.warehouse_id);
    if (!warehouse.warehouseName && row.warehouse_name) {
      warehouse.warehouseName = row.warehouse_name;
    }
    const validPowerSum = finite(row.power_ratio_valid_power_sum_w)
      ? Number(row.power_ratio_valid_power_sum_w) : null;
    const validHashrateSum = finite(row.power_ratio_valid_hashrate_sum_ths)
      ? Number(row.power_ratio_valid_hashrate_sum_ths) : null;
    warehouse.hours[hourIndex] = {
      hour: Number(row.hour),
      temperature: finite(row.container_environment_temperature_c)
        ? Number(row.container_environment_temperature_c) : null,
      humidity: finite(row.container_environment_humidity_percent)
        ? Number(row.container_environment_humidity_percent) : null,
      actualPowerKw: finite(row.actual_power_kw)
        ? Number(row.actual_power_kw) : null,
      meterPowerKw: finite(row.meter_power_kw)
        ? Number(row.meter_power_kw) : null,
      ratio: finite(row.power_ratio_overall_w_per_th)
        ? Number(row.power_ratio_overall_w_per_th) : null,
      validPowerW: validPowerSum,
      validHashrateThs: validHashrateSum,
      sampleCount: finite(row.power_ratio_sample_count)
        ? Number(row.power_ratio_sample_count) : null,
      environmentSampleAt: row.container_environment_sampled_at || null,
      machineSampleAt: row.machine_recorded_at || null,
      meterSampleAt: row.meter_recorded_at || null,
    };
  }

  const output = [...warehouseMap.values()];
  for (const warehouse of output) {
    const entries = warehouse.hours.filter(Boolean);
    const ratioPower = entries.reduce(
      (total, entry) => total + (finite(entry.validPowerW)
        ? Number(entry.validPowerW) : 0),
      0,
    );
    const ratioHashrate = entries.reduce(
      (total, entry) => total + (finite(entry.validHashrateThs)
        ? Number(entry.validHashrateThs) : 0),
      0,
    );
    warehouse.daily = {
      temperature: singleAnalysisAverage(
        entries.map(entry => entry.temperature),
      ),
      humidity: singleAnalysisAverage(
        entries.map(entry => entry.humidity),
      ),
      actualPowerKw: singleAnalysisAverage(
        entries.map(entry => entry.actualPowerKw),
      ),
      meterPowerKw: singleAnalysisAverage(
        entries.map(entry => entry.meterPowerKw),
      ),
      ratio: ratioHashrate > 0 ? ratioPower / ratioHashrate : null,
      temperatureHours: entries.filter(entry =>
        finite(entry.temperature)
      ).length,
      humidityHours: entries.filter(entry =>
        finite(entry.humidity)
      ).length,
      actualPowerHours: entries.filter(entry =>
        finite(entry.actualPowerKw)
      ).length,
      meterHours: entries.filter(entry =>
        finite(entry.meterPowerKw)
      ).length,
      ratioHours: entries.filter(entry =>
        finite(entry.ratio)
      ).length,
    };
  }
  output.sort((a, b) =>
    a.warehouseName.localeCompare(b.warehouseName, "zh-CN", {
      numeric: true,
      sensitivity: "base",
    })
  );
  return {
    contextKey: `${site.data_center_id}/${date}`,
    siteId: site.data_center_id,
    siteName: site.data_center_name,
    date,
    warehouses: output,
    hoveredIndex: null,
    hoveredWarehouseId: null,
    hoveredSeriesKey: null,
  };
}

function singleAnalysisSevenDayDates(site = currentSite(), date = selectedDate) {
  return [...(site?.available_dates || [])]
    .filter(item => item <= date)
    .sort()
    .slice(-7);
}

function singleAnalysisSummaryPayloadState(payload, site, requestedDates) {
  const days = payload?.days || {};
  const statesByDate = {};
  for (const date of requestedDates) {
    const day = days[date];
    if (!day) continue;
    const warehouseRows = Array.isArray(day.warehouses)
      ? day.warehouses : [];
    const warehouseStates = warehouseRows.map(warehouse => {
      const daily = warehouse.daily || {};
      return {
        warehouseId: warehouse.warehouse_id,
        warehouseName: warehouse.warehouse_name
          || warehouse.warehouse_id,
        hours: [],
        daily: {
          temperature: finite(daily.temperature)
            ? Number(daily.temperature) : null,
          humidity: finite(daily.humidity)
            ? Number(daily.humidity) : null,
          actualPowerKw: finite(daily.actual_power_kw)
            ? Number(daily.actual_power_kw) : null,
          meterPowerKw: finite(daily.meter_power_kw)
            ? Number(daily.meter_power_kw) : null,
          ratio: finite(daily.ratio) ? Number(daily.ratio) : null,
          temperatureHours: Number(daily.temperature_hours) || 0,
          humidityHours: Number(daily.humidity_hours) || 0,
          actualPowerHours: Number(daily.actual_power_hours) || 0,
          meterHours: Number(daily.meter_hours) || 0,
          ratioHours: Number(daily.ratio_hours) || 0,
        },
      };
    });
    if (!warehouseStates.length) continue;
    statesByDate[date] = {
      contextKey: `${site.data_center_id}/${date}`,
      siteId: site.data_center_id,
      siteName: site.data_center_name,
      date,
      warehouses: warehouseStates,
      hoveredIndex: null,
      hoveredWarehouseId: null,
      hoveredSeriesKey: null,
    };
  }
  return statesByDate;
}

function singleAnalysisSevenDayWarehouse(date, warehouseId) {
  return singleAnalysisSevenDayState?.statesByDate?.[date]?.warehouses?.find(
    warehouse => warehouse.warehouseId === warehouseId,
  ) || null;
}

function singleAnalysisSevenDayValue(
  date,
  warehouseId,
  metric = singleAnalysisMetric,
  seriesKey = "value",
) {
  return singleAnalysisDailyValue(
    singleAnalysisSevenDayWarehouse(date, warehouseId),
    metric,
    seriesKey,
  );
}

function singleAnalysisSevenDayDateHasValue(date, selected) {
  const series = singleAnalysisSeries();
  return selected.some(warehouse =>
    series.some(item =>
      singleAnalysisSevenDayValue(
        date,
        warehouse.warehouseId,
        singleAnalysisMetric,
        item.key,
      ) != null
    )
  );
}

function singleAnalysisSevenDayCoverage(selected) {
  const state = singleAnalysisSevenDayState;
  if (!state?.dates?.length) {
    return {
      available: 0,
      total: singleAnalysisSevenDayDates().length,
      missingDates: [],
    };
  }
  const availableDates = state.dates.filter(date =>
    singleAnalysisSevenDayDateHasValue(date, selected)
  );
  return {
    available: availableDates.length,
    total: state.dates.length,
    missingDates: state.dates.filter(date =>
      !singleAnalysisSevenDayDateHasValue(date, selected)
    ),
  };
}

async function ensureSingleAnalysisSevenDayData() {
  const site = currentSite();
  const contextKey = singleAnalysisContext(site, selectedDate);
  if (!site || !contextKey) return;
  if (singleAnalysisSevenDayState?.contextKey === contextKey
    || singleAnalysisSevenDayLoadingKey === contextKey) {
    return;
  }

  const requestedDates = singleAnalysisSevenDayDates(site, selectedDate);
  if (!requestedDates.length) {
    singleAnalysisSevenDayState = {
      contextKey,
      dates: [],
      statesByDate: {},
      error: "当前场地没有近 7 天可用数据",
    };
    renderSingleAnalysis();
    return;
  }

  const requestVersion = ++singleAnalysisSevenDayRequestVersion;
  singleAnalysisSevenDayLoadingKey = contextKey;
  try {
    const payload = await loadSingleAnalysisSummary(site.data_center_id);
    if (requestVersion !== singleAnalysisSevenDayRequestVersion
      || singleAnalysisContextKey !== contextKey) return;
    const statesByDate = singleAnalysisSummaryPayloadState(
      payload,
      site,
      requestedDates,
    );
    if (!Object.keys(statesByDate).length) {
      throw Error("七日汇总没有可用数据");
    }
    const missingDates = requestedDates.filter(date => !statesByDate[date]);
    singleAnalysisSevenDayState = {
      contextKey,
      dates: requestedDates,
      statesByDate,
      missingDates,
      source: "summary",
      error: "",
    };
    singleAnalysisSevenDayLoadingKey = "";
    if (singleAnalysisMode === "seven-day") renderSingleAnalysis();
  } catch (summaryError) {
    if (requestVersion !== singleAnalysisSevenDayRequestVersion
      || singleAnalysisContextKey !== contextKey) return;
    console.warn("七日汇总不可用，回退到逐日数据。", summaryError);
    const results = await Promise.all(requestedDates.map(date =>
      loadDayTrend(site.data_center_id, date)
        .then(payload => ({
          date,
          state: singleAnalysisPayloadState(payload, site, date),
        }))
        .catch(error => {
          console.warn(`七日数据读取失败：${date}`, error);
          return { date, state: null };
        })
    ));
    if (requestVersion !== singleAnalysisSevenDayRequestVersion
      || singleAnalysisContextKey !== contextKey) return;
    const statesByDate = Object.fromEntries(
      results
        .filter(result => result.state)
        .map(result => [result.date, result.state]),
    );
    const missingDates = requestedDates.filter(date => !statesByDate[date]);
    singleAnalysisSevenDayState = {
      contextKey,
      dates: requestedDates,
      statesByDate,
      missingDates,
      source: "day-files",
      error: Object.keys(statesByDate).length
        ? "" : "近 7 天数据读取失败，请稍后重试",
    };
    singleAnalysisSevenDayLoadingKey = "";
    if (singleAnalysisMode === "seven-day") renderSingleAnalysis();
  }
}

function renderSingleAnalysisLoading(message) {
  $("single-analysis-title").textContent = "单箱分析";
  $("single-analysis-meta").textContent = message;
  $("single-analysis-options").innerHTML =
    `<p class="single-analysis-state">${esc(message)}</p>`;
  $("single-analysis-selected-summary").textContent = "正在加载…";
  $("single-analysis-legend").innerHTML = "";
  $("single-analysis-note").textContent = "";
  $("single-analysis-tooltip").hidden = true;
  $("single-analysis-chart").innerHTML =
    `<text class="single-analysis-empty" x="50%" y="48%" text-anchor="middle">${esc(message)}</text>`;
}

function ensureSingleAnalysisData() {
  const site = currentSite();
  const contextKey = singleAnalysisContext(site, selectedDate);
  if (!site || !contextKey) return;
  if (singleAnalysisContextKey !== contextKey) {
    singleAnalysisContextKey = contextKey;
    singleAnalysisState = null;
    singleAnalysisLoadingKey = "";
    singleAnalysisAutoSelectPending = true;
    singleAnalysisHiddenIds.clear();
    singleAnalysisSevenDayState = null;
    singleAnalysisSevenDayLoadingKey = "";
    singleAnalysisSevenDayRequestVersion++;
    for (const warehouseId of [...singleAnalysisSelectedIds]) {
      const belongsToSite = warehouses.some(warehouse =>
        warehouse.data_center_id === site.data_center_id
        && warehouse.warehouse_id === warehouseId
      );
      if (!belongsToSite) singleAnalysisSelectedIds.delete(warehouseId);
    }
  }
  if (singleAnalysisState?.contextKey === contextKey
    || singleAnalysisLoadingKey === contextKey) {
    return;
  }

  const requestVersion = ++singleAnalysisRequestVersion;
  singleAnalysisLoadingKey = contextKey;
  renderSingleAnalysisLoading("正在读取当日矿箱小时数据…");
  loadDayTrend(site.data_center_id, selectedDate)
    .then(payload => {
      if (requestVersion !== singleAnalysisRequestVersion
        || singleAnalysisContextKey !== contextKey) return;
      const state = singleAnalysisPayloadState(
        payload,
        currentSite(),
        selectedDate,
      );
      const validIds = new Set(state.warehouses.map(item => item.warehouseId));
      for (const warehouseId of [...singleAnalysisSelectedIds]) {
        if (!validIds.has(warehouseId)) {
          singleAnalysisSelectedIds.delete(warehouseId);
          singleAnalysisHiddenIds.delete(warehouseId);
        }
      }
      if (singleAnalysisAutoSelectPending) {
        for (const warehouse of state.warehouses) {
          if (singleAnalysisWarehouseHasData(warehouse)) {
            singleAnalysisSelectedIds.add(warehouse.warehouseId);
          }
        }
      }
      singleAnalysisAutoSelectPending = false;
      singleAnalysisState = state;
      singleAnalysisLoadingKey = "";
      renderSingleAnalysis();
      if (singleAnalysisMode === "seven-day"
        && singleAnalysisSupportsSevenDay()) {
        ensureSingleAnalysisSevenDayData();
      }
    })
    .catch(error => {
      if (requestVersion !== singleAnalysisRequestVersion
        || singleAnalysisContextKey !== contextKey) return;
      singleAnalysisLoadingKey = "";
      renderSingleAnalysisLoading("单箱小时数据读取失败，请稍后重试");
      $("single-analysis-meta").textContent =
        `${currentSite()?.data_center_name || "当前场地"} · 数据读取失败`;
      console.error(error);
    });
}

function singleAnalysisSelectedWarehouses() {
  if (!singleAnalysisState) return [];
  const byId = new Map(singleAnalysisState.warehouses.map(warehouse =>
    [warehouse.warehouseId, warehouse]
  ));
  return [...singleAnalysisSelectedIds]
    .map(warehouseId => byId.get(warehouseId))
    .filter(Boolean);
}

function singleAnalysisVisibleWarehouses() {
  return singleAnalysisSelectedWarehouses().filter(warehouse =>
    !singleAnalysisHiddenIds.has(warehouse.warehouseId)
  );
}

function singleAnalysisColor(warehouseId) {
  if (!singleAnalysisState) return palette[0];
  const index = singleAnalysisState.warehouses.findIndex(warehouse =>
    warehouse.warehouseId === warehouseId
  );
  return warehouseEnvironmentColor(
    Math.max(0, index),
    singleAnalysisState.warehouses.length,
  );
}

function renderSingleAnalysisOptions() {
  if (!singleAnalysisState) return;
  const query = $("single-analysis-search").value.trim().toLowerCase();
  const filtered = singleAnalysisState.warehouses.filter(warehouse =>
    warehouse.warehouseName.toLowerCase().includes(query)
  );
  if (!filtered.length) {
    $("single-analysis-options").innerHTML =
      `<p class="single-analysis-state">没有匹配的矿箱</p>`;
    return;
  }
  $("single-analysis-options").innerHTML = filtered.map(warehouse => {
    const selected = singleAnalysisSelectedIds.has(warehouse.warehouseId);
    const hours = warehouse.hours.filter(Boolean).length;
    const hasData = singleAnalysisWarehouseHasData(warehouse);
    return `<label class="single-analysis-option${selected ? " is-selected" : ""}">
      <input type="checkbox" data-single-analysis-id="${esc(warehouse.warehouseId)}"
        ${selected ? "checked" : ""}>
      <i style="--series-color:${singleAnalysisColor(warehouse.warehouseId)}"></i>
      <span>${esc(warehouse.warehouseName)}</span>
      <small>${hasData ? `${hours}/24 小时有数据` : "当日无数据"}</small>
    </label>`;
  }).join("");
}

function renderSingleAnalysisSelected() {
  const selected = singleAnalysisSelectedWarehouses();
  $("single-analysis-selected-summary").textContent = selected.length
    ? `已选 ${selected.length} 个 · ${selected.map(item =>
        item.warehouseName
      ).join("、")}`
    : "未选择矿箱";
}

function renderSingleAnalysisLegend() {
  const selected = singleAnalysisSelectedWarehouses();
  if (!selected.length) {
    $("single-analysis-legend").innerHTML = "";
    return;
  }
  const warehouseLegend = selected.map(warehouse => {
    const hidden = singleAnalysisHiddenIds.has(warehouse.warehouseId);
    return `<button type="button"
      class="single-analysis-legend-toggle${hidden ? " is-hidden" : ""}"
      data-single-analysis-visibility-id="${esc(warehouse.warehouseId)}"
      aria-pressed="${hidden ? "false" : "true"}"
      title="${hidden ? "点击恢复" : "点击隐藏"}${esc(warehouse.warehouseName)}">
      <i style="--series-color:${singleAnalysisColor(warehouse.warehouseId)}"></i>
      ${esc(warehouse.warehouseName)}
    </button>`;
  }).join("");
  const seriesLegend = singleAnalysisMetric === "power"
    ? `<span><i class="solid"></i>矿机上报实际功率</span>
       <span><i class="dashed"></i>电表实测功率</span>`
    : "";
  $("single-analysis-legend").innerHTML =
    `${warehouseLegend}${seriesLegend}`;
}

function singleAnalysisHourForIndex(index) {
  return Number(
    `${compactDate(singleAnalysisState.date)}${String(index).padStart(2, "0")}`,
  );
}

function renderSingleAnalysisTooltip(
  selected,
  x,
  width,
  height,
  pad,
  plotH,
) {
  const tooltip = $("single-analysis-tooltip");
  const index = Number.isInteger(singleAnalysisState.hoveredIndex)
    ? singleAnalysisState.hoveredIndex : null;
  if (index == null) {
    tooltip.hidden = true;
    tooltip.classList.remove("is-point", "is-axis");
    return;
  }
  const series = singleAnalysisSeries(singleAnalysisMetric);
  const pointLayer = singleAnalysisState.hoveredWarehouseId
    ? singleAnalysisState.pointLayers?.find(layer =>
        layer.warehouse.warehouseId === singleAnalysisState.hoveredWarehouseId
        && layer.item.key === singleAnalysisState.hoveredSeriesKey
      )
    : null;
  const pointHit = Boolean(pointLayer?.points[index]);
  const tooltipSeries = pointHit ? [pointLayer.item] : series;
  const tooltipSelected = singleAnalysisMode === "daily"
    ? pointHit
      ? [pointLayer.warehouse]
      : selected.slice(index, index + 1)
    : pointHit ? [pointLayer.warehouse] : selected;
  const mode = singleAnalysisMetricMode();
  const tooltipItems = tooltipSelected.map(warehouse => ({
    warehouse,
    values: tooltipSeries.map(item => mode === "daily"
      ? singleAnalysisDailyValue(warehouse, singleAnalysisMetric, item.key)
      : mode === "seven-day"
        ? singleAnalysisSevenDayValue(
            singleAnalysisSevenDayState.dates[index],
            warehouse.warehouseId,
            singleAnalysisMetric,
            item.key,
          )
        : singleAnalysisHourlyValue(
            warehouse.hours[index],
            singleAnalysisMetric,
            item.key,
          )),
  }));
  tooltipItems.sort((left, right) => {
    const leftValue = left.values[0];
    const rightValue = right.values[0];
    if (leftValue == null || rightValue == null) {
      if (leftValue == null && rightValue == null) {
        return left.warehouse.warehouseName.localeCompare(
          right.warehouse.warehouseName,
          "zh-CN",
          { numeric: true },
        );
      }
      return leftValue == null ? 1 : -1;
    }
    return rightValue - leftValue
      || left.warehouse.warehouseName.localeCompare(
        right.warehouse.warehouseName,
        "zh-CN",
        { numeric: true },
      );
  });
  const rows = tooltipItems.map(({ warehouse, values }) => {
    const readings = tooltipSeries.map((item, itemIndex) => {
      const value = values[itemIndex];
      return `<span class="single-analysis-tooltip-reading${value == null ? " is-missing" : ""}">
        ${item.tooltipLabel ? `<small>${esc(item.tooltipLabel)}</small>` : ""}
        <b>${fmt(value)} ${esc(item.unit)}</b>
      </span>`;
    }).join("");
    return `<div class="single-analysis-tooltip-item"
      style="--series-color:${singleAnalysisColor(warehouse.warehouseId)}">
      <div class="single-analysis-tooltip-name">
        <i></i><strong>${esc(warehouse.warehouseName)}</strong>
        <span class="single-analysis-tooltip-values">${readings}</span>
      </div>
    </div>`;
  }).join("");
  const sevenDayDate = singleAnalysisMode === "seven-day"
    ? singleAnalysisSevenDayState.dates[index] : null;
  const sevenDayHourCounts = sevenDayDate
    ? selected.map(warehouse => singleAnalysisValidHourCount(
        singleAnalysisSevenDayWarehouse(
          sevenDayDate,
          warehouse.warehouseId,
        ),
        singleAnalysisMetric,
        tooltipSeries[0].key,
      ))
    : [];
  const sevenDayCoverage = sevenDayHourCounts.length
    ? (() => {
        const minimum = Math.min(...sevenDayHourCounts);
        const maximum = Math.max(...sevenDayHourCounts);
        return minimum === maximum
          ? `${minimum}/${expectedHoursPerDay}`
          : `${minimum}–${maximum}/${expectedHoursPerDay}`;
      })()
    : "";
  const sevenDayCoverageLabel = sevenDayCoverage
    ? ` · 有效小时 ${sevenDayCoverage}` : "";
  const heading = singleAnalysisMode === "daily"
    ? "当日统计"
    : singleAnalysisMode === "seven-day"
      ? `近 7 天日均 · ${shortDate(sevenDayDate)}${sevenDayCoverageLabel}`
      : `UTC ${utcHourText(singleAnalysisHourForIndex(index))}`;
  const local = singleAnalysisMode === "daily"
    ? `浏览器本地日期 ${localDayRangeLabel(singleAnalysisState.date)}`
    : singleAnalysisMode === "seven-day"
      ? `浏览器本地日期 ${localDayRangeLabel(
          singleAnalysisSevenDayState.dates[index]
        )}`
      : `浏览器本地 ${hourLabel(singleAnalysisHourForIndex(index))}`;
  const pointLabel = pointHit
    ? `${pointLayer.warehouse.warehouseName} · ${
        pointLayer.item.tooltipLabel || pointLayer.item.label || "单点"
      }`
    : "";
  tooltip.classList.toggle("is-point", pointHit);
  tooltip.classList.toggle("is-axis", !pointHit);
  tooltip.classList.toggle("is-many", tooltipSelected.length > 8);
  tooltip.classList.toggle("is-multi", tooltipSeries.length > 1);
  tooltip.innerHTML = `<div class="single-analysis-tooltip-head">
      <span>${esc(heading)}</span>
      <small>${esc(pointHit ? pointLabel : local)}</small>
    </div><div class="single-analysis-tooltip-grid">${rows}</div>`;
  tooltip.hidden = false;
  tooltip.style.left = "0px";
  tooltip.style.top = "0px";
  const svg = $("single-analysis-chart");
  const displayedWidth = svg.getBoundingClientRect().width || width;
  const displayedHeight = svg.getBoundingClientRect().height || height;
  const tooltipWidth = tooltip.offsetWidth;
  const tooltipHeight = tooltip.offsetHeight;
  const pointPosition = pointHit ? pointLayer.points[index] : null;
  const anchorX = (pointPosition ? pointPosition[0] : x(index))
    * displayedWidth / width;
  const anchorY = (pointPosition ? pointPosition[1] : pad.top + plotH * 0.34)
    * displayedHeight / height;
  const preferredLeft = anchorX + tooltipWidth + 28 < displayedWidth
    ? anchorX + 12 : anchorX - tooltipWidth - 12;
  tooltip.style.left = `${Math.max(
    10,
    Math.min(displayedWidth - tooltipWidth - 10, preferredLeft),
  )}px`;
  tooltip.style.top = `${Math.max(
    10,
    Math.min(displayedHeight - tooltipHeight - 10, anchorY - 20),
  )}px`;
}

function singleAnalysisMetricMode() {
  return singleAnalysisMode;
}

function renderSingleAnalysisChart() {
  const svg = $("single-analysis-chart");
  const selected = singleAnalysisSelectedWarehouses();
  if (!selected.length) {
    clearSingleAnalysisChartHover();
    svg.innerHTML =
      `<text class="single-analysis-empty" x="50%" y="48%" text-anchor="middle">选择矿箱后显示曲线</text>`;
    return;
  }
  const visible = singleAnalysisVisibleWarehouses();
  if (!visible.length) {
    clearSingleAnalysisChartHover();
    svg.innerHTML =
      `<text class="single-analysis-empty" x="50%" y="48%" text-anchor="middle">已隐藏全部矿箱，点击图例恢复</text>`;
    return;
  }
  const mode = singleAnalysisMode;
  const definition = singleAnalysisMetricDefinition(singleAnalysisMetric);
  const series = singleAnalysisSeries(singleAnalysisMetric);
  const sevenDayState = singleAnalysisSevenDayState?.contextKey
    === singleAnalysisContext() ? singleAnalysisSevenDayState : null;
  if (mode === "seven-day" && !sevenDayState?.dates?.length) {
    const message = sevenDayState?.error
      || (singleAnalysisSevenDayLoadingKey === singleAnalysisContext()
        ? "正在读取近 7 天日均数据…"
        : "正在准备近 7 天日均数据…");
    clearSingleAnalysisChartHover();
    svg.innerHTML =
      `<text class="single-analysis-empty" x="50%" y="48%" text-anchor="middle">${esc(message)}</text>`;
    return;
  }
  const sevenDates = mode === "seven-day" ? sevenDayState.dates : [];
  const values = [];
  if (mode === "hourly") {
    for (const warehouse of visible) {
      for (const entry of warehouse.hours) {
        for (const item of series) {
          const value = singleAnalysisHourlyValue(
            entry,
            singleAnalysisMetric,
            item.key,
          );
          if (value != null) values.push(value);
        }
      }
    }
  } else if (mode === "daily") {
    for (const warehouse of visible) {
      for (const item of series) {
        const value = singleAnalysisDailyValue(
          warehouse,
          singleAnalysisMetric,
          item.key,
        );
        if (value != null) values.push(value);
      }
    }
  } else {
    for (const date of sevenDates) {
      for (const warehouse of visible) {
        for (const item of series) {
          const value = singleAnalysisSevenDayValue(
            date,
            warehouse.warehouseId,
            singleAnalysisMetric,
            item.key,
          );
          if (value != null) values.push(value);
        }
      }
    }
  }
  if (!values.length) {
    clearSingleAnalysisChartHover();
    svg.innerHTML =
      `<text class="single-analysis-empty" x="50%" y="48%" text-anchor="middle">所选矿箱没有可绘制的${esc(definition.label)}数据</text>`;
    return;
  }

  const width = Math.max(320, svg.parentElement.clientWidth);
  const height = 380;
  const pad = { left: 62, right: 20, top: 24, bottom: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, definition.minimumSpan);
  const allowZero = ["power", "humidity", "ratio"].includes(singleAnalysisMetric);
  const minValue = allowZero
    ? Math.max(0, low - span * 0.18)
    : low - span * 0.18;
  const maxValue = high + span * 0.18;
  const safeRange = Math.max(maxValue - minValue, definition.minimumSpan);
  const x = mode === "hourly"
    ? index => pad.left + plotW * index / (expectedHoursPerDay - 1)
    : index => {
        const count = mode === "daily" ? visible.length : sevenDates.length;
        return pad.left + plotW * (count <= 1 ? 0.5 : index / (count - 1));
      };
  const y = value => pad.top
    + plotH * (1 - (value - minValue) / safeRange);
  const grid = [0, 1, 2, 3, 4].map(index => {
    const value = maxValue - safeRange * index / 4;
    const yPos = pad.top + plotH * index / 4;
    return `<line class="single-analysis-grid" x1="${pad.left}"
        x2="${width - pad.right}" y1="${yPos}" y2="${yPos}"/>
      <text class="single-analysis-axis" x="0" y="${yPos + 3}">${fmt(value)} ${esc(definition.unit)}</text>`;
  }).join("");
  const missingBands = mode === "hourly"
    ? Array.from({ length: expectedHoursPerDay }, (_, index) => {
        const hasValue = visible.some(warehouse =>
          series.some(item =>
            singleAnalysisHourlyValue(
              warehouse.hours[index],
              singleAnalysisMetric,
              item.key,
            ) != null
          )
        );
        if (hasValue) return "";
        const half = plotW / (expectedHoursPerDay - 1) / 2;
        return `<rect class="single-analysis-missing"
          x="${Math.max(pad.left, x(index) - half)}" y="${pad.top}"
          width="${Math.max(1, half * 2)}" height="${plotH}"/>`;
      }).join("")
    : mode === "seven-day"
      ? sevenDates.map((date, index) => {
          const hasValue = singleAnalysisSevenDayDateHasValue(date, visible);
          if (hasValue) return "";
          const half = plotW / Math.max(1, sevenDates.length - 1) / 2;
          const left = Math.max(pad.left, x(index) - half);
          const right = Math.min(width - pad.right, x(index) + half);
          return `<rect class="single-analysis-missing-day"
              x="${left}" y="${pad.top}"
              width="${Math.max(1, right - left)}" height="${plotH}"/>
            <text class="single-analysis-missing-label"
              x="${x(index)}" y="${pad.top + 15}"
              text-anchor="middle">无数据</text>`;
        }).join("")
      : "";
  const bars = [];
  const paths = [];
  const points = [];
  const pointLayers = new Map();
  const registerPointLayer = (warehouse, item, color, itemPoints) => {
    pointLayers.set(`${warehouse.warehouseId}:${item.key}`, {
      warehouse,
      item,
      color,
      points: itemPoints,
    });
  };
  if (mode === "daily") {
    const baseY = pad.top + plotH;
    const groupWidth = plotW / Math.max(1, visible.length);
    const barWidth = Math.min(30, groupWidth * 0.24);
    visible.forEach((warehouse, warehouseIndex) => {
      const color = singleAnalysisColor(warehouse.warehouseId);
      series.forEach((item, seriesIndex) => {
        const value = singleAnalysisDailyValue(
          warehouse,
          singleAnalysisMetric,
          item.key,
        );
        if (value == null) return;
        const offset = (seriesIndex - (series.length - 1) / 2)
          * (barWidth + 4);
        const center = x(warehouseIndex) + offset;
        bars.push(`<rect class="single-analysis-bar${item.dash ? " is-meter" : ""}"
          x="${center - barWidth / 2}" y="${y(value)}"
          width="${barWidth}" height="${Math.max(1, baseY - y(value))}"
          rx="2" style="--series-color:${color}"/>`);
        const itemPoints = Array.from(
          { length: visible.length },
          (_, index) => index === warehouseIndex
            ? [center, y(value)] : null,
        );
        registerPointLayer(warehouse, item, color, itemPoints);
        points.push(`<circle class="single-analysis-point"
          cx="${center}" cy="${y(value)}" r="3.2"
          style="fill:${color}"/>`);
      });
    });
  } else if (mode === "seven-day") {
    visible.forEach(warehouse => {
      const color = singleAnalysisColor(warehouse.warehouseId);
      series.forEach(item => {
        const itemPoints = sevenDates.map((date, index) => {
          const value = singleAnalysisSevenDayValue(
            date,
            warehouse.warehouseId,
            singleAnalysisMetric,
            item.key,
          );
          return value == null ? null : [x(index), y(value)];
        });
        registerPointLayer(warehouse, item, color, itemPoints);
        chartSegments(itemPoints).forEach(segment => {
          if (segment.length > 1) {
            paths.push(`<path class="single-analysis-line${item.dash ? " is-meter" : ""}"
              d="${chartPath(segment)}" style="stroke:${color}"/>`);
          }
          segment.forEach(point => {
            points.push(`<circle class="single-analysis-point"
              cx="${point[0]}" cy="${point[1]}" r="3"
              style="fill:${color}"/>`);
          });
        });
      });
    });
  } else {
    visible.forEach(warehouse => {
      const color = singleAnalysisColor(warehouse.warehouseId);
      series.forEach(item => {
        const itemPoints = warehouse.hours.map((entry, index) => {
          const value = singleAnalysisHourlyValue(
            entry,
            singleAnalysisMetric,
            item.key,
          );
          return value == null ? null : [x(index), y(value)];
        });
        registerPointLayer(warehouse, item, color, itemPoints);
        chartSegments(itemPoints).forEach(segment => {
          if (segment.length > 1) {
            paths.push(`<path class="single-analysis-line${item.dash ? " is-meter" : ""}"
              d="${chartPath(segment)}" style="stroke:${color}"/>`);
          }
          segment.forEach(point => {
            points.push(`<circle class="single-analysis-point"
              cx="${point[0]}" cy="${point[1]}" r="2.8"
              style="fill:${color}"/>`);
          });
        });
      });
    });
  }
  const hoveredIndex = Number.isInteger(singleAnalysisState.hoveredIndex)
    ? singleAnalysisState.hoveredIndex : null;
  const hoveredPointLayer = singleAnalysisState.hoveredWarehouseId
    ? pointLayers.get(
        `${singleAnalysisState.hoveredWarehouseId}:${singleAnalysisState.hoveredSeriesKey}`,
      )
    : null;
  const hoveredPoint = hoveredPointLayer?.points[hoveredIndex];
  const selectedLine = hoveredIndex == null || hoveredPoint ? ""
    : `<line class="single-analysis-selected-line"
        x1="${x(hoveredIndex)}" x2="${x(hoveredIndex)}"
        y1="${pad.top}" y2="${pad.top + plotH}"/>`;
  const selectedMarks = hoveredPoint
    ? `<circle class="single-analysis-hover-halo"
        cx="${hoveredPoint[0]}" cy="${hoveredPoint[1]}" r="8"
        style="stroke:${hoveredPointLayer.color}"/>
      <circle class="single-analysis-hover-point"
        cx="${hoveredPoint[0]}" cy="${hoveredPoint[1]}" r="4"
        style="fill:${hoveredPointLayer.color}"/>`
    : "";
  const pointCount = mode === "hourly"
    ? expectedHoursPerDay
    : mode === "daily" ? visible.length : sevenDates.length;
  const tokenWidth = pointCount <= 1
    ? plotW : plotW / (pointCount - 1);
  const hits = Array.from(
    { length: pointCount },
    (_, index) => {
      const left = Math.max(pad.left, x(index) - tokenWidth / 2);
      const right = Math.min(width - pad.right, x(index) + tokenWidth / 2);
      const label = mode === "daily"
        ? visible[index].warehouseName
        : mode === "seven-day"
          ? `${shortDate(sevenDates[index])} 日均`
          : hourLabel(singleAnalysisHourForIndex(index));
      return `<rect class="single-analysis-hit"
        data-single-analysis-index="${index}" x="${left}" y="${pad.top}"
        width="${Math.max(1, right - left)}" height="${plotH}"
        tabindex="0" role="button"
        aria-label="${esc(label)}"/>`;
    },
  ).join("");
  const xLabels = mode === "hourly"
    ? [0, 6, 12, 18, 23].map(index =>
        `<text class="single-analysis-hour" x="${x(index)}" y="${height - 12}"
          text-anchor="${index === 0 ? "start" : index === 23 ? "end" : "middle"}">${localHourClockLabel(singleAnalysisHourForIndex(index))}</text>`
      ).join("")
    : mode === "daily"
      ? visible.map((warehouse, index) =>
        `<text class="single-analysis-hour" x="${x(index)}" y="${height - 12}"
          text-anchor="middle">${esc(warehouse.warehouseName)}</text>`
        ).join("")
      : sevenDates.map((date, index) =>
        `<text class="single-analysis-hour" x="${x(index)}" y="${height - 12}"
          text-anchor="${index === 0 ? "start" : index === sevenDates.length - 1 ? "end" : "middle"}">${esc(shortDate(date))}</text>`
        ).join("");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.innerHTML = `${missingBands}${grid}${bars.join("")}${paths.join("")}
    ${points.join("")}${selectedLine}${selectedMarks}${xLabels}${hits}`;
  singleAnalysisState.width = width;
  singleAnalysisState.height = height;
  singleAnalysisState.pad = pad;
  singleAnalysisState.plotW = plotW;
  singleAnalysisState.plotH = plotH;
  singleAnalysisState.x = x;
  singleAnalysisState.y = y;
  singleAnalysisState.pointLayers = [...pointLayers.values()];
  renderSingleAnalysisTooltip(visible, x, width, height, pad, plotH);
}

function renderSingleAnalysis() {
  if (!singleAnalysisState
    || singleAnalysisState.contextKey !== singleAnalysisContext()) {
    return;
  }
  if (singleAnalysisMode === "seven-day"
    && !singleAnalysisSupportsSevenDay()) {
    singleAnalysisMode = "daily";
  }
  const state = singleAnalysisState;
  document.querySelectorAll("[data-single-analysis-metric]").forEach(button => {
    button.setAttribute(
      "aria-pressed",
      button.dataset.singleAnalysisMetric === singleAnalysisMetric
        ? "true" : "false",
    );
  });
  document.querySelectorAll("[data-single-analysis-mode]").forEach(button => {
    const mode = button.dataset.singleAnalysisMode;
    const supported = mode !== "seven-day"
      || singleAnalysisSupportsSevenDay();
    button.hidden = !supported;
    button.setAttribute(
      "aria-pressed",
      mode === singleAnalysisMode
        ? "true" : "false",
    );
  });
  const definition = singleAnalysisMetricDefinition();
  $("single-analysis-title").textContent =
    `${state.siteName} · 单箱对比`;
  const sevenDayCoverage = singleAnalysisMode === "seven-day"
    ? singleAnalysisSevenDayCoverage(singleAnalysisSelectedWarehouses())
    : null;
  const sevenDayCoverageLabel = sevenDayCoverage
    ? ` · 近 7 天有数据 ${sevenDayCoverage.available}/${sevenDayCoverage.total} 天`
    : "";
  $("single-analysis-meta").textContent =
    `${localDayRangeLabel(state.date)} · UTC 数据日 ${state.date} · 展示时区 ${TIMEZONE_SCOPE}${sevenDayCoverageLabel}`;
  renderSingleAnalysisOptions();
  renderSingleAnalysisSelected();
  renderSingleAnalysisLegend();
  const notes = singleAnalysisMode === "daily"
    ? [
      "当日统计：温度、湿度、实际功率和电表功率按有效小时算术平均。",
      "功耗比按有效小时功率汇总 ÷ 有效算力汇总计算，不直接平均小时功耗比。",
    ]
    : singleAnalysisMode === "seven-day"
      ? [
        "近 7 天日均：每个点为该矿箱当日有效小时的平均值，最多展示截至所选日期的 7 个可用 UTC 数据日。",
        "温度、湿度按当日有效小时计算算术平均；缺失日期不补 0，折线在该日期断开。",
      ]
      : [
        "逐小时趋势固定展示 24 个 UTC 小时槽，并按浏览器本地时区标注时间。",
        "缺失小时不补 0，折线在该小时断开。",
      ];
  const sampleNote = singleAnalysisMetric === "temperature"
    || singleAnalysisMetric === "humidity"
    ? "温湿度使用矿箱环境原始小时采样。"
    : singleAnalysisMetric === "power"
      ? "实线为矿机上报小时实际功率，虚线为电表小时实测功率。"
      : "功耗比悬浮提示会显示采样时间和有效样本口径。";
  notes.push(sampleNote, `当前指标：${definition.label}。`);
  $("single-analysis-note").innerHTML = notes.map((note, index) =>
    `<span>（${index + 1}）${esc(note)}</span>`
  ).join("");
  renderSingleAnalysisChart();
  iconize();
}

function clearSingleAnalysisChartHover() {
  const tooltip = $("single-analysis-tooltip");
  tooltip.hidden = true;
  tooltip.classList.remove("is-point", "is-axis");
  $("single-analysis-chart").style.cursor = "";
}

function resetSingleAnalysisHover() {
  if (!singleAnalysisState) return;
  singleAnalysisState.hoveredIndex = null;
  singleAnalysisState.hoveredWarehouseId = null;
  singleAnalysisState.hoveredSeriesKey = null;
  clearSingleAnalysisChartHover();
}

function singleAnalysisPointFromEvent(event) {
  if (!singleAnalysisState?.pointLayers?.length) return null;
  return nearestPointLayer(
    $("single-analysis-chart"),
    singleAnalysisState,
    singleAnalysisState.pointLayers,
    event,
  );
}

function singleAnalysisHover(index, pointHit = null) {
  const pointCount = singleAnalysisMode === "hourly"
    ? expectedHoursPerDay
    : singleAnalysisMode === "daily"
      ? singleAnalysisSelectedWarehouses().length
      : singleAnalysisSevenDayState?.contextKey === singleAnalysisContext()
        ? singleAnalysisSevenDayState.dates.length
        : 0;
  if (!singleAnalysisState
    || !Number.isInteger(index)
    || index < 0
    || index >= pointCount) {
    return;
  }
  const warehouseId = pointHit?.warehouse.warehouseId ?? null;
  const seriesKey = pointHit?.item.key ?? null;
  if (singleAnalysisState.hoveredIndex === index
    && singleAnalysisState.hoveredWarehouseId === warehouseId
    && singleAnalysisState.hoveredSeriesKey === seriesKey) {
    return;
  }
  singleAnalysisState.hoveredIndex = index;
  singleAnalysisState.hoveredWarehouseId = warehouseId;
  singleAnalysisState.hoveredSeriesKey = seriesKey;
  $("single-analysis-chart").style.cursor = pointHit ? "pointer" : "default";
  renderSingleAnalysisChart();
}

function clearSingleAnalysisHover() {
  if (!singleAnalysisState
    || (singleAnalysisState.hoveredIndex == null
      && singleAnalysisState.hoveredWarehouseId == null
      && singleAnalysisState.hoveredSeriesKey == null)) {
    return;
  }
  resetSingleAnalysisHover();
  renderSingleAnalysisChart();
}

function singleAnalysisHoverFromChart(event) {
  if (!singleAnalysisState) return;
  const pointHit = singleAnalysisPointFromEvent(event);
  const target = event.target.closest("[data-single-analysis-index]");
  const index = pointHit?.index
    ?? Number(target?.dataset.singleAnalysisIndex);
  if (!Number.isInteger(index)) return;
  singleAnalysisHover(index, pointHit);
}

function detailContextKey(context) {
  return `${context.dataCenterId}/${compactDate(context.date)}/${context.warehouseId}`;
}

function fetchDetailPackage(kind, context) {
  const cache = kind === "machines"
    ? detailMachineCache : detailSummaryCache;
  const key = detailContextKey(context);
  if (!cache.has(key)) {
    const filename = `${context.warehouseId}.${kind}.json.gz`;
    const version = encodeURIComponent(
      catalog.data_version || catalog.exported_at || catalog.latest_date,
    );
    const url = `data/details/${context.dataCenterId}/${compactDate(context.date)}/${filename}?v=${version}`;
    const pending = fetchGzipJson(url).catch(error => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, pending);
  }
  return cache.get(key);
}

function detailMetricGroup(key, title, note, metrics) {
  return `<section class="detail-metric-group" data-detail-group="${esc(key)}">
    <div class="detail-group-head">
      <strong>${esc(title)}</strong>
      <span>${esc(note)}</span>
    </div>
    <div class="detail-metric-grid">
      ${metrics.map(item => metric(
        item.label, item.value, item.unit, item.note,
      )).join("")}
    </div>
  </section>`;
}

function renderDetailSummary(row) {
  $("detail-title").textContent = `${row.warehouse_name} · 矿箱详情`;
  const runningMachines = larkRunningMachines(row.lark_power);
  const capacityCountLabel = larkCapacityCountLabel(row.lark_power);
  const reporting = finite(runningMachines)
    ? ` · 上报 ${row.machine_count}/${capacityCountLabel} ${fmt(runningMachines, 0)} 台`
    : "";
  $("detail-meta").textContent = `${row.data_center_name} · 采样时间 ${machineSampleLabel(row)} · 本箱覆盖 ${coverageLabel(warehouseHours(row.warehouse_id))}${reporting}`;
  const gap = powerGap(row);
  const gapLabel = gap?.value === 0
    ? "达到矿箱理论功率"
    : gap?.over ? "超出矿箱理论功率" : "矿箱理论功率余量";
  const meterPower = Number(row.meter_power_kw);
  const meterPowerAvailable = Number.isFinite(meterPower);
  const actualPower = Number(row.actual_power_kw);
  const meterDelta = meterPowerAvailable && Number.isFinite(actualPower)
    ? meterPower - actualPower : null;
  const meterNote = !meterPowerAvailable
    ? "本小时无电表记录"
    : meterDelta == null
      ? "本小时只有电表数据"
      : Math.abs(meterDelta) < 0.05
    ? "电表独立实测口径"
        : `电表独立实测口径 · 较矿机小时汇总 ${meterDelta > 0 ? "+" : "−"}${fmt(Math.abs(meterDelta))} kW`;
  const meterSampleNote = meterPowerAvailable && row.meter_recorded_at
    ? `电表采样 ${timestampLabel(row.meter_recorded_at, true)}`
    : "";
  const sampleTime = machineSampleLabel(row);
  const missingTemplateCount = (row.templates || []).reduce(
    (total, item) => total + (item.template_id ? 0 : Number(item.machine_count || 0)),
    0,
  );
  $("detail-metrics").innerHTML = detailMetricGroup(
    "warehouse",
    "矿箱层面指标",
    `采样时间 ${sampleTime}`,
    [
      {
        label: "矿箱小时实际功率",
        value: fmt(row.actual_power_kw),
        unit: "kW",
        note: "口径：各矿机小时平均功耗按矿箱汇总",
      },
      {
        label: "矿箱电表小时实测功率",
        value: meterPowerAvailable ? fmt(meterPower) : "—",
        unit: meterPowerAvailable ? "kW" : "",
        note: [meterNote, meterSampleNote].filter(Boolean).join(" · "),
      },
      {
        label: gap ? gapLabel : "矿箱理论功率差值",
        value: gap ? fmt(Math.abs(gap.value)) : "—",
        unit: "kW",
        note: `矿箱理论功率 ${fmt(row.theoretical_power_kw)} kW − 矿箱小时实际功率`,
      },
      {
        label: "矿箱小时整体功耗比",
        value: fmtRatio(row.power_ratio_overall_w_per_th),
        unit: "W/TH",
        note: `口径：该小时有效矿机功耗汇总 ÷ 有效算力汇总 · 有效样本 ${row.power_ratio_sample_count ?? "—"} / 运行矿机 ${row.machine_count ?? "—"} 台`,
      },
      {
        label: "本小时运行矿机数量 / 算力组数量",
        value: `${row.machine_count ?? "—"} / ${row.template_count ?? "—"}`,
        unit: "台 / 组",
        note: missingTemplateCount
          ? `${fmt(missingTemplateCount, 0)} 台矿机的算力组 ID 未记录`
          : "按去重 IP 与算力组统计",
      },
      {
        label: "矿箱内矿机小时平均温度 / 最高温度",
        value: finite(machineTemperature(row.temperature_avg_c))
          || finite(machineTemperature(row.temperature_max_c))
          ? `${finite(machineTemperature(row.temperature_avg_c))
            ? `${fmt(machineTemperature(row.temperature_avg_c))} °C` : "—"}
            / ${finite(machineTemperature(row.temperature_max_c))
            ? `${fmt(machineTemperature(row.temperature_max_c))} °C` : "—"}`
          : "—",
        unit: "",
        note: "口径：仅统计 >0°C 的有效矿机温度；原始 0°C 不计入平均或最高温度",
      },
      {
        label: "矿箱小时平均拒绝率 / 最高拒绝率",
        value: `${percent(row.rejected_rate_avg)} / ${percent(row.rejected_rate_max)}`,
        unit: "",
        note: "口径：平均值为该小时有效矿机拒绝率算术平均；最高拒绝率为有效样本最大值",
      },
    ],
  ) + detailMetricGroup(
    "environment",
    "环境温湿度",
    "场地与矿箱环境按小时采样；矿机温度为箱内矿机小时平均",
    [
      {
        label: "场地环境温度 / 湿度",
        value: `${fmt(row.site_environment_temperature_c)} / ${fmt(row.site_environment_humidity_percent)}`,
        unit: "°C / %",
        note: row.site_environment_sampled_at
          ? `该 UTC 小时原始采样值，不取平均 · 采样 ${timestampLabel(row.site_environment_sampled_at)}`
          : "本小时场地环境原始采样缺失",
      },
      {
        label: "矿箱环境温度 / 湿度",
        value: `${fmt(row.container_environment_temperature_c)} / ${fmt(row.container_environment_humidity_percent)}`,
        unit: "°C / %",
        note: row.container_environment_sampled_at
          ? `该 UTC 小时原始采样值，不取平均 · 采样 ${timestampLabel(row.container_environment_sampled_at)}`
          : "本小时矿箱环境原始采样缺失",
      },
      {
        label: "矿箱内矿机小时平均温度",
        value: finite(machineTemperature(row.temperature_avg_c))
          ? fmt(machineTemperature(row.temperature_avg_c)) : "—",
        unit: finite(machineTemperature(row.temperature_avg_c)) ? "°C" : "",
        note: "口径：仅统计 >0°C 的有效矿机温度；原始 0°C 不参与统计",
      },
    ],
  ) + detailMetricGroup(
    "machine",
    "矿机层面指标",
    `当前 UTC 小时 · ${sampleTime}`,
    [
      {
        label: "单机小时平均算力",
        value: fmt(row.avg_hashrate_ths),
        unit: "TH/s",
        note: "口径：当前 UTC 小时有效矿机算力算术平均",
      },
      {
        label: "单机小时平均功耗",
        value: fmt(row.avg_power_w),
        unit: "W",
        note: "口径：当前 UTC 小时有效矿机功耗算术平均",
      },
      {
        label: "单机理论平均功率",
        value: fmt(row.lark_power?.unit_theoretical_power_kw, 2),
        unit: "kW",
        note: finite(row.lark_power?.unit_theoretical_power_kw)
          ? "当日容量数据配置"
          : larkRecordUsesRunningPower(row.lark_power)
            ? "当前容量数据未提供"
            : "容量数据未配置",
      },
      {
        label: "单机小时平均功耗比",
        value: fmtRatio(row.power_ratio_avg_w_per_th),
        unit: "W/TH",
        note: "口径：各有效单机小时功耗比算术平均",
      },
    ],
  );
  const capacityPanel = larkPanelHTML(row);
  $("detail-capacity").innerHTML = capacityPanel
    ? `<h3>容量与负荷</h3>${capacityPanel}`
    : `<p class="capacity-empty">该矿箱暂未匹配容量数据。</p>`;
}

function machinePeakCardsHTML(row) {
  const card = ({
    key, kicker, power, ip, model, workMode, note, hashrate, ratio,
    temperature, rejectedRate, factPrefix = "",
  }) => {
    const available = finite(power);
    return `<article class="machine-peak-card ${esc(key)}${available ? "" : " empty"}"
      data-machine-peak-card="${esc(key)}">
      <div class="machine-peak-card-head">
        <div>
          <span>${esc(kicker)}</span>
          <strong>${esc(ip || "IP 未记录")}</strong>
          <em>${esc(model || "型号未记录")} · 档位 ${esc(workMode || "未记录")}</em>
        </div>
        <div class="machine-peak-card-power">
          <strong>${fmt(power)}<small>W</small></strong>
          <span>${esc(note)}</span>
        </div>
      </div>
      <div class="machine-peak-card-facts">
        <span>${factPrefix}单机小时平均算力<b>${fmt(hashrate)} TH/s</b></span>
        <span>${factPrefix}单机功耗比<b>${fmtRatio(ratio)} W/TH</b></span>
        <span>${factPrefix}单机温度<b>${temperature == null
          ? "—" : `${fmt(temperature)} °C`}</b></span>
        <span>${factPrefix}单机拒绝率<b>${percent(rejectedRate)}</b></span>
      </div>
    </article>`;
  };
  return `<div class="machine-peak-grid" aria-label="矿机峰值指标">
    ${card({
      key: "hour-peak",
      kicker: "当日单机小时峰值功率矿机",
      power: row.machine_hour_peak_power_w,
      ip: row.machine_hour_peak_ip,
      model: row.machine_hour_peak_model,
      workMode: row.machine_hour_peak_work_mode,
      note: finite(row.machine_hour_peak_hour)
        ? `当日最高单小时值，不是平均 · 发生小时 ${hourOnlyLabel(row.machine_hour_peak_hour)}`
        : "当日无有效矿机小时样本",
      hashrate: row.machine_hour_peak_hashrate_ths,
      ratio: row.machine_hour_peak_ratio_w_per_th,
      temperature: machineTemperature(row.machine_hour_peak_temperature_c),
      rejectedRate: row.machine_hour_peak_rejected_rate,
    })}
    ${card({
      key: "daily-average-peak",
      kicker: "矿箱内矿机当日平均功率峰值矿机",
      power: row.machine_daily_avg_peak_power_w,
      ip: row.machine_daily_avg_peak_ip,
      model: row.machine_daily_avg_peak_model,
      workMode: row.machine_daily_avg_peak_work_mode,
      note: finite(row.machine_daily_avg_peak_power_w)
        ? `口径：单机先按有效 ${row.machine_daily_avg_peak_valid_hours ?? "—"} 小时算术平均，再取箱内最高单机 · 最高功率小时 ${hourOnlyLabel(row.machine_daily_avg_peak_hour)}`
        : "口径：单机先按当日有效小时算术平均，再取箱内最高单机 · 当日暂无有效矿机小时样本",
      hashrate: row.machine_daily_avg_peak_hashrate_ths,
      ratio: row.machine_daily_avg_peak_ratio_w_per_th,
      temperature: machineTemperature(row.machine_daily_avg_peak_temperature_c),
      rejectedRate: row.machine_daily_avg_peak_rejected_rate,
      factPrefix: "最高功率小时 · ",
    })}
  </div>`;
}

async function openDetail(id) {
  const warehouse = warehouses.find(item =>
    item.data_center_id === currentSite()?.data_center_id
    && item.warehouse_id === id
  );
  if (!warehouse) return;
  const row = {
    ...warehouse,
    ...(currentRows.find(item => item.warehouse_id === id) || {}),
    lark_power: larkRecordFor(warehouse, selectedDate),
  };
  if (!detailAvailable()) return;
  const token = ++requestVersion;
  detailData = null;
  detailSummaryRow = row;
  detailContext = {
    dataCenterId: row.data_center_id,
    date: selectedDate,
    warehouseId: row.warehouse_id,
    hour: Number(row.hour),
  };
  powerLimitFilter = "all";
  detailPowerLimitW = configuredPowerLimit(warehouse);
  level = "template_rows";
  renderDetailSummary(row);
  $("detail-focus").innerHTML = "";
  $("power-limit-panel").innerHTML = "";
  $("detail-search").value = "";
  $("detail").showModal();
  $("detail-content").innerHTML = "<p>正在读取矿箱明细…</p>";
  try {
    const summaryPayload = await fetchDetailPackage("summary", detailContext);
    if (token !== requestVersion) return;
    detailData = summaryPayload.hours[String(row.hour)];
    if (!detailData) throw Error("该小时没有明细");
    renderDetail();
  } catch (error) {
    if (token === requestVersion) {
      $("detail-content").innerHTML = `<p class="error">${esc(error.message || "明细读取失败")}</p>`;
    }
  }
}

async function ensureMachineRows() {
  if (!detailData || !detailContext) return false;
  if (Array.isArray(detailData.machine_rows)) return true;
  const token = requestVersion;
  $("detail-content").innerHTML = "<p>正在读取矿机明细…</p>";
  $("power-limit-panel").innerHTML = "";
  $("detail-focus").innerHTML = "";
  try {
    const payload = await fetchDetailPackage("machines", detailContext);
    if (token !== requestVersion) return false;
    const machineData = payload.hours[String(detailContext.hour)];
    if (!machineData) throw Error("该小时没有矿机明细");
    detailData = {
      ...detailData,
      machine_rows: machineData.machine_rows,
    };
    return true;
  } catch (error) {
    if (token === requestVersion) {
      $("detail-content").innerHTML = `<p class="error">${esc(error.message || "矿机明细读取失败")}</p>`;
    }
    return false;
  }
}

function primeDetail(id) {
  if (!detailAvailable()) return;
  const row = currentRows.find(item => item.warehouse_id === id);
  if (!row) return;
  const context = {
    dataCenterId: row.data_center_id,
    date: selectedDate,
    warehouseId: row.warehouse_id,
    hour: Number(row.hour),
  };
  fetchDetailPackage("summary", context).catch(() => {});
}

function renderPowerLimitPanel() {
  const panel = $("power-limit-panel");
  if (level !== "machine_rows" || !Array.isArray(detailData?.machine_rows)) {
    panel.innerHTML = "";
    return;
  }
  const states = (detailData.machine_rows || [])
    .map(machine => machinePowerState(machine))
    .filter(Boolean);
  const entries = [
    ["all", "全部矿机", (detailData.machine_rows || []).length],
    ["over100", "大于单机功耗上限（>100%）", states.filter(
      state => state.ratio > 1,
    ).length],
    ["range95to100", "占单机功耗上限（95%–100%）", states.filter(
      state => state.ratio >= 0.95 && state.ratio <= 1,
    ).length],
    ["below95", "占单机功耗上限（<95%）", states.filter(
      state => state.ratio < 0.95,
    ).length],
  ];
  panel.innerHTML = `<div class="power-limit-summary">
    <div class="power-limit-heading">
      <span>单机小时平均功耗上限</span>
      <strong>${fmt(detailPowerLimitW, 0)}<small>W</small></strong>
      <em>按单机小时平均功耗判定</em>
    </div>
    <div class="power-limit-options" role="group" aria-label="按单机功耗上限筛选">
      ${entries.map(([key, label, count]) => `
        <button type="button" data-power-limit="${key}"
          aria-pressed="${key === powerLimitFilter}">
          <span>${label}</span>
          <strong>${fmt(count, 0)}<small>台</small></strong>
        </button>`).join("")}
    </div>
  </div>`;
}

function defaultDetailColumns(detailLevel) {
  const detailScope = {
    template_rows: "本组",
    model_rows: "本型号",
    work_mode_rows: "本档位",
    machine_rows: "单机",
  }[detailLevel];
  const machineMetricSubject = detailLevel === "machine_rows"
    ? "单机" : `${detailScope}单机`;
  const columns = [
    detailLevel === "template_rows"
      ? { key: "template_name", label: "算力组", type: "text", minWidth: 128 }
      : { key: "model", label: "型号", type: "text", minWidth: 148 },
  ];
  if (["work_mode_rows", "machine_rows"].includes(detailLevel)) {
    columns.push({ key: "work_mode", label: "档位", type: "text", minWidth: 164 });
  }
  if (detailLevel === "machine_rows") {
    columns.push({ key: "ip", label: "IP", type: "text", minWidth: 126 });
  } else {
    columns.push({ key: "machine_count", label: "矿机数", type: "number", minWidth: 112 });
  }
  columns.push(
    {
      key: "avg_hashrate_ths",
      label: `${machineMetricSubject}小时平均算力`,
      labelParts: detailLevel === "machine_rows"
        ? ["单机小时", "平均算力"] : [machineMetricSubject, "小时平均算力"],
      unit: "TH/s",
      minWidth: 154,
      type: "number",
    },
    {
      key: "avg_power_w",
      label: `${machineMetricSubject}小时平均功耗`,
      labelParts: detailLevel === "machine_rows"
        ? ["单机小时", "平均功耗"] : [machineMetricSubject, "小时平均功耗"],
      unit: "W",
      minWidth: 154,
      type: "number",
    },
  );
  if (detailLevel === "machine_rows") {
    columns.push(
      {
        key: "__power_limit_w",
        label: "单机功耗上限",
        labelParts: ["单机", "功耗上限"],
        unit: "W",
        minWidth: 136,
        type: "number",
      },
      {
        key: "__power_limit_ratio",
        label: "占单机功耗上限",
        labelParts: ["占单机", "功耗上限"],
        minWidth: 142,
        type: "percent",
      },
      {
        key: "__power_over_w",
        label: "超单机功耗上限",
        labelParts: ["超单机", "功耗上限"],
        unit: "W",
        minWidth: 148,
        type: "number",
      },
    );
  }
  columns.push(
    {
      key: detailLevel === "machine_rows"
        ? "power_ratio_w_per_th" : "power_ratio_overall_w_per_th",
      label: detailLevel === "machine_rows"
        ? "单机功耗比" : `${detailScope}矿机样本整体功耗比`,
      labelParts: detailLevel === "machine_rows"
        ? ["单机", "功耗比"] : [detailScope, "矿机样本", "整体功耗比"],
      unit: "W/TH",
      minWidth: 130,
      type: "number",
    },
    {
      key: detailLevel === "machine_rows"
        ? "rejected_rate" : "rejected_rate_avg",
      label: detailLevel === "machine_rows"
        ? "单机拒绝率" : `${detailScope}单机小时平均拒绝率`,
      labelParts: detailLevel === "machine_rows"
        ? ["单机", "拒绝率"] : [detailScope, "单机小时", "平均拒绝率"],
      minWidth: 122,
      type: "percent",
    },
    {
      key: detailLevel === "machine_rows"
        ? "temperature_c" : "temperature_avg_c",
      label: detailLevel === "machine_rows"
        ? "单机温度" : `${detailScope}单机小时平均温度`,
      labelParts: detailLevel === "machine_rows"
        ? ["单机", "温度"] : [detailScope, "单机小时", "平均温度"],
      unit: "°C",
      minWidth: 118,
      type: "number",
    },
  );
  return columns;
}

function orderedDetailColumns(detailLevel) {
  const defaults = defaultDetailColumns(detailLevel);
  const byKey = new Map(defaults.map(column => [column.key, column]));
  const savedOrder = Array.isArray(detailColumnOrder[detailLevel])
    ? detailColumnOrder[detailLevel] : [];
  const keys = savedOrder.filter(key => byKey.has(key));
  for (const column of defaults) {
    if (!keys.includes(column.key)) keys.push(column.key);
  }
  detailColumnOrder[detailLevel] = keys;
  return keys.map(key => byKey.get(key));
}

function detailRowPowerState(row) {
  return level === "machine_rows" ? machinePowerState(row) : null;
}

function detailColumnValue(row, column) {
  const powerState = detailRowPowerState(row);
  if (column.key === "__power_limit_w") {
    return finite(powerState?.limit) ? Number(powerState.limit) : null;
  }
  if (column.key === "__power_limit_ratio") {
    return finite(powerState?.ratio) ? Number(powerState.ratio) : null;
  }
  if (column.key === "__power_over_w") {
    return powerState?.over
      ? Number(powerState.power) - Number(powerState.limit) : null;
  }
  const raw = row[column.key];
  if (column.type === "text") {
    const text = String(raw ?? "").trim();
    return text || null;
  }
  if (column.unit === "°C" && String(column.key).includes("temperature")) {
    return machineTemperature(raw);
  }
  return finite(raw) ? Number(raw) : null;
}

function formatDetailColumnValue(row, column) {
  const powerState = detailRowPowerState(row);
  if (column.key === "__power_limit_w") return fmt(powerState?.limit, 0);
  if (column.key === "__power_limit_ratio") {
    return percent2(powerState == null ? null : powerState.ratio * 100);
  }
  if (column.key === "__power_over_w") {
    return powerState?.over
      ? `+${fmt(powerState.power - powerState.limit)}` : "—";
  }
  const raw = column.unit === "°C"
    && String(column.key).includes("temperature")
    ? machineTemperature(row[column.key])
    : row[column.key];
  if (column.unit === "°C"
    && String(column.key).includes("temperature") && raw == null) {
    return "—";
  }
  if (column.type === "percent") return percent(raw);
  if (column.type === "number" && column.key.includes("power_ratio")) {
    return fmtRatio(raw);
  }
  if (column.type === "number" && finite(raw)) return fmt(raw);
  if (column.type === "text") return raw || "未记录";
  return raw ?? "未记录";
}

function sortDetailRows(rows, columns) {
  const sortState = detailSortState[level];
  if (!sortState) return rows;
  const column = columns.find(item => item.key === sortState.key);
  if (!column) return rows;
  return rows
    .map((row, index) => ({
      row,
      index,
      value: detailColumnValue(row, column),
    }))
    .sort((left, right) => {
      const leftMissing = left.value == null;
      const rightMissing = right.value == null;
      if (leftMissing || rightMissing) {
        if (leftMissing && rightMissing) return left.index - right.index;
        return leftMissing ? 1 : -1;
      }
      const comparison = column.type === "text"
        ? String(left.value).localeCompare(
          String(right.value),
          "zh-CN",
          { numeric: true, sensitivity: "base" },
        )
        : Number(left.value) - Number(right.value);
      if (comparison === 0) return left.index - right.index;
      return sortState.direction === "desc" ? -comparison : comparison;
    })
    .map(item => item.row);
}

function detailTableHeaderHTML(columns) {
  const sortState = detailSortState[level];
  return columns.map(column => {
    const activeAscending = sortState?.key === column.key
      && sortState.direction === "asc";
    const activeDescending = sortState?.key === column.key
      && sortState.direction === "desc";
    const ariaSort = activeAscending
      ? "ascending" : activeDescending ? "descending" : "none";
    const labelParts = column.labelParts || [column.label];
    const labelContext = labelParts.length > 1
      ? labelParts.slice(0, -1).join(" · ") : "";
    const labelMain = labelParts[labelParts.length - 1];
    return `<th data-column-key="${esc(column.key)}" aria-sort="${ariaSort}"
      style="min-width:${Number(column.minWidth) || 112}px">
      <div class="detail-th">
        <span class="detail-drag-handle" draggable="true" title="拖动调整列顺序" aria-hidden="true">
          <i data-lucide="grip-vertical"></i>
        </span>
        <button type="button" class="detail-sort-button" data-detail-sort="${esc(column.key)}"
          title="按${esc(column.label)}${column.unit ? `（${esc(column.unit)}）` : ""}排序">
          <span class="detail-column-label">
            ${labelContext ? `<span class="detail-column-context">${esc(labelContext)}</span>` : ""}
            <strong class="detail-column-main">${esc(labelMain)}</strong>
            ${column.unit ? `<small class="detail-column-unit">${esc(column.unit)}</small>` : ""}
          </span>
          <span class="detail-sort-arrows" aria-hidden="true">
            <i data-lucide="chevron-up" class="detail-sort-arrow${activeAscending ? " active" : ""}"></i>
            <i data-lucide="chevron-down" class="detail-sort-arrow${activeDescending ? " active" : ""}"></i>
          </span>
        </button>
      </div>
    </th>`;
  }).join("");
}

function renderDetail() {
  document.querySelectorAll("[data-level]").forEach(button =>
    button.setAttribute("aria-selected", button.dataset.level === level));
  if (!detailData) return;
  const search = $("detail-search").value.trim().toLowerCase();
  let sourceRows = [...(detailData[level] || [])];
  if (level === "model_rows") {
    sourceRows = mergeDetailRows(sourceRows, ["model"]);
  }
  else if (level === "work_mode_rows") {
    sourceRows = mergeDetailRows(sourceRows, ["model", "work_mode"]);
  }
  let rows = sourceRows.filter(row =>
    [row.template_name, row.template_id, row.model, row.work_mode, row.ip]
      .some(value => String(value ?? "").toLowerCase().includes(search)));
  if (level === "machine_rows" && powerLimitFilter !== "all") {
    rows = rows.filter(matchesPowerLimitFilter);
  }
  const columns = orderedDetailColumns(level);
  rows = sortDetailRows(rows, columns);
  renderPowerLimitPanel();
  $("detail-focus").innerHTML = level === "machine_rows"
    ? machinePeakCardsHTML(detailSummaryRow || {})
    : "";
  $("detail-content").innerHTML = `<table><thead><tr>${detailTableHeaderHTML(columns)}</tr></thead><tbody>${rows.map(row => {
    const currentDetailHour = Number(detailContext?.hour);
    const isHourPeakMachine = level === "machine_rows"
      && row.ip === detailSummaryRow?.machine_hour_peak_ip
      && currentDetailHour === Number(detailSummaryRow?.machine_hour_peak_hour);
    const isDailyAveragePeakMachine = level === "machine_rows"
      && row.ip === detailSummaryRow?.machine_daily_avg_peak_ip
      && currentDetailHour === Number(detailSummaryRow?.machine_daily_avg_peak_hour);
    const powerState = detailRowPowerState(row);
    const rowClasses = [];
    if (isHourPeakMachine) rowClasses.push("hour-peak-machine-row");
    if (isDailyAveragePeakMachine) {
      rowClasses.push("daily-average-peak-machine-row");
    }
    if (powerState?.ratio > 1) rowClasses.push("machine-power-over-100");
    else if (powerState?.ratio >= 0.95) rowClasses.push("machine-power-95-to-100");
    else if (powerState) rowClasses.push("machine-power-below-95");
    const rowTitle = [
      isHourPeakMachine ? "本行也是当日单机小时峰值功率矿机" : "",
      isDailyAveragePeakMachine
        ? "本行也是矿箱内矿机当日平均功率峰值矿机的最高功率小时" : "",
    ].filter(Boolean).join("；");
    return `<tr class="${rowClasses.join(" ")}"${rowTitle ? ` title="${esc(rowTitle)}"` : ""}>${columns.map(column => {
      const value = formatDetailColumnValue(row, column);
      return `<td>${esc(value)}</td>`;
    }).join("")}</tr>`;
  }).join("")}</tbody></table>${rows.length ? "" : "<p>没有符合条件的明细。</p>"}`;
  iconize();
}

$("hour").onchange = async () => {
  if ($("distribution").open) $("distribution").close();
  await selectHour(Number($("hour").value));
};
$("date").onchange = async () => {
  if ($("distribution").open) $("distribution").close();
  if ($("coverage-dialog").open) $("coverage-dialog").close();
  if ($("warehouse-environment").open) closeWarehouseEnvironment();
  if ($("detail").open) {
    $("detail").close();
    requestVersion++;
  }
  $("search").value = "";
  await selectDate($("date").value);
};
$("site").onchange = async () => {
  if ($("distribution").open) $("distribution").close();
  if ($("coverage-dialog").open) $("coverage-dialog").close();
  if ($("warehouse-environment").open) closeWarehouseEnvironment();
  if ($("detail").open) {
    $("detail").close();
    requestVersion++;
  }
  populateCombinedTrendWarehouses();
  syncCombinedTrendScopeControls();
  populateDates();
  $("search").value = "";
  await selectDate(selectedDate);
  populateCombinedTrendDates();
  await loadCombinedTrend();
};
$("sort").onchange = render;
document.querySelectorAll('input[name="sort-order"]').forEach(input => {
  input.onchange = render;
});
$("search").oninput = render;
$("coverage").onclick = event => {
  if (event.target.closest("[data-open-coverage]")) openCoverageDialog();
};
document.querySelectorAll("[data-load-filter]").forEach(button => {
  button.onclick = () => {
    loadFilter = button.dataset.loadFilter;
    document.querySelectorAll("[data-load-filter]").forEach(item =>
      item.setAttribute(
        "aria-pressed",
        item === button ? "true" : "false",
      ));
    render();
  };
});
$("cards").onclick = event => {
  const meterTrendButton = event.target.closest("[data-meter-trend-id]");
  if (meterTrendButton) {
    openMeterTrend(
      meterTrendButton.dataset.meterTrendId,
      meterTrendButton.dataset.meterTrendName,
    );
    return;
  }
  const distributionButton = event.target.closest("[data-distribution-id]");
  if (distributionButton) {
    openDistribution(distributionButton.dataset.distributionId);
    return;
  }
  const button = event.target.closest("[data-detail-id]");
  if (button) openDetail(button.dataset.detailId);
};
$("cards").addEventListener("pointerover", event => {
  if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget)) {
    return;
  }
  const button = event.target.closest("[data-detail-id]");
  if (button && !button.dataset.prefetched) {
    button.dataset.prefetched = "true";
    primeDetail(button.dataset.detailId);
  }
});
$("cards").addEventListener("focusin", event => {
  const button = event.target.closest("[data-detail-id]");
  if (button && !button.dataset.prefetched) {
    button.dataset.prefetched = "true";
    primeDetail(button.dataset.detailId);
  }
});
$("close").onclick = () => { $("detail").close(); requestVersion++; };
$("detail").addEventListener("cancel", () => requestVersion++);
$("distribution-close").onclick = () => $("distribution").close();
$("distribution").addEventListener("click", event => {
  if (event.target === $("distribution")) $("distribution").close();
});
$("distribution").addEventListener("close", () => {
  distributionWarehouseId = null;
});
$("distribution-detail").onclick = () => {
  const id = distributionWarehouseId;
  if (!id || !detailAvailable()) return;
  $("distribution").close();
  openDetail(id);
};
$("meter-trend-close").onclick = closeMeterTrend;
$("environment-comparison-open").onclick = openWarehouseEnvironment;
$("warehouse-environment-close").onclick = closeWarehouseEnvironment;
$("coverage-dialog-close").onclick = () => $("coverage-dialog").close();
$("coverage-dialog").addEventListener("click", event => {
  if (event.target === $("coverage-dialog")) $("coverage-dialog").close();
});
$("coverage-dialog-summary").addEventListener("click", event => {
  const button = event.target.closest("[data-coverage-filter]");
  if (!button || !coverageDialogState) return;
  const selected = button.dataset.coverageFilter;
  coverageDialogFilter = coverageDialogFilter === selected ? null : selected;
  $("coverage-dialog-summary").querySelectorAll("[data-coverage-filter]")
    .forEach(item => {
      const active = item.dataset.coverageFilter === coverageDialogFilter;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
      item.title = active
        ? "取消筛选"
        : `查看${item.querySelector("span")?.textContent || "该类"}矿箱`;
    });
  renderCoverageDialogContent(coverageDialogState);
  iconize();
});
$("coverage-dialog").addEventListener("close", () => {
  coverageDialogRequestVersion++;
  coverageDialogState = null;
  coverageDialogFilter = null;
});
function hoverMeterTrendHourFromChart(event) {
  if (!meterTrendState?.hours || !event) return;
  const svg = $("meter-trend-chart");
  const target = event.target.closest("[data-meter-trend-hour]");
  const pointHit = meterTrendState.pointsByDefinition
    ? nearestChartPoint(
        svg,
        meterTrendState,
        meterTrendState.pointsByDefinition,
        event,
      )
    : null;
  const hourIndex = pointHit?.index
    ?? Number(target?.dataset.meterTrendHour);
  if (!Number.isInteger(hourIndex)
    || hourIndex < 0 || hourIndex >= expectedHoursPerDay) return;
  const seriesKey = pointHit?.definition.key ?? null;
  svg.style.cursor = pointHit ? "pointer" : "default";
  if (meterTrendState.hoveredHourIndex === hourIndex
    && meterTrendState.hoveredSeriesKey === seriesKey) return;
  meterTrendState.hoveredHourIndex = hourIndex;
  meterTrendState.hoveredSeriesKey = seriesKey;
  renderMeterTrendChart(meterTrendState);
}
function clearMeterTrendHover() {
  if (!meterTrendState?.hours || meterTrendState.hoveredHourIndex == null) {
    return;
  }
  meterTrendState.hoveredHourIndex = null;
  meterTrendState.hoveredSeriesKey = null;
  $("meter-trend-chart").style.cursor = "";
  renderMeterTrendChart(meterTrendState);
}
$("meter-trend-chart").addEventListener("pointermove", event => {
  hoverMeterTrendHourFromChart(event);
});
$("meter-trend-chart").addEventListener("pointerleave", clearMeterTrendHover);
$("meter-trend-chart").addEventListener("focusin", event => {
  hoverMeterTrendHourFromChart(event);
});
$("meter-trend-chart").addEventListener("focusout", event => {
  if (!event.relatedTarget || !$("meter-trend-chart").contains(event.relatedTarget)) {
    clearMeterTrendHover();
  }
});
$("meter-trend-chart").addEventListener("click", event => {
  hoverMeterTrendHourFromChart(event);
});
$("meter-trend-chart").addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target.closest("[data-meter-trend-hour]");
  if (!target) return;
  event.preventDefault();
  hoverMeterTrendHourFromChart(event);
});
$("meter-trend").addEventListener("click", event => {
  if (event.target === $("meter-trend")) closeMeterTrend();
});
$("meter-trend").addEventListener("cancel", () => {
  meterTrendRequestVersion++;
});
function hoverWarehouseEnvironmentHourFromChart(event) {
  if (!warehouseEnvironmentState?.hours || !event) return;
  const svg = $("warehouse-environment-chart");
  const target = event.target.closest("[data-warehouse-environment-hour]");
  const pointHit = warehouseEnvironmentState.pointLayers
    ? nearestPointLayer(
        svg,
        warehouseEnvironmentState,
        warehouseEnvironmentState.pointLayers,
        event,
      )
    : null;
  const hourIndex = pointHit?.index
    ?? Number(target?.dataset.warehouseEnvironmentHour);
  if (!Number.isInteger(hourIndex)
    || hourIndex < 0 || hourIndex >= expectedHoursPerDay) return;
  const warehouseId = pointHit?.warehouse.warehouseId ?? null;
  svg.style.cursor = pointHit ? "pointer" : "default";
  if (warehouseEnvironmentState.hoveredHourIndex === hourIndex
    && warehouseEnvironmentState.hoveredWarehouseId === warehouseId) return;
  warehouseEnvironmentState.hoveredHourIndex = hourIndex;
  warehouseEnvironmentState.hoveredWarehouseId = warehouseId;
  renderWarehouseEnvironmentChart(warehouseEnvironmentState);
}
function clearWarehouseEnvironmentHover() {
  if (!warehouseEnvironmentState?.hours
    || warehouseEnvironmentState.hoveredHourIndex == null) {
    return;
  }
  warehouseEnvironmentState.hoveredHourIndex = null;
  warehouseEnvironmentState.hoveredWarehouseId = null;
  $("warehouse-environment-chart").style.cursor = "";
  renderWarehouseEnvironmentChart(warehouseEnvironmentState);
}
$("warehouse-environment-chart").addEventListener("pointermove", event => {
  hoverWarehouseEnvironmentHourFromChart(event);
});
$("warehouse-environment-chart").addEventListener("focusin", event => {
  hoverWarehouseEnvironmentHourFromChart(event);
});
$("warehouse-environment-chart").addEventListener("focusout", event => {
  if (!event.relatedTarget
    || !$("warehouse-environment-chart").contains(event.relatedTarget)) {
    clearWarehouseEnvironmentHover();
  }
});
$("warehouse-environment-chart").addEventListener("click", event => {
  hoverWarehouseEnvironmentHourFromChart(event);
});
$("warehouse-environment-chart").addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target.closest("[data-warehouse-environment-hour]");
  if (!target) return;
  event.preventDefault();
  hoverWarehouseEnvironmentHourFromChart(event);
});
document.querySelector(".warehouse-environment-chart-wrap")
  .addEventListener("pointerleave", clearWarehouseEnvironmentHover);
document.querySelectorAll("[data-warehouse-environment-measure]").forEach(button => {
  button.onclick = () => {
    warehouseEnvironmentMeasure = button.dataset.warehouseEnvironmentMeasure;
    if (!warehouseEnvironmentState) return;
    warehouseEnvironmentState.measure = warehouseEnvironmentMeasure;
    warehouseEnvironmentState.hoveredHourIndex = null;
    warehouseEnvironmentState.hoveredWarehouseId = null;
    renderWarehouseEnvironment(warehouseEnvironmentState);
  };
});
$("warehouse-environment").addEventListener("click", event => {
  if (event.target === $("warehouse-environment")) closeWarehouseEnvironment();
});
$("warehouse-environment").addEventListener("cancel", event => {
  event.preventDefault();
  closeWarehouseEnvironment();
});
document.querySelectorAll("[data-level]").forEach(button => {
  button.onclick = async () => {
    const nextLevel = button.dataset.level;
    if (nextLevel === "machine_rows" && !Array.isArray(detailData?.machine_rows)) {
      level = nextLevel;
      document.querySelectorAll("[data-level]").forEach(item =>
        item.setAttribute("aria-selected", item === button));
      const loaded = await ensureMachineRows();
      if (loaded) renderDetail();
      return;
    }
    level = nextLevel;
    renderDetail();
  };
});
$("power-limit-panel").onclick = event => {
  const button = event.target.closest("[data-power-limit]");
  if (!button) return;
  powerLimitFilter = button.dataset.powerLimit;
  renderDetail();
};
document.querySelectorAll("[data-trend-mode]").forEach(button => {
  button.onclick = () => {
    trendMode = button.dataset.trendMode;
    document.querySelectorAll("[data-trend-mode]").forEach(item =>
      item.setAttribute("aria-pressed", item === button ? "true" : "false"));
    renderTrend();
  };
});
document.querySelectorAll("[data-trend-metric]").forEach(button => {
  button.onclick = () => {
    const nextMetric = button.dataset.trendMetric;
    if (nextMetric === "environment" && trendMetric !== "environment") {
      environmentView = "environment";
    }
    trendMetric = nextMetric;
    document.querySelectorAll("[data-trend-metric]").forEach(item =>
      item.setAttribute("aria-pressed", item === button ? "true" : "false"));
    renderTrend();
  };
});
document.querySelectorAll("[data-environment-view]").forEach(button => {
  button.onclick = () => {
    environmentView = button.dataset.environmentView;
    renderTrend();
  };
});
document.querySelectorAll("[data-environment-measure]").forEach(button => {
  button.onclick = () => {
    environmentMeasure = button.dataset.environmentMeasure;
    renderTrend();
  };
});
document.querySelectorAll("[data-combined-mode]").forEach(button => {
  button.onclick = () => {
    combinedTrendMode = button.dataset.combinedMode;
    syncCombinedTrendModeControls();
    document.querySelectorAll("[data-combined-mode]").forEach(item =>
      item.setAttribute(
        "aria-pressed",
        item === button ? "true" : "false",
      ));
    renderCombinedTrend();
  };
});
document.querySelectorAll("[data-combined-scope]").forEach(button => {
  button.onclick = () => {
    combinedTrendScope = button.dataset.combinedScope;
    if (combinedTrendScope === "warehouse" && !combinedTrendWarehouseId) {
      populateCombinedTrendWarehouses();
    }
    syncCombinedTrendScopeControls();
    renderCombinedTrend();
  };
});
$("combined-trend-warehouse").onchange = () => {
  combinedTrendWarehouseId = $("combined-trend-warehouse").value;
  renderCombinedTrend();
};
$("combined-trend-start").onchange = async () => {
  if ($("combined-trend-end").value
    && $("combined-trend-start").value > $("combined-trend-end").value) {
    $("combined-trend-end").value = $("combined-trend-start").value;
  }
  populateCombinedTrendHours();
  normalizeCombinedTrendSelection("start");
  await loadCombinedTrend();
};
$("combined-trend-end").onchange = async () => {
  if ($("combined-trend-start").value
    && $("combined-trend-end").value < $("combined-trend-start").value) {
    $("combined-trend-start").value = $("combined-trend-end").value;
  }
  populateCombinedTrendHours();
  normalizeCombinedTrendSelection("end");
  await loadCombinedTrend();
};
$("combined-trend-start-hour").onchange = async () => {
  normalizeCombinedTrendSelection("start");
  await loadCombinedTrend();
};
$("combined-trend-end-hour").onchange = async () => {
  normalizeCombinedTrendSelection("end");
  await loadCombinedTrend();
};
$("combined-trend-chart").addEventListener("pointermove", event => {
  showCombinedTrendHover(
    combinedTrendIndexFromEvent(event),
    combinedTrendPointFromEvent(event),
  );
});
$("combined-trend-chart").addEventListener("pointerleave", clearCombinedTrendHover);
$("combined-trend-chart").addEventListener("click", event => {
  showCombinedTrendHover(
    combinedTrendIndexFromEvent(event),
    combinedTrendPointFromEvent(event),
  );
});
$("combined-trend-chart").addEventListener("focusin", event => {
  if (event.target.closest(".combined-trend-hit-surface")
    && combinedTrendHoverIndex == null) {
    clearCombinedTrendHover();
  }
});
$("combined-trend-chart").addEventListener("focusout", event => {
  if (!event.relatedTarget
    || !$("combined-trend-chart").contains(event.relatedTarget)) {
    clearCombinedTrendHover();
  }
});
$("combined-trend-chart").addEventListener("keydown", event => {
  if (!combinedTrendState?.series?.length) return;
  const last = combinedTrendState.series.length - 1;
  if (event.key === "Escape") {
    event.preventDefault();
    clearCombinedTrendHover();
    return;
  }
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight"
    && event.key !== "Home" && event.key !== "End") {
    return;
  }
  event.preventDefault();
  const current = combinedTrendHoverIndex
    ?? (event.key === "ArrowLeft" || event.key === "End" ? 0 : last);
  const next = event.key === "Home"
    ? 0
    : event.key === "End"
      ? last
      : Math.max(0, Math.min(last, current + (event.key === "ArrowLeft" ? -1 : 1)));
  showCombinedTrendHover(next);
});
document.querySelectorAll("[data-single-analysis-metric]").forEach(button => {
  button.onclick = () => {
    singleAnalysisMetric = button.dataset.singleAnalysisMetric;
    if (singleAnalysisMode === "seven-day"
      && !singleAnalysisSupportsSevenDay()) {
      singleAnalysisMode = "daily";
    }
    resetSingleAnalysisHover();
    renderSingleAnalysis();
  };
});
document.querySelectorAll("[data-single-analysis-mode]").forEach(button => {
  button.onclick = () => {
    singleAnalysisMode = button.dataset.singleAnalysisMode;
    resetSingleAnalysisHover();
    renderSingleAnalysis();
    if (singleAnalysisMode === "seven-day") {
      ensureSingleAnalysisSevenDayData();
    }
  };
});
$("single-analysis-search").oninput = renderSingleAnalysisOptions;
$("single-analysis-options").onchange = event => {
  const checkbox = event.target.closest("[data-single-analysis-id]");
  if (!checkbox || !singleAnalysisState) return;
  const warehouseId = checkbox.dataset.singleAnalysisId;
  if (checkbox.checked) {
    singleAnalysisSelectedIds.add(warehouseId);
  } else if (!checkbox.checked) {
    singleAnalysisSelectedIds.delete(warehouseId);
    singleAnalysisHiddenIds.delete(warehouseId);
  }
  resetSingleAnalysisHover();
  renderSingleAnalysis();
};
$("single-analysis-select-available").onclick = () => {
  if (!singleAnalysisState) return;
  singleAnalysisSelectedIds.clear();
  singleAnalysisHiddenIds.clear();
  for (const warehouse of singleAnalysisState.warehouses) {
    if (singleAnalysisWarehouseHasData(warehouse)) {
      singleAnalysisSelectedIds.add(warehouse.warehouseId);
    }
  }
  resetSingleAnalysisHover();
  renderSingleAnalysis();
};
$("single-analysis-clear").onclick = () => {
  singleAnalysisSelectedIds.clear();
  singleAnalysisHiddenIds.clear();
  resetSingleAnalysisHover();
  renderSingleAnalysis();
};
$("single-analysis-legend").addEventListener("click", event => {
  const button = event.target.closest("[data-single-analysis-visibility-id]");
  if (!button || !singleAnalysisState) return;
  const warehouseId = button.dataset.singleAnalysisVisibilityId;
  if (singleAnalysisHiddenIds.has(warehouseId)) {
    singleAnalysisHiddenIds.delete(warehouseId);
  } else {
    singleAnalysisHiddenIds.add(warehouseId);
  }
  resetSingleAnalysisHover();
  renderSingleAnalysisLegend();
  renderSingleAnalysisChart();
});
document.addEventListener("click", event => {
  const picker = $("single-analysis-picker");
  if (picker.open && !picker.contains(event.target)) {
    picker.open = false;
  }
});
$("single-analysis-chart").addEventListener("pointermove", event => {
  singleAnalysisHoverFromChart(event);
});
$("single-analysis-chart").addEventListener("pointerleave", clearSingleAnalysisHover);
$("single-analysis-chart").addEventListener("focusin", event => {
  singleAnalysisHoverFromChart(event);
});
$("single-analysis-chart").addEventListener("focusout", event => {
  if (!event.relatedTarget
    || !$("single-analysis-chart").contains(event.relatedTarget)) {
    clearSingleAnalysisHover();
  }
});
$("single-analysis-chart").addEventListener("click", event => {
  singleAnalysisHoverFromChart(event);
});
$("single-analysis-chart").addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (!event.target.closest("[data-single-analysis-index]")) return;
  event.preventDefault();
  singleAnalysisHoverFromChart(event);
});
$("detail-search").oninput = renderDetail;
$("detail-content").addEventListener("click", event => {
  const button = event.target.closest("[data-detail-sort]");
  if (!button) return;
  const key = button.dataset.detailSort;
  const current = detailSortState[level];
  detailSortState[level] = {
    key,
    direction: current?.key === key && current.direction === "asc"
      ? "desc" : "asc",
  };
  renderDetail();
});
$("detail-content").addEventListener("dragstart", event => {
  const handle = event.target.closest(".detail-drag-handle");
  const header = handle?.closest("th[data-column-key]");
  if (!handle || !header) return;
  detailDragState = { fromKey: header.dataset.columnKey };
  header.classList.add("is-dragging");
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", header.dataset.columnKey);
});
$("detail-content").addEventListener("dragover", event => {
  if (!detailDragState) return;
  const header = event.target.closest("th[data-column-key]");
  if (!header) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  $("detail-content")
    .querySelectorAll("th.is-drop-target")
    .forEach(item => item.classList.remove("is-drop-target"));
  header.classList.add("is-drop-target");
});
$("detail-content").addEventListener("drop", event => {
  if (!detailDragState) return;
  const header = event.target.closest("th[data-column-key]");
  if (!header) return;
  event.preventDefault();
  const fromKey = detailDragState.fromKey;
  const toKey = header.dataset.columnKey;
  const order = [...(detailColumnOrder[level] || [])];
  const fromIndex = order.indexOf(fromKey);
  const toIndex = order.indexOf(toKey);
  if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
    const [moved] = order.splice(fromIndex, 1);
    order.splice(toIndex, 0, moved);
    detailColumnOrder[level] = order;
  }
  detailDragState = null;
  renderDetail();
});
$("detail-content").addEventListener("dragend", () => {
  detailDragState = null;
  $("detail-content")
    .querySelectorAll("th.is-dragging, th.is-drop-target")
    .forEach(item => item.classList.remove("is-dragging", "is-drop-target"));
});
window.addEventListener("resize", () => {
  if (dayData) renderTrend();
  if (combinedTrendState) renderCombinedTrend();
  if (singleAnalysisState) renderSingleAnalysisChart();
  if ($("meter-trend").open && meterTrendState?.hours) {
    renderMeterTrendChart(meterTrendState);
  }
  if ($("warehouse-environment").open && warehouseEnvironmentState?.hours) {
    renderWarehouseEnvironmentChart(warehouseEnvironmentState);
  }
});
bindChart();
applyDisplayTimezoneLabels();

(async () => {
  try {
    const response = await fetch(`data/catalog.json?v=${Date.now()}`);
    if (!response.ok) throw Error("目录读取失败");
    catalog = await response.json();
    sites = catalog.sites || [];
    warehouses = catalog.warehouses || [];
    if (!sites.length) throw Error("没有场地数据");
    populateSiteSelector();
    populateCombinedTrendWarehouses();
    syncCombinedTrendScopeControls();
    populateDates();
    if (!dates.length) throw Error("没有日期数据");
    await selectDate(selectedDate);
    populateCombinedTrendDates();
    await loadCombinedTrend();
  } catch (error) {
    setLoading(false);
    $("meta").textContent = "看板数据读取失败";
    $("notice").textContent = "尚无可用数据，请检查导出及发布结果。";
    console.error(error);
  }
})();
