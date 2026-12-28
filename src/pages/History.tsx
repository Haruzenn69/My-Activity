import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { StatusResponse } from '../lib/api';
import { api } from '../lib/api';
import type { Translate } from '../i18n';
import {
  clamp,
  formatDateLong,
  formatDateShort,
  formatDayMonth,
  formatDuration,
  type UiLang,
} from '../lib/format';
import { usePoll } from '../lib/usePoll';
import { AppUsageList } from '../components/AppUsageList';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState';

interface HistoryPageProps {
  status: StatusResponse;
  lang: UiLang;
  t: Translate;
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
        emptyTitle={t('history.detailEmpty')}
      />
    </section>
  );
}

export function HistoryPage({ status, lang, t }: HistoryPageProps) {
  const historyPoll = usePoll(() => api.getHistory(30), 30000, []);
  const history = historyPoll.data;
  const [selected, setSelected] = useState(status.today);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrolledRange = useRef<string | null>(null);
  const barRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeDate =
    history && history.days.some((day) => day.date === selected)
      ? selected
      : (history?.to ?? selected);

  useEffect(() => {
    if (history && !history.days.some((day) => day.date === selected)) {
      setSelected(history.to);
    }
  }, [history, selected]);

  const hasData = (history?.totalMs ?? 0) > 0;

  useEffect(() => {
    if (!history || history.totalMs <= 0) return;
    const rangeKey = `${history.from}|${history.to}`;
    if (lastScrolledRange.current === rangeKey) return;
    lastScrolledRange.current = rangeKey;
    const container = scrollRef.current;
    if (!container) return;
    const frame = window.requestAnimationFrame(() => {
      container.scrollLeft = container.scrollWidth - container.clientWidth;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [history]);

  const selectBar = (index: number, moveFocus: boolean) => {
    if (!history) return;
    const day = history.days[index];
    if (!day) return;
    setSelected(day.date);
    if (moveFocus) barRefs.current[index]?.focus();
  };

  const handleBarKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (!history) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = Math.min(history.days.length - 1, index + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = Math.max(0, index - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = history.days.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    selectBar(nextIndex, true);
  };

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
                  const peak = history.days.reduce<typeof history.days[number] | null>(
                    (best, day) =>
                      best === null || day.totalMs > best.totalMs ? day : best,
                    null,
                  );
                  if (!peak || peak.totalMs <= 0) return t('history.peakNone');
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
              <p className="chart-range">
                {t('history.chartRange', {
                  from: formatDateShort(history.from, lang),
                  to: formatDateShort(history.to, lang),
                })}
              </p>
            </div>

            {!hasData ? (
              <EmptyState
                icon="monitoring"
                title={t('history.emptyTitle')}
                body={t('history.emptyBody')}
              />
            ) : (
              <>
                {(() => {
                  const maxMs = Math.max(
                    1,
                    ...history.days.map((day) => day.totalMs),
                  );
                  return (
                    <div
                      className="history-chart-shell"
                      ref={scrollRef}
                      role="region"
                      aria-label={t('history.chartScroll')}
                      tabIndex={0}
                    >
                      <div
                        className="history-chart"
                        role="group"
                        aria-label={t('history.chartAria')}
                      >
                        {history.days.map((day, index) => {
                          const isSelected = day.date === activeDate;
                          const heightPercent =
                            day.totalMs > 0
                              ? clamp((day.totalMs / maxMs) * 100, 2, 100)
                              : 0;
                          return (
                            <button
                              key={day.date}
                              type="button"
                              className={
                                isSelected
                                  ? 'history-bar is-selected'
                                  : 'history-bar'
                              }
                              aria-pressed={isSelected}
                              aria-label={t('history.barAria', {
                                date: formatDateLong(day.date, lang),
                                duration: formatDuration(day.totalMs, lang),
                              })}
                              tabIndex={isSelected ? 0 : -1}
                              ref={(node) => {
                                barRefs.current[index] = node;
                              }}
                              onClick={() => selectBar(index, false)}
                              onKeyDown={(event) =>
                                handleBarKeyDown(event, index)
                              }
                            >
                              <span className="history-bar__plot" aria-hidden="true">
                                <span
                                  className={
                                    day.totalMs > 0
                                      ? 'history-bar__fill'
                                      : 'history-bar__fill is-zero'
                                  }
                                  style={{
                                    height:
                                      day.totalMs > 0
                                        ? `${heightPercent}%`
                                        : '2px',
                                  }}
                                />
                              </span>
                              <span className="history-bar__label" aria-hidden="true">
                                {formatDayMonth(day.date, lang)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </>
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
