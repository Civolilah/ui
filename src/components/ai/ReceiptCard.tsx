/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import classNames from 'classnames';
import { LuAlertTriangle, LuCheck, LuX } from 'react-icons/lu';
import { IconType } from 'react-icons';
import { useColorScheme } from '$app/common/colors';
import { AiReceipt, AiWriteOutcome } from '$app/common/interfaces/ai';
import { Icon } from '$app/components/icons/Icon';
import { RecordRow } from './RecordRow';

interface Props {
  receipt: AiReceipt;
}

interface Look {
  icon: IconType;
  card: string;
  badge: string;
}

const WARNING: Look = {
  icon: LuAlertTriangle,
  card: 'border-amber-500/30 bg-amber-500/10',
  badge: 'bg-amber-500',
};

const LOOKS: Record<AiWriteOutcome, Look> = {
  done: {
    icon: LuCheck,
    card: 'border-green-500/30 bg-green-500/10',
    badge: 'bg-green-500',
  },
  partial: WARNING,
  unknown: WARNING,
  failed: {
    icon: LuX,
    card: 'border-red-500/30 bg-red-500/10',
    badge: 'bg-red-500',
  },
};

export function ReceiptCard({ receipt }: Props) {
  const colors = useColorScheme();

  const { title, status, records, skipped, note } = receipt;
  const { icon, card, badge } = LOOKS[status];

  return (
    <div
      className={classNames('overflow-hidden rounded-2xl border text-sm', card)}
    >
      <div className="flex items-center gap-3 p-4">
        <div
          className={classNames(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            badge
          )}
        >
          <Icon element={icon} size={18} color="#ffffff" />
        </div>

        <span className="min-w-0 break-words font-medium">{title}</span>
      </div>

      {records.length > 0 && (
        <div className="pb-2">
          {records.map((row) => (
            <RecordRow key={row.id} row={row} />
          ))}
        </div>
      )}

      {skipped.map((item, index) => (
        <div
          key={index}
          className="px-4 pb-2 text-xs"
          style={{ color: colors.$22 }}
        >
          {item.label}: {item.skipped}
        </div>
      ))}

      {note && (
        <div className="px-4 pb-3 text-xs" style={{ color: colors.$22 }}>
          {note}
        </div>
      )}
    </div>
  );
}
