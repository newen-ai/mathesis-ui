import { ReactNode } from "react";
import { AppCard } from "@/components/ui/AppCard";
import { navItems } from "../_lib/constants";
import { TopBar } from "./TopBar";

type ModulePageProps = {
  title: string;
  subtitle: string;
  hideHeader?: boolean;
  lockDesktopScroll?: boolean;
  children: ReactNode;
};

export function ModulePage({
  title,
  subtitle,
  hideHeader = false,
  lockDesktopScroll = false,
  children,
}: ModulePageProps) {
  const rootClassName = lockDesktopScroll
    ? "sophium-shell min-h-screen md:flex md:h-dvh md:min-h-dvh md:flex-col md:overflow-hidden"
    : "sophium-shell min-h-screen";
  const mainClassName = lockDesktopScroll
    ? "mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8 md:flex md:min-h-0 md:flex-1 md:flex-col md:overflow-hidden"
    : "mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8";
  const sectionClassName = `${hideHeader ? "mt-0" : "mt-4"} space-y-4${
    lockDesktopScroll ? " md:flex md:flex-1 md:min-h-0 md:flex-col md:overflow-hidden" : ""
  }`;

  return (
    <div className={rootClassName}>
      <TopBar navItems={navItems} />
      <main className={mainClassName}>
        {!hideHeader ? (
          <AppCard className="px-4 py-3 sm:p-6">
            <h1 className="sophium-heading-primary font-display text-scale-5 font-semibold">{title}</h1>
            <p className="mt-1 text-scale-2 text-[var(--text-secondary)]">{subtitle}</p>
          </AppCard>
        ) : null}

        <section className={sectionClassName}>{children}</section>
      </main>
    </div>
  );
}
