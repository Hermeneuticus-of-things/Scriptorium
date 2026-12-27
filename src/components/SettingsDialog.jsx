import { LANG_NAMES } from '../lib/lookups.js';
import ServicesPanel from './ServicesPanel.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, LOOK_DEFAULTS, normalizeLook } from '../lib/settingsDefaults.js';
import AppearancePane from './AppearancePane.jsx';
import { colorFor, newMachineId } from '../lib/team.js';
import { listsFor, profileId } from '../lib/editorial.js';
import { t, LANGUAGES } from '../lib/i18n.js';
import AI_PRESETS from '../../lib/aiPresets.json';
import { DEFAULT_SCOPE, toggleScope } from '../lib/researchChat.js';

// Research sources the AI may use (moved here from the Research panel, AI isolation 2026-10-27).
// Same per-project storage key the panel reads; the panel is told through a window event.
const SCOPE_KEY = (dir) => `pneuma-research-scope:${dir}`;
const readScope = (dir) => {
  try {
    const v = dir && localStorage.getItem(SCOPE_KEY(dir));
    return v ? JSON.parse(v) : DEFAULT_SCOPE;
  } catch {
    return DEFAULT_SCOPE;
  }
};

// Base URL is editable only for local / custom servers; cloud presets use their fixed URL.
const EDITABLE_URL = new Set(['ollama', 'lmstudio', 'custom']);

const TABS = ['general', 'appearance', 'behaviors', 'corrections', 'editing', 'editorial', 'sharing', 'backup', 'keyboard', 'ai', 'services', 'accounts', 'language'];
const TAB_FALLBACK = { sharing: 'Partajare' };
const tabLabel = (k) => {
  const v = t(`set.tab.${k}`);
  return !v || v === `set.tab.${k}` ? TAB_FALLBACK[k] || k : v;
};

// aiOnly: the AI settings dialog (AI › Setări AI…), the single door to AI settings. The general
// Settings dialog never shows the AI tab.
// PROGRAM settings reorg 2026-10-27: this dialog holds only PROGRAM settings (+ the AI dialog's own per-project AI
// items). Book targets and the I-REP editorial profile moved to Proiect › Setările proiectului… (onProjectSettings).
// Owner decision 2026-10-27: this dialog (aiOnly) is now ONLY "Setari AI program". The book's AI settings
// (own AI rules, what the AI may use, MCP for the project) moved to AI > Setari AI proiect...
// (ProjectAiSettingsDialog). Their old code below is kept, hidden behind this flag (not deleted).
const PROJECT_AI_IN_PROGRAM_DIALOG = false;

