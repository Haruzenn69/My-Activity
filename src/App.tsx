import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StatusResponse } from './lib/api';
import { api } from './lib/api';
import {
  makeTranslator,
  resolveUiLanguage,
  type Translate,
} from './i18n';
import { usePoll } from './lib/usePoll';
import type { UiLang } from './lib/format';
import { BrandMark } from './components/BrandMark';
import { Icon } from './components/Icon';
import { ErrorState, LoadingState } from './components/PageState';
import { TodayPage } from './pages/Today';
import { HistoryPage } from './pages/History';
import { LimitsPage } from './pages/Limits';
import { SettingsPage } from './pages/Settings';

type Route = 'today' | 'history' | 'limits' | 'settings';

const ROUTES: Array<{ key: Route; icon: string }> = [
  { key: 'today', icon: 'today' },
  { key: 'history', icon: 'monitoring' },
  { key: 'limits', icon: 'timer' },
  { key: 'settings', icon: 'settings' },
];

function routeFromHash(hash: string): Route | null {
  const clean = hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  if (clean === 'today' || clean === 'history' || clean === 'limits' || clean === 'settings') {
    return clean;
  }
  return null;
}

function normalizeRouteHash() {
  if (routeFromHash(window.location.hash) === null) {
    window.history.replaceState(null, '', '#/today');
  }
}

interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

interface StatusPillProps {
  status: StatusResponse;
  offline: boolean;
  t: Translate;
}

function StatusPill({ status, offline, t }: StatusPillProps) {
  let tone = 'ready';
  let icon = 'schedule';
  let label = t('status.ready');

  if (offline) {
    tone = 'offline';
    icon = 'cloud_off';
    label = t('status.offline');
  } else if (status.paused) {
    tone = 'paused';
    icon = 'pause_circle';
    label = t('status.paused');
  } else if (status.current) {
    tone = 'recording';
    icon = 'sensors';
    label = t('status.recordingApp', { app: status.current.appName });
  }

  return (
    <div className={`status-pill status-pill--${tone}`}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
    </div>
  );
}

function NavigationLinks({
  route,
  t,
  variant,
}: {
  route: Route;
  t: Translate;
  variant: 'rail' | 'bottom';
}) {
  return (
    <>
      {ROUTES.map((item) => {
        const active = route === item.key;
        return (
          <a
            key={item.key}
            href={`#/${item.key}`}
            className={`${variant}-link${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            title={t(`nav.${item.key}`)}
          >
            <span className={`${variant}-icon`}>
              <Icon name={item.icon} size={variant === 'rail' ? 26 : 24} />
            </span>
            <span className={`${variant}-label`}>{t(`nav.${item.key}`)}</span>
          </a>
        );
      })}
    </>
  );
}

export function App() {
  const [route, setRoute] = useState<Route>(() => {
    normalizeRouteHash();
    return routeFromHash(window.location.hash) ?? 'today';
  });
  const statusPoll = usePoll(api.getStatus, 5000, []);
  const status = statusPoll.data;
  const offline = statusPoll.error !== null;

  const uiLang: UiLang = useMemo(
    () => resolveUiLanguage(status?.language, navigator.language),
    [status?.language],
  );
  const t = useMemo(() => makeTranslator(uiLang), [uiLang]);

  const mainRef = useRef<HTMLElement>(null);
  const firstRouteRender = useRef(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' = 'success') => {
      setToast({ id: Date.now(), message, tone });
    },
    [],
  );

  const applySettings = useCallback(
    (next: {
      paused: boolean;
      idleThresholdS: number;
      retentionDays: number;
      language: StatusResponse['language'];
      autostart: StatusResponse['autostart'];
    }) => {
      statusPoll.setData((current) =>
        current
          ? {
              ...current,
              paused: next.paused,
              idleThresholdS: next.idleThresholdS,
              retentionDays: next.retentionDays,
              language: next.language,
              autostart: next.autostart,
            }
          : current,
      );
    },
    [statusPoll.setData],
  );

  useEffect(() => {
    const onHashChange = () => {
      normalizeRouteHash();
      setRoute(routeFromHash(window.location.hash) ?? 'today');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.title = `${t(`nav.${route}`)} - My Activity`;
  }, [route, t]);

  useEffect(() => {
    document.documentElement.lang = uiLang;
  }, [uiLang]);

  useEffect(() => {
    if (firstRouteRender.current) {
      firstRouteRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    mainRef.current?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => setToast(null),
      toast.tone === 'error' ? 7000 : 4000,
    );
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!status) {
    return (
      <main className="boot-stage">
        <div className="boot-card">
          <BrandMark size={60} />
          <h1>My Activity</h1>
          {statusPoll.error ? (
            <ErrorState
              title={t('error.title')}
              message={t('error.body')}
              retryLabel={t('common.retry')}
              onRetry={statusPoll.reload}
            />
          ) : (
            <LoadingState label={t('common.loading')} />
          )}
        </div>
      </main>
    );
  }

  const skipToMain = () => {
    mainRef.current?.focus({ preventScroll: false });
    mainRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="app-shell">
      <button type="button" className="skip-link" onClick={skipToMain}>
        {t('common.skipToContent')}
      </button>

      <aside className="side-rail" aria-label={t('nav.label')}>
        <a className="rail-brand" href="#/today" aria-label="My Activity">
          <BrandMark size={48} />
        </a>
        <nav className="rail-nav">
          <NavigationLinks route={route} t={t} variant="rail" />
        </nav>
      </aside>

      <div className="shell-body">
        <header className="top-bar">
          <a className="top-brand" href="#/today" aria-label="My Activity">
            <BrandMark size={34} />
            <span>My Activity</span>
          </a>
          <StatusPill status={status} offline={offline} t={t} />
        </header>

        <main
          id="main-content"
          className="main-content"
          ref={mainRef}
          tabIndex={-1}
        >
          {offline && (
            <div className="offline-banner" role="status">
              <span className="offline-banner__icon">
                <Icon name="cloud_off" size={22} />
              </span>
              <p>{t('offline.banner')}</p>
              <button
                type="button"
                className="banner-action"
                onClick={statusPoll.reload}
                disabled={statusPoll.loading}
              >
                {statusPoll.loading ? t('common.loading') : t('common.retry')}
              </button>
            </div>
          )}

          {route === 'today' && (
            <TodayPage
              status={status}
              offline={offline}
              lang={uiLang}
              t={t}
              onApplySettings={applySettings}
              notify={notify}
            />
          )}
          {route === 'history' && (
            <HistoryPage status={status} lang={uiLang} t={t} />
          )}
          {route === 'limits' && (
            <LimitsPage lang={uiLang} t={t} notify={notify} />
          )}
          {route === 'settings' && (
            <SettingsPage
              status={status}
              lang={uiLang}
              t={t}
              onApplySettings={applySettings}
              notify={notify}
            />
          )}

          <footer className="app-footer">
            <span>{t('brand.tagline')}</span>
            <span>{t('settings.version', { version: status.version })}</span>
          </footer>
        </main>
      </div>

      <nav className="bottom-nav" aria-label={t('nav.label')}>
        <NavigationLinks route={route} t={t} variant="bottom" />
      </nav>

      {toast && (
        <div
          className="toast-region"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <div
            key={toast.id}
            className={`toast toast--${toast.tone}`}
          >
            <Icon
              name={toast.tone === 'error' ? 'error' : 'check_circle'}
              size={22}
            />
            <p>{toast.message}</p>
            <button
              type="button"
              className="toast__close"
              aria-label={t('common.dismiss')}
              onClick={() => setToast(null)}
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
