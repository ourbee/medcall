/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useT } from '@/lib/client/i18n';
import { rememberSent } from '@/lib/client/sent';

export type SetupState = { connected: boolean; startToken: string | null; locale: string };

// The family member's side of connecting a parent's phone: one link to send.
export default function ConnectPhone({
  shareToken,
  setup,
  hasMedicines,
  onChange,
}: {
  shareToken: string;
  setup: SetupState;
  hasMedicines: boolean;
  onChange: () => Promise<void>;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (setup.startToken) rememberSent(setup.startToken);
  }, [setup.startToken]);

  const newLink = async () => {
    setFailed(false);
    setConfirming(false);
    try {
      const res = await fetch(`/api/care/${shareToken}/start-link`, { method: 'POST' });
      if (!res.ok) throw new Error('failed');
      await onChange();
    } catch {
      setFailed(true);
    }
  };
  const error = failed && <p className="status-word status-missed">⚠️ {t('common.error')}</p>;

  if (!setup.startToken) {
    // Not connected and no usable link: the last one ran out.
    if (!setup.connected) {
      return (
        <div className="card card-notice stack">
          <p style={{ margin: 0 }}>⚠️ {t('connect.expired')}</p>
          {error}
          <button className="btn-primary btn-block" onClick={newLink}>
            🔗 {t('connect.new')}
          </button>
        </div>
      );
    }
    return (
      <div className="stack">
        {error}
        {confirming ? (
          <div className="card card-notice stack">
            <p style={{ margin: 0 }}>{t('connect.replaceWarn')}</p>
            <button className="btn-primary btn-block" onClick={newLink}>
              🔗 {t('connect.new')}
            </button>
            <button className="btn-quiet btn-block" onClick={() => setConfirming(false)}>
              {t('meds.cancel')}
            </button>
          </div>
        ) : (
          <button className="btn-quiet btn-block" onClick={() => setConfirming(true)}>
            📱 {t('connect.replace')}
          </button>
        )}
      </div>
    );
  }

  const url = `${window.location.origin}/start/${setup.startToken}?l=${setup.locale}`;
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };
  const send = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MedCall', url });
      } catch {
        // closed the share sheet
      }
      return;
    }
    await copy();
  };

  return (
    <div className="card card-notice stack">
      <h2 style={{ marginTop: 0 }}>📱 {t('connect.title')}</h2>
      {hasMedicines ? (
        <>
          <p>{t('connect.body')}</p>
          <button className="btn-primary btn-block" onClick={send}>
            📤 {t('share.shareButton')}
          </button>
          <button className="btn-block" onClick={copy}>
            📋 {copied ? t('share.copied') : t('share.copy')}
          </button>
          <button className="btn-block" onClick={() => setShowQr(!showQr)}>
            🔳 {showQr ? t('share.hideQr') : t('share.showQr')}
          </button>
          {showQr && (
            <div className="qr-box">
              <QRCodeSVG value={url} size={200} level="M" />
            </div>
          )}
          <p className="muted">{t('connect.note')}</p>
        </>
      ) : (
        <p style={{ marginBottom: 0 }}>{t('connect.medsFirst')}</p>
      )}
    </div>
  );
}
