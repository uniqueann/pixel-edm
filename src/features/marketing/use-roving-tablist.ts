"use client";

import { useRef, type KeyboardEvent } from "react";

type RovingTablistOptions<T extends string> = {
  /** tab 的稳定顺序，用于计算首尾与 Home / End。 */
  keys: readonly T[];
  /** 当前选中（并应进入 Tab 顺序）的 tab。 */
  activeKey: T;
  /** 方向键切换时同步选中项，保持“选中跟随焦点”。 */
  onActivate: (key: T) => void;
};

/**
 * WAI-ARIA tabs 的 roving tabindex 实现：
 * 只有当前 tab 的 tabIndex 为 0，其余为 -1；方向键 / Home / End 切换选中并移动焦点。
 * 模板画廊在桌面为纵向列表、平板为横向 rail、手机为 2×3 网格，因此四个方向键都接受。
 */
export function useRovingTablist<T extends string>({
  keys,
  activeKey,
  onActivate,
}: RovingTablistOptions<T>) {
  const tabRefs = useRef(new Map<T, HTMLButtonElement>());

  const registerTab = (key: T) => (node: HTMLButtonElement | null) => {
    if (node) {
      tabRefs.current.set(key, node);
    } else {
      tabRefs.current.delete(key);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    // 用实际焦点所在的 tab 计算起点，避免鼠标点击与选中状态短暂不同步时跳错位置。
    const focusedIndex = keys.findIndex(
      (key) => tabRefs.current.get(key) === event.currentTarget,
    );
    const currentIndex =
      focusedIndex >= 0 ? focusedIndex : keys.indexOf(activeKey);

    let nextIndex: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = (currentIndex + 1) % keys.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = (currentIndex - 1 + keys.length) % keys.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = keys.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextKey = keys[nextIndex];
    if (!nextKey) return;
    onActivate(nextKey);
    tabRefs.current.get(nextKey)?.focus();
  };

  const getTabIndex = (key: T) => (key === activeKey ? 0 : -1);

  return { registerTab, handleKeyDown, getTabIndex };
}
