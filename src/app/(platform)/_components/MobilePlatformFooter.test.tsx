import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
  useRouter: () => ({ push: vi.fn() }),
}));

const listMyChatsMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/chat", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/chat")>()),
  listMyChats: listMyChatsMock,
}));

import { MobilePlatformFooter } from "./MobilePlatformFooter";
import {
  UNREAD_MESSAGES_POLL_MS,
  resetUnreadMessagesStoreForTests,
} from "../_lib/hooks/useUnreadMessagesCount";

function chatsWithUnread(...counts: number[]) {
  return { data: { chats: counts.map((unreadMessagesCount) => ({ unreadMessagesCount })) } };
}

const messagesButton = () => screen.getByRole("button", { name: /Mensajes/ });

beforeEach(() => {
  vi.useFakeTimers();
  resetUnreadMessagesStoreForTests();
  listMyChatsMock.mockReset();
});

afterEach(() => {
  resetUnreadMessagesStoreForTests();
  vi.useRealTimers();
});

describe("MobilePlatformFooter unread messages badge", () => {
  it("shows the total unread messages on Mensajes", async () => {
    listMyChatsMock.mockResolvedValue(chatsWithUnread(2, 3));
    render(<MobilePlatformFooter />);
    await act(async () => {});

    expect(within(messagesButton()).getByTestId("unread-badge")).toHaveTextContent("5");
  });

  it("hides the badge when nothing is unread", async () => {
    listMyChatsMock.mockResolvedValue(chatsWithUnread(0, 0));
    render(<MobilePlatformFooter />);
    await act(async () => {});

    expect(within(messagesButton()).queryByTestId("unread-badge")).toBeNull();
  });

  it("refreshes the count on every poll", async () => {
    listMyChatsMock.mockResolvedValueOnce(chatsWithUnread(1)).mockResolvedValue(chatsWithUnread(150));
    render(<MobilePlatformFooter />);
    await act(async () => {});
    expect(within(messagesButton()).getByTestId("unread-badge")).toHaveTextContent("1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNREAD_MESSAGES_POLL_MS);
    });
    expect(within(messagesButton()).getByTestId("unread-badge")).toHaveTextContent("99+");
  });

  it("keeps the last count when a poll fails", async () => {
    listMyChatsMock.mockResolvedValueOnce(chatsWithUnread(4)).mockRejectedValue(new Error("offline"));
    render(<MobilePlatformFooter />);
    await act(async () => {});

    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNREAD_MESSAGES_POLL_MS);
    });
    expect(within(messagesButton()).getByTestId("unread-badge")).toHaveTextContent("4");
  });

  it("fetches once per interval no matter how many consumers are mounted", async () => {
    listMyChatsMock.mockResolvedValue(chatsWithUnread(1));
    render(
      <>
        <MobilePlatformFooter />
        <MobilePlatformFooter />
      </>
    );
    await act(async () => {});
    expect(listMyChatsMock).toHaveBeenCalledTimes(1);
  });
});
