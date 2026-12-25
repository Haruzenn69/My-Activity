import { useState } from 'react';
import {
  Button,
  Dialog,
  IconButton,
  Progress,
  Select,
  SelectOption,
  Switch,
  TextField,
} from 'material/react';
import { api, errorCode, type LimitItem, type LimitsResponse } from '../lib/api';
import { describeError, type Translate } from '../i18n';
import {
  appColor,
  appInitial,
  clamp,
  formatDuration,
  splitHoursMinutes,
  type UiLang,
} from '../lib/format';
import { usePoll } from '../lib/usePoll';
import { materialIcon } from '../lib/icons';
import { Icon } from '../components/Icon';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState';

interface LimitsPageProps {
  lang: UiLang;
  t: Translate;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

interface TimeErrors {
  hours: string | null;
  minutes: string | null;
  total: string | null;
  totalMs: number | null;
}

const MIN_LIMIT_MS = 60000;
const MAX_LIMIT_MS = 86400000;

function validateTime(hoursText: string, minutesText: string, t: Translate): TimeErrors {
  let hoursError: string | null = null;
  let minutesError: string | null = null;
  let totalError: string | null = null;
  let totalMs: number | null = null;

  if (!/^\d+$/.test(hoursText)) {
    hoursError = t('limits.errHours');
  } else {
    const hours = Number(hoursText);
    if (!Number.isInteger(hours) || hours < 0 || hours > 24) {
      hoursError = t('limits.errHours');
    }
  }

  if (!/^\d+$/.test(minutesText)) {
    minutesError = t('limits.errMinutes');
  } else {
    const minutes = Number(minutesText);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
      minutesError = t('limits.errMinutes');
    }
  }

  if (!hoursError && !minutesError) {
    const value =
      (Number(hoursText) * 60 + Number(minutesText)) * 60000;
    if (value < MIN_LIMIT_MS) {
      totalError = t('limits.errMin');
    } else if (value > MAX_LIMIT_MS) {
      totalError = t('limits.errMax');
    } else {
      totalMs = value;
    }
  }

  return {
    hours: hoursError,
    minutes: minutesError,
    total: totalError,
    totalMs,
  };
}

