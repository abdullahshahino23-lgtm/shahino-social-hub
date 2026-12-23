import { useState } from "react";
import { PLATFORMS, SLOTS_PER_PLATFORM } from "./accountSlots";
import type { Platform } from "./types";
import "./app.css";

const meta: Record<Platform, { label: string; icon: string; main: boolean }> = {
  snapchat: { label: "Snapchat", icon: "◉", main: true },
  tiktok: { label: "TikTok", icon: "♪", main: true },
  instagram: { label: "Instagram", icon: "◎", main: true },
  facebook: { label: "Facebook", icon: "f", main: false },
  youtube: { label: "YouTube", icon: "▷", main: false },
  other: { label: "منصات أخرى", icon: "@", main: false },
};

export default function App() {
  const [open, setOpen] = useState<Platform | null>(null);

  return (
    <main className="shell" dir="rtl">
      <header className="topbar">
        <h1>SHAHINO SOCIAL HUB</h1>
        <span className="chip">تصور مبدئي</span>
      </header>

      <section className="grid" aria-label="المنصات">
        {PLATFORMS.map((platform) => {
          const m = meta[platform];
          const active = open === platform;
          return (
            <button
              type="button"
              key={platform}
              className={`card${m.main ? " main" : ""}${active ? " active" : ""}`}
              onClick={() => setOpen(active ? null : platform)}
              aria-expanded={active}
            >
              <span className="icon" aria-hidden="true">{m.icon}</span>
              <span className="name">{m.label}</span>
              <span className="count">{SLOTS_PER_PLATFORM}</span>
              <span className="unit">حسابات</span>
            </button>
          );
        })}
      </section>

      {open && (
        <section className="panel" aria-label={`حسابات ${meta[open].label}`}>
          <h2>{meta[open].label} — الحسابات الخمسة</h2>
          <div className="slots">
            {Array.from({ length: SLOTS_PER_PLATFORM }, (_, i) => (
              <div className="slot" key={i}>
                <span>الحساب {i + 1}</span>
                <b>غير مرتبط</b>
              </div>
            ))}
          </div>
          <button type="button" className="connect" disabled>
            ربط الحساب — يتطلب إعداد OAuth الرسمي
          </button>
          <p className="hint">
            الربط الفعلي يبدأ بعد إعداد مشروع Firebase واعتماد مفاتيح OAuth لكل منصة.
          </p>
        </section>
      )}

      <footer className="total">
        <span>إجمالي السعة المقترحة</span>
        <strong>{PLATFORMS.length * SLOTS_PER_PLATFORM} حساباً</strong>
      </footer>
    </main>
  );
}
