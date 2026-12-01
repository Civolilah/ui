import { useState } from 'react';
import { docuNinjaEndpoint } from '$app/common/helpers';
import {
  downloadBlob,
  extractFilenameFromHeaders,
} from '$app/common/helpers/download';
import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';
import { Document } from '$app/common/interfaces/docuninja/api';
import { toastDownloadError } from '$app/pages/documents/common/helpers';

interface Params {
  doc: Document | undefined;
}

export function useDownloadAuditLog({ doc }: Params) {
  const [isFormBusy, setIsFormBusy] = useState<boolean>(false);

  const downloadAuditLog = () => {
    if (!doc) return;

    if (!isFormBusy) {
      setIsFormBusy(true);
      toast.processing();

      request(
        'POST',
        docuNinjaEndpoint('/api/documents/:id/audit_log', {
          id: doc.id,
        }),
        {},
        {
          responseType: 'blob',
          headers: {
            Authorization: `Bearer ${localStorage.getItem(
              'X-DOCU-NINJA-TOKEN'
            )}`,
          },
        }
      )
        .then((response) => {
          const filename =
            extractFilenameFromHeaders(response.headers) || 'audit-log.pdf';

          downloadBlob(response.data, filename, 'application/pdf');
          toast.dismiss();
        })
        .catch(toastDownloadError)
        .finally(() => setIsFormBusy(false));
    }
  };

  return { isFormBusy, downloadAuditLog };
}
