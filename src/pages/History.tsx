import { useRef, useState, type KeyboardEvent } from 'react';
import { IconButton } from 'material/react';
import type { StatusResponse } from '../lib/api';
import { api } from '../lib/api';
import type { Translate } from '../i18n';
import {
  addDaysToKey,
  clamp,
  formatDateLong,
  formatDateShort,
  formatDuration,
  formatWeekdayShort,
  parseDayDate,
  type UiLang,
} from '../lib/format';
import { materialIcon } from '../lib/icons';
import { usePoll } from '../lib/usePoll';
import { AppUsageList } from '../components/AppUsageList';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState';

interface HistoryPageProps {
  status: StatusResponse;
  lang: UiLang;
  t: Translate;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const WEEK_DAYS = 7;

const AXIS_STEPS_MS = [
  5 * MINUTE_MS,
  10 * MINUTE_MS,
  15 * MINUTE_MS,
  30 * MINUTE_MS,
  HOUR_MS,
  2 * HOUR_MS,
  3 * HOUR_MS,
  4 * HOUR_MS,
  6 * HOUR_MS,
  8 * HOUR_MS,
  12 * HOUR_MS,
  24 * HOUR_MS,
];

function buildScale(maxMs: number): { top: number; ticks: number[] } {
  const safeMax = Math.max(maxMs, MINUTE_MS);
  const step =
    AXIS_STEPS_MS.find((candidate) => safeMax / candidate <= 5) ??
    AXIS_STEPS_MS[AXIS_STEPS_MS.length - 1];
  const intervals = Math.max(4, Math.ceil(safeMax / step));
  const top = step * intervals;
  const ticks = Array.from({ length: intervals + 1 }, (_, index) => index * step);
  return { top, ticks };
}

function formatTick(ms: number): string {
  if (ms === 0) return '0h';
  if (ms < HOUR_MS) return `${Math.round(ms / MINUTE_MS)}m`;
  const hours = ms / HOUR_MS;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

/** Sunday, the first column of the weekly chart. */
function startOfWeek(date: string): string {
  return addDaysToKey(date, -parseDayDate(date).getDay());
}

interface WeekDay {
  date: string;
  totalMs: number;
}

function DayDetail({
  date,
  lang,
  t,
}: {
  date: string;
  lang: UiLang;
  t: Translate;
}) {
  const dayPoll = usePoll(() => api.getDay(date), 15000, [date]);
  const day =
    dayPoll.data && dayPoll.data.date === date ? dayPoll.data : null;

  if (!day && dayPoll.error) {
    return (
      <section className="panel detail-panel" aria-label={t('history.detailTitle')}>
        <ErrorState
          compact
          title={t('history.detailTitle')}
          message={t('history.detailError')}
          retryLabel={t('common.retry')}
          onRetry={dayPoll.reload}
        />
      </section>
    );
  }

  if (!day) {
    return (
      <section className="panel detail-panel" aria-label={t('history.detailTitle')}>
        <LoadingState label={t('history.detailLoading')} />
      </section>
    );
  }

  return (
    <section className="panel detail-panel" aria-labelledby="day-detail-title">
      <div className="panel-head">
        <div>
          <p className="eyebrow">{t('history.detailSelected')}</p>
          <h2 id="day-detail-title">{formatDateLong(date, lang)}</h2>
        </div>
        <p className="detail-total">
          {t('history.detailTotal', {
            duration: formatDuration(day.totalMs, lang),
          })}
        </p>
      </div>
      {dayPoll.error && (
        <div className="stale-note" role="status">
          <Icon name="sync_problem" size={18} />
          <span>{t('offline.stale')}</span>
        </div>
      )}
      <AppUsageList
        apps={day.apps}
        lang={lang}
        t={t}
        layout="grid"
        emptyTitle={t('history.detailEmpty')}
      />
    </section>
  );
}

export function HistoryPage({ status, lang, t }: HistoryPageProps) {
  const historyPoll = usePoll(() => api.getHistory(30), 30000, []);
  const history = historyPoll.data;
  const today = status.today;
  const [selected, setSelected] = useState(today);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today));
  const barRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const historyMap = new Map(
    (history?.days ?? []).map((day) => [day.date, day.totalMs]),
  );

  const weekDays: WeekDay[] = Array.from({ length: WEEK_DAYS }, (_, index) => {
    const date = addDaysToKey(weekStart, index);
    return { date, totalMs: historyMap.get(date) ?? 0 };
  });

