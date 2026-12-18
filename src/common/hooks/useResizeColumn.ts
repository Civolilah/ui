import { useAtomValue, useSetAtom } from 'jotai';
import { atomWithStorage, selectAtom } from 'jotai/utils';
import { get } from 'lodash';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const NARROW_COLUMN_WIDTH = 50;

export const currentWidthAtom = atomWithStorage<Record<string, number>>(
  'columnWidths',
  {}
);

const resolveWidthVariable = (resizable: string) => {
  return `--column-width-${resizable.replace(/[^\w-]/g, '-')}`;
};

const resolveCellVariable = (resizable: string) => {
  return `--cell-max-width-${resizable.replace(/[^\w-]/g, '-')}`;
};

export const resolveCellMaxWidth = (resizable: string | undefined) => {
  return resizable ? `var(${resolveCellVariable(resizable)})` : undefined;
};

export function useResizeColumn(resizable: string | undefined) {
  const thRef = useRef<HTMLTableCellElement>(null);
  const frameRef = useRef<number>(0);
  const draggedWidthRef = useRef<number | null>(null);

  const [isResizing, setIsResizing] = useState(false);
  const [isNarrow, setIsNarrow] = useState<boolean>(false);
  const [startX, setStartX] = useState<number>(0);
  const [startWidth, setStartWidth] = useState<number>(0);

  const columnWidthAtom = useMemo(
    () =>
      selectAtom(currentWidthAtom, (widths) =>
        resizable ? get(widths, resizable, -1) : -1
      ),
    [resizable]
  );

  const currentWidth = useAtomValue(columnWidthAtom);
  const setWidths = useSetAtom(currentWidthAtom);

  const columnWidth = resizable
    ? `var(${resolveWidthVariable(resizable)})`
    : undefined;

  const inResizeZone = useCallback(
    (event: MouseEvent | React.MouseEvent) => {
      const borderThreshold = 10;
      const thWidth = thRef.current?.offsetWidth;
      const clickPosition =
        event.clientX - thRef.current!.getBoundingClientRect().left;

      return thWidth && clickPosition > thWidth - borderThreshold;
    },
    [thRef]
  );

  const applyWidth = useCallback(
    (width: number) => {
      const thead = thRef.current?.closest('thead');
      const table = thRef.current?.closest('table');

      if (!resizable || !thead || !table) return;

      if (width === -1) {
        thead.style.removeProperty(resolveWidthVariable(resizable));
        table.style.removeProperty(resolveCellVariable(resizable));
      } else {
        thead.style.setProperty(resolveWidthVariable(resizable), `${width}px`);
        table.style.setProperty(resolveCellVariable(resizable), '0px');
      }

      setIsNarrow(width !== -1 && width < NARROW_COLUMN_WIDTH);
    },
    [resizable]
  );

  useLayoutEffect(() => {
    applyWidth(currentWidth);
  }, [applyWidth, currentWidth]);

  const setCurrentWidth = useCallback(
    (width: number) => {
      if (!resizable) return;
      setWidths((prev) => ({ ...prev, [resizable]: width }));
    },
    [resizable]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!resizable || e.button !== 0) return;

      const thWidth = thRef.current?.offsetWidth;
      const clickPosition =
        e.clientX - thRef.current!.getBoundingClientRect().left;
      const borderThreshold = 15;

      if (thWidth && clickPosition > thWidth - borderThreshold) {
        setIsResizing(true);
        setStartX(e.clientX);
        setStartWidth(thWidth);
        const table = thRef.current?.closest('table');
        if (table) {
          table.style.userSelect = 'none';
        }
      }
    },
    [resizable]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      const dx = e.clientX - startX;
      const newWidth = startWidth + dx - 45; // Safe offset for snapping to the right when starting the drag

      if (newWidth >= 1) {
        draggedWidthRef.current = newWidth;

        cancelAnimationFrame(frameRef.current);
        frameRef.current = requestAnimationFrame(() => applyWidth(newWidth));
      }
    },
    [startX, startWidth, applyWidth]
  );

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);

    const table = thRef.current?.closest('table');
    if (table) {
      table.style.userSelect = '';
    }

    cancelAnimationFrame(frameRef.current);

    if (draggedWidthRef.current !== null) {
      applyWidth(draggedWidthRef.current);
      setCurrentWidth(draggedWidthRef.current);

      draggedWidthRef.current = null;
    }
  }, [applyWidth, setCurrentWidth]);

  useEffect(() => {
    if (!isResizing) return;

    const table = thRef.current?.closest('table');

    document.body.style.cursor = 'col-resize';
    table?.classList.add('is-resizing');

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);

    return () => {
      document.body.style.cursor = '';
      table?.classList.remove('is-resizing');
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, [isResizing, handleMouseMove, handleMouseUp]);

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      const borderThreshold = 30;
      const thWidth = thRef.current?.offsetWidth;
      const clickPosition =
        e.clientX - thRef.current!.getBoundingClientRect().left;

      if (resizable && thWidth && clickPosition > thWidth - borderThreshold) {
        setCurrentWidth(-1);
      }
    },
    [resizable, setCurrentWidth]
  );

  return {
    thRef,
    columnWidth,
    handleMouseDown,
    handleMouseUp,
    handleDoubleClick,
    setCurrentWidth,
    isResizing,
    isNarrow,
    inResizeZone,
  };
}
