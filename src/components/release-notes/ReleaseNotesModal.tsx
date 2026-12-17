/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  releaseNotes,
  releaseNotesHash,
  useHasUnseenReleaseNotes,
} from '$app/common/hooks/useHasUnseenReleaseNotes';
import { useSaveReactSettings } from '$app/common/hooks/useReactSettings';
import { Button } from '../forms';
import { Modal } from '../Modal';
import { Spinner } from '../Spinner';

const ReleaseNotesContent = lazy(() => import('./ReleaseNotesContent'));

interface Props {
  blocked: boolean;
}

export function ReleaseNotesModal({ blocked }: Props) {
  const [t] = useTranslation();

  const saveReactSettings = useSaveReactSettings();
  const hasUnseenReleaseNotes = useHasUnseenReleaseNotes();

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isClosed, setIsClosed] = useState<boolean>(false);

  const canOpen = hasUnseenReleaseNotes && !isClosed && !blocked;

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
