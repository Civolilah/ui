import { getDefaultStore } from 'jotai';
import { sha256 } from 'js-sha256';
import { createElement, Fragment, useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isHosted: true,
  hostedNotes: '',
  selfHostedNotes: '',
  companyUsers: {} as object,
  request: vi.fn(),
}));

vi.mock('$app/resources/release-notes/hosted.md?raw', () => ({
  get default() {
    return mocks.hostedNotes;
  },
}));
vi.mock('$app/resources/release-notes/self-hosted.md?raw', () => ({
  get default() {
    return mocks.selfHostedNotes;
  },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => [(key: string) => key],
}));
vi.mock('react-redux', () => ({
  useSelector: (selector: (state: object) => unknown) =>
    selector({
      user: { user: { id: 'user-id', created_at: 0 } },
      companyUsers: { api: mocks.companyUsers },
    }),
}));
vi.mock('$app/common/colors', () => ({ useColorScheme: () => ({}) }));
vi.mock('$app/common/helpers', () => ({
  isHosted: () => mocks.isHosted,
  endpoint: (url: string) => url,
}));
vi.mock('$app/common/helpers/request', () => ({ request: mocks.request }));
vi.mock('$app/common/helpers/toast/toast', () => ({ toast: {} }));
vi.mock('$app/components/forms', () => ({
  Button: ({ children, onClick }: any) =>
    createElement('button', { onClick }, children),
  InputField: () => null,
}));
vi.mock('$app/components/Modal', () => ({
  Modal: ({ title, visible, children }: any) =>
    visible ? createElement('section', { title }, children) : null,
}));
vi.mock('$app/components/Spinner', () => ({ Spinner: () => null }));
vi.mock('$app/components/release-notes/ReleaseNotesContent', () => ({
  default: ({ content }: any) => createElement('article', {}, content),
}));

const HOSTED_NOTES = 'Hosted release notes';
const SELF_HOSTED_NOTES = 'Self-hosted release notes';
const HOSTED_NOTES_HASH = sha256(HOSTED_NOTES);

const loadModules = async () => {
  const { Feedback } = await import('$app/components/Feedback');
  const { ReleaseNotesModal } = await import(
    '$app/components/release-notes/ReleaseNotesModal'
  );
  const { useOpenFeedbackSlider } = await import(
    '$app/common/hooks/useOpenFeedbackSlider'
  );
  const { reactSettingsAtom } = await import(
    '$app/common/hooks/useReactSettings'
  );

  function Dashboard() {
    const openFeedbackSlider = useOpenFeedbackSlider();

    useEffect(() => {
      openFeedbackSlider();
    }, []);

    return createElement(Feedback);
  }

  return { Dashboard, ReleaseNotesModal, reactSettingsAtom };
};

let renderer: ReactTestRenderer | undefined;

const setPreferences = async (preferences: object) => {
  const { reactSettingsAtom } = await loadModules();

  act(() => getDefaultStore().set(reactSettingsAtom, { preferences } as any));
};

const render = async ({ blocked = false, isOnDashboard = false } = {}) => {
  const { Dashboard, ReleaseNotesModal } = await loadModules();

  const element = createElement(
    Fragment,
    {},
    createElement(ReleaseNotesModal, { blocked }),
    isOnDashboard && createElement(Dashboard)
  );

  act(() => {
    if (renderer) {
      renderer.update(element);
    } else {
      renderer = create(element);
    }
  });
};

const wait = async (milliseconds: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
    await vi.dynamicImportSettled();
  });
};

const clickGotIt = async () => {
  const modal = renderer?.root.findByProps({ title: 'release_notes' });

  await act(async () => modal?.findByType('button').props.onClick());
};

const areNotesVisible = () => {
  return Boolean(renderer?.root.findAllByType('article').length);
};

