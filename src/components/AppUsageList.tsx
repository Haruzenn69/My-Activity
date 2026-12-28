import { useState, type CSSProperties } from 'react';
import { Button } from 'material/react';
import type { Translate } from '../i18n';
import {
  appColor,
  appInitial,
  clamp,
  formatDuration,
  type UiLang,
} from '../lib/format';
import { AppIcon } from './AppIcon';
import { EmptyState } from './PageState';

export interface UsageApp {
  appKey: string;
  appName: string;
  appPath: string;
  totalMs: number;
}

interface AppUsageListProps {
  apps: UsageApp[];
  lang: UiLang;
  t: Translate;
  emptyTitle?: string;
  emptyBody?: string;
  /** Grid layout is used in the History day detail. */
  layout?: 'list' | 'grid';
  /** Collapse the list to this many rows and offer a "show all" button. */
  limit?: number;
}

function shareLabel(
  rawPercent: number,
  count: number,
  hasOtherApps: boolean,
): string {
  if (rawPercent > 0 && rawPercent < 1) return '<1';
  const rounded = Math.round(rawPercent);
  return rounded >= 100 && hasOtherApps && count > 1 ? '99+' : String(rounded);
}

export function AppUsageList({
  apps,
  lang,
  t,
  emptyTitle,
  emptyBody,
  layout = 'list',
  limit,
}: AppUsageListProps) {
  const [expanded, setExpanded] = useState(false);

  if (apps.length === 0) {
    return (
      <EmptyState
        icon="bar_chart"
        title={emptyTitle ?? t('today.topEmpty')}
        body={emptyBody}
        compact
      />
    );
  }

  const sorted = [...apps].sort((a, b) => b.totalMs - a.totalMs);
  const totalMs = sorted.reduce((sum, app) => sum + app.totalMs, 0);
  const hasOtherApps = sorted.some((app) => app.totalMs > 0);
  const canCollapse = limit !== undefined && sorted.length > limit;
  const visible =
    canCollapse && !expanded ? sorted.slice(0, limit) : sorted;

  if (layout === 'grid') {
    return (
      <ul className="app-grid" aria-label={t('today.topTitle')}>
        {sorted.map((app) => {
          const rawPercent = totalMs > 0 ? (app.totalMs / totalMs) * 100 : 0;
          const percentLabel = shareLabel(rawPercent, sorted.length, hasOtherApps);
          return (
            <li className="app-tile" key={app.appKey}>
              <AppIcon appKey={app.appKey} appName={app.appName} size="lg" />
              <div className="app-tile__body">
                <span className="app-tile__name" title={app.appPath}>
                  {app.appName}
                </span>
                <span className="app-tile__duration">
                  {formatDuration(app.totalMs, lang)}
                </span>
                <span className="app-tile__share">
                  {t('today.share', { percent: percentLabel })}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <ul className="app-list" aria-label={t('today.topTitle')}>
        {visible.map((app) => {
          const rawPercent = totalMs > 0 ? (app.totalMs / totalMs) * 100 : 0;
          const percentLabel = shareLabel(rawPercent, sorted.length, hasOtherApps);
          const barWidth =
            app.totalMs > 0 ? clamp(rawPercent, 2, 100) : 0;
          const color = appColor(app.appKey);
          const avatarStyle = {
            backgroundColor: color,
            color: 'var(--app-on-color)',
          } satisfies CSSProperties;

          return (
            <li className="app-row" key={app.appKey}>
              <div className="app-row__head">
                <span className="app-identity">
                  <span
                    className="app-avatar"
                    style={avatarStyle}
                    aria-hidden="true"
                  >
                    {appInitial(app.appName)}
                  </span>
                  <span className="app-meta">
                    <span className="app-name">{app.appName}</span>
                    <span className="app-path" title={app.appPath}>
                      {app.appPath}
                    </span>
                  </span>
                </span>
                <span className="app-figures">
                  <span className="app-duration">
                    {formatDuration(app.totalMs, lang)}
                  </span>
                  <span className="app-share">
                    {t('today.share', { percent: percentLabel })}
                  </span>
                </span>
              </div>
              <div className="app-bar" aria-hidden="true">
                <span
                  className="app-bar__fill"
                  style={{ width: `${barWidth}%`, backgroundColor: color }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {canCollapse && (
        <div className="list-more">
          <Button
            variant="text"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? t('today.showLess') : t('today.showAll')}
          </Button>
        </div>
      )}
    </>
  );
}
