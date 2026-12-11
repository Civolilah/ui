/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useAtomValue } from 'jotai';
import { sha256 } from 'js-sha256';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isHosted } from '$app/common/helpers';
import { useCompanyUsers } from '$app/common/hooks/useCompanyUsers';
import {
  reactSettingsAtom,
  useSaveReactSettings,
} from '$app/common/hooks/useReactSettings';
import hostedReleaseNotes from '$app/resources/release-notes/hosted.md?raw';
import selfHostedReleaseNotes from '$app/resources/release-notes/self-hosted.md?raw';
import { Button } from '../forms';
import { Modal } from '../Modal';
import { Spinner } from '../Spinner';

const ReleaseNotesContent = lazy(() => import('./ReleaseNotesContent'));

const releaseNotes = (
  isHosted() ? hostedReleaseNotes : selfHostedReleaseNotes
).trim();

const releaseNotesHash = releaseNotes ? sha256(releaseNotes) : '';

interface Props {
  blocked: boolean;
}

export function ReleaseNotesModal({ blocked }: Props) {
  const [t] = useTranslation();

  const companyUsers = useCompanyUsers();
  const reactSettings = useAtomValue(reactSettingsAtom);
  const saveReactSettings = useSaveReactSettings();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isClosed, setIsClosed] = useState<boolean>(false);

  const isSeen =
    reactSettings?.preferences?.release_notes_seen === releaseNotesHash ||
    Object.values(companyUsers).some(
      (companyUser) =>
        companyUser.react_settings?.preferences?.release_notes_seen ===
        releaseNotesHash
    );

  const canOpen =
    Boolean(releaseNotes) &&
    reactSettings !== null &&
    !isSeen &&
    !isClosed &&
    !blocked;

  const handleClose = () => {
    setIsOpen(false);
    setIsClosed(true);

    saveReactSettings('preferences.release_notes_seen', releaseNotesHash).catch(
      () => undefined
    );
  };

  useEffect(() => {
    if (!canOpen) {
      setIsOpen(false);
      return;
    }

    const timeout = setTimeout(() => setIsOpen(true), 1500);

    return () => clearTimeout(timeout);
  }, [canOpen]);

  return (
    <Modal
      title={t('release_notes')}
      visible={isOpen}
      onClose={handleClose}
      size="regular"
    >
      <div className="max-h-[60vh] overflow-y-auto">
        <Suspense
          fallback={
            <div className="flex justify-center py-6">
              <Spinner />
            </div>
          }
        >
          <ReleaseNotesContent content={releaseNotes} />
        </Suspense>
      </div>

      <div className="flex justify-end">
        <Button behavior="button" onClick={handleClose}>
          {t('got_it')}
        </Button>
      </div>
    </Modal>
  );
}
