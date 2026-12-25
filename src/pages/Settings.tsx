import { useState } from 'react';
import { Button, Select, SelectOption, Switch } from 'material/react';
import {
  api,
  errorCode,
  type LanguageSetting,
  type SettingsPatch,
  type SettingsResponse,
  type StatusResponse,
} from '../lib/api';
import { describeError, type Translate } from '../i18n';
import { formatDuration, type UiLang } from '../lib/format';
import { materialIcon } from '../lib/icons';
import { BrandMark } from '../components/BrandMark';
import { Icon } from '../components/Icon';

interface SettingsPageProps {
  status: StatusResponse;
  lang: UiLang;
  t: Translate;
  onApplySettings: (next: SettingsResponse) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

interface InlineError {
  key: string;
  message: string;
}

const IDLE_OPTIONS = [60, 120, 300, 600, 900, 1800, 3600];
const RETENTION_OPTIONS = [7, 30, 90, 180, 365];
const LANGUAGES: LanguageSetting[] = ['auto', 'id', 'en'];

function idleLabel(seconds: number, t: Translate, lang: UiLang): string {
  if (seconds === 3600) return t('settings.hourOption');
  if (seconds % 60 === 0) {
    return t('settings.minutesOption', { n: seconds / 60 });
  }
  return formatDuration(seconds * 1000, lang);
}

function settingHintKey(setting: keyof SettingsResponse): string {
  switch (setting) {
    case 'paused':
      return 'pause';
    case 'idleThresholdS':
      return 'idle';
    case 'language':
      return 'language';
    case 'retentionDays':
      return 'storage';
    case 'autostart':
      return 'startup';
  }
}

export function SettingsPage({
  status,
  lang,
  t,
  onApplySettings,
  notify,
}: SettingsPageProps) {
  const [pending, setPending] = useState<keyof SettingsResponse | null>(null);
  const [inlineError, setInlineError] = useState<InlineError | null>(null);
  const [openingFolder, setOpeningFolder] = useState(false);
  const busy = pending !== null || openingFolder;

  const applyPatch = async (
    setting: keyof SettingsResponse,
    patch: SettingsPatch,
  ) => {
    if (busy) return;
    setPending(setting);
    setInlineError(null);
    try {
      const result = await api.patchSettings(patch);
      onApplySettings(result);
      notify(t('settings.saved'));
    } catch (cause) {
      const message = describeError(lang, errorCode(cause));
      setInlineError({ key: settingHintKey(setting), message });
      notify(message, 'error');
    } finally {
      setPending(null);
    }
  };

  const handleOpenFolder = async () => {
    if (busy) return;
    setOpeningFolder(true);
    setInlineError(null);
    try {
      await api.openDataFolder();
      notify(t('settings.folderOpened'));
    } catch (cause) {
      const message = describeError(lang, errorCode(cause));
      setInlineError({ key: 'folder', message });
      notify(message, 'error');
    } finally {
      setOpeningFolder(false);
    }
  };

  const errorFor = (key: string) =>
    inlineError?.key === key ? (
      <p className="inline-error" role="alert">
        {inlineError.message}
      </p>
    ) : null;

  const idleValues = IDLE_OPTIONS.includes(status.idleThresholdS)
    ? IDLE_OPTIONS
    : [...IDLE_OPTIONS, status.idleThresholdS].sort((left, right) => left - right);
  const retentionValues = RETENTION_OPTIONS.includes(status.retentionDays)
    ? RETENTION_OPTIONS
    : [...RETENTION_OPTIONS, status.retentionDays].sort(
        (left, right) => left - right,
      );
  const autostartHint = !status.autostart.supported
    ? t('settings.autostartHintDev')
    : status.autostart.enabled
      ? t('settings.autostartHintOn')
      : t('settings.autostartHintOff');

  return (
    <div className="page settings-page">
      <header className="page-head">
        <p className="eyebrow">{t('nav.settings')}</p>
        <h1>{t('settings.title')}</h1>
        <p className="page-subtitle">{t('settings.subtitle')}</p>
      </header>

      <div className="settings-grid" aria-busy={busy}>
        <section className="panel settings-card" aria-labelledby="settings-tracking-title">
          <div className="settings-card__head">
            <span className="settings-card__icon" aria-hidden="true">
              <Icon name="history_toggle_off" size={22} />
            </span>
            <h2 id="settings-tracking-title">{t('settings.sectionTracking')}</h2>
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <h3>{t('settings.pauseLabel')}</h3>
              <p id="setting-pause-hint">{t('settings.pauseHint')}</p>
            </div>
            <Switch
              checked={status.paused}
              disabled={busy}
              aria-label={t('settings.pauseLabel')}
              aria-describedby="setting-pause-hint"
              onChange={(event) => {
                setInlineError(null);
                void applyPatch('paused', { paused: event.detail.checked });
              }}
            />
          </div>
          {errorFor('pause')}
        </section>

        <section className="panel settings-card" aria-labelledby="settings-idle-title">
          <div className="settings-card__head">
            <span className="settings-card__icon" aria-hidden="true">
              <Icon name="hourglass_empty" size={22} />
            </span>
            <h2 id="settings-idle-title">{t('settings.sectionIdle')}</h2>
          </div>
          <div className="setting-stack">
            <Select
              label={t('settings.idleLabel')}
              value={String(status.idleThresholdS)}
              disabled={busy}
              aria-describedby="setting-idle-hint"
              onChange={(event) => {
                const next = Number(event.detail.value);
                if (Number.isFinite(next) && next > 0) {
                  setInlineError(null);
                  void applyPatch('idleThresholdS', { idleThresholdS: next });
                }
              }}
            >
              {idleValues.map((seconds) => (
                <SelectOption
                  key={seconds}
                  value={String(seconds)}
                  label={idleLabel(seconds, t, lang)}
                />
              ))}
            </Select>
            <p className="setting-hint" id="setting-idle-hint">
              {t('settings.idleHint')}
            </p>
          </div>
          {errorFor('idle')}
        </section>

        <section className="panel settings-card" aria-labelledby="settings-language-title">
          <div className="settings-card__head">
            <span className="settings-card__icon" aria-hidden="true">
              <Icon name="translate" size={22} />
            </span>
            <h2 id="settings-language-title">{t('settings.sectionLanguage')}</h2>
          </div>
          <div className="setting-stack">
            <Select
              label={t('settings.languageLabel')}
              value={status.language}
              disabled={busy}
              aria-describedby="setting-language-hint"
              onChange={(event) => {
                const next = event.detail.value as LanguageSetting;
                if (LANGUAGES.includes(next)) {
                  setInlineError(null);
                  void applyPatch('language', { language: next });
                }
              }}
            >
              <SelectOption value="auto" label={t('settings.langAuto')} />
              <SelectOption value="id" label={t('settings.langId')} />
              <SelectOption value="en" label={t('settings.langEn')} />
            </Select>
            <p className="setting-hint" id="setting-language-hint">
              {t('settings.langHint')}
            </p>
          </div>
          {errorFor('language')}
        </section>

        <section className="panel settings-card" aria-labelledby="settings-storage-title">
          <div className="settings-card__head">
            <span className="settings-card__icon" aria-hidden="true">
              <Icon name="inventory_2" size={22} />
            </span>
            <h2 id="settings-storage-title">{t('settings.sectionStorage')}</h2>
          </div>
          <div className="setting-stack">
            <Select
              label={t('settings.retentionLabel')}
              value={String(status.retentionDays)}
              disabled={busy}
              aria-describedby="setting-storage-hint"
              onChange={(event) => {
                const next = Number(event.detail.value);
                if (Number.isFinite(next) && next > 0) {
                  setInlineError(null);
                  void applyPatch('retentionDays', { retentionDays: next });
                }
              }}
            >
              {retentionValues.map((days) => (
                <SelectOption
                  key={days}
                  value={String(days)}
                  label={t('settings.retentionDays', { n: days })}
                />
              ))}
            </Select>
            <p className="setting-hint" id="setting-storage-hint">
              {t('settings.retentionHint', { days: status.retentionDays })}
            </p>
          </div>
          <div className="setting-folder">
            <div className="setting-copy">
              <p>{t('settings.folderHint')}</p>
            </div>
            <Button
              variant="tonal"
              icon={materialIcon('folder_open', 20)}
              loading={openingFolder}
              disabled={busy}
              onClick={() => void handleOpenFolder()}
            >
              {openingFolder
                ? t('settings.folderOpening')
                : t('settings.openFolder')}
            </Button>
          </div>
          {errorFor('storage')}
          {errorFor('folder')}
        </section>

        <section className="panel settings-card" aria-labelledby="settings-startup-title">
          <div className="settings-card__head">
            <span className="settings-card__icon" aria-hidden="true">
              <Icon name="rocket_launch" size={22} />
            </span>
            <h2 id="settings-startup-title">{t('settings.sectionStartup')}</h2>
          </div>
          <div className="setting-row">
            <div className="setting-copy">
              <h3>{t('settings.autostartLabel')}</h3>
              <p id="setting-startup-hint">{autostartHint}</p>
            </div>
            <Switch
              checked={status.autostart.enabled}
              disabled={busy || !status.autostart.supported}
              aria-label={t('settings.autostartLabel')}
              aria-describedby="setting-startup-hint"
              onChange={(event) => {
                setInlineError(null);
                void applyPatch('autostart', {
                  autostart: event.detail.checked,
                });
              }}
            />
          </div>
          {errorFor('startup')}
        </section>

        <section className="panel settings-card settings-card--about" aria-labelledby="settings-about-title">
          <div className="settings-card__head">
            <span className="settings-card__icon" aria-hidden="true">
              <Icon name="info" size={22} />
            </span>
            <h2 id="settings-about-title">{t('settings.sectionAbout')}</h2>
          </div>
          <div className="about-app">
            <BrandMark size={60} />
            <div>
              <p className="about-app__name">My Activity</p>
              <p className="about-app__version">
                {t('settings.version', { version: status.version })}
              </p>
            </div>
          </div>
          <p className="setting-hint">{t('settings.aboutBody')}</p>
        </section>
      </div>
    </div>
  );
}
