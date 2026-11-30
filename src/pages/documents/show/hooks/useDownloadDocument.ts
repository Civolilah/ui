import type { AxiosError } from 'axios';
import { useState } from 'react';
import { docuNinjaEndpoint } from '$app/common/helpers';
import {
  downloadBlob,
  extractFilenameFromHeaders,
} from '$app/common/helpers/download';
import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';
import { Document } from '$app/common/interfaces/docuninja/api';
import { ValidationBag } from '$app/common/interfaces/validation-bag';

interface Params {
  doc: Document | undefined;
}

export function useDownloadDocument({ doc }: Params) {
  const [isFormBusy, setIsFormBusy] = useState<boolean>(false);

  const downloadDocument = () => {
    if (!doc) return;

    if (!isFormBusy) {
      setIsFormBusy(true);
      toast.processing();

      request(
        'POST',
        docuNinjaEndpoint(`/api/documents/${doc.id}/download`),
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
            extractFilenameFromHeaders(response.headers) || 'document.pdf';

          downloadBlob(response.data, filename, 'application/pdf');
        })
        .catch((error: AxiosError<ValidationBag>) => {
          if (error.response?.status === 422) {
            toast.error(error.response.data.message || 'something_went_wrong');
          } else if (error.response?.status === 400) {
            toast.error('not_ready_for_download');
          } else {
            toast.error('something_went_wrong');
          }
        })
        .finally(() => setIsFormBusy(false));
    }
  };

  return { isFormBusy, downloadDocument };
}