  const recordedDays = history
    ? history.days.filter((day) => day.totalMs > 0)
    : [];
  const hasData = recordedDays.length > 0;

  const activeDate = weekDays.some((day) => day.date === selected)
    ? selected
    : (weekDays.find((day) => day.date === today)?.date ?? weekDays[0].date);

  const canGoPrev = history !== null && weekStart > history.from;
  const canGoNext =
    history !== null && addDaysToKey(weekStart, WEEK_DAYS) <= history.to;

  const pickWeekSelection = (start: string): string => {
    const days: WeekDay[] = Array.from({ length: WEEK_DAYS }, (_, index) => {
      const date = addDaysToKey(start, index);
      return { date, totalMs: historyMap.get(date) ?? 0 };
    });
    if (days.some((day) => day.date === today)) return today;
    const latestRecorded = [...days]
      .reverse()
      .find((day) => day.totalMs > 0);
    return latestRecorded?.date ?? addDaysToKey(start, WEEK_DAYS - 1);
  };

  const changeWeek = (delta: number) => {
    if (!canGoPrev && delta < 0) return;
    if (!canGoNext && delta > 0) return;
    const nextStart = addDaysToKey(weekStart, delta * WEEK_DAYS);
    setWeekStart(nextStart);
    setSelected(pickWeekSelection(nextStart));
  };

  const selectBar = (index: number, moveFocus: boolean) => {
    const day = weekDays[index];
    if (!day) return;
    setSelected(day.date);
    if (moveFocus) barRefs.current[index]?.focus();
  };

  const handleBarKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = Math.min(WEEK_DAYS - 1, index + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = Math.max(0, index - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = WEEK_DAYS - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    selectBar(nextIndex, true);
  };

  const weekMax = weekDays.reduce((best, day) => Math.max(best, day.totalMs), 0);
  const { top, ticks } = buildScale(weekMax > 0 ? weekMax : 4 * HOUR_MS);
  const columnTemplate = `repeat(${WEEK_DAYS}, minmax(0, 1fr))`;
  const weekEnd = addDaysToKey(weekStart, WEEK_DAYS - 1);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t('history.title')}</h1>
          <p className="page-subtitle">{t('history.subtitle')}</p>
        </div>
      </header>

