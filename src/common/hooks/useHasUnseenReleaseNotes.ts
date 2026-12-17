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
import hostedReleaseNotes from '$app/resources/release-notes/hosted.md?raw';
import selfHostedReleaseNotes from '$app/resources/release-notes/self-hosted.md?raw';
import { isHosted } from '../helpers';
import { isEmbedded } from '../helpers/embed';
import { useCompanyUsers } from './useCompanyUsers';
import { reactSettingsAtom } from './useReactSettings';

export const releaseNotes = (
  isHosted() ? hostedReleaseNotes : selfHostedReleaseNotes
).trim();

export const releaseNotesHash = releaseNotes ? sha256(releaseNotes) : '';

export function useHasUnseenReleaseNotes(): boolean {
  const companyUsers = useCompanyUsers();
  const reactSettings = useAtomValue(reactSettingsAtom);

  const isTestBuild = import.meta.env.VITE_IS_TEST === 'true';

  if (!releaseNotes || isTestBuild || isEmbedded()) {
    return false;
  }

  if (reactSettings === null) {
    return false;
  }

  const isSeenInCurrentCompany =
    reactSettings.preferences?.release_notes_seen === releaseNotesHash;

  const isSeenInAnyCompany = Object.values(companyUsers).some(
    (companyUser) =>
      companyUser.react_settings?.preferences?.release_notes_seen ===
      releaseNotesHash
  );

  return !isSeenInCurrentCompany && !isSeenInAnyCompany;
}
