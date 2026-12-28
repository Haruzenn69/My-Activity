import { useEffect, useState } from 'react';
import { Button } from 'material/react';
import type {
  DayResponse,
  DaySession,
  SettingsResponse,
  StatusResponse,
} from '../lib/api';
import { api, errorCode } from '../lib/api';
import { describeError, type Translate } from '../i18n';
import {
  appColor,
  appInitial,
  clamp,
  durationParts,
  formatClock,
  formatDateLong,
  formatDuration,
  type UiLang,
} from '../lib/format';
import { usePoll } from '../lib/usePoll';
import { materialIcon } from '../lib/icons';
import { AppUsageList } from '../components/AppUsageList';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState';

type Notify = (message: string, tone?: 'success' | 'error') => void;

interface TodayPageProps {
  status: StatusResponse;
  offline: boolean;
  lang: UiLang;
  t: Translate;
  onApplySettings: (next: SettingsResponse) => void;
  notify: Notify;
}

function DayDial({
  totalMs,
  lang,
  t,
}: {
  totalMs: number;
  lang: UiLang;
  t: Translate;
}) {
  const percent = clamp((totalMs / 86400000) * 100, 0, 100);
  const shownPercent = totalMs > 0 ? Math.max(1, percent) : 0;
  const radius = 88;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - shownPercent / 100);
  const ticks = Array.from({ length: 24 }, (_, index) => {
    const angle = (index / 24) * Math.PI * 2 - Math.PI / 2;
    const major = index % 6 === 0;
    const inner = major ? 65 : 69;
    const outer = 75;
    return {
      x1: 120 + Math.cos(angle) * inner,
      y1: 120 + Math.sin(angle) * inner,
      x2: 120 + Math.cos(angle) * outer,
      y2: 120 + Math.sin(angle) * outer,
      major,
    };
  });

  return (
    <div
      className="day-dial"
      role="img"
      aria-label={t('today.dayDialAria', {
        percent: Math.round(percent),
        duration: formatDuration(totalMs, lang),
      })}
    >
      <svg
        className="day-dial__svg"
        viewBox="0 0 240 240"
        aria-hidden="true"
        focusable="false"
      >
        {ticks.map((tick, index) => (
          <line
            key={index}
            className={
              tick.major ? 'day-dial__tick day-dial__tick--major' : 'day-dial__tick'
            }
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
          />
        ))}
        <circle
          className="day-dial__track"
          cx="120"
          cy="120"
          r={radius}
          strokeWidth="14"
        />
        {totalMs > 0 && (
          <circle
            className="day-dial__progress"
            cx="120"
            cy="120"
            r={radius}
            strokeWidth="14"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform="rotate(-90 120 120)"
          />
        )}
      </svg>
      <div className="day-dial__center" aria-hidden="true">
        <span className="day-dial__percent">
          {Math.round(percent)}
          <span className="day-dial__unit">%</span>
        </span>
        <span className="day-dial__caption">{t('today.dayDialCaption')}</span>
      </div>
    </div>
  );
}

interface FocusCardProps {
  status: StatusResponse;
  offline: boolean;
  lang: UiLang;
  t: Translate;
  onApplySettings: (next: SettingsResponse) => void;
  notify: Notify;
}

