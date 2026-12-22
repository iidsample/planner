import { useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { CALENDAR_COLORS } from '../lib/colors';
import { isDesktop, isNativeMobile, platformName } from '../lib/platform';
import { normalizeFolder } from '../lib/koofr';
import { parseSyncDoc } from '../lib/merge';
import { addCalendar, data, exportDoc, importDoc, removeCalendar, updateCalendar } from '../state/data';
import { settings, updateKoofr, updateSettings } from '../state/settings';
import { cooldownActive, syncNow } from '../state/syncManager';
import { fmtTime } from '../lib/date';
import { feedsAvailable, refreshCalendars } from '../state/calendarManager';
import { ui } from '../state/ui';
import { useCalendars, useNow } from '../state/hooks';
import { fmtAgo } from './Sidebar';
import { IconAlert, IconCheck, IconRefresh, IconTrash } from './Icons';
import { MOD } from '../lib/shortcuts';
import { APPEARANCES } from '../lib/appearance';

export function SettingsView() {
  return (
    <div className="view settings">
      <header className="view-header drag-region">
        <h1>Settings</h1>
      </header>
      <div className="settings-scroll">
        <div className="settings-inner">
          <KoofrSection />
          <CalendarsSection />
          <PreferencesSection />
          <DataSection />
          <p className="muted small about">
            Planner · {platformName === 'desktop' ? 'Mac app' : platformName === 'android' ? 'Android app' : 'Web'} · your data lives on this device
            {settings.get().koofr.enabled ? ' and in your Koofr' : ''}.
          </p>
        </div>
      </div>
    </div>
  );
}

function KoofrSection() {
  const koofr = useStore(settings, (s) => s.koofr);
  const sync = useStore(ui, (s) => s.sync);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  useNow(15000); // re-enable the button when a Koofr cool-down ends
  const cooling = cooldownActive(koofr);

  const test = async () => {
    setBusy(true);
    updateKoofr({ enabled: true });
    await syncNow(true);
    setBusy(false);
  };

  return (
    <section className="card settings-card">
      <div className="settings-card-head">
        <div>
          <h2>Koofr sync</h2>
          <p className="muted">Keeps tasks and calendars in step across your Mac, Android phone and browser. Data is stored as one file in your Koofr.</p>
        </div>
        <label className="switch">
          <input type="checkbox" checked={koofr.enabled} onChange={(e) => updateKoofr({ enabled: e.target.checked })} />
          <span />
        </label>
      </div>

      <div className="form-grid">
        <label>
          <span>Koofr email</span>
          <input className="input" type="email" autoComplete="username" value={koofr.email} onChange={(e) => updateKoofr({ email: e.target.value })} placeholder="you@example.com" />
        </label>
        <label>
          <span>
            App password{' '}
            <a href="https://app.koofr.net/app/admin/preferences/password" target="_blank" rel="noreferrer">
              create one
            </a>
          </span>
          <div className="input-with-btn">
            <input
              className="input"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              value={koofr.password}
              onChange={(e) => updateKoofr({ password: e.target.value })}
              placeholder="xxxx xxxx xxxx xxxx"
            />
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setShowPw(!showPw)}>
              {showPw ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
        <label>
          <span>Folder in Koofr</span>
          <input className="input" value={koofr.folder} onChange={(e) => updateKoofr({ folder: e.target.value })} placeholder="Planner" />
        </label>
      </div>
      <p className="muted small">
        Use an <b>app password</b> (Koofr → Preferences → Passwords), not your main password. File: <code>{normalizeFolder(koofr.folder)}/planner.json</code>
      </p>

      <div className="settings-actions">
        <button className="btn btn-primary" disabled={busy || cooling || !koofr.email || !koofr.password} onClick={test}>
          {busy ? <IconRefresh size={16} className="spin" /> : <IconRefresh size={16} />}{' '}
          {cooling ? `Try again at ${fmtTime(new Date(koofr.cooldownUntil!))}` : koofr.enabled && koofr.verified ? 'Sync now' : 'Connect & sync'}
        </button>
        <SyncLine />
      </div>
      {sync.state === 'error' && (
        <div className="callout is-error">
          <IconAlert size={16} /> {sync.message}
        </div>
      )}
    </section>
  );
}

function SyncLine() {
  const sync = useStore(ui, (s) => s.sync);
  if (sync.state === 'off') return <span className="muted small">Sync is off</span>;
  if (sync.state === 'syncing') return <span className="muted small">Syncing…</span>;
  if (sync.state === 'ok')
    return (
      <span className="ok small">
        <IconCheck size={14} /> Synced {fmtAgo(sync.lastSync)}
      </span>
    );
  if (sync.state === 'error') return <span className="err small">Last sync failed</span>;
  return <span className="muted small">Ready</span>;
}

function CalendarsSection() {
  const calendars = useCalendars();
  const events = useStore(data, (s) => s.events);
  const errors = useStore(ui, (s) => s.calendarErrors);
  const checked = useStore(ui, (s) => s.calendarChecked);
  const refreshing = useStore(ui, (s) => s.refreshing);
  const proxy = useStore(settings, (s) => s.icsProxy);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [color, setColor] = useState(CALENDAR_COLORS[0]);
  const canFetch = feedsAvailable();

  const add = () => {
    if (!url.trim()) return;
    const cal = addCalendar({ name: name.trim() || 'Google Calendar', url: url.trim(), color });
    setName('');
    setUrl('');
    setColor(CALENDAR_COLORS[(calendars.length + 1) % CALENDAR_COLORS.length]);
    void refreshCalendars(true, cal.id);
  };

  return (
    <section className="card settings-card">
      <div className="settings-card-head">
        <div>
          <h2>Google Calendar</h2>
          <p className="muted">Import calendars read-only so events show next to your tasks. Calendars you add here sync to your other devices through Koofr.</p>
        </div>
        {calendars.length > 0 && canFetch && (
          <button className="btn btn-ghost" onClick={() => void refreshCalendars(true)} disabled={refreshing}>
            <IconRefresh size={16} className={refreshing ? 'spin' : ''} /> Refresh
          </button>
        )}
      </div>

      {calendars.length > 0 && (
        <div className="cal-list">
          {calendars.map((c) => {
            const cache = events[c.id];
            const err = errors[c.id];
            return (
              <div key={c.id} className="cal-item">
                <label className="cal-color" style={{ background: c.color }}>
                  <input type="checkbox" checked={c.enabled} onChange={(e) => updateCalendar(c.id, { enabled: e.target.checked })} aria-label={`Show ${c.name}`} />
                  {c.enabled && <IconCheck size={13} strokeWidth={3} />}
                </label>
                <div className="cal-info">
                  <input className="cal-name" value={c.name} onChange={(e) => updateCalendar(c.id, { name: e.target.value })} aria-label="Calendar name" />
                  <div className={`small ${err ? 'err' : 'muted'}`}>
                    {err ? err : cache ? `${cache.events.length} events · updated ${fmtAgo(Math.max(cache.fetchedAt, checked[c.id] ?? 0))}` : canFetch ? 'Not loaded yet' : 'Waiting for your Mac or phone to load it'}
                  </div>
                </div>
                <div className="cal-colors">
                  {CALENDAR_COLORS.slice(0, 6).map((col) => (
                    <button key={col} className={`swatch tiny ${c.color === col ? 'is-on' : ''}`} style={{ background: col }} onClick={() => updateCalendar(c.id, { color: col })} aria-label="Color" />
                  ))}
                </div>
                <button className="icon-btn" onClick={() => confirm(`Remove “${c.name}”? Its events disappear from Planner (Google is not changed).`) && removeCalendar(c.id)} aria-label="Remove calendar">
                  <IconTrash size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="add-cal">
        <div className="form-grid">
          <label>
            <span>Name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Work, Personal…" />
          </label>
          <label className="span-2">
            <span>Secret address in iCal format</span>
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/private-…/basic.ics" />
          </label>
        </div>
        <div className="settings-actions">
          <div className="swatches">
            {CALENDAR_COLORS.map((c) => (
              <button key={c} className={`swatch ${color === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label="Color" />
            ))}
          </div>
          <span className="spacer" />
          <button className="btn btn-primary" disabled={!url.trim()} onClick={add}>
            Add calendar
          </button>
        </div>
      </div>

      <details className="howto">
        <summary>Where do I find the secret address?</summary>
        <ol>
          <li>
            Open <a href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noreferrer">Google Calendar settings</a> in a browser.
          </li>
          <li>On the left, under “Settings for my calendars”, click the calendar.</li>
          <li>Scroll to “Integrate calendar” and copy <b>Secret address in iCal format</b>.</li>
          <li>Paste it above. Repeat for each calendar you want (work, family, holidays…).</li>
        </ol>
        <p className="muted small">The secret address gives read-only access. Treat it like a password. You can reset it in Google at any time.</p>
      </details>

      {!canFetch && (
        <div className="callout">
          <IconAlert size={16} />
          <div>
            Browsers can't download Google calendar feeds directly. In the web version, events come from your Mac or Android app through Koofr sync. Alternatively, set a CORS proxy below.
            <label className="proxy-field">
              <span className="small">CORS proxy (optional, use <code>{'{url}'}</code> as placeholder)</span>
              <input className="input" value={proxy} onChange={(e) => updateSettings({ icsProxy: e.target.value })} placeholder="https://my-proxy.example.workers.dev/?url={url}" />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}

function PreferencesSection() {
  const s = useStore(settings, (x) => x);
  return (
    <section className="card settings-card">
      <h2>Preferences</h2>
      <div className="pref-row">
        <span className="pref-label">Appearance</span>
        <div className="segmented" role="radiogroup" aria-label="Appearance">
          {APPEARANCES.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={s.appearance === a.id} className={s.appearance === a.id ? 'is-on' : ''} onClick={() => updateSettings({ appearance: a.id })}>
              {a.label}
            </button>
          ))}
        </div>
        <span className="muted small">Saved on this device only.</span>
      </div>
      <div className="form-grid">
        <label>
          <span>Week starts on</span>
          <select className="input" value={s.weekStartsOn} onChange={(e) => updateSettings({ weekStartsOn: Number(e.target.value) as 0 | 1 | 6 })}>
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
            <option value={6}>Saturday</option>
          </select>
        </label>
        <label>
          <span>Default task length</span>
          <select className="input" value={s.defaultDuration} onChange={(e) => updateSettings({ defaultDuration: Number(e.target.value) })}>
            {[15, 30, 45, 60, 90].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Calendar scrolls to</span>
          <select className="input" value={s.dayStartHour} onChange={(e) => updateSettings({ dayStartHour: Number(e.target.value) })}>
            {Array.from({ length: 13 }, (_, h) => h + 4).map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}

function DataSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');

  const doExport = async () => {
    const name = `planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const save = window.plannerNative?.saveFile;
    if (save) {
      if (await save(name, JSON.stringify(exportDoc(), null, 2))) setMsg('Backup saved.');
      return;
    }
    const blob = new Blob([JSON.stringify(exportDoc(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const doImport = async (file: File) => {
    try {
      importDoc(parseSyncDoc(await file.text()));
      setMsg('Imported. Items were merged with what you already had.');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <section className="card settings-card">
      <h2>Backup</h2>
      <p className="muted">Export everything to a JSON file, or merge a backup back in.{isNativeMobile ? ' (Export is available in the Mac and web versions.)' : ''}</p>
      <div className="settings-actions">
        {!isNativeMobile && (
          <button className="btn btn-ghost" onClick={doExport}>
            Export JSON
          </button>
        )}
        <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
          Import JSON
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <span className="small muted">{msg}</span>}
      </div>
      {isDesktop && <p className="muted small">{`Shortcuts: ${MOD}N new task, ${MOD}P planner, ${MOD}K calendar, ${MOD}T tasks, ${MOD}, settings, ${MOD}\\ hide or show the sidebar, T for today, ← → to move between days. In Tasks: ${MOD}← ${MOD}→ switch tabs, ${MOD}1–${MOD}4 jump to a tab. In the calendar: ${MOD}← ${MOD}→ switch views, or D day, X 3 days, W week, M month.`}</p>}
    </section>
  );
}
