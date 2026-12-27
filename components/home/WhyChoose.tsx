import { Whistle, ClipboardList, Handshake, TrendingUp, type LucideIcon } from "lucide-react";

type Content = {
  whyTitle: string;
  why1: string;
  why1Desc: string;
  why2: string;
  why2Desc: string;
  why4: string;
  why4Desc: string;
  why5: string;
  why5Desc: string;
};

const items: ((c: Content) => { title: string; desc: string; icon: LucideIcon })[] = [
  (c) => ({ title: c.why1, desc: c.why1Desc, icon: Whistle }),
  (c) => ({ title: c.why2, desc: c.why2Desc, icon: ClipboardList }),
  (c) => ({ title: c.why4, desc: c.why4Desc, icon: Handshake }),
  (c) => ({ title: c.why5, desc: c.why5Desc, icon: TrendingUp }),
];

export function WhyChoose({ content }: { content: Content }) {
  return (
    <section className="border-t border-[var(--border)] py-10 sm:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          {content.whyTitle}
        </h2>
        <div className="mt-12 grid gap-6 sm:grid-cols-2">
          {items.map((fn, i) => {
            const { title, desc, icon: Icon } = fn(content);
            return (
              <div
                key={i}
                className="flex gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] p-6 transition-all hover:border-[var(--primary)]/30"
              >
                <Icon className="w-6 h-6 shrink-0 text-[var(--primary-text)]" aria-hidden />
                <div>
                  <h3 className="font-semibold text-[var(--text-primary)]">
                    {title}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
