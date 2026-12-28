"use client";

import { useSyncExternalStore } from "react";
import { listMyChats } from "@/lib/api/chat";

export const UNREAD_MESSAGES_POLL_MS = 30_000;
const CHATS_PAGE_SIZE = 30;

type Listener = () => void;

/*
 * One shared poll for the unread messages counter. The desktop top bar (rendered per page) and the mobile
 * footer (rendered by the platform layout, also on pages without a top bar such as /mensajes) both read it,
 * so they always agree and the chats list is fetched once per interval instead of once per consumer.
 */
let unreadCount = 0;
let intervalId: number | null = null;
const listeners = new Set<Listener>();

function setUnreadCount(next: number) {
  if (next === unreadCount) {
    return;
  }
  unreadCount = next;
  listeners.forEach((listener) => listener());
}

async function refreshUnreadMessagesCount() {
  try {
    const result = await listMyChats(CHATS_PAGE_SIZE);
    const total = result.data.chats.reduce((sum, chat) => sum + chat.unreadMessagesCount, 0);
    setUnreadCount(Math.max(0, total));
  } catch {
    // A failed poll keeps the last known count; the next tick retries. Same behavior the top bar had.
  }
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (intervalId === null) {
    void refreshUnreadMessagesCount();
    intervalId = window.setInterval(() => {
      void refreshUnreadMessagesCount();
    }, UNREAD_MESSAGES_POLL_MS);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };
}

const getSnapshot = () => unreadCount;
const getServerSnapshot = () => 0;

export function useUnreadMessagesCount(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Test-only: forget the shared state between tests. */
export function resetUnreadMessagesStoreForTests() {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
  }
  intervalId = null;
  unreadCount = 0;
  listeners.clear();
}