export function LimitsPage({ lang, t, notify }: LimitsPageProps) {
  const limitsPoll = usePoll(api.getLimits, 10000, []);
  const data = limitsPoll.data;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [selectedAppKey, setSelectedAppKey] = useState('');
  const [hoursText, setHoursText] = useState('1');
  const [minutesText, setMinutesText] = useState('0');
  const [notifyEnabled, setNotifyEnabled] = useState(true);
  const [formTouched, setFormTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [toggleErrors, setToggleErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<LimitItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const limits = data?.limits ?? [];
  const trackedApps = data?.apps ?? [];
  const limitedKeys = new Set(limits.map((limit) => limit.appKey));
  const availableApps = trackedApps
    .filter((app) => !limitedKeys.has(app.appKey))
    .slice()
    .sort((left, right) => left.appName.localeCompare(right.appName));
  const canAdd = availableApps.length > 0;
  const allLimited = trackedApps.length > 0 && availableApps.length === 0;
  const validation = validateTime(hoursText, minutesText, t);
  const appError =
    editingKey === null && selectedAppKey === '' ? t('limits.errApp') : null;
  const isValid = validation.totalMs !== null && appError === null;
  const previewMs =
    validation.totalMs ?? (validation.hours === null && validation.minutes === null
      ? (Number(hoursText) * 60 + Number(minutesText)) * 60000
      : null);

  const applyResponse = (next: LimitsResponse) => {
    limitsPoll.setData({ limits: next.limits, apps: next.apps });
  };

  const openAdd = () => {
    if (!canAdd) return;
    setEditingKey(null);
    setEditingName('');
    setSelectedAppKey('');
    setHoursText('1');
    setMinutesText('0');
    setNotifyEnabled(true);
    setFormTouched(false);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (limit: LimitItem) => {
    const parts = splitHoursMinutes(limit.dailyLimitMs);
    setEditingKey(limit.appKey);
    setEditingName(limit.appName);
    setSelectedAppKey(limit.appKey);
    setHoursText(String(parts.hours));
    setMinutesText(String(parts.minutes));
    setNotifyEnabled(limit.enabled);
    setFormTouched(false);
    setFormError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
    setFormError(null);
  };

  const handleSave = async () => {
    if (saving || !isValid || validation.totalMs === null) {
      setFormTouched(true);
      return;
    }
    if (editingKey === null && selectedAppKey === '') {
      setFormTouched(true);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const result = await api.saveLimit({
        appKey: editingKey ?? selectedAppKey,
        dailyLimitMs: validation.totalMs,
        enabled: notifyEnabled,
      });
      applyResponse(result);
      const appName =
        result.limits.find(
          (limit) => limit.appKey === (editingKey ?? selectedAppKey),
        )?.appName ??
        editingName ??
        '';
      notify(t('limits.saved', { app: appName }));
      setDialogOpen(false);
    } catch (cause) {
      setFormError(describeError(lang, errorCode(cause)));
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (limit: LimitItem, checked: boolean) => {
    if (togglingKey !== null || deleting) return;
    setTogglingKey(limit.appKey);
    setToggleErrors((current) => {
      const next = { ...current };
      delete next[limit.appKey];
      return next;
    });
    try {
      const result = await api.saveLimit({
        appKey: limit.appKey,
        dailyLimitMs: limit.dailyLimitMs,
        enabled: checked,
      });
      applyResponse(result);
    } catch (cause) {
      const message = describeError(lang, errorCode(cause));
      setToggleErrors((current) => ({ ...current, [limit.appKey]: message }));
      notify(message, 'error');
    } finally {
      setTogglingKey(null);
    }
  };

  const openDelete = (limit: LimitItem) => {
    if (deleting) return;
    setDeleteTarget(limit);
    setDeleteError(null);
  };

  const closeDelete = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await api.deleteLimit(target.appKey);
      applyResponse(result);
      setDeleteTarget(null);
      setToggleErrors((current) => {
        const next = { ...current };
        delete next[target.appKey];
        return next;
      });
      notify(t('limits.deleted', { app: target.appName }));
    } catch (cause) {
      setDeleteError(describeError(lang, errorCode(cause)));
    } finally {
      setDeleting(false);
    }
  };

  const formMessages: string[] = [];
  if (formTouched && appError) formMessages.push(appError);
  if (validation.hours) formMessages.push(validation.hours);
  if (validation.minutes) formMessages.push(validation.minutes);
  if (validation.total) formMessages.push(validation.total);

  return (
    <div className="page limits-page">
      <header className="page-head page-head--with-action">
        <div>
          <p className="eyebrow">{t('nav.limits')}</p>
          <h1>{t('limits.title')}</h1>
          <p className="page-subtitle">{t('limits.subtitle')}</p>
        </div>
        <Button
          variant="filled"
          icon={materialIcon('add', 20)}
          onClick={openAdd}
          disabled={!canAdd || !data}
        >
          {t('limits.add')}
        </Button>
      </header>

      <div className="info-banner" role="note">
        <span className="info-banner__icon" aria-hidden="true">
          <Icon name="info" size={22} />
        </span>
        <p>{t('limits.info')}</p>
      </div>

      {!data && limitsPoll.error ? (
        <ErrorState
          title={t('error.title')}
          message={describeError(lang, limitsPoll.error)}
          retryLabel={t('common.retry')}
          onRetry={limitsPoll.reload}
        />
      ) : !data ? (
        <LoadingState label={t('limits.loading')} />
      ) : (
        <>
          {limitsPoll.error && (
            <div className="stale-note" role="status">
              <Icon name="sync_problem" size={18} />
              <span>{t('offline.stale')}</span>
            </div>
          )}

          {allLimited && (
            <div className="limits-hint" role="status">
              <Icon name="check_circle" size={18} />
              <span>{t('limits.allLimited')}</span>
            </div>
          )}

          {limits.length === 0 ? (
            <EmptyState
              icon="timer"
              title={t('limits.emptyTitle')}
              body={
                trackedApps.length === 0
                  ? t('limits.emptyNoApps')
                  : t('limits.emptyBody')
              }
            >
              {canAdd && (
                <Button
                  variant="tonal"
                  icon={materialIcon('add', 20)}
                  onClick={openAdd}
                >
                  {t('limits.add')}
                </Button>
              )}
            </EmptyState>
          ) : (
            <ul className="limits-list" aria-label={t('limits.title')}>
              {limits.map((limit) => {
                const percent = clamp(
                  (limit.todayMs / limit.dailyLimitMs) * 100,
                  0,
                  100,
                );
                const reached =
                  limit.enabled && limit.todayMs >= limit.dailyLimitMs;
                const rowBusy =
                  togglingKey === limit.appKey ||
                  deleting ||
                  saving ||
                  dialogOpen;
                const disabled = !limit.enabled;
                const cardClass = [
                  'limit-card',
                  disabled ? 'limit-card--disabled' : '',
                  reached ? 'limit-card--reached' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <li key={limit.appKey} className={cardClass}>
                    <div className="limit-card__head">
                      <span
                        className="app-avatar"
                        style={{
                          background: appColor(limit.appKey),
                          color: 'var(--app-on-color)',
                        }}
                        aria-hidden="true"
                      >
                        {appInitial(limit.appName)}
                      </span>
                      <div className="limit-card__title">
                        <h2>{limit.appName}</h2>
                        <p>
                          {t('limits.todayUsage', {
                            used: formatDuration(limit.todayMs, lang),
                            limit: formatDuration(limit.dailyLimitMs, lang),
                          })}
                        </p>
                      </div>
                      <div className="limit-card__badges">
                        {reached && (
                          <span className="badge badge--warning">
                            <Icon name="notifications_active" size={14} />
                            {t('limits.reached')}
                          </span>
                        )}
                        {disabled && (
                          <span className="badge badge--neutral">
                            {t('limits.disabled')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="limit-card__progress">
                      <Progress
                        value={percent}
                        max={100}
                        ariaLabel={t('limits.progressAria', {
                          app: limit.appName,
                          percent: Math.round(percent),
                        })}
                      />
                    </div>

                    <div className="limit-card__controls">
                      <div className="limit-toggle">
                        <Switch
                          checked={limit.enabled}
                          disabled={rowBusy}
                          aria-label={t('limits.enableLabel', {
                            app: limit.appName,
                          })}
                          onChange={(event) =>
                            void toggleEnabled(limit, event.detail.checked)
                          }
                        />
                        <span className="limit-toggle__label" aria-hidden="true">
                          {t('limits.notifySwitch')}
                        </span>
                      </div>
                      <div className="limit-card__actions">
                        <IconButton
                          variant="outlined"
                          icon={materialIcon('edit', 20)}
                          ariaLabel={t('limits.edit', { app: limit.appName })}
                          disabled={rowBusy}
                          onClick={() => openEdit(limit)}
                        />
                        <IconButton
                          variant="outlined"
                          className="danger-icon-button"
                          icon={materialIcon('delete', 20)}
                          ariaLabel={t('limits.delete', { app: limit.appName })}
                          disabled={rowBusy}
                          onClick={() => openDelete(limit)}
                        />
                      </div>
                    </div>

                    {toggleErrors[limit.appKey] && (
                      <p className="inline-error" role="alert">
                        {toggleErrors[limit.appKey]}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <Dialog
        open={dialogOpen}
        headline={
          editingKey === null ? t('limits.dialogAdd') : t('limits.dialogEdit')
        }
        onClose={closeDialog}
        noCloseOnScrimClick={saving}
        noCloseOnEscape={saving}
        actions={
          <>
            <Button variant="text" disabled={saving} onClick={closeDialog}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="filled"
              icon={materialIcon(saving ? 'hourglass_top' : 'check', 20)}
              disabled={saving || !isValid}
              loading={saving}
              onClick={() => void handleSave()}
            >
              {saving ? t('common.saving') : t('common.save')}
            </Button>
          </>
        }
      >
        <p className="dialog-intro">{t('limits.dialogIntro')}</p>
        {editingKey === null ? (
          <div className="form-field">
            <Select
              label={t('limits.appLabel')}
              value={selectedAppKey}
              disabled={saving}
              required
              error={formTouched && appError !== null}
              supportingText={formTouched && appError ? appError : undefined}
              onChange={(event) => {
                setSelectedAppKey(event.detail.value ?? '');
                setFormTouched(true);
                setFormError(null);
              }}
            >
              <SelectOption
                value=""
                label={t('limits.chooseApp')}
                disabled
              />
              {availableApps.map((app) => (
                <SelectOption
                  key={app.appKey}
                  value={app.appKey}
                  label={app.appName}
                />
              ))}
            </Select>
          </div>
        ) : (
          <div className="limit-app-fixed">
            <span className="limit-app-fixed__label">
              {t('limits.appLabel')}
            </span>
            <div className="limit-app-fixed__value">
              <span
                className="app-avatar"
                style={{
                  background: appColor(editingKey),
                  color: 'var(--app-on-color)',
                }}
                aria-hidden="true"
              >
                {appInitial(editingName)}
              </span>
              <strong>{editingName}</strong>
            </div>
            <p>{t('limits.appFixed')}</p>
          </div>
        )}

        <div className="time-fields">
          <div className="form-field">
            <TextField
              label={t('limits.hours')}
              type="text"
              inputMode="numeric"
              maxlength={2}
              value={hoursText}
              disabled={saving}
              error={formTouched && validation.hours !== null}
              supportingText={
                formTouched && validation.hours ? validation.hours : undefined
              }
              onInput={(event) => {
                setHoursText(event.detail.value);
                setFormTouched(true);
                setFormError(null);
              }}
            />
          </div>
          <div className="form-field">
            <TextField
              label={t('limits.minutes')}
              type="text"
              inputMode="numeric"
              maxlength={2}
              value={minutesText}
              disabled={saving}
              error={formTouched && validation.minutes !== null}
              supportingText={
                formTouched && validation.minutes
                  ? validation.minutes
                  : undefined
              }
              onInput={(event) => {
                setMinutesText(event.detail.value);
                setFormTouched(true);
                setFormError(null);
              }}
            />
          </div>
        </div>

        <p className="limit-preview" aria-live="polite">
          {previewMs !== null && previewMs >= MIN_LIMIT_MS
            ? t('limits.dailyTotal', {
                duration: formatDuration(previewMs, lang),
              })
            : t('limits.dailyTotal', { duration: '...' })}
        </p>

        {formTouched && formMessages.length > 0 && (
          <p className="form-error" role="alert">
            {formMessages[0]}
          </p>
        )}

        <div className="dialog-switch">
          <Switch
            checked={notifyEnabled}
            disabled={saving}
            aria-label={t('limits.notifyLabel')}
            onChange={(event) => setNotifyEnabled(event.detail.checked)}
          />
          <span>{t('limits.notifyLabel')}</span>
        </div>

        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        headline={t('limits.deleteTitle')}
        onClose={closeDelete}
        noCloseOnScrimClick={deleting}
        noCloseOnEscape={deleting}
        actions={
          <>
            <Button variant="text" disabled={deleting} onClick={closeDelete}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="filled"
              className="danger-button"
              icon={materialIcon('delete', 20)}
              disabled={deleting}
              loading={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting ? t('limits.deleting') : t('limits.deleteConfirm')}
            </Button>
          </>
        }
      >
        <p className="dialog-body">
          {t('limits.deleteBody', { app: deleteTarget?.appName ?? '' })}
        </p>
        {deleteError && (
          <p className="form-error" role="alert">
            {deleteError}
          </p>
        )}
      </Dialog>
    </div>
  );
}
