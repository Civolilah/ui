import type { AxiosError } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toastDownloadError } from '$app/pages/documents/common/helpers';

const mocks = vi.hoisted(() => ({ error: vi.fn() }));

vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: { error: mocks.error },
}));

function blobError(status: number, body: string) {
  return {
    response: { status, data: new Blob([body]) },
  } as unknown as AxiosError<Blob>;
}

describe('toastDownloadError', () => {
  beforeEach(() => mocks.error.mockReset());

  it('shows the message from a JSON error body delivered as a blob', async () => {
    await toastDownloadError(blobError(422, '{"message":"Document is voided"}'));

    expect(mocks.error).toHaveBeenCalledWith('Document is voided');
  });

  it('falls back when the body is not JSON', async () => {
    await toastDownloadError(blobError(500, '<html>oops</html>'));

    expect(mocks.error).toHaveBeenCalledWith('something_went_wrong');
  });

  it('keeps the not-ready message for 400', async () => {
    await toastDownloadError(blobError(400, '{"message":"ignored"}'));

    expect(mocks.error).toHaveBeenCalledWith('not_ready_for_download');
  });

  it('handles a network error with no response', async () => {
    await toastDownloadError({} as AxiosError<Blob>);

    expect(mocks.error).toHaveBeenCalledWith('something_went_wrong');
  });
});
