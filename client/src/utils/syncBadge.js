import { Cloud, CloudOff, RefreshCw } from 'lucide-react';

// Visual mapping for the GitHub sync status shown in the header and settings.
export function getSyncBadge(status, t) {
  if (status === 'disabled') {
    return {
      label: t('syncStatusDisabled'),
      tone: 'bg-slate-100 text-slate-600',
      Icon: CloudOff,
      spin: false,
    };
  }
  if (status === 'syncing') {
    return {
      label: t('syncBadgeSyncing'),
      tone: 'bg-sky-50 text-sky-700',
      Icon: RefreshCw,
      spin: true,
    };
  }
  if (status === 'error') {
    return {
      label: t('syncBadgeError'),
      tone: 'bg-rose-50 text-rose-700',
      Icon: CloudOff,
      spin: false,
    };
  }
  if (status === 'offline') {
    return {
      label: t('syncBadgeOffline'),
      tone: 'bg-amber-50 text-amber-700',
      Icon: CloudOff,
      spin: false,
    };
  }
  if (status === 'synced') {
    return {
      label: t('syncBadgeSynced'),
      tone: 'bg-emerald-50 text-emerald-700',
      Icon: Cloud,
      spin: false,
    };
  }
  return {
    label: t('syncBadgeIdle'),
    tone: 'bg-slate-100 text-slate-600',
    Icon: Cloud,
    spin: false,
  };
}