import LiveSettings from './LiveSettings.jsx';
import {SettingsSearch,useSettingTarget} from './SettingsSearch.jsx';
import {settingsRows} from '../lib/settingsSearch.js';
export default function SettingsDialog({ api, speechReady = { speechify: false, stt: false }, settings, project, dir, onProjectChange, onSaved, onError, onShortcuts, onCheckUpdates, onProjectSettings, onProjectAi, onClose, initialTab, initialTarget, onSearchNavigate, aiOnly = false }) {
  const init = { ...DEFAULT_SETTINGS, ...settings };
  const [focusTarget,setFocusTarget]=useState(initialTarget); const paneRef=useRef(null);
  const [dirty, setDirty] = useState(false); // Esc / click outside asks before throwing edits away
  const [tab, setTab] = useState(() => (aiOnly ? 'ai' : TABS.includes(initialTab) && initialTab !== 'ai' ? initialTab : 'general'));
  useSettingTarget(paneRef,focusTarget,tab);
  const [aiScope, setAiScope] = useState(() => readScope(dir));
  const [s, setS] = useState({
    ...Object.fromEntries(Object.keys(LOOK_DEFAULTS).map((k) => [k, init[k] ?? LOOK_DEFAULTS[k]])),
    savedThemes: init.savedThemes || [],
    language: init.language,
    reopenLastProject: init.reopenLastProject !== false,
    autoUpdateCheck: init.autoUpdateCheck !== false,
    autosaveSec: init.autosaveSec,
    checkUpdates: Boolean(init.checkUpdates),
    theme: init.theme || 'system',
    uiStyle: init.uiStyle || 'classic',
    editorFont: init.editorFont,
    fontSize: init.fontSize || 18,
    lineHeight: init.lineHeight,
    pageWidth: init.pageWidth,
    binderFontSize: init.binderFontSize,
    accentColor: init.accentColor || '',
    commentColor: init.commentColor || '',
    revisionColors: [0, 1, 2, 3, 4].map((i) => (init.revisionColors || [])[i] || DEFAULT_SETTINGS.revisionColors[i]),
    binderEnter: init.binderEnter,
    binderDoubleClick: init.binderDoubleClick,
    typewriter: Boolean(init.typewriter),
    smartQuotes: init.smartQuotes !== false,
    smartDashes: init.smartDashes !== false,
    smartEllipsis: init.smartEllipsis !== false,
    smartFractions: Boolean(init.smartFractions),
    autoCapitalize: Boolean(init.autoCapitalize),
    spellLanguages: (init.spellLanguages || []).join(', '),
    autoReplacements: (init.autoReplacements || []).map((r) => ({ ...r })),
    paragraphIndentCm: init.paragraphIndentCm ?? 0.7,
    paragraphSpacing: init.paragraphSpacing,
    defaultView: init.defaultView,
    showInvisibles: Boolean(init.showInvisibles),
    autoBacklinks: Boolean(init.autoBacklinks),
    aiEnabled: init.aiEnabled !== false,
    backupOnClose: init.backupOnClose !== false,
    backupOnOpen: Boolean(init.backupOnOpen),
    snapshotOnSave: Boolean(init.snapshotOnSave),
    backupOnSave: Boolean(init.backupOnSave),
    backupDateName: init.backupDateName !== false,
    backupZip: init.backupZip !== false,
    backupEveryMin: init.backupEveryMin || 0,
    backupKeep: init.backupKeep || 5,
    backupDir: init.backupDir || '',
    backupToDir: init.backupToDir || '',
    teamName: init.team?.name || '',
    dtedPath: init.dtedPath || '',
    dtedModel: init.dtedModel || 'auto',
    dtedTerms: init.dtedTerms || '',
    dtedTimestamps: init.dtedTimestamps !== false,
    dtedAutoUpdate: init.dtedAutoUpdate !== false,
    speechEngine: init.speechEngine || 'local',
    teamColor: init.team?.color || '',
    // Keys that had no UI before 2026-10-27 (inventory #143-148); same keys, same defaults as the code that reads them.
    authorName: init.authorName || '',
    grammarLanguage: init.grammarLanguage || 'auto',
    aiTimeoutSec: Number(init.aiTimeoutSec) || 300,
    speechAutoInstall: init.speechAutoInstall !== false,
    scratchShortcut: init.scratchShortcut !== false,
    // B7: also set in the Scratchpad window (dual on purpose, like B6).
    scratchOnTop: init.scratchOnTop !== false,
    scratchFolder: init.scratchFolder || '',
    dtedLanguage: init.dtedLanguage || 'ro',
    mergeSeparator: init.mergeSeparator || 'asterisks',
    mergeSeparatorCustom: init.mergeSeparatorCustom || '',
  });
  const set = (k) => (e) => {
    const v = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setS((p) => ({ ...p, [k]: v }));
  };
  const [ai, setAi] = useState(() => {
    const provider = AI_PRESETS[init.aiProvider] ? init.aiProvider : 'anthropic';
    return { provider, model: init.aiModel || '', baseUrl: init.aiBaseUrl || '', notebookLmUrl: init.notebookLmUrl || '', notebookLmNotebook: init.notebookLmNotebook || '', notebookLmServer: init.notebookLmServer || '', translateFrom: init.translateFrom || 'auto', translateTo: init.translateTo || 'ro' };
  });
  const [aiKeys, setAiKeys] = useState({}); // provider -> key typed in this session (never read back)
  const [hasKeys, setHasKeys] = useState(() => ({ ...(init.hasKeys || {}), ...(init.hasKeys ? {} : { anthropic: Boolean(init.hasApiKey) }) }));
  const [aiTest, setAiTest] = useState(null);
  const [dtedCheck, setDtedCheck] = useState('');
  const [dtedState, setDtedState] = useState(null); // {model, model_folosit, modele} after Verifică
  const [dtedUpd, setDtedUpd] = useState(null); // update D&TED: {phase, msg, info, pct}
  // Update D&TED (docs/DTED.md §8): manual check + install with progress (the events come on dted:event).
  const checkDtedUpdate = async () => {
    setDtedUpd({ phase: 'check', msg: t('ui.dted.update_caut') });
    try {
      const info = await api.dtedCheckUpdate();
      if (info.newer && info.asset) setDtedUpd({ phase: 'found', info, msg: t('ui.dted.update_noua', { v: info.latest, c: info.current || '—' }) });
      else setDtedUpd({ phase: 'ok', msg: t('ui.dted.update_zi', { v: info.latest || info.current || '—' }) });
    } catch (err) {
      setDtedUpd({ phase: 'error', msg: String(err.message || err) });
    }
  };
  const installDtedUpdate = async (info) => {
    setDtedUpd((p) => ({ ...p, phase: 'download', pct: 0, msg: t('ui.dted.update_descarc') }));
    try {
      const r = await api.dtedInstallUpdate(info);
      setDtedUpd({ phase: 'done', msg: t('ui.dted.update_gata', { v: r.version }) });
    } catch (err) {
      setDtedUpd({ phase: 'error', msg: t('ui.dted.update_esec', { err: String(err.message || err) }) });
    }
  };
  useEffect(() => {
    if (!api.onDtedEvent) return undefined;
    const off = api.onDtedEvent((ev) => {
      if (ev?.ev === 'update_progres') setDtedUpd((p) => (p && p.phase === 'download' ? { ...p, pct: ev.total ? Math.round((ev.primit / ev.total) * 100) : 0 } : p));
    });
    return off;
  }, [api]);
  // Saves the D&TED path first, so the check uses what was typed.
  // Verifică and the model list act on the engine at once; Cancel puts back what was saved.
  const dtedTouched = useRef(false);
  const cancel = async () => {
    if (dtedTouched.current) {
      try {
        await api.setSettings({ dtedPath: init.dtedPath || '', dtedModel: init.dtedModel || 'auto' });
        await api.dtedSetModel?.(init.dtedModel || 'auto');
      } catch {
        /* the engine may be gone; the saved settings are back anyway */
      }
    }
    onClose();
  };
  const checkDted = async () => {
    dtedTouched.current = true;
    setDtedCheck(t('ui.dted.verific'));
    try {
      await api.setSettings({ dtedPath: s.dtedPath.trim() });
      const r = await api.dtedStatus({ check: true });
      setDtedCheck(r.found ? t('ui.dted.gasit', { source: r.source }) : t('ui.dted.negasit'));
      setDtedState(r.state && Array.isArray(r.state.modele) ? r.state : null);
      // An older D&TED answers without the model list: tell the writer to update it.
      if (r.found && r.state && !Array.isArray(r.state.modele)) setDtedCheck(`${t('ui.dted.gasit', { source: r.source })} ${t('ui.dted.vechi', { v: r.state.versiune || '?' })}`);
    } catch (e) {
      setDtedCheck(e.message);
    }
  }; // {busy} | {ok, text}
  const aiPreset = AI_PRESETS[ai.provider] || AI_PRESETS.custom;
  const setAiProvider = (provider) => {
    const same = provider === (AI_PRESETS[init.aiProvider] ? init.aiProvider : 'anthropic');
    setAi((p) => ({ ...p, provider, model: same ? init.aiModel || '' : '', baseUrl: same ? init.aiBaseUrl || '' : '' }));
    setAiTest(null);
  };
  const aiPatch = () => {
    const patch = {
      aiProvider: ai.provider,
      aiModel: ai.model.trim(),
      aiBaseUrl: EDITABLE_URL.has(ai.provider) ? ai.baseUrl.trim() : '',
      notebookLmUrl: ai.notebookLmUrl.trim(),
      notebookLmNotebook: ai.notebookLmNotebook.trim(),
      notebookLmServer: ai.notebookLmServer.trim(),
      translateFrom: ai.translateFrom,
      translateTo: ai.translateTo,
    };
    const typed = Object.fromEntries(Object.entries(aiKeys).filter(([, k]) => k.trim()).map(([p, k]) => [p, k.trim()]));
    if (Object.keys(typed).length) patch.apiKeys = typed;
    return patch;
  };
  const deleteAiKey = async () => {
    try {
      await api.setSettings({ apiKeys: { [ai.provider]: '' } });
      setHasKeys((h) => ({ ...h, [ai.provider]: false }));
      setAiKeys((k) => ({ ...k, [ai.provider]: '' }));
    } catch (e) {
      onError(e);
    }
  };
  const testAi = async () => {
    if (!api.testAi) {
      setAiTest({ ok: false, text: t('ui.settingsDialog.testul_cere_aplicatia_desktop') });
      return;
    }
    setAiTest({ busy: true });
    try {
      const typed = (aiKeys[ai.provider] || '').trim();
      if (typed) {
        await api.setSettings({ apiKeys: { [ai.provider]: typed } });
        setHasKeys((h) => ({ ...h, [ai.provider]: true }));
        setAiKeys((k) => ({ ...k, [ai.provider]: '' }));
      }
      const r = await api.testAi({ provider: ai.provider, model: ai.model.trim(), baseUrl: EDITABLE_URL.has(ai.provider) ? ai.baseUrl.trim() : '' });
      setAiTest({ ok: true, text: t('ui.settingsDialog.conexiune_reusita_x_model_x', { label: r.label, model: r.model, ms: r.ms, reply: r.reply }) });
    } catch (e) {
      setAiTest({ ok: false, text: e.message });
    }
  };
  const [comp, setComp] = useState({
    bg: settings.compBg || '', width: settings.compWidth || 40, paper: settings.compPaper !== false, fade: settings.compFade ?? 100,
    bgImage: settings.compBgImage || '', bgImageFit: settings.compBgImageFit || 'cover', showTargets: Boolean(settings.compShowTargets),
  });
  const [sharing, setSharing] = useState({
    sync: { format: 'rtf', notesFormat: 'same', syncOnOpen: false, syncOnClose: false, includeNotes: true, ...(settings.sharingSync || {}) },
    export: { format: 'docx', includeNotes: false, includeMeta: false, keepFolders: true, ...(settings.sharingExport || {}) },
  });
  const setSync = (p) => setSharing((x) => ({ ...x, sync: { ...x.sync, ...p } }));
  const setExp = (p) => setSharing((x) => ({ ...x, export: { ...x.export, ...p } }));
  const pickBgImage = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onError(new Error(t('ui.settingsDialog.imaginea_e_prea_mare_maxim')));
      return;
    }
    const r = new FileReader();
    r.onload = () => setComp((c) => ({ ...c, bgImage: String(r.result) }));
    r.readAsDataURL(file);
  };
  // Which global word list (settings.editorialLists[id]) is shown; starts at the open book's profile. Not saved:
  // the book's profile itself is edited in Proiect › Setările proiectului… › Editorial (I-REP).
  const [edBase, setEdBase] = useState(profileId(project?.editorialProfile?.base || 'generic'));
  // Free-text rules the author wants the AI (I-REP repair + I-EDIT rounds) to always follow.
  const [edAiRules, setEdAiRules] = useState(project?.editorialProfile?.aiRules || '');
  const [mcp, setMcp] = useState(null);
  // Editorial word lists, per profile (settings.editorialLists[profileId]).
  const [edLists, setEdLists] = useState(() => {
    const src = settings.editorialLists || {};
    const out = {};
    for (const id of ['ro', 'generic']) {
      const l = listsFor(src, id) || {};
      out[id] = {
        forbidden: (l.forbidden || []).map((e) => `${e.word}${e.replacement ? ` => ${e.replacement}` : ''}${e.note ? ` # ${e.note}` : ''}`).join('\n'),
        preferred: (l.preferred || []).map((e) => `${e.word}${e.replacement ? ` <= ${e.replacement}` : ''}${e.note ? ` # ${e.note}` : ''}`).join('\n'),
        disabledWords: (l.disabledWords || []).join(', '),
        builtins: { ...(l.builtins || {}) },
        // Author's own rule lists: one per line, "Nume: cuvânt1, cuvânt2".
        custom: (l.custom || []).map((c) => `${c.name ? `${c.name}: ` : ''}${(c.words || []).join(', ')}`).join('\n'),
      };
    }
    return out;
  });
  const edL = edLists[edBase] || edLists.ro;
  const setEdL = (k, v) => setEdLists((all) => ({ ...all, [edBase]: { ...all[edBase], [k]: v } }));

  const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' ? Number(v) : d);
  const editRepl = (i, k, v) => setS((p) => ({ ...p, autoReplacements: p.autoReplacements.map((r, j) => (j === i ? { ...r, [k]: v, learned: false } : r)) }));

  const save = async () => {
    try {
      if (dir && PROJECT_AI_IN_PROGRAM_DIALOG) {
        try {
          localStorage.setItem(SCOPE_KEY(dir), JSON.stringify(aiScope));
        } catch {
          /* storage unavailable */
        }
        window.dispatchEvent(new CustomEvent('pneuma:research-scope', { detail: { dir, scope: aiScope } }));
      }
      const patch = normalizeLook({
        ...s,
        autosaveSec: Math.max(1, num(s.autosaveSec, 2)),
        fontSize: num(s.fontSize, 18) || 18,
        lineHeight: num(s.lineHeight, 1.6),
        pageWidth: num(s.pageWidth, 56),
        binderFontSize: num(s.binderFontSize, 14),
        spellLanguages: s.spellLanguages.split(',').map((x) => x.trim()).filter(Boolean),
        autoReplacements: s.autoReplacements.filter((r) => r.from && r.from.trim()),
        paragraphIndent: 0,
        paragraphIndentCm: num(s.paragraphIndentCm, 0.7),
        paragraphSpacing: num(s.paragraphSpacing, 0.6),
        compBg: comp.bg,
        compWidth: Number(comp.width) || 40,
        compPaper: comp.paper,
        compFade: Math.max(0, Math.min(100, num(comp.fade, 100))), // 0 = transparent paper, a valid value
        compBgImage: comp.bgImage,
        compBgImageFit: comp.bgImageFit,
        compShowTargets: comp.showTargets,
        sharingSync: sharing.sync,
        sharingExport: sharing.export,
        backupEveryMin: Number(s.backupEveryMin) || 0,
        backupKeep: Math.max(1, Number(s.backupKeep) || 5),
        team: {
          name: s.teamName.trim().slice(0, 60),
          color: s.teamColor,
          machine: init.team?.machine || newMachineId(),
        },
      });
      patch.dtedPath = s.dtedPath.trim();
      patch.authorName = String(s.authorName || '').trim().slice(0, 120);
      patch.grammarLanguage = String(s.grammarLanguage || '').trim() || 'auto';
      patch.aiTimeoutSec = Math.max(10, Math.min(3600, num(s.aiTimeoutSec, 300) || 300));
      patch.dtedLanguage = String(s.dtedLanguage || '').trim() || 'ro';
      delete patch.teamName;
      delete patch.teamColor;
      const parseList = (txt, sep) =>
        String(txt || '').split('\n').map((ln) => ln.trim()).filter(Boolean).map((ln) => {
          const [main, ...note] = ln.split('#');
          const [word, replacement] = main.split(sep).map((x) => (x || '').trim());
          return { word, ...(replacement ? { replacement } : {}), ...(note.length ? { note: note.join('#').trim() } : {}) };
        }).filter((e) => e.word);
      const parseCustom = (txt) =>
        String(txt || '').split('\n').map((ln) => ln.trim()).filter(Boolean).map((ln) => {
          const i = ln.indexOf(':');
          const name = i >= 0 ? ln.slice(0, i).trim() : '';
          const words = (i >= 0 ? ln.slice(i + 1) : ln).split(/[,;]/).map((x) => x.trim()).filter(Boolean);
          return { name, words };
        }).filter((c) => c.words.length);
      patch.editorialLists = Object.fromEntries(Object.entries(edLists).map(([id, l]) => [id, {
        forbidden: parseList(l.forbidden, '=>'),
        preferred: parseList(l.preferred, '<='),
        disabledWords: l.disabledWords.split(',').map((x) => x.trim()).filter(Boolean),
        builtins: l.builtins,
        custom: parseCustom(l.custom),
      }]));
      Object.assign(patch, aiPatch());
      await api.setSettings(patch);
      api.updateConfigure?.().catch(() => {});
      // Only the AI dialog writes to the project (its own AI rules); targets and the editorial profile
      // are saved by Proiect › Setările proiectului… (PROGRAM settings reorg 2026-10-27).
      if (PROJECT_AI_IN_PROGRAM_DIALOG && project && aiOnly && edAiRules !== (project.editorialProfile?.aiRules || '')) {
        onProjectChange({
          ...project,
          editorialProfile: { ...(project.editorialProfile || {}), aiRules: edAiRules },
        });
      }
      onClose();
      onSaved?.();
    } catch (e) {
      onError(e);
    }
  };

  const check = (k, label) => (
    <label className="check" data-setting-id={k}>
      <input type="checkbox" checked={Boolean(s[k])} onChange={set(k)} /> {label}
    </label>
  );

  const panes = {
    general: (
      <>
        {check('reopenLastProject', t('set.reopenLast'))}
        {api.onUpdateAvailable && check('autoUpdateCheck', t('set.autoUpdateCheck'))}
        {onCheckUpdates && <button type="button" onClick={onCheckUpdates}>{t('set.checkNow')}</button>}
        <label>
          {t('set.autosave')}
          <input type="number" min="1" max="120" value={s.autosaveSec} data-setting-id="autosaveSec" onChange={set('autosaveSec')} />
        </label>
        {/* checkUpdates (inventory #3): dead setting, read nowhere; its checkbox is hidden (2026-10-27). The key stays
            in settings.json; the live switch is autoUpdateCheck above. */}
        <label>
          {t('set.authorName')}
          <input value={s.authorName} data-setting-id="authorName" onChange={set('authorName')} maxLength={120} placeholder={project?.author || ''} />
        </label>
        {api.scratchOpenWindow && check('scratchShortcut', t('set.scratchShortcut'))}
        {api.scratchOpenWindow && check('scratchOnTop', t('ui.p11.sp_on_top'))}
        {api.scratchChooseFolder && (
          <label>
            {t('ui.p11.sp_folder_hint')}
            <span style={{ display: 'flex', gap: 6 }}>
              <input readOnly value={s.scratchFolder} placeholder="—" style={{ flex: 1 }} />
              <button type="button" onClick={async () => {
                try { const p = await api.scratchChooseFolder(); if (p) setS((x) => ({ ...x, scratchFolder: p })); } catch (e) { onError(e); }
              }}>{t('ui.p11.sp_folder')}</button>
              {s.scratchFolder && api.scratchClearFolder && (
                <button type="button" title={t('ui.p11.sp_folder_clear')} onClick={async () => {
                  try { await api.scratchClearFolder(); setS((x) => ({ ...x, scratchFolder: '' })); } catch (e) { onError(e); }
                }}>✕</button>
              )}
            </span>
          </label>
        )}
        {api.scratchOpenWindow && <p className="muted">{t('set.scratchDual')}</p>}
        {project && onProjectSettings && <ProjectDoor onOpen={() => onProjectSettings('tinte')} />}
      </>
    ),
    appearance: <AppearancePane s={s} setS={setS} set={set} comp={comp} setComp={setComp} pickBgImage={pickBgImage} api={api} onError={onError} />,
    behaviors: (
      <>
        <label>
          {t('set.binderEnter')}
          <select value={s.binderEnter} data-setting-id="binderEnter" onChange={set('binderEnter')}>
            {['edit', 'newDoc'].map((x) => <option key={x} value={x}>{t(`set.binderEnter.${x}`)}</option>)}
          </select>
        </label>
        <label>
          {t('set.binderDbl')}
          <select value={s.binderDoubleClick} data-setting-id="binderDoubleClick" onChange={set('binderDoubleClick')}>
            {['rename', 'openQuickRef'].map((x) => <option key={x} value={x}>{t(`set.binderDbl.${x}`)}</option>)}
          </select>
        </label>
        {check('typewriter', t('set.typewriter'))}
      </>
    ),
    corrections: (
      <>
        {check('smartQuotes', t('set.smartQuotes'))}
        <label className="row">
          {t('set.mergeSeparator')}
          <select value={s.mergeSeparator || 'asterisks'} data-setting-id="mergeSeparator" onChange={set('mergeSeparator')}>
            <option value="asterisks">{t('set.mergeSeparatorAsterisks')}</option>
            <option value="blank">{t('set.mergeSeparatorBlank')}</option>
            <option value="custom">{t('set.mergeSeparatorCustom')}</option>
          </select>
          {(s.mergeSeparator || 'asterisks') === 'custom' && <input type="text" maxLength="40" value={s.mergeSeparatorCustom || ''} placeholder="* * *" data-setting-id="mergeSeparatorCustom" onChange={set('mergeSeparatorCustom')} />}
        </label>
        {check('smartDashes', t('set.smartDashes'))}
        {check('smartEllipsis', t('set.smartEllipsis'))}
        {check('smartFractions', t('ui.settingsDialog.fractii_1_2_3_4'))}
        {check('autoCapitalize', t('set.autoCapitalize'))}
        <label>
          {t('set.spellLangs')}
          <input value={s.spellLanguages} data-setting-id="spellLanguages" onChange={set('spellLanguages')} placeholder="ro, en-US" />
        </label>
        <label>
          {t('set.grammarLanguage')}
          <input list="set-grammar-langs" value={s.grammarLanguage} data-setting-id="grammarLanguage" onChange={set('grammarLanguage')} placeholder="auto" />
          <datalist id="set-grammar-langs">{['auto', 'ro-RO', 'en-US', 'en-GB', 'fr', 'de-DE', 'es', 'it', 'pt-PT', 'hu-HU'].map((l) => <option key={l} value={l} />)}</datalist>
        </label>
        {api.listDictionaryWords && <PersonalDictionary api={api} onError={onError} />}
        <fieldset>
          <legend>{t('set.replacements')}</legend>
          {check('learnCorrections', t('ui.settingsDialog.invata_corecturile'))}
          {s.autoReplacements.map((r, i) => (
            <div className="row" key={i}>
              <input aria-label={t('set.replaceFrom')} placeholder={t('set.replaceFrom')} value={r.from} onChange={(e) => editRepl(i, 'from', e.target.value)} />
              <input aria-label={t('set.replaceTo')} placeholder={t('set.replaceTo')} value={r.to} onChange={(e) => editRepl(i, 'to', e.target.value)} />
              {r.learned && <span className="muted small">{t('ui.settingsDialog.invatat')}</span>}
              <button onClick={() => setS((p) => ({ ...p, autoReplacements: p.autoReplacements.filter((_, j) => j !== i) }))}>{t('btn.remove')}</button>
            </div>
          ))}
          <button onClick={() => setS((p) => ({ ...p, autoReplacements: [...p.autoReplacements, { from: '', to: '' }] }))}>{t('btn.add')}</button>
        </fieldset>
      </>
    ),
    editing: (
      <>
        <div className="row">
          <label>
            {t('set.paraIndent')}
            <input type="number" min="0" max="5" step="0.1" value={s.paragraphIndentCm} data-setting-id="paragraphIndentCm" onChange={set('paragraphIndentCm')} />
          </label>
          <label>
            {t('set.paraSpacing')}
            <input type="number" min="0" max="3" step="0.1" value={s.paragraphSpacing} data-setting-id="paragraphSpacing" onChange={set('paragraphSpacing')} />
          </label>
        </div>
        <label>
          {t('set.defaultView')}
          <select value={s.defaultView} data-setting-id="defaultView" onChange={set('defaultView')}>
            <option value="editor">{t('cmd.viewEditor')}</option>
            <option value="corkboard">{t('cmd.viewCorkboard')}</option>
            <option value="outline">{t('cmd.viewOutline')}</option>
          </select>
        </label>
        {check('showInvisibles', t('set.showInvisibles'))}
        <p className="muted small">{t('ui.set.invisibles_dual_hint')}</p>
        {check('autoBacklinks', t('set.autoBacklinks'))}
      </>
    ),
    backup: api.chooseBackupDir ? (
      <>
        {check('backupOnClose', t('set.backupOnClose'))}
        {check('backupOnOpen', t('ui.settingsDialog.backup_si_la_deschiderea_proiectului'))}
        {check('backupOnSave', t('ui.g4.backupOnSave'))}
        {check('snapshotOnSave', t('set.snapshotOnSave'))}
        {check('backupZip', t('ui.settingsDialog.backup_comprimat_zip_debifat_copie'))}
        {check('backupDateName', t('ui.g4.backupDateName'))}
        <div className="row">
          <label>
            {t('set.backupEvery')}
            <input type="number" min="0" step="5" value={s.backupEveryMin} data-setting-id="backupEveryMin" onChange={set('backupEveryMin')} />
          </label>
          <label>
            {t('set.backupKeep')}
            <input type="number" min="1" max="100" value={s.backupKeep} data-setting-id="backupKeep" onChange={set('backupKeep')} />
          </label>
        </div>
        <label>
          {t('set.backupDir')}
          <div className="row">
            <input value={s.backupDir} readOnly placeholder={t('set.backupDirPh')} />
            <button onClick={async () => set('backupDir')((await api.chooseBackupDir()) || s.backupDir)}>{t('btn.choose')}</button>
            {s.backupDir && <button onClick={() => set('backupDir')('')}>{t('btn.default')}</button>}
            <button disabled={!s.backupDir && !dir} onClick={() => api.openBackupFolder?.(dir)}>{t('set.openBackupFolder')}</button>
          </div>
        </label>
        <label>
          {t('set.backupToDir')}
          <input value={s.backupToDir} readOnly disabled placeholder="—" />
        </label>
        <p className="muted small">{t('set.backupToDirHint')}</p>
      </>
    ) : null,
    keyboard: (
      <>
        <p className="muted small">{t('set.keyboardInfo')}</p>
        <button disabled={!onShortcuts} onClick={() => onShortcuts?.()}>{t('set.openShortcuts')}</button>
      </>
    ),
    ai: (
      <>
        {dir && api.liveControl && <LiveSettings api={api} dir={dir} english={settings.language==='en'}/>}
        {check('aiEnabled', t('set.aiEnabled'))}
        <p className="muted small">{t('ui.ai.ai_dual_hint')}</p>
        <fieldset>
          <legend>Furnizor AI</legend>
          <label>
            Furnizor
            <select data-setting-id="ai.provider" value={ai.provider} onChange={(e) => setAiProvider(e.target.value)}>
              {Object.entries(AI_PRESETS).map(([id, p]) => (
                <option key={id} value={id}>{p.label}{hasKeys[id] ? ` (${t('ui.settingsDialog.cheie_salvata')})` : ''}</option>
              ))}
            </select>
          </label>
          <label>
            Model
            <input data-setting-id="ai.model" value={ai.model} placeholder={aiPreset.defaultModel || aiPreset.modelHint} onChange={(e) => setAi((p) => ({ ...p, model: e.target.value }))} />
          </label>
          <p className="muted small">
            {aiPreset.defaultModel ? t('ui.settingsDialog.gol_x', { defaultModel: aiPreset.defaultModel }) : t('ui.settingsDialog.scrie_id_ul_exact_al')}
          </p>
          {aiPreset.kind !== 'anthropic' && (
            <label>
              {t('ui.settingsDialog.url_de_baza')}
              <input
                data-setting-id="ai.baseUrl" value={EDITABLE_URL.has(ai.provider) ? ai.baseUrl : aiPreset.baseUrl}
                placeholder={aiPreset.baseUrl || 'https://server/v1'}
                readOnly={!EDITABLE_URL.has(ai.provider)}
                onChange={(e) => setAi((p) => ({ ...p, baseUrl: e.target.value }))}
              />
            </label>
          )}
          <label>
            Cheie API {aiPreset.label} {hasKeys[ai.provider] ? t('set.apiKeySet') : aiPreset.needsKey ? '' : t('ui.settingsDialog.optionala')}
            <input
              type="password"
              autoComplete="off"
              placeholder={aiPreset.keyHint || ''}
              data-setting-id="ai.key" value={aiKeys[ai.provider] || ''}
              onChange={(e) => setAiKeys((k) => ({ ...k, [ai.provider]: e.target.value }))}
            />
          </label>
          <p className="muted small">
            {t('ui.settingsDialog.cheia_e_criptata_de_sistemul')}
            {aiPreset.keyUrl && <> <a href={aiPreset.keyUrl} target="_blank" rel="noreferrer" onClick={(e) => { if (api.openLink) { e.preventDefault(); api.openLink(aiPreset.keyUrl); } }}>{t('ui.services.unde_gasesc_cheia')}</a></>}
          </p>
          <div className="row">
            <button onClick={testAi} disabled={aiTest?.busy}>{aiTest?.busy ? t('ui.settingsDialog.se_testeaza') : t('ui.settingsDialog.testeaza_conexiunea')}</button>
            {hasKeys[ai.provider] && (
              <button className="link" onClick={deleteAiKey}>{t('ui.settingsDialog.sterge_cheia')} {aiPreset.label}</button>
            )}
          </div>
          {aiTest && !aiTest.busy && <p className={aiTest.ok ? 'muted small' : 'warn'} role="status">{aiTest.text}</p>}
        </fieldset>
        <details className="set-acc">
          <summary>NotebookLM</summary>
          <label>
            {t('ui.settingsDialog.link_notebook_notebooklm_optional')}
            <input
              type="url"
              value={ai.notebookLmUrl}
              placeholder="https://notebooklm.google.com/notebook/…"
              onChange={(e) => setAi((p) => ({ ...p, notebookLmUrl: e.target.value }))}
            />
          </label>
          <p className="muted small">{t('ui.settingsDialog.notebooklm_nu_are_api_public')}</p>
          <label>
            {t('ui.settingsDialog.notebook_de_interogat')}
            <input
              type="text"
              value={ai.notebookLmNotebook}
              placeholder={t('ui.settingsDialog.notebook_id_sau_titlu')}
              onChange={(e) => setAi((p) => ({ ...p, notebookLmNotebook: e.target.value }))}
            />
          </label>
          <label>
            {t('ui.settingsDialog.server_notebooklm_mcp')}
            <input
              type="text"
              value={ai.notebookLmServer}
              placeholder="notebooklm-mcp"
              onChange={(e) => setAi((p) => ({ ...p, notebookLmServer: e.target.value }))}
            />
          </label>
          <p className="muted small">{t('ui.settingsDialog.notebooklm_intrebari_continuare')}</p>
        </details>
        <label>
          {t('set.aiTimeoutSec')}
          <input type="number" min="10" max="3600" step="10" value={s.aiTimeoutSec} data-setting-id="aiTimeoutSec" onChange={set('aiTimeoutSec')} />
        </label>
        {/* Servicii și conturi (non-AI) moved to the program Settings, tab "Servicii și conturi" (2026-10-27). */}
        <p className="muted small">{t('set.accountsMoved')}</p>
        {/* Door to the book's own AI settings (separate dialog; program and project never mix). */}
        {project && onProjectAi && (
          <p className="muted small project-door">
            {t('set.projectAiDoor')}{' '}
            <button type="button" className="link" onClick={onProjectAi}>{t('cmd.aiProjectSettings')}</button>
          </p>
        )}
        {PROJECT_AI_IN_PROGRAM_DIALOG && dir && (
          <fieldset>
            <legend>{t('ui.researchChat.ce_poate_folosi_ai_ul')}</legend>
            {[['docs', t('ui.researchChat.manuscris')], ['research', t('ui.advancedSearchDialog.cercetare')], ['notes', t('ui.advancedSearchDialog.note')]].map(([k, label]) => (
              <label key={k} className="check research-kind">
                <input type="checkbox" checked={(aiScope.kinds || []).includes(k)} onChange={() => setAiScope((sc) => toggleScope(sc, 'kind', k))} /> {label}
              </label>
            ))}
          </fieldset>
        )}
        <details className="set-acc">
          <summary>{t('set.aiFunctions')}</summary>
          <p className="muted small">{t('set.aiFunctionsInfo')}</p>
          {!PROJECT_AI_IN_PROGRAM_DIALOG ? null : project ? (
            <label>
              {t('set.aiRules')}
              <textarea rows={4} value={edAiRules} onChange={(e) => setEdAiRules(e.target.value)} placeholder={t('set.aiRulesPlaceholder')} />
            </label>
          ) : (
            <p className="muted small">{t('set.aiRulesNoProject')}</p>
          )}
        </details>
        {PROJECT_AI_IN_PROGRAM_DIALOG && api.mcpInfo && dir && (
          <details className="set-acc">
            <summary>{t('set.mcp')}</summary>
            <p className="muted small">{t('set.mcpInfo')}</p>
            <button onClick={async () => setMcp(await api.mcpInfo(dir))}>{t('set.mcpShow')}</button>
            {mcp && (
              <>
                <label>
                  Claude Code
                  <textarea readOnly rows={2} value={mcp.claudeCode} onFocus={(e) => e.target.select()} />
                </label>
                <label>
                  Claude Desktop (claude_desktop_config.json)
                  <textarea readOnly rows={7} value={mcp.desktopJson} onFocus={(e) => e.target.select()} />
                </label>
              </>
            )}
          </details>
        )}
      </>
    ),
    editorial: (
      <>
        <p className="muted small">{t('set.editorialPaneInfo')}</p>
        {/* The book's editorial profile (base rules, canvas limit, header/footer) moved to
            Proiect › Setările proiectului… › Editorial (I-REP) (2026-10-27). Only the global word lists stay here. */}
        {project && onProjectSettings && <ProjectDoor onOpen={() => onProjectSettings('editorial')} />}
        <label>
          {t('set.edListProfile')}
          <select value={edBase} onChange={(e) => setEdBase(e.target.value)}>
            <option value="ro">{t('set.edBase.ro')}</option>
            <option value="generic">{t('set.edBase.generic')}</option>
          </select>
        </label>
        <details className="set-acc">
          <summary>{t('ui.settingsDialog.editorial_liste_de_cuvinte_profil')} {edBase === 'generic' ? 'Generic' : t('ui.settingsDialog.romana')})</summary>
          <label>
            {t('ui.settingsDialog.cuvinte_interzise_cate_unul_pe')} <code>{t('ui.settingsDialog.cuvant_inlocuire_nota')}</code>
            <textarea rows={4} value={edL.forbidden} onChange={(e) => setEdL('forbidden', e.target.value)} placeholder={t('ui.settingsDialog.gest_fapta_urma_depunere_p3')} />
          </label>
          <label>
            Forme preferate: <code>{t('ui.settingsDialog.forma_preferata_varianta_evitata_alta')}</code>
            <textarea rows={4} value={edL.preferred} onChange={(e) => setEdL('preferred', e.target.value)} placeholder={t('ui.settingsDialog.randuiala_lumii_logica_interna')} />
          </label>
          <p className="muted small">{t('ui.settingsDialog.liste_incorporate_active')}</p>
          {[
            ['bannedAcademic', 'Lexic academic'],
            ['bannedTransitions', t('ui.settingsDialog.tranzitii_p9')],
            ['selfReference', t('ui.settingsDialog.autoreferinte_r7')],
            ['llmResidue', 'Reziduuri LLM P3'],
            ['passive', 'Pasive'],
            ['teleology', 'Teleologie'],
          ].map(([k, label]) => (
            <label key={k} className="check">
              <input type="checkbox" checked={edL.builtins[k] !== false} onChange={(e) => setEdL('builtins', { ...edL.builtins, [k]: e.target.checked })} /> {label}
            </label>
          ))}
          <label>
            {t('ui.settingsDialog.cuvinte_incorporate_dezactivate_separate_prin')}
            <input value={edL.disabledWords} onChange={(e) => setEdL('disabledWords', e.target.value)} placeholder="astfel, mai sus" />
          </label>
          <label>
            {t('set.edCustom')} <code>{t('set.edCustomHint')}</code>
            <textarea rows={4} value={edL.custom} onChange={(e) => setEdL('custom', e.target.value)} placeholder={t('set.edCustomPlaceholder')} />
          </label>
        </details>
      </>
    ),
    sharing: (
      <>
        <details className="set-acc">
          <summary>{t('ui.team.echipa')}</summary>
          <p className="muted small">{t('ui.team.setari_explicatie')}</p>
          <div className="row">
            <label>
              {t('ui.team.numele_tau')}
              <input value={s.teamName} data-setting-id="teamName" onChange={set('teamName')} maxLength={60} placeholder={t('ui.team.nume_exemplu')} />
            </label>
            <label>
              {t('ui.team.culoarea')}
              <input type="color" value={s.teamColor || (s.teamName.trim() ? colorFor(s.teamName.trim()) : '#2e7dd7')} data-setting-id="teamColor" onChange={set('teamColor')} />
            </label>
          </div>
          <label>
            {t('ui.team.id_calculator')}
            <input value={init.team?.machine || ''} readOnly disabled placeholder={t('ui.team.id_calculator_lipsa')} />
          </label>
          <p className="muted small">{t('ui.team.id_calculator_explicatie')}</p>
        </details>
        <details className="set-acc">
          <summary>{t('ui.settingsDialog.sincronizare_cu_folder_extern_implicit')}</summary>
          <div className="row">
            <label>
              {t('ui.settingsDialog.format_text')}
              <select value={sharing.sync.format} onChange={(e) => setSync({ format: e.target.value })}>
                <option value="rtf">RTF</option>
                <option value="txt">{t('ui.compileDialog.text_simplu')}</option>
                <option value="md">Markdown</option>
              </select>
            </label>
            <label>
              {t('ui.settingsDialog.format_note')}
              <select value={sharing.sync.notesFormat} onChange={(e) => setSync({ notesFormat: e.target.value })}>
                <option value="same">{t('ui.settingsDialog.ca_textul')}</option>
                <option value="rtf">RTF</option>
                <option value="txt">{t('ui.compileDialog.text_simplu')}</option>
                <option value="md">Markdown</option>
              </select>
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={sharing.sync.includeNotes} onChange={(e) => setSync({ includeNotes: e.target.checked })} /> {t('ui.settingsDialog.sincronizeaza_si_notele')}</label>
          <label className="check"><input type="checkbox" checked={sharing.sync.syncOnOpen} onChange={(e) => setSync({ syncOnOpen: e.target.checked })} /> {t('ui.settingsDialog.sincronizeaza_la_deschiderea_proiectului')}</label>
          <label className="check"><input type="checkbox" checked={sharing.sync.syncOnClose} onChange={(e) => setSync({ syncOnClose: e.target.checked })} /> {t('ui.settingsDialog.sincronizeaza_la_inchiderea_proiectului')}</label>
        </details>
        <details className="set-acc">
          <summary>{t('ui.settingsDialog.export_fisiere_implicit')}</summary>
          <label>
            {t('ui.settingsDialog.format_export')}
            <select value={sharing.export.format} onChange={(e) => setExp({ format: e.target.value })}>
              <option value="docx">DOCX</option>
              <option value="rtf">RTF</option>
              <option value="md">Markdown</option>
              <option value="txt">{t('ui.compileDialog.text_simplu')}</option>
              <option value="html">HTML</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={sharing.export.keepFolders} onChange={(e) => setExp({ keepFolders: e.target.checked })} /> {t('ui.settingsDialog.pastreaza_structura_de_dosare')}</label>
          <label className="check"><input type="checkbox" checked={sharing.export.includeNotes} onChange={(e) => setExp({ includeNotes: e.target.checked })} /> {t('ui.settingsDialog.include_notele')}</label>
          <label className="check"><input type="checkbox" checked={sharing.export.includeMeta} onChange={(e) => setExp({ includeMeta: e.target.checked })} /> {t('ui.settingsDialog.include_metadatele')}</label>
        </details>
      </>
    ),
    services: (
      <>
      {(api.dtedStatus || api.whisperStatus) && (
        <details className="set-acc">
          <summary>{t('ui.dted.setari_titlu')}</summary>
          <p className="muted small">{t('ui.dted.setari_explicatie')}</p>
          {api.dictationStats && <EngineStatsLine api={api} />}
          {api.whisperStatus && (
            <div role="radiogroup" aria-label={t('ui.dted.motor')}>
              <label className="check"><input type="radio" name="speechEngine" checked={s.speechEngine !== 'dted'} onChange={() => setS((p) => ({ ...p, speechEngine: 'local' }))} /> {t('ui.dted.motor_local')}</label>
              <label className="check"><input type="radio" name="speechEngine" checked={s.speechEngine === 'dted'} onChange={() => setS((p) => ({ ...p, speechEngine: 'dted' }))} /> {t('ui.dted.motor_dted')}</label>
              <label className="check"><input type="radio" name="speechEngine" checked={s.speechEngine === 'online'} onChange={() => setS((p) => ({ ...p, speechEngine: 'online' }))} /> {t('ui.dted.motor_online')}</label>
            </div>
          )}
          {s.speechEngine === 'online' && (
            <p className="muted small">
              {t('ui.dted.motor_online_hint')}{' '}
              <button type="button" className="link" onClick={() => setSettingsTab('services')}>{t('ui.dted.deschide_servicii')}</button>
            </p>
          )}
          <div role="radiogroup" aria-label={t('ui.dted.motor_voce')}>
            <label className="check"><input type="radio" name="ttsEngine" checked={(s.ttsEngine || 'auto') !== 'speechify'} onChange={() => setS((p) => ({ ...p, ttsEngine: 'auto' }))} /> {t('ui.dted.motor_voce_local')}</label>
            <label className="check"><input type="radio" name="ttsEngine" checked={s.ttsEngine === 'speechify'} onChange={() => setS((p) => ({ ...p, ttsEngine: 'speechify' }))} /> {t('ui.dted.motor_voce_speechify')}</label>
          </div>
          {s.ttsEngine === 'speechify' && (
            <p className="muted small">
              {speechReady.speechify ? t('ui.dted.speechify_gata') : <>{t('ui.dted.speechify_hint')}{' '}<button type="button" className="link" onClick={() => setSettingsTab('services')}>{t('ui.dted.deschide_servicii')}</button></>}
            </p>
          )}
          {api.whisperStatus && s.speechEngine !== 'dted' && <LocalEngine api={api} onError={onError} />}
          {api.whisperStatus && s.speechEngine !== 'dted' && check('speechAutoInstall', t('set.speechAutoInstall'))}
          {(s.speechEngine === 'dted' || !api.whisperStatus) && (
            <>
              <label>
                {t('ui.dted.cale')}
                <input value={s.dtedPath} data-setting-id="dtedPath" onChange={set('dtedPath')} placeholder={t('ui.dted.cale_automata')} />
              </label>
              <div className="row">
                <button onClick={checkDted}>{t('ui.dted.verifica')}</button>
                {dtedCheck && <span className="muted small" role="status">{dtedCheck}</span>}
              </div>
              {dtedState && (
                <label>
                  {t('ui.dted.model')}
                  <select
                    value={s.dtedModel || 'auto'}
                    onChange={async (e) => {
                      const nume = e.target.value;
                      setS((p) => ({ ...p, dtedModel: nume }));
                      dtedTouched.current = true;
                      try {
                        await api.setSettings({ dtedModel: nume });
                        setDtedState(await api.dtedSetModel(nume));
                      } catch (err) {
                        onError?.(err);
                      }
                    }}
                  >
                    <option value="auto">{t('ui.dted.model_auto')}</option>
                    {dtedState.modele.map((m) => (
                      <option key={m.nume} value={m.nume} disabled={!m.instalat}>
                        {m.descriere}{m.instalat ? '' : ` — ${t('ui.dted.neinstalat')}`}
                      </option>
                    ))}
                  </select>
                  {dtedState.model_folosit && <span className="muted small">{t('ui.dted.model_folosit', { name: (dtedState.modele.find((m) => m.nume === dtedState.model_folosit) || {}).descriere || dtedState.model_folosit })}</span>}
                </label>
              )}
            </>
          )}
          <label>
            {t('set.dtedLanguage')}
            <input list="set-dted-langs" value={s.dtedLanguage} data-setting-id="dtedLanguage" onChange={set('dtedLanguage')} placeholder="ro" />
            <datalist id="set-dted-langs">{['ro', 'en', 'fr', 'de', 'es', 'it', 'hu'].map((l) => <option key={l} value={l} />)}</datalist>
          </label>
          <label>
            {t('ui.dted.termeni')}
            <input value={s.dtedTerms} data-setting-id="dtedTerms" onChange={set('dtedTerms')} placeholder="Ilinca, Apuseni, Matei" />
          </label>
          <label className="check"><input type="checkbox" checked={s.dtedTimestamps} data-setting-id="dtedTimestamps" onChange={set('dtedTimestamps')} /> {t('ui.dted.marcaje_timp')}</label>
          {api.dtedCheckUpdate && (
            <div className="row">
              <button onClick={checkDtedUpdate}>{t('ui.dted.update_btn')}</button>
              <label className="check"><input type="checkbox" checked={s.dtedAutoUpdate !== false} data-setting-id="dtedAutoUpdate" onChange={set('dtedAutoUpdate')} /> {t('ui.dted.update_auto')}</label>
            </div>
          )}
          {dtedUpd && (
            <p className="muted small" role="status">
              {dtedUpd.msg}
              {dtedUpd.phase === 'download' && dtedUpd.pct ? ` ${dtedUpd.pct}%` : ''}
              {dtedUpd.phase === 'found' && <button onClick={() => installDtedUpdate(dtedUpd.info)}>{t('ui.dted.update_instaleaza')}</button>}
            </p>
          )}
        </details>
      )}
      <fieldset>
        <legend>{t('ui.settingsDialog.traducere_dictionare')}</legend>
        <label>
          {t('ui.settingsDialog.din_limba')}
          <select value={ai.translateFrom} onChange={(e) => setAi((p) => ({ ...p, translateFrom: e.target.value }))}>
            <option value="auto">{t('ui.settingsDialog.detectare_automata')}</option>
            {Object.entries(LANG_NAMES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </label>
        <label>
          {t('ui.settingsDialog.in_limba')}
          <select value={ai.translateTo} onChange={(e) => setAi((p) => ({ ...p, translateTo: e.target.value }))}>
            {Object.entries(LANG_NAMES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </label>
        <p className="muted small">{t('ui.settingsDialog.traducere_tip')}</p>
      </fieldset>
      </>
    ),
    // Non-AI services and accounts (moved from AI › Setări AI…, 2026-10-27).
    accounts: (
      <>
        <p className="muted small">{t('set.accountsInfo')}</p>
        <ServicesPanel api={api} />
      </>
    ),
    language: (
      <>
        <label>
          {t('set.language')}
          <select value={s.language} data-setting-id="language" onChange={set('language')}>
            {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        <p className="muted small">{t('set.languageNote')}</p>
      </>
    ),
  };
  const visibleTabs = aiOnly ? ['ai'] : TABS.filter((k) => k !== 'ai' && panes[k]);

  return (
    <div className="modal-backdrop" onClick={() => (!dirty || window.confirm(t('ui.settingsDialog.renunti'))) && cancel()}>
      <div className="modal settings-dialog" role="dialog" aria-label={aiOnly ? t('cmd.aiSettings') : t('set.title')} aria-describedby="settings-scope" onClick={(e) => e.stopPropagation()} onChangeCapture={e=>{if(!e.target.closest('.setting-search'))setDirty(true);}}>
        <h2>{aiOnly ? t('cmd.aiSettings').replace(/…$/, '') : t('set.title')}</h2>
        <p id="settings-scope" className="surface-scope" role="note">
          {aiOnly ? t('ui.settingsDialog.scopeAiProgram') : t('ui.settingsDialog.scopeProgram')}
        </p>
        <SettingsSearch rows={settingsRows({project:Boolean(project)}).filter(r=>r.scope==='app' && (aiOnly?r.tab==='ai':true) && (r.tab==='ai'||visibleTabs.includes(r.tab)))} onPick={r=>{if(r.tab==='ai'&&!aiOnly){if(!dirty||window.confirm(t('ui.settingsDialog.renunti')))onSearchNavigate?.(r);return;}setTab(r.tab);setFocusTarget(r.target||null);}} />
        <div className="tabs" role="tablist" hidden={aiOnly}>
          {visibleTabs.map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'primary' : ''} data-hint={k === 'accounts' ? 'services-tab' : undefined} onClick={() => setTab(k)}>
              {tabLabel(k)}
            </button>
          ))}
        </div>
        <div ref={paneRef} role="tabpanel" style={{ minHeight: 0, marginTop: 8 }}>{panes[tab]}</div>
        <div className="actions">
          <small className="settings-save-hint">{t('ui.settingsDialog.saveHint')}</small>
          {dirty && <span className="muted settings-dirty" role="status">{t('ui.settingsDialog.unsaved')}</span>}
          <button onClick={cancel}>{t('btn.cancel')}</button>
          <button className="primary" onClick={save}>{t('ui.settingsDialog.saveProgram')}</button>
        </div>
      </div>
    </div>
  );
}

// Pointer from the program Settings to the project's own door (program and project never share a dialog).
function ProjectDoor({ onOpen }) {
  return (
    <p className="muted small project-door">
      {t('set.projectDoor')}{' '}
      <button type="button" className="link" onClick={onOpen}>{t('set.projectDoorBtn')}</button>
    </p>
  );
}

// The built-in recogniser: download (with progress), state, removal (docs/DTED.md §7).
// ADL §12: live engine stats (CPU/RAM of DTED.exe & whisper-server.exe + GPU/VRAM from nvidia-smi),
// polled only while Settings is open. Quiet line, no focus stealing.
function EngineStatsLine({ api }) {
  const [st, setSt] = useState(null);
  useEffect(() => {
    if (!api.dictationStats) return undefined;
    let alive = true;
    const poll = () => api.dictationStats().then((x) => { if (alive) setSt(x); }).catch(() => {});
    poll();
    const iv = setInterval(poll, 2000);
    return () => { alive = false; clearInterval(iv); };
  }, [api]);
  if (!st || !st.engines || !st.engines.length) return null;
  const fmt = (x) => {
    const cpu = x.cpuPct != null ? `CPU ${x.cpuPct}%` : '';
    const ram = x.ramMB ? `RAM ${x.ramMB >= 1024 ? `${(x.ramMB / 1024).toFixed(1)} GB` : `${x.ramMB} MB`}` : '';
    return [cpu, ram].filter(Boolean).join(' · ');
  };
  const gpu = st.gpu && st.gpu.present
    ? `GPU (VRAM): ${st.gpu.vramUsedGB}/${st.gpu.vramTotalGB} GB${st.gpu.gpuUtilPct != null ? ` · GPU ${st.gpu.gpuUtilPct}%` : ''}`
    : '';
  return (
    <p className="muted small dictation-stats" role="status" aria-live="off">
      {st.engines.map((x) => `${x.name}: ${fmt(x)}`).join(' · ')}{gpu ? ` · ${gpu}` : ''}
    </p>
  );
}

function LocalEngine({ api, onError }) {
  const [st, setSt] = React.useState(null);
  const [prog, setProg] = React.useState(null);
  const [cuda, setCuda] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    api.whisperStatus().then(setSt).catch(onError);
    return api.onWhisperProgress ? api.onWhisperProgress(setProg) : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!st) return null;
  const install = async (variant = cuda ? 'cuda' : 'cpu') => {
    setMsg('');
    setProg({ what: 'motor', mb: 0, totalMb: 0 });
    try {
      setSt(await api.whisperInstall(variant));
      setMsg(t('ui.dted.descarcat'));
    } catch (e) {
      setMsg(e.message);
    } finally {
      setProg(null);
    }
  };
  // ADL §6: alegerea explicită a variantei — CPU sau GPU CUDA, cu stare per variantă.
  const variantRows = [
    { id: 'cpu', label: t('ui.dted.var_cpu'), installed: st.installed },
    { id: 'cuda', label: t('ui.dted.var_cuda'), installed: st.variants.includes('cuda') },
  ];
  const variantChooser = st.supported && (
    <>
      <p className="muted small">{t('ui.dted.alege_varianta')}</p>
      <div role="radiogroup" aria-label={t('ui.dted.alege_varianta')}>
        {variantRows.map((v) => (
          <label key={v.id} className="check">
            <input type="radio" name="whisperVariant" checked={cuda === (v.id === 'cuda')} onChange={() => setCuda(v.id === 'cuda')} />
            <span>{v.label} — <em className="muted">{v.installed ? t('ui.dted.var_instalata') : t('ui.dted.var_lipsa')}</em>{st.variants.includes(v.id) ? ` · ${t('ui.dted.var_activa')}` : ''}</span>
          </label>
        ))}
      </div>
    </>
  );
  const remove = async () => {
    if (!window.confirm(t('ui.dted.sterge_confirma'))) return;
    try {
      setSt(await api.whisperRemove());
    } catch (e) {
      onError(e);
    }
  };
  return (
    <div className="local-engine">
      <p className="small">
        {st.installed ? t('ui.dted.motor_gata', { varianta: st.variants.includes('cuda') ? 'NVIDIA (CUDA)' : t('ui.dted.procesor') }) : t('ui.dted.motor_lipsa', { mb: st.sizes.model + (cuda ? st.sizes.cuda : st.sizes.cpu) })}
      </p>
      {!st.supported && <p className="muted small">{t('ui.dted.doar_windows')}</p>}
      {variantChooser}
      {prog && (
        <div className="row">
          <progress max={prog.totalMb || 1} value={prog.mb || 0} />
          <span className="muted small">{prog.what === 'model' ? t('ui.dted.descarc_model') : t('ui.dted.descarc_motor')} {Math.round(prog.mb)} / {prog.totalMb} MB</span>
        </div>
      )}
      <div className="row">
        {st.supported && !st.installed && <button className="primary" onClick={() => install(cuda ? 'cuda' : 'cpu')} disabled={Boolean(prog)}>{t('ui.dted.descarca')} ({cuda ? 'CUDA' : 'CPU'})</button>}
        {st.supported && st.installed && !st.variants.includes('cuda') && <button onClick={() => install('cuda')} disabled={Boolean(prog)}>{t('ui.dted.adauga_cuda')}</button>}
        {(st.installed || st.model) && <button onClick={remove} disabled={Boolean(prog)}>{t('ui.dted.sterge_motor')}</button>}
      </div>
      {msg && <p className="muted small" role="status">{msg}</p>}
    </div>
  );
}

// Personal dictionary: words added with "Adaugă în dicționar"; they can be removed here.
function PersonalDictionary({ api, onError }) {
  const [words, setWords] = React.useState(null);
  const [filter, setFilter] = React.useState('');
  const load = () => api.listDictionaryWords().then((w) => setWords([...w].sort((a, b) => a.localeCompare(b, 'ro')))).catch(onError);
  React.useEffect(() => {
    load();
  }, []);
  if (!words) return null;
  const shown = words.filter((w) => w.toLowerCase().includes(filter.toLowerCase()));
  return (
    <fieldset>
      <legend>{t('ui.settingsDialog.dictionar_personal')}{words.length})</legend>
      {words.length > 8 && <input placeholder={t('ui.settingsDialog.cauta_cuvant')} value={filter} onChange={(e) => setFilter(e.target.value)} />}
      <p className="muted small">{t('ui.settingsDialog.dictionar_personal_hint')}</p>
      {!words.length && <p className="muted">{t('ui.settingsDialog.gol_cuvintele_intra_aici_din')}</p>}
      <div style={{ maxHeight: 160, overflow: 'auto' }}>
        {shown.map((w) => (
          <div key={w} className="row" style={{ justifyContent: 'space-between' }}>
            <span>{w}</span>
            <button className="link" onClick={() => api.removeDictionaryWord(w).then(load).catch(onError)}>{t('btn.delete')}</button>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