const isSliderVisible = () => {
  return JSON.stringify(renderer?.toJSON()).includes('feedback_slider_title');
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('VITE_IS_TEST', 'false');
  vi.stubEnv('VITE_DISABLE_FEEDBACK_FEATURE', 'false');

  mocks.isHosted = true;
  mocks.hostedNotes = `${HOSTED_NOTES}\n`;
  mocks.selfHostedNotes = `${SELF_HOSTED_NOTES}\n`;
  mocks.companyUsers = {};
  mocks.request.mockReset().mockResolvedValue({});
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;

  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('release notes modal', () => {
  it.each([
    ['hosted', true, HOSTED_NOTES],
    ['self-hosted', false, SELF_HOSTED_NOTES],
  ])('opens the %s notes after a short delay', async (_name, isHosted, notes) => {
    mocks.isHosted = isHosted;
    await setPreferences({});
    await render();

    await wait(1499);
    expect(areNotesVisible()).toBe(false);

    await wait(1);
    expect(renderer?.root.findByType('article').children).toEqual([notes]);
  });

  it('stays closed when there are no release notes', async () => {
    mocks.hostedNotes = '\n';
    await setPreferences({});
    await render();

    await wait(5000);
    expect(areNotesVisible()).toBe(false);
  });

  it('stays closed in embedded mode', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => (key === 'X-EMBED' ? '1' : null),
    });
    await setPreferences({});
    await render();

    await wait(5000);
    expect(areNotesVisible()).toBe(false);
  });

  it('stays closed in test builds', async () => {
    vi.stubEnv('VITE_IS_TEST', 'true');
    await setPreferences({});
    await render();

    await wait(5000);
    expect(areNotesVisible()).toBe(false);
  });

  it('waits until the settings are loaded', async () => {
    await render();

    await wait(5000);
    expect(areNotesVisible()).toBe(false);

    await setPreferences({});
    await wait(1500);
    expect(areNotesVisible()).toBe(true);
  });

  it('closes while it is blocked without marking the notes as seen', async () => {
    await setPreferences({});
    await render({ blocked: true });

    await wait(5000);
    expect(areNotesVisible()).toBe(false);

    await render({ blocked: false });
    await wait(1500);
    expect(areNotesVisible()).toBe(true);

    await render({ blocked: true });
    expect(areNotesVisible()).toBe(false);
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('stays closed when the notes were seen in the current company', async () => {
    await setPreferences({ release_notes_seen: HOSTED_NOTES_HASH });
    await render();

    await wait(5000);
    expect(areNotesVisible()).toBe(false);
  });

  it('stays closed when the notes were seen in another company', async () => {
    const preferences = { release_notes_seen: HOSTED_NOTES_HASH };

    mocks.companyUsers = [
      { react_settings: {} },
      { react_settings: { preferences } },
    ];
    await setPreferences({});
    await render();

    await wait(5000);
    expect(areNotesVisible()).toBe(false);
  });

  it('opens when only older notes were seen', async () => {
    await setPreferences({ release_notes_seen: sha256('Older notes') });
    await render();

    await wait(1500);
    expect(areNotesVisible()).toBe(true);
  });

  it('saves the notes as seen and stays closed', async () => {
    await setPreferences({ use_system_fonts: true });
    await render();
    await wait(1500);

    await clickGotIt();
    await wait(5000);

    expect(areNotesVisible()).toBe(false);
    expect(mocks.request).toHaveBeenCalledExactlyOnceWith(
      'PUT',
      '/api/v1/company_users/user-id/preferences',
      {
        react_settings: {
          preferences: {
            use_system_fonts: true,
            release_notes_seen: HOSTED_NOTES_HASH,
          },
        },
      }
    );
  });

  it('does not open again when saving fails', async () => {
    mocks.request.mockRejectedValue(new Error('Server error'));
    await setPreferences({});
    await render();
    await wait(1500);

    await clickGotIt();
    await setPreferences({});
    await wait(5000);

    expect(areNotesVisible()).toBe(false);
  });
});

describe('release notes and the feedback slider', () => {
  it('shows the slider on the next dashboard visit after the notes', async () => {
    await setPreferences({});
    await render({ isOnDashboard: true });

    await wait(5000);
    expect(areNotesVisible()).toBe(true);
    expect(isSliderVisible()).toBe(false);
    expect(mocks.request).not.toHaveBeenCalled();

    await clickGotIt();
    await wait(5000);
    expect(areNotesVisible()).toBe(false);
    expect(isSliderVisible()).toBe(false);

    await render({ isOnDashboard: false });
    await render({ isOnDashboard: true });
    await wait(5000);
    expect(areNotesVisible()).toBe(false);
    expect(isSliderVisible()).toBe(true);
  });

  it('shows the slider right away when there are no release notes', async () => {
    mocks.hostedNotes = '';
    await setPreferences({});
    await render({ isOnDashboard: true });

    await wait(1000);
    expect(isSliderVisible()).toBe(true);
  });
});
