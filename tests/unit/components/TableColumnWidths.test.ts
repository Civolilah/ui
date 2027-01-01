import { createStore, Provider } from 'jotai';
import { createElement, Profiler, type ReactElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';
import { currentWidthAtom } from '$app/common/hooks/useResizeColumn';
import { Td } from '$app/components/tables/Td';
import { Th } from '$app/components/tables/Th';

vi.mock('$app/common/colors', () => ({ useColorScheme: () => ({}) }));
vi.mock('$app/common/hooks/useAccentColor', () => ({
  useAccentColor: () => '#123456',
}));

test('saving and resetting a width only re-renders the affected header', () => {
  const store = createStore();
  const client = '/api/v1/invoices.client_id';
  const amount = '/api/v1/invoices.amount';
  const renders = new Set<string>();
  const measure = (id: string, child: ReactElement) =>
    createElement(Profiler, { id, onRender: () => renders.add(id) }, child);

  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      createElement(
        Provider,
        { store },
        measure('Client header', createElement(Th, { resizable: client })),
        measure('Amount header', createElement(Th, { resizable: amount })),
        measure('Client cell', createElement(Td, { resizable: client })),
        measure('Amount cell', createElement(Td, { resizable: amount }))
      )
    );
  });

  try {
    for (const width of [120, 35, -1]) {
      renders.clear();
      act(() => {
        store.set(currentWidthAtom, { [client]: width });
      });
      expect([...renders]).toEqual(['Client header']);
    }
  } finally {
    act(() => renderer.unmount());
  }
});