      {!history && historyPoll.error ? (
        <ErrorState
          title={t('error.title')}
          message={t('error.body')}
          retryLabel={t('common.retry')}
          onRetry={historyPoll.reload}
        />
      ) : !history ? (
        <LoadingState label={t('history.loading')} />
      ) : (
        <>
          <div className="stats-grid">
            <article className="stat-card">
              <p className="stat-label">{t('history.totalLabel')}</p>
              <p className="stat-value">
                {formatDuration(history.totalMs, lang)}
              </p>
            </article>
            <article className="stat-card">
              <p className="stat-label">{t('history.averageLabel')}</p>
              <p className="stat-value">
                {formatDuration(
                  Math.round(
                    history.totalMs / Math.max(1, history.days.length),
                  ),
                  lang,
                )}
              </p>
            </article>
            <article className="stat-card">
              <p className="stat-label">{t('history.peakLabel')}</p>
              <p className="stat-value stat-value--small">
                {(() => {
                  const peak = recordedDays.reduce<
                    (typeof history.days)[number] | null
                  >(
                    (best, day) =>
                      best === null || day.totalMs > best.totalMs ? day : best,
                    null,
                  );
                  if (!peak) return t('history.peakNone');
                  return t('history.peakValue', {
                    date: formatDateShort(peak.date, lang),
                    duration: formatDuration(peak.totalMs, lang),
                  });
                })()}
              </p>
            </article>
          </div>

          {historyPoll.error && (
            <div className="stale-note" role="status">
              <Icon name="sync_problem" size={18} />
              <span>{t('offline.stale')}</span>
            </div>
          )}

          <section className="panel chart-panel" aria-labelledby="history-chart-title">
            <div className="panel-head">
              <div>
                <h2 id="history-chart-title">{t('history.chartTitle')}</h2>
                <p className="panel-hint">{t('history.chartHint')}</p>
              </div>
              <div className="week-nav">
                <IconButton
                  variant="outlined"
                  icon={materialIcon('chevron_left', 20)}
                  ariaLabel={t('history.weekPrev')}
                  disabled={!canGoPrev}
                  onClick={() => changeWeek(-1)}
                />
                <span className="chart-range">
                  {t('history.weekRange', {
                    from: formatDateShort(weekStart, lang),
                    to: formatDateShort(weekEnd, lang),
                  })}
                </span>
                <IconButton
                  variant="outlined"
                  icon={materialIcon('chevron_right', 20)}
                  ariaLabel={t('history.weekNext')}
                  disabled={!canGoNext}
                  onClick={() => changeWeek(1)}
                />
              </div>
            </div>

            {!hasData ? (
              <EmptyState
                icon="monitoring"
                title={t('history.emptyTitle')}
                body={t('history.emptyBody')}
              />
            ) : (
              <div
                className="history-chart-shell"
                role="group"
                aria-label={t('history.chartAria')}
              >
                <div className="history-chart">
                  <div className="history-chart__plot">
                    <div className="history-chart__grid" aria-hidden="true">
                      {ticks.map((tick) => (
                        <span
                          key={tick}
                          className="history-chart__gridline"
                          style={{ bottom: `${(tick / top) * 100}%` }}
                        />
                      ))}
                    </div>
                    <div
                      className="history-chart__bars"
                      style={{ gridTemplateColumns: columnTemplate }}
                    >
                      {weekDays.map((day, index) => {
                        const isSelected = day.date === activeDate;
                        const hasUsage = day.totalMs > 0;
                        const heightPercent = hasUsage
                          ? clamp((day.totalMs / top) * 100, 2, 100)
                          : 0;
                        const label = hasUsage
                          ? t('history.barAria', {
                              date: formatDateLong(day.date, lang),
                              duration: formatDuration(day.totalMs, lang),
                            })
                          : t('history.barEmptyAria', {
                              date: formatDateLong(day.date, lang),
                            });
                        return (
                          <button
                            key={day.date}
                            type="button"
                            className={[
                              'history-bar',
                              isSelected ? 'is-selected' : '',
                              hasUsage ? '' : 'is-empty',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            aria-pressed={isSelected}
                            aria-label={label}
                            title={label}
                            tabIndex={isSelected ? 0 : -1}
                            ref={(node) => {
                              barRefs.current[index] = node;
                            }}
                            onClick={() => selectBar(index, false)}
                            onKeyDown={(event) =>
                              handleBarKeyDown(event, index)
                            }
                          >
                            {hasUsage && (
                              <span
                                className="history-bar__fill"
                                style={{ height: `${heightPercent}%` }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="history-chart__axis" aria-hidden="true">
                    {ticks.map((tick) => (
                      <span
                        key={tick}
                        className="history-chart__tick-label"
                        style={{ bottom: `${(tick / top) * 100}%` }}
                      >
                        {formatTick(tick)}
                      </span>
                    ))}
                  </div>
                  <div
                    className="history-chart__labels"
                    style={{ gridTemplateColumns: columnTemplate }}
                    aria-hidden="true"
                  >
                    {weekDays.map((day) => (
                      <span
                        key={day.date}
                        className={[
                          day.date === activeDate ? 'is-selected' : '',
                          day.totalMs > 0 ? '' : 'is-empty',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {formatWeekdayShort(day.date, lang)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {hasData && (
            <DayDetail key={activeDate} date={activeDate} lang={lang} t={t} />
          )}

          <section className="panel export-panel" aria-labelledby="export-title">
            <div className="export-copy">
              <h2 id="export-title">{t('history.exportTitle')}</h2>
              <p>{t('history.exportBody')}</p>
            </div>
            <div className="export-actions">
              <a
                className="action-link action-link--filled"
                href={`/api/export?format=csv&from=${encodeURIComponent(history.from)}&to=${encodeURIComponent(history.to)}`}
                download
              >
                <Icon name="download" size={20} />
                <span>{t('history.exportCsv')}</span>
              </a>
              <a
                className="action-link action-link--outlined"
                href={`/api/export?format=json&from=${encodeURIComponent(history.from)}&to=${encodeURIComponent(history.to)}`}
                download
              >
                <Icon name="download" size={20} />
                <span>{t('history.exportJson')}</span>
              </a>
            </div>
          </section>

          <p className="retention-note">
            {t('history.retentionNote', { days: status.retentionDays })}
          </p>
        </>
      )}
    </>
  );
}
