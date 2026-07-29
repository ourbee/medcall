/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '@/lib/client/store';
import { useT, useLocale } from '@/lib/client/i18n';
import { fmtDateTime } from '@/lib/client/fmt';

type ShareLink = {
  id: string;
  token: string;
  label: string | null;
  permission: 'view' | 'setup';
  created_at: string;
  revoked_at: string | null;
  last_accessed_at: string | null;
};

export default function SharePage() {
  const { ready, device, api, serverState, sync } = useApp();
  const t = useT();
  const locale = useLocale();
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [label, setLabel] = useState('');
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newLink, setNewLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [qrFor, setQrFor] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    try {
      const res = await api('/api/share/links');
      if (res.ok) setLinks((await res.json()).links);
    } catch {
      // offline — the list just stays as it was
    }
  }, [api]);

  useEffect(() => {
    if (!device) return;
    void loadLinks();
    if (serverState?.pairingCode) setPairingCode(serverState.pairingCode);
    else void sync().then((s) => s && setPairingCode(s.pairingCode));
  }, [device, loadLinks, serverState?.pairingCode, sync]);

  if (!ready || !device) return <p className="muted">{t('common.loading')}</p>;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const createLink = async () => {
    setBusy(true);
    try {
      const res = await api('/api/share/links', {
        method: 'POST',
        body: JSON.stringify({ label: label.trim() || null, permission: setup ? 'setup' : 'view' }),
      });
      if (res.ok) {
        const data = await res.json();
        setNewLink(`${origin}/c/${data.token}`);
        setLabel('');
        setSetup(false);
        await loadLinks();
      }
    } finally {
      setBusy(false);
    }
  };

  const shareLink = async (url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MedCall', url });
        return;
      } catch {
        // fell through to copy
      }
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const revoke = async (id: string) => {
    setConfirmRevoke(null);
    await api(`/api/share/links/${id}/revoke`, { method: 'POST' });
    await loadLinks();
  };

  const regenerate = async () => {
    const res = await api('/api/share/regenerate-code', { method: 'POST' });
    if (res.ok) setPairingCode((await res.json()).pairingCode);
  };

  return (
    <div className="stack">
      <h1>{t('share.title')}</h1>
      <p>{t('share.lead')}</p>
      <div className="card card-notice">
        <p style={{ margin: 0 }}>🔒 {t('share.trustNote')}</p>
      </div>

      <label htmlFor="link-label">{t('share.labelPlaceholder')}</label>
      <input id="link-label" type="text" value={label} onChange={(e) => setLabel(e.target.value)} />
      <label className="check-row">
        <input type="checkbox" checked={setup} onChange={(e) => setSetup(e.target.checked)} />
        {t('share.setupRights')}
      </label>
      <button className="btn-primary btn-block" onClick={createLink} disabled={busy}>
        🔗 {busy ? t('share.creating') : t('share.createLink')}
      </button>

      {newLink && (
        <div className="card card-notice stack">
          <p style={{ margin: 0, fontWeight: 700 }}>{t('share.linkReady')}</p>
          <p className="link-box">{newLink}</p>
          <div className="qr-box">
            <QRCodeSVG value={newLink} size={200} level="M" />
          </div>
          <p className="muted" style={{ margin: 0 }}>
            📷 {t('share.qrHint')}
          </p>
          <button className="btn-primary btn-block" onClick={() => shareLink(newLink)}>
            📤 {t('share.shareButton')}
          </button>
          <button
            className="btn-block"
            onClick={async () => {
              await navigator.clipboard.writeText(newLink);
              setCopied(true);
              setTimeout(() => setCopied(false), 3000);
            }}
          >
            📋 {copied ? t('share.copied') : t('share.copy')}
          </button>
        </div>
      )}

      <h2>{t('share.manageTitle')}</h2>
      {links.length === 0 && <p className="muted">{t('share.noLinks')}</p>}
      {links.map((link) => (
        <div className="card stack" key={link.id}>
          <p style={{ margin: 0, fontWeight: 700 }}>
            {link.label || `${origin}/c/${link.token.slice(0, 6)}…`}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {t(`share.permission.${link.permission}`)}
            {' · '}
            {link.revoked_at
              ? `⛔ ${t('share.revoked')}`
              : link.last_accessed_at
                ? t('share.lastOpened', { time: fmtDateTime(link.last_accessed_at, locale) })
                : t('share.neverOpened')}
          </p>
          {!link.revoked_at && (
            <>
              <button className="btn-block" onClick={() => shareLink(`${origin}/c/${link.token}`)}>
                📤 {t('share.shareButton')}
              </button>
              <button
                className="btn-block"
                onClick={() => setQrFor(qrFor === link.id ? null : link.id)}
              >
                🔳 {qrFor === link.id ? t('share.hideQr') : t('share.showQr')}
              </button>
              {qrFor === link.id && (
                <>
                  <div className="qr-box">
                    <QRCodeSVG value={`${origin}/c/${link.token}`} size={200} level="M" />
                  </div>
                  <p className="muted" style={{ margin: 0 }}>
                    📷 {t('share.qrHint')}
                  </p>
                </>
              )}
              {confirmRevoke === link.id ? (
                <button className="btn-danger-solid btn-block" onClick={() => revoke(link.id)}>
                  ⛔ {t('share.revokeConfirm')}
                </button>
              ) : (
                <button className="btn-danger btn-block" onClick={() => setConfirmRevoke(link.id)}>
                  ⛔ {t('share.revoke')}
                </button>
              )}
            </>
          )}
        </div>
      ))}

      <h2>{t('share.codeTitle')}</h2>
      <p>{t('share.codeLead')}</p>
      <p className="code-display" aria-label={t('share.codeTitle')}>
        {pairingCode ?? '······'}
      </p>
      {pairingCode && (
        <>
          <div className="qr-box">
            <QRCodeSVG value={`${origin}/pair?code=${pairingCode}`} size={200} level="M" />
          </div>
          <p className="muted" style={{ margin: 0 }}>
            📷 {t('share.codeQrHint')}
          </p>
        </>
      )}
      <button className="btn-quiet btn-block" onClick={regenerate}>
        🔄 {t('share.regenerate')}
      </button>
      <p className="muted">{t('share.regenerateNote')}</p>
    </div>
  );
}
