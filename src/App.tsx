import { useEffect, useMemo, useState } from "react";
import { PLATFORMS, SLOTS_PER_PLATFORM } from "./accountSlots";
import type { Platform } from "./types";
import {
  adminDeleteUser, adminSetStatus, adminUsers, countVisit, currentUser,
  deleteAccount, login, logout, myAccounts, register, saveAccount,
  type HubAccount, type HubUser,
} from "./store";
import "./app.css";

const meta: Record<Platform, { label: string; icon: string; main: boolean; base: string }> = {
  snapchat: { label: "Snapchat", icon: "◉", main: true, base: "https://www.snapchat.com/add/" },
  tiktok: { label: "TikTok", icon: "♪", main: true, base: "https://www.tiktok.com/@" },
  instagram: { label: "Instagram", icon: "◎", main: true, base: "https://www.instagram.com/" },
  facebook: { label: "Facebook", icon: "f", main: false, base: "https://www.facebook.com/" },
  youtube: { label: "YouTube", icon: "▷", main: false, base: "https://www.youtube.com/@" },
  other: { label: "منصات أخرى", icon: "@", main: false, base: "" },
};

function accountUrl(a: HubAccount): string {
  const link = a.link.trim();
  if (/^https?:\/\//i.test(link)) return link;
  const handle = link.replace(/^@/, "");
  return meta[a.platform].base ? meta[a.platform].base + handle : "https://" + handle;
}

export default function App() {
  const [user, setUser] = useState<HubUser | null>(() => currentUser());
  const [visits, setVisits] = useState(0);
  const [open, setOpen] = useState<Platform | null>(null);
  const [accounts, setAccounts] = useState<HubAccount[]>([]);
  const [showAdmin, setShowAdmin] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => { setVisits(countVisit()); }, []);
  useEffect(() => { if (user) setAccounts(myAccounts(user.id)); }, [user]);

  const refresh = () => { if (user) setAccounts(myAccounts(user.id)); };
  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const filled = useMemo(() => {
    const m = {} as Record<Platform, number>;
    for (const p of PLATFORMS) m[p] = accounts.filter((a) => a.platform === p).length;
    return m;
  }, [accounts]);

  if (!user) return <AuthScreen visits={visits} onDone={setUser} />;

  return (
    <main className="shell" dir="rtl">
      <header className="topbar">
        <h1>SHAHINO SOCIAL HUB</h1>
        <span className="chip">شغال ✅</span>
      </header>

      <div className="userbar">
        <span>أهلًا {user.name}{user.role === "admin" ? " (المدير الرئيسي)" : ""}</span>
        <span className="userbar-btns">
          {user.role === "admin" && (
            <button type="button" className="mini" onClick={() => setShowAdmin(!showAdmin)}>
              {showAdmin ? "إغلاق لوحة المدير" : "لوحة المدير"}
            </button>
          )}
          <button type="button" className="mini" onClick={() => { logout(); setUser(null); }}>
            تسجيل خروج
          </button>
        </span>
      </div>

      {showAdmin && user.role === "admin" && <AdminPanel me={user} flash={flash} />}

      <p className="hint top-hint">
        دوس على أي منصة وضيف حساباتك — الحساب بيتفعّل فورًا أول ما تدوس حفظ.
        بياناتك محفوظة على جهازك دلوقتي، والمزامنة السحابية بتتفعّل بعد ربط Firebase.
      </p>

      <section className="grid" aria-label="المنصات">
        {PLATFORMS.map((platform) => {
          const m = meta[platform];
          const active = open === platform;
          return (
            <button
              type="button" key={platform}
              className={`card${m.main ? " main" : ""}${active ? " active" : ""}`}
              onClick={() => setOpen(active ? null : platform)}
              aria-expanded={active}
            >
              <span className="icon" aria-hidden="true">{m.icon}</span>
              <span className="name">{m.label}</span>
              <span className="count">{filled[platform]}<small>/{SLOTS_PER_PLATFORM}</small></span>
              <span className="unit">حسابات مفعّلة</span>
            </button>
          );
        })}
      </section>

      {open && (
        <PlatformPanel
          platform={open}
          accounts={accounts.filter((a) => a.platform === open)}
          onSave={(slot, name, link) => {
            saveAccount(user.id, open, slot, name, link);
            refresh();
            flash("اتفعّل الحساب ✅");
          }}
          onDelete={(id) => { deleteAccount(user.id, id); refresh(); flash("اتحذف الحساب"); }}
        />
      )}

      <footer className="total">
        <span>حساباتك المفعّلة {accounts.length} من {PLATFORMS.length * SLOTS_PER_PLATFORM}</span>
        <strong>{accounts.length} حساباً</strong>
      </footer>
      <p className="visits">👁 عدد الزوار: {visits}</p>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function AuthScreen({ visits, onDone }: { visits: number; onDone: (u: HubUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const u = mode === "register"
        ? await register(name, email, password)
        : await login(email, password);
      onDone(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، جرّب تاني");
    } finally { setBusy(false); }
  };

  return (
    <main className="shell" dir="rtl">
      <header className="topbar">
        <h1>SHAHINO SOCIAL HUB</h1>
        <span className="chip">شغال ✅</span>
      </header>
      <p className="hint top-hint">
        منصتك لإدارة حساباتك: 6 منصات × 5 حسابات = 30 حساباً،
        وكل حساب بتضيفه بيتفعّل على طول.
      </p>
      <form className="panel auth" onSubmit={submit}>
        <h2>{mode === "register" ? "إنشاء حساب جديد" : "تسجيل الدخول"}</h2>
        {mode === "register" && (
          <input value={name} onChange={(e) => setName(e.target.value)}
            placeholder="الاسم" autoComplete="name" />
        )}
        <input value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="البريد الإلكتروني" type="email" autoComplete="email" dir="ltr" />
        <input value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="كلمة المرور" type="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"} dir="ltr" />
        {error && <p className="error">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "لحظة…" : mode === "register" ? "إنشاء الحساب والدخول" : "دخول"}
        </button>
        <button type="button" className="linkbtn"
          onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
          {mode === "register" ? "عندي حساب، أسجّل دخول" : "معنديش حساب، أنشئ حساب"}
        </button>
        <p className="hint">أول حساب بيتعمل على الجهاز بيبقى المدير الرئيسي للمنصة.</p>
      </form>
      <p className="visits">👁 عدد الزوار: {visits}</p>
    </main>
  );
}

function PlatformPanel({ platform, accounts, onSave, onDelete }: {
  platform: Platform;
  accounts: HubAccount[];
  onSave: (slot: number, name: string, link: string) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const m = meta[platform];

  const startEdit = (slot: number, a?: HubAccount) => {
    setEditing(slot); setName(a?.name ?? ""); setLink(a?.link ?? ""); setError("");
  };

  const save = () => {
    if (editing == null) return;
    try { onSave(editing, name, link); setEditing(null); }
    catch (err) { setError(err instanceof Error ? err.message : "حصلت مشكلة"); }
  };

  return (
    <section className="panel" aria-label={`حسابات ${m.label}`}>
      <h2>{m.label} — حساباتك الخمسة</h2>
      <div className="slots">
        {Array.from({ length: SLOTS_PER_PLATFORM }, (_, i) => i + 1).map((slot) => {
          const a = accounts.find((x) => x.slot === slot);
          if (editing === slot) {
            return (
              <div className="slot edit" key={slot}>
                <input value={name} onChange={(e) => setName(e.target.value)}
                  placeholder="اسم الحساب" autoFocus />
                <input value={link} onChange={(e) => setLink(e.target.value)}
                  placeholder="الرابط أو اسم المستخدم" dir="ltr" />
                {error && <p className="error">{error}</p>}
                <div className="row-btns">
                  <button type="button" className="primary grow" onClick={save}>
                    حفظ وتفعيل فورًا ✅
                  </button>
                  <button type="button" className="mini" onClick={() => setEditing(null)}>إلغاء</button>
                </div>
              </div>
            );
          }
          return a ? (
            <div className="slot filled" key={slot}>
              <span className="slot-info">
                <b className="slot-name">{a.name}</b>
                <small dir="ltr">{a.link}</small>
              </span>
              <span className="badge">مفعّل ✅</span>
              <span className="row-btns">
                <a className="mini open" href={accountUrl(a)} target="_blank" rel="noreferrer">فتح</a>
                <button type="button" className="mini" onClick={() => startEdit(slot, a)}>تعديل</button>
                <button type="button" className="mini danger"
                  onClick={() => { if (confirm(`حذف حساب «${a.name}»؟`)) onDelete(a.id); }}>
                  حذف
                </button>
              </span>
            </div>
          ) : (
            <button type="button" className="slot empty" key={slot} onClick={() => startEdit(slot)}>
              <span>الحساب {slot}</span>
              <b className="add">+ إضافة وتفعيل</b>
            </button>
          );
        })}
      </div>
      <button type="button" className="connect" disabled>
        الربط الرسمي بـ{m.label} — يتفعّل بعد اعتماد مفاتيح OAuth
      </button>
      <p className="hint">
        حساباتك اللي بتضيفها هنا شغالة ومفعّلة فورًا للفتح والإدارة.
        النشر المباشر من المنصة بيبدأ بعد اعتماد الربط الرسمي لكل منصة.
      </p>
    </section>
  );
}

function AdminPanel({ me, flash }: { me: HubUser; flash: (m: string) => void }) {
  const [, setTick] = useState(0);
  const rows = adminUsers();
  const bump = () => setTick((t) => t + 1);
  return (
    <section className="panel" aria-label="لوحة المدير الرئيسي">
      <h2>لوحة المدير الرئيسي — العملاء ({rows.length})</h2>
      <div className="slots">
        {rows.map((u) => (
          <div className="slot filled" key={u.id}>
            <span className="slot-info">
              <b className="slot-name">{u.name}{u.role === "admin" ? " (مدير)" : ""}</b>
              <small dir="ltr">{u.email}</small>
              <small>{u.accountCount} حساب مفعّل — {u.status === "active" ? "نشط" : "موقوف"}</small>
            </span>
            {u.id !== me.id && (
              <span className="row-btns">
                <button type="button" className="mini" onClick={() => {
                  adminSetStatus(u.id, u.status === "active" ? "suspended" : "active");
                  bump(); flash(u.status === "active" ? "اتوقف العميل" : "اتفعّل العميل ✅");
                }}>{u.status === "active" ? "إيقاف" : "تفعيل"}</button>
                <button type="button" className="mini danger" onClick={() => {
                  if (confirm(`حذف العميل «${u.name}» وكل حساباته؟`)) {
                    adminDeleteUser(u.id); bump(); flash("اتحذف العميل");
                  }
                }}>حذف</button>
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="hint">العملاء وحساباتهم محفوظة على هذا الجهاز حتى ربط Firebase للمزامنة السحابية.</p>
    </section>
  );
}
