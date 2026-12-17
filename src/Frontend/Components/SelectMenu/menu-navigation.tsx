// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { createContext, use, useMemo, useRef } from 'react';

interface MenuNavigation {
  registerItem(id: string, index: number, element: HTMLElement): void;
  unregisterItem(id: string): void;
  moveFocus(id: string, direction: 1 | -1): void;
}

const MenuNavigationContext = createContext<MenuNavigation | undefined>(
  undefined,
);

/**
 * Roving focus among the menu's items, mirroring how MUI's `MenuList`
 * navigates `MenuItem`s internally (`useRovingTabIndex`): items register
 * themselves with a stable id and their position, and navigation walks the
 * registered order. Needed because key events from embedded content (e.g. an
 * autocomplete input) are stopped before they reach the menu container, so
 * the container cannot move focus on its own.
 */
export function MenuNavigationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const itemsRef = useRef(
    new Map<string, { index: number; element: HTMLElement }>(),
  );
  const navigation = useMemo<MenuNavigation>(
    () => ({
      registerItem: (id, index, element) => {
        itemsRef.current.set(id, { index, element });
      },
      unregisterItem: (id) => {
        itemsRef.current.delete(id);
      },
      moveFocus: (id, direction) => {
        const ordered = Array.from(itemsRef.current.entries())
          .map(([itemId, { index, element }]) => ({
            id: itemId,
            element,
            index,
          }))
          .sort((a, b) => a.index - b.index)
          .filter(
            ({ element }) => element.getAttribute('aria-disabled') !== 'true',
          );
        const from = ordered.findIndex((item) => item.id === id);
        if (from === -1) {
          return;
        }
        ordered[
          (from + direction + ordered.length) % ordered.length
        ]?.element.focus();
      },
    }),
    [],
  );
  return (
    <MenuNavigationContext value={navigation}>{children}</MenuNavigationContext>
  );
}

export function useMenuNavigation() {
  return use(MenuNavigationContext);
}