function FocusCard({
  status,
  offline,
  lang,
  t,
  onApplySettings,
  notify,
}: FocusCardProps) {
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  useEffect(() => {
    if (!status.paused) setResumeError(null);
  }, [status.paused]);

  const handleResume = async () => {
    if (resuming) return;
    setResuming(true);
    setResumeError(null);
    try {
      const result = await api.patchSettings({ paused: false });
      onApplySettings(result);
      notify(t('today.resumed'));
    } catch (cause) {
      setResumeError(describeError(lang, errorCode(cause)));
    } finally {
      setResuming(false);
    }
  };

  if (offline) {
    return (
      <section className="focus-card focus-card--offline" aria-labelledby="focus-title">
        <div className="focus-main">
          <span className="focus-icon">
            <Icon name="cloud_off" size={28} />
          </span>
          <div className="focus-copy">
            <p className="eyebrow">{t('today.currentLabel')}</p>
            <h2 id="focus-title">{t('status.offline')}</h2>
            <p>{t('today.offlineHint')}</p>
          </div>
        </div>
      </section>
    );
  }

  if (status.paused) {
    return (
      <section className="focus-card focus-card--paused" aria-labelledby="focus-title">
        <div className="focus-main">
          <span className="focus-icon">
            <Icon name="pause_circle" size={28} />
          </span>
          <div className="focus-copy">
            <p className="eyebrow">{t('today.currentLabel')}</p>
            <h2 id="focus-title">{t('status.paused')}</h2>
            <p>{t('today.pausedHint')}</p>
          </div>
        </div>
        <div className="focus-actions">
          <Button
            variant="filled"
            icon={materialIcon('play_arrow', 20)}
            disabled={resuming}
            onClick={handleResume}
          >
            {resuming ? t('today.resuming') : t('today.resume')}
          </Button>
          {resumeError && (
            <p className="inline-error" role="alert">
              <Icon name="error" size={18} />
              <span>{resumeError}</span>
            </p>
          )}
        </div>
      </section>
    );
  }

  if (status.current) {
    const current = status.current;
    return (
      <section className="focus-card focus-card--active" aria-labelledby="focus-title">
        <div className="focus-main">
          <span
            className="app-avatar app-avatar--large"
            style={{
              backgroundColor: appColor(current.appKey),
              color: 'var(--app-on-color)',
            }}
            aria-hidden="true"
          >
            {appInitial(current.appName)}
          </span>
          <div className="focus-copy">
            <p className="eyebrow">{t('today.currentLabel')}</p>
            <h2 id="focus-title">{current.appName}</h2>
            <p className="focus-title">{current.title || current.appPath}</p>
            <p className="focus-since">
              <Icon name="schedule" size={16} />
              <span>{t('today.currentSince', { time: formatClock(current.startedAt) })}</span>
            </p>
          </div>
        </div>
        <span className="live-tag">
          <span className="live-dot" aria-hidden="true" />
          {t('status.recording')}
        </span>
      </section>
    );
  }

  return (
    <section className="focus-card focus-card--ready" aria-labelledby="focus-title">
      <div className="focus-main">
        <span className="focus-icon">
          <Icon name="desktop_windows" size={28} />
        </span>
        <div className="focus-copy">
          <p className="eyebrow">{t('today.currentLabel')}</p>
          <h2 id="focus-title">{t('status.ready')}</h2>
          <p>{t('today.noCurrent')}</p>
        </div>
      </div>
    </section>
  );
}

function sessionTooltip(
  session: DaySession,
  lang: UiLang,
  t: Translate,
): string {
  const vars = {
    app: session.appName,
    title: session.title,
    start: formatClock(session.start),
    end: formatClock(session.end),
    duration: formatDuration(session.end - session.start, lang),
  };
  return session.title
    ? t('today.sessionTitle', vars)
    : t('today.sessionPlain', vars);
}

function TimelinePanel({
  day,
  status,
  lang,
  t,
}: {
  day: DayResponse;
  status: StatusResponse;
  lang: UiLang;
  t: Translate;
}) {
  const duration = Math.max(1, day.dayEnd - day.dayStart);
  const percentFor = (timestamp: number) =>
    clamp(((timestamp - day.dayStart) / duration) * 100, 0, 100);
  const nowPercent =
    day.date === status.today ? percentFor(Date.now()) : null;

  return (
    <section className="panel timeline-panel" aria-labelledby="timeline-title">
      <div className="panel-head">
        <div>
          <h2 id="timeline-title">{t('today.timelineTitle')}</h2>
          <p className="panel-hint">{t('today.timelineHint')}</p>
        </div>
      </div>

      {day.sessions.length === 0 ? (
        <EmptyState
          icon="timeline"
          title={t('today.noSessions')}
          body={t('today.emptyHint')}
          compact
        />
      ) : (
        <>
          <div
            className="timeline-track"
            role="img"
            aria-label={t('today.timelineAria', {
              total: formatDuration(day.totalMs, lang),
            })}
          >
            <div className="timeline-grid" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="timeline-sessions" aria-hidden="true">
              {day.sessions.map((session) => {
                const left = percentFor(session.start);
                const right = percentFor(session.end);
                const width = Math.max(0, right - left);
                return (
                  <div
                    key={session.id}
                    className="timeline-seg"
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={sessionTooltip(session, lang, t)}
                  >
                    <span
                      className="timeline-seg__fill"
                      style={{ backgroundColor: appColor(session.appKey) }}
                    />
                  </div>
                );
              })}
            </div>
            {nowPercent !== null && (
              <div
                className="timeline-now"
                style={{ left: `${nowPercent}%` }}
                aria-hidden="true"
              >
                <span />
              </div>
            )}
          </div>

          <div className="timeline-ruler" aria-hidden="true">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>

          <ul className="timeline-legend" aria-label={t('today.legendAria')}>
            {day.apps.map((app) => (
              <li key={app.appKey}>
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: appColor(app.appKey) }}
                  aria-hidden="true"
                />
                <span>{app.appName}</span>
              </li>
            ))}
            <li>
              <span className="legend-swatch legend-swatch--untracked" aria-hidden="true" />
              <span>{t('today.untracked')}</span>
            </li>
          </ul>
        </>
      )}
    </section>
  );
}

