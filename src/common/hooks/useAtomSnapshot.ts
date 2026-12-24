/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Atom, useStore } from 'jotai';
import { useCallback, useSyncExternalStore } from 'react';

export function useAtomSnapshot<T>(atom: Atom<T>): T {
  const store = useStore();

  const subscribe = useCallback(
    (handleChange: () => void) => {
      return store.sub(atom, handleChange);
    },
    [store, atom]
  );

  const getSnapshot = useCallback(() => {
    return store.get(atom);
  }, [store, atom]);

  return useSyncExternalStore(subscribe, getSnapshot);
}
