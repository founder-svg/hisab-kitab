import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { AUTH_ERROR_KEYS, authService } from '../services/authService';
import { syncService } from '../services/syncService';
import { getCloudSettings, saveCloudSettings } from '../config/cloudConfig';
import { LANGUAGES } from '../utils/i18n';
import BottomSheet from './BottomSheet';

const inputClass =
  'min-h-[52px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600';
const smallInputClass =
  'min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

function translateAuthError(err, t) {
  if (err?.code && AUTH_ERROR_KEYS[err.code]) {
    return t(AUTH_ERROR_KEYS[err.code]);
  }
  return err?.message || t('authErrGeneric');
}

function AuthAlert({ tone = 'error', children }) {
  if (!children) return null;
  const styles =
    tone === 'success'
      ? 'border-emerald-100 bg-emerald-50 text-emerald-800'
      : 'border-rose-100 bg-rose-50 text-rose-700';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${styles}`}
    >
      {children}
    </div>
  );
}

export default function AuthScreen({ lang, onChangeLanguage, t, onAuthenticated }) {
  const [mode, setMode] = useState(() => (authService.hasAnyUser() ? 'login' : 'setup'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [recoveryReveal, setRecoveryReveal] = useState(null);
  const [copied, setCopied] = useState(false);

  const initialCloud = getCloudSettings();
  const [showCloud, setShowCloud] = useState(false);
  const [cloudForm, setCloudForm] = useState({
    githubOwner: initialCloud.githubOwner,
    githubRepo: initialCloud.githubRepo,
    githubBranch: initialCloud.githubBranch,
    githubDbPath: initialCloud.githubDbPath,
    githubToken: initialCloud.githubToken,
  });
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudNotice, setCloudNotice] = useState('');

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setNotice('');
    setPassword('');
    setConfirmPassword('');
    setNewPassword('');
    setShowPassword(false);
    if (next === 'recover') setRecoveryEmail(email);
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const user = await authService.login({ email, password });
      setBusy(false);
      onAuthenticated?.(user);
    } catch (err) {
      setBusy(false);
      setError(translateAuthError(err, t));
    }
  };

  const handleSetup = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await authService.registerOwner({
        name,
        email,
        password,
        confirmPassword,
      });
      setBusy(false);
      setCopied(false);
      setRecoveryReveal(result);
    } catch (err) {
      setBusy(false);
      setError(translateAuthError(err, t));
    }
  };

  const handleRecover = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const user = await authService.resetPasswordWithRecovery({
        email: recoveryEmail,
        recoveryCode,
        newPassword,
      });
      setBusy(false);
      onAuthenticated?.(user);
    } catch (err) {
      setBusy(false);
      setError(translateAuthError(err, t));
    }
  };

  const handleCloudConnect = async (event) => {
    event.preventDefault();
    if (cloudBusy) return;
    setCloudBusy(true);
    setCloudError('');
    setCloudNotice('');
    saveCloudSettings({ ...cloudForm, autoSyncGithub: true });
    const res = await syncService.pullOnly();
    setCloudBusy(false);
    if (!res.ok) {
      setCloudError(res.error || t('authErrGeneric'));
      return;
    }
    if (mode === 'setup' && res.hasUsers) {
      setMode('login');
      setError('');
      setCloudNotice(t('authCloudUsersFound'));
    } else if (mode === 'setup') {
      setCloudNotice(res.found ? t('authCloudDataLoaded') : t('authCloudNotFound'));
    } else {
      setCloudNotice(res.found ? t('authCloudPulled') : t('authCloudNotFound'));
    }
  };

  const handleCopyRecovery = async () => {
    const code = recoveryReveal?.recoveryCode || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        return;
      }
    } catch {
      // fall through to legacy copy
    }
    try {
      const area = document.createElement('textarea');
      area.value = code;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      aria-label={showPassword ? t('authHidePassword') : t('authShowPassword')}
      className="absolute right-1 top-1 flex h-[44px] w-[44px] items-center justify-center rounded-lg text-slate-400 active:bg-slate-100"
    >
      {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
    </button>
  );

  return (
    <div className="app-shell relative flex flex-col overflow-x-hidden bg-slate-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-60 bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500"
      />

      <div
        className="safe-top safe-x relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-5 sm:pt-10"
        style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
      >
        {/* Brand + Language */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-xl font-extrabold text-brand-700 shadow-md">
              ₹
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold leading-tight tracking-tight text-white">
                {t('appName')}
              </p>
              <p className="truncate text-[11px] font-medium text-brand-100">{t('appSubtitle')}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1" role="group" aria-label={t('languageLabel')}>
            {LANGUAGES.map((item) => {
              const active = lang === item.code;
              const shortLabel =
                item.code === 'en' ? 'EN' : item.code === 'hi' ? 'हिंदी' : 'ગુજરાતી';
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onChangeLanguage?.(item.code)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-lg px-2 text-[11px] font-bold transition ${
                    active
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'bg-white/15 text-white active:bg-white/25'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-4 mt-5 px-1 sm:mt-7">
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            {mode === 'setup'
              ? t('authSetupTitle')
              : mode === 'recover'
              ? t('authRecoveryTitle')
              : t('authSignInTitle')}
          </h1>
          <p className="mt-1 text-sm text-brand-100">
            {mode === 'setup'
              ? t('authSetupSubtitle')
              : mode === 'recover'
              ? t('authRecoverySubtitle')
              : t('authSignInSubtitle')}
          </p>
        </div>

        {/* Card */}
        <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-xl shadow-slate-900/10 sm:p-5">
          {mode === 'setup' && (
            <form onSubmit={handleSetup} className="space-y-3.5" noValidate>
              <div className="flex items-center gap-2 text-brand-700">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50">
                  <UserPlus className="h-[18px] w-[18px]" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider">
                  {t('authCreateBtn')}
                </span>
              </div>
              <div>
                <label className={labelClass} htmlFor="auth-name">
                  {t('authName')}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  autoCapitalize="words"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ramesh Patel"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="auth-email">
                  {t('authEmail')}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@business.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="auth-password">
                  {t('authPassword')}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className={`${inputClass} pr-12`}
                  />
                  {passwordToggle}
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="auth-confirm-password">
                  {t('authConfirmPassword')}
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className={inputClass}
                />
              </div>

              <AuthAlert>{error}</AuthAlert>
              <AuthAlert tone="success">{notice}</AuthAlert>

              <button
                type="submit"
                disabled={busy}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition active:bg-brand-700 disabled:opacity-60 sm:hover:bg-brand-700"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? t('authCreating') : t('authCreateBtn')}
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5" noValidate>
              <div className="flex items-center gap-2 text-brand-700">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50">
                  <LogIn className="h-[18px] w-[18px]" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider">
                  {t('authSignInBtn')}
                </span>
              </div>
              <div>
                <label className={labelClass} htmlFor="auth-email">
                  {t('authEmail')}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@business.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="auth-password">
                  {t('authPassword')}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`${inputClass} pr-12`}
                  />
                  {passwordToggle}
                </div>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => switchMode('recover')}
                  className="min-h-[44px] px-2 text-xs font-semibold text-brand-600 active:text-brand-700"
                >
                  {t('authForgot')}
                </button>
              </div>

              <AuthAlert>{error}</AuthAlert>
              <AuthAlert tone="success">{notice}</AuthAlert>

              <button
                type="submit"
                disabled={busy}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition active:bg-brand-700 disabled:opacity-60 sm:hover:bg-brand-700"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? t('authSigningIn') : t('authSignInBtn')}
              </button>
            </form>
          )}

          {mode === 'recover' && (
            <form onSubmit={handleRecover} className="space-y-3.5" noValidate>
              <div className="flex items-center gap-2 text-brand-700">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50">
                  <KeyRound className="h-[18px] w-[18px]" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider">
                  {t('authRecoveryTitle')}
                </span>
              </div>
              <div>
                <label className={labelClass} htmlFor="recover-email">
                  {t('authEmail')}
                </label>
                <input
                  id="recover-email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="you@business.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="recover-code">
                  {t('authRecoveryCode')}
                </label>
                <input
                  id="recover-code"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck="false"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                  placeholder="XXXX-XXXX-XXXX"
                  className={`${inputClass} font-mono tracking-wider`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="recover-new-password">
                  {t('authNewPassword')}
                </label>
                <div className="relative">
                  <input
                    id="recover-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className={`${inputClass} pr-12`}
                  />
                  {passwordToggle}
                </div>
              </div>

              <AuthAlert>{error}</AuthAlert>
              <AuthAlert tone="success">{notice}</AuthAlert>

              <button
                type="submit"
                disabled={busy}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition active:bg-brand-700 disabled:opacity-60 sm:hover:bg-brand-700"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? t('authResetting') : t('authResetBtn')}
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-xs font-semibold text-slate-500 active:bg-slate-50"
              >
                {t('authBackToSignIn')}
              </button>
            </form>
          )}

          {/* Cloud database (GitHub) connect - used on a new device */}
          {mode !== 'recover' && (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() => setShowCloud((v) => !v)}
                aria-expanded={showCloud}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Github className="h-4 w-4" />
                  {t('authCloudTitle')}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-400 transition ${
                    showCloud ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showCloud && (
                <form onSubmit={handleCloudConnect} className="space-y-2.5 px-3.5 pb-3.5">
                  <p className="text-[11px] leading-relaxed text-slate-500">{t('authCloudHint')}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label={t('ownerLabel')}
                      placeholder={t('ownerLabel')}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      value={cloudForm.githubOwner}
                      onChange={(e) =>
                        setCloudForm({ ...cloudForm, githubOwner: e.target.value })
                      }
                      className={smallInputClass}
                    />
                    <input
                      type="text"
                      aria-label={t('repoLabel')}
                      placeholder={t('repoLabel')}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      value={cloudForm.githubRepo}
                      onChange={(e) =>
                        setCloudForm({ ...cloudForm, githubRepo: e.target.value })
                      }
                      className={smallInputClass}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      aria-label={t('branchLabel')}
                      placeholder={t('branchLabel')}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      value={cloudForm.githubBranch}
                      onChange={(e) =>
                        setCloudForm({ ...cloudForm, githubBranch: e.target.value })
                      }
                      className={smallInputClass}
                    />
                    <input
                      type="text"
                      aria-label={t('dataPathLabel')}
                      placeholder="data/hisab-kitab-db.json"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      value={cloudForm.githubDbPath}
                      onChange={(e) =>
                        setCloudForm({ ...cloudForm, githubDbPath: e.target.value })
                      }
                      className={`${smallInputClass} col-span-2`}
                    />
                  </div>
                  <input
                    type="password"
                    aria-label={t('tokenLabel')}
                    placeholder={t('syncTokenPlaceholder')}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    value={cloudForm.githubToken}
                    onChange={(e) =>
                      setCloudForm({ ...cloudForm, githubToken: e.target.value })
                    }
                    className={smallInputClass}
                  />
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {t('syncTokenHint')}
                  </p>
                  <AuthAlert>{cloudError}</AuthAlert>
                  <AuthAlert tone="success">{cloudNotice}</AuthAlert>
                  <button
                    type="submit"
                    disabled={cloudBusy}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white active:bg-slate-800 disabled:opacity-60"
                  >
                    {cloudBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                    {cloudBusy ? t('authCloudConnecting') : t('authCloudConnect')}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-500">
          {t('syncRepoHint')}
        </p>
      </div>

      {/* One-time recovery code reveal */}
      {recoveryReveal && (
        <BottomSheet onClose={() => {}} className="sm:max-w-md">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h3 className="mt-3 text-lg font-bold text-slate-900">
              {t('authRecoveryModalTitle')}
            </h3>
            <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
              {t('authRecoveryModalDesc')}
            </p>
            <div className="mt-4 select-all rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 font-mono text-xl font-bold tracking-widest text-slate-900">
              {recoveryReveal.recoveryCode}
            </div>
            <button
              type="button"
              onClick={handleCopyRecovery}
              className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 active:bg-slate-50"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? t('authCopied') : t('authCopy')}
            </button>
            <button
              type="button"
              onClick={() => onAuthenticated?.(recoveryReveal.user)}
              className="mt-2.5 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white active:bg-brand-700"
            >
              {t('authRecoverySaved')}
            </button>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