export function TodayPage({
  status,
  offline,
  lang,
  t,
  onApplySettings,
  notify,
}: TodayPageProps) {
  const dayPoll = usePoll(
    () => api.getDay(status.today),
    10000,
    [status.today],
  );
  const day =
    dayPoll.data && dayPoll.data.date === status.today
      ? dayPoll.data
      : null;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t('today.title')}</h1>
          <p className="page-subtitle">{formatDateLong(status.today, lang)}</p>
        </div>
      </header>

      <div className="today-grid">
        {!day && dayPoll.error ? (
          <section className="hero-card hero-card--error">
            <ErrorState
              compact
              title={t('error.title')}
              message={t('error.body')}
              retryLabel={t('common.retry')}
              onRetry={dayPoll.reload}
            />
          </section>
        ) : !day ? (
          <section className="hero-card hero-card--loading">
            <div className="hero-copy">
              <p className="eyebrow">{t('today.totalLabel')}</p>
              <LoadingState label={t('today.loading')} />
            </div>
          </section>
        ) : (
          <section className="hero-card" aria-labelledby="today-total-label">
            <div className="hero-copy">
              <p className="eyebrow" id="today-total-label">
                {t('today.totalLabel')}
              </p>
              <p
                className="hero-duration"
                aria-label={formatDuration(day.totalMs, lang)}
              >
                {durationParts(day.totalMs, lang).map((part, index) => (
                  <span className="hero-part" key={index} aria-hidden="true">
                    <span className="hero-value">{part.value}</span>
                    <span className="hero-unit">{part.unit}</span>
                  </span>
                ))}
              </p>
              <p className="hero-coverage">
                {t('today.coverage', {
                  recorded: formatDuration(day.totalMs, lang),
                })}
              </p>
              {day.totalMs === 0 && (
                <p className="hero-note">{t('today.empty')}</p>
              )}
              {(() => {
                const elapsedEnd = Math.min(
                  day.dayEnd,
                  Math.max(day.dayStart, day.now),
                );
                const untracked = Math.max(
                  0,
                  elapsedEnd - day.dayStart - day.totalMs,
                );
                if (day.totalMs === 0 || untracked < 1000) return null;
                return (
                  <p className="hero-note hero-note--untracked">
                    <span>{t('today.untracked')}</span>
                    <strong>{formatDuration(untracked, lang)}</strong>
                  </p>
                );
              })()}
            </div>
            <DayDial totalMs={day.totalMs} lang={lang} t={t} />
          </section>
        )}

        <FocusCard
          status={status}
          offline={offline}
          lang={lang}
          t={t}
          onApplySettings={onApplySettings}
          notify={notify}
        />

        {day && dayPoll.error && (
          <div className="stale-note stale-note--span" role="status">
            <Icon name="sync_problem" size={18} />
            <span>{t('offline.stale')}</span>
          </div>
        )}

        {day && (
          <>
            <TimelinePanel day={day} status={status} lang={lang} t={t} />
            <section className="panel top-panel" aria-labelledby="top-apps-title">
              <div className="panel-head">
                <div>
                  <h2 id="top-apps-title">{t('today.topTitle')}</h2>
                  <p className="panel-hint">{t('today.topHint')}</p>
                </div>
              </div>
              <AppUsageList apps={day.apps} lang={lang} t={t} limit={5} />
            </section>
          </>
        )}
      </div>
    </>
  );
}

