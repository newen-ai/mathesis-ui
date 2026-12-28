import "@/lib/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const searchParams = vi.hoisted(() => ({ current: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => searchParams.current }));

import RegistroEnviadoPage from "./page";

describe("RegistroEnviadoPage", () => {
  it("only asks to check the inbox: the account is not confirmed yet, so there is no way to the login", () => {
    searchParams.current = new URLSearchParams("email=ana@example.com");

    const { container } = render(<RegistroEnviadoPage />);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/ana@example\.com/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector('a[href="/login"]')).toBeNull();
  });

  it("shows the generic notice when the email param is missing", () => {
    searchParams.current = new URLSearchParams();

    render(<RegistroEnviadoPage />);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
