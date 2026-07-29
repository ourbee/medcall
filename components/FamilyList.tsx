/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/client/store';
import { useT } from '@/lib/client/i18n';

// The family members this phone follows. Purely local: each entry is a
// care-link token remembered from an opened link or a typed pairing code.
export default function FamilyList({ showEmpty = false }: { showEmpty?: boolean }) {
  const { family, renameFamilyLink, removeFamilyLink } = useApp();
  const t = useT();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  if (family.length === 0) {
    return showEmpty ? <p className="muted">{t('family.empty')}</p> : null;
  }

  return (
    <>
      {family.map((member) => (
        <div className="card stack" key={member.token}>
          <p style={{ margin: 0, fontWeight: 700 }}>
            👪 {member.label || t('family.defaultLabel')}
          </p>
          {renaming === member.token ? (
            <div className="row">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                aria-label={t('family.rename')}
                placeholder={t('family.namePlaceholder')}
              />
              <button
                onClick={() => {
                  renameFamilyLink(member.token, draft.trim() || null);
                  setRenaming(null);
                }}
              >
                {t('family.saveName')}
              </button>
            </div>
          ) : (
            <Link
              href={`/c/${member.token}`}
              className="btn btn-primary btn-block"
              style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}
            >
              👀 {t('family.open')}
            </Link>
          )}
          <div className="row">
            <button
              className="btn-quiet"
              onClick={() => {
                setRenaming(member.token);
                setDraft(member.label ?? '');
                setConfirmRemove(null);
              }}
            >
              ✏️ {t('family.rename')}
            </button>
            {confirmRemove === member.token ? (
              <button className="btn-danger-solid" onClick={() => removeFamilyLink(member.token)}>
                {t('family.removeConfirm')}
              </button>
            ) : (
              <button className="btn-danger" onClick={() => setConfirmRemove(member.token)}>
                {t('family.remove')}
              </button>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
