/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Link } from 'react-router-dom';
import { useAccentColor } from '$app/common/hooks/useAccentColor';
import { AiRecordType } from '$app/common/interfaces/ai';
import { useAiNavigation } from './common/hooks';

interface Props {
  type: AiRecordType;
  id: string;
  label: string;
}

export function RecordLink({ type, id, label }: Props) {
  const accentColor = useAccentColor();
  const { visit, urlOf } = useAiNavigation();

  const url = urlOf(type, id);

  return (
    <Link
      to={url}
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey) {
          event.preventDefault();
          visit(url);
        }
      }}
      className="font-medium hover:underline"
      style={{ color: accentColor }}
    >
      {label}
    </Link>
  );
}
