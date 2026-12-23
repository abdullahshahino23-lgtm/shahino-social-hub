import { useEffect, useMemo, useState } from "react";
import { PLATFORMS, SLOTS_PER_PLATFORM } from "./accountSlots";
import type { Platform } from "./types";
import {
  adminDeleteUser, adminSetStatus, adminUsers, countVisit,
  deleteAccount, deleteAdAccount, deleteOrder, login, logout, register,
  saveAccount, saveAdAccount, saveOrder, saveTrends, subscribeAuth,
  watchAccounts, watchAdAccounts, watchOrders, watchTrends,
  type AdminRow, type ContentType, type HubAccount, type HubAdAccount, type HubOrder,
  type HubUser, type OrderInput, type OrderMode,
} from "./store";
import {
  DEFAULT_TRENDS, TREND_CATEGORY_ICON, TREND_CATEGORY_LABEL,
  type TrendCategory, type TrendItem,
} from "./trends";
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

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

function InstallBanner() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem("hub-install-dismissed") === "1"
  );
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPromptEvent(e as InstallPromptEvent); };
    const onInstalled = () => setPromptEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone || dismissed) return null;
  if (!promptEvent && !isIOS) return null;

  const dismiss = () => {
    localStorage.setItem("hub-install-dismissed", "1");
    setDismissed(true);
  };
  const install = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setPromptEvent(null);
  };

  return (
    <section className="install-banner" aria-label="تثبيت التطبيق">
      <img src="./icons/icon-192.svg" alt="" width={52} height={52} />
      <div className="install-text">
        <strong>ثبّت SHAHINO SOCIAL HUB</strong>
        <span>{isIOS && !promptEvent
          ? "دوس زر المشاركة ⬆️ وبعدين «إضافة إلى الشاشة الرئيسية»"
          : "يظهر بأيقونته على شاشة موبايلك ويفتح زي التطبيقات"}</span>
      </div>
      {promptEvent && (
        <button type="button" className="install-btn" onClick={install}>📲 تثبيت</button>
      )}
      <button type="button" className="install-close" onClick={dismiss} aria-label="إغلاق">✕</button>
    </section>
  );
}

export default function App() {
  const [user, setUser] = useState<HubUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [visits, setVisits] = useState(0);
  const [open, setOpen] = useState<Platform | null>(null);
  const [accounts, setAccounts] = useState<HubAccount[]>([]);
  const [orders, setOrders] = useState<HubOrder[]>([]);
  const [adAccounts, setAdAccounts] = useState<HubAdAccount[]>([]);
  const [trends, setTrends] = useState<TrendItem[]>(DEFAULT_TRENDS);
  const [tab, setTab] = useState<"accounts" | "orders" | "ads">("accounts");
  const [showAdmin, setShowAdmin] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => { countVisit().then(setVisits).catch(() => {}); }, []);
  useEffect(() => {
    const unsub = subscribeAuth((u) => { setUser(u); setAuthReady(true); });
    const t = setTimeout(() => setAuthReady(true), 4000);
    return () => { unsub(); clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!user) { setAccounts([]); setOrders([]); setAdAccounts([]); return; }
    const unsubs = [
      watchAccounts(user.id, setAccounts),
      watchOrders(user.id, setOrders),
      watchAdAccounts(user.id, setAdAccounts),
      watchTrends(setTrends),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);
  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const filled = useMemo(() => {
    const m = {} as Record<Platform, number>;
    for (const p of PLATFORMS) m[p] = accounts.filter((a) => a.platform === p).length;
    return m;
  }, [accounts]);

  if (!authReady) return (
    <main className="shell" dir="rtl">
      <header className="topbar"><h1>SHAHINO SOCIAL HUB</h1><span className="chip">شغال ✅</span></header>
      <p className="hint top-hint">لحظة، بنجهز حسابك…</p>
    </main>
  );
  if (!user) return <AuthScreen visits={visits} onDone={setUser} />;
  if (user.status === "suspended") return (
    <main className="shell" dir="rtl">
      <header className="topbar"><h1>SHAHINO SOCIAL HUB</h1></header>
      <p className="hint top-hint">الحساب موقوف، تواصل مع الإدارة.</p>
      <button type="button" className="primary" onClick={() => { logout(); setUser(null); }}>تسجيل خروج</button>
    </main>
  );

  return (
    <main className="shell" dir="rtl">
      <header className="topbar">
        <h1>SHAHINO SOCIAL HUB</h1>
        <span className="chip">شغال ✅</span>
      </header>

      <InstallBanner />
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

      {showAdmin && user.role === "admin" && (
        <AdminPanel me={user} flash={flash} trends={trends}
          onSaveTrends={async (items) => { await saveTrends(items); flash("اتحفظت التريندات ✅"); }} />
      )}

      <nav className="tabs" aria-label="أقسام المنصة">
        <button type="button" className={tab === "accounts" ? "tab active" : "tab"}
          onClick={() => setTab("accounts")}>👥 حساباتي</button>
        <button type="button" className={tab === "orders" ? "tab active" : "tab"}
          onClick={() => setTab("orders")}>📝 الأوامر والجدولة</button>
        <button type="button" className={tab === "ads" ? "tab active" : "tab"}
          onClick={() => setTab("ads")}>📣 TikTok Ads</button>
      </nav>

      {tab === "orders" && (
        <OrdersPanel
          accounts={accounts}
          orders={orders}
          trends={trends}
          onSave={async (input, existing) => {
            await saveOrder(user.id, input, existing);
            flash(input.mode === "scheduled" ? "اتجدول الأمر ✅"
              : input.mode === "draft" ? "اتحفظت المسودة ✅" : "اتحفظ الأمر ✅");
          }}
          onDelete={async (order) => { await deleteOrder(user.id, order); flash("اتحذف الأمر"); }}
        />
      )}

      {tab === "ads" && (
        <AdsPanel
          adAccounts={adAccounts}
          onSave={async (name, advertiserId, existing) => {
            await saveAdAccount(user.id, name, advertiserId, existing);
            flash("اتحفظ الحساب الإعلاني ✅");
          }}
          onDelete={async (id) => { await deleteAdAccount(user.id, id); flash("اتحذف الحساب الإعلاني"); }}
        />
      )}

      {tab === "accounts" && (<>
      <p className="hint top-hint">
        دوس على أي منصة وضيف حساباتك — الحساب بيتفعّل فورًا أول ما تدوس حفظ،
        وبياناتك محفوظة سحابيًا وتفتحها من أي جهاز.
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
          onSave={async (slot, name, link) => {
            await saveAccount(user.id, open, slot, name, link);
            flash("اتفعّل الحساب ✅");
          }}
          onDelete={async (id) => { await deleteAccount(user.id, id); flash("اتحذف الحساب"); }}
        />
      )}

      <footer className="total">
        <span>حساباتك المفعّلة {accounts.length} من {PLATFORMS.length * SLOTS_PER_PLATFORM}</span>
        <strong>{accounts.length} حساباً</strong>
      </footer>
      </>)}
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
      <InstallBanner />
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
        <p className="hint">حسابك وبياناتك محفوظة سحابيًا، وتقدر تدخل من أي جهاز.</p>
      </form>
      <p className="visits">👁 عدد الزوار: {visits}</p>
    </main>
  );
}

function PlatformPanel({ platform, accounts, onSave, onDelete }: {
  platform: Platform;
  accounts: HubAccount[];
  onSave: (slot: number, name: string, link: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const m = meta[platform];

  const startEdit = (slot: number, a?: HubAccount) => {
    setEditing(slot); setName(a?.name ?? ""); setLink(a?.link ?? ""); setError("");
  };

  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (editing == null || saving) return;
    setSaving(true); setError("");
    try { await onSave(editing, name, link); setEditing(null); }
    catch (err) { setError(err instanceof Error ? err.message : "حصلت مشكلة"); }
    finally { setSaving(false); }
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
                  <button type="button" className="primary grow" onClick={save} disabled={saving}>
                    {saving ? "بيتحفظ…" : "حفظ وتفعيل فورًا ✅"}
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
                  onClick={() => { if (confirm(`حذف حساب «${a.name}»؟`)) onDelete(a.id).catch(() => {}); }}>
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

function AdminPanel({ me, flash, trends, onSaveTrends }: {
  me: HubUser; flash: (m: string) => void;
  trends: TrendItem[]; onSaveTrends: (items: TrendItem[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const bump = () => {
    adminUsers().then((r) => { setRows(r); setLoading(false); }).catch(() => setLoading(false));
  };
  useEffect(bump, []);
  return (
    <section className="panel" aria-label="لوحة المدير الرئيسي">
      <h2>لوحة المدير الرئيسي — العملاء ({rows.length})</h2>
      {loading && <p className="hint">بيتحمّل العملاء…</p>}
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
                <button type="button" className="mini" onClick={async () => {
                  await adminSetStatus(u.id, u.status === "active" ? "suspended" : "active").catch(() => {});
                  bump(); flash(u.status === "active" ? "اتوقف العميل" : "اتفعّل العميل ✅");
                }}>{u.status === "active" ? "إيقاف" : "تفعيل"}</button>
                <button type="button" className="mini danger" onClick={async () => {
                  if (confirm(`حذف العميل «${u.name}» وكل حساباته؟`)) {
                    await adminDeleteUser(u.id).catch(() => {}); bump(); flash("اتحذف العميل");
                  }
                }}>حذف</button>
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="hint">العملاء وحساباتهم محفوظة سحابيًا في Firebase.</p>
      <TrendsEditor trends={trends} onSave={onSaveTrends} />
    </section>
  );
}

const contentTypeMeta: Record<ContentType, { label: string; icon: string }> = {
  reel: { label: "ريلز", icon: "🎬" },
  story: { label: "استوري", icon: "📱" },
  video: { label: "مقطع", icon: "▶️" },
  photo: { label: "صورة", icon: "🖼️" },
  text: { label: "منشور نصي", icon: "📝" },
};
const CONTENT_TYPE_ORDER: ContentType[] = ["reel", "story", "video", "photo", "text"];
const TREND_CATEGORIES: TrendCategory[] = ["hashtag", "idea", "music", "challenge"];

/** Admin-only editor for the shared trends list (one trend per line). */
function TrendsEditor({ trends, onSave }: {
  trends: TrendItem[]; onSave: (items: TrendItem[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<TrendCategory, string> | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const value = draft ?? Object.fromEntries(TREND_CATEGORIES.map((c) => [
    c, trends.filter((t) => t.category === c).map((t) => t.label).join("\n"),
  ])) as Record<TrendCategory, string>;
  const save = async () => {
    if (saving) return;
    setSaving(true); setError("");
    try {
      await onSave(TREND_CATEGORIES.flatMap((c) =>
        value[c].split("\n").map((label) => ({ category: c, label }))));
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، جرّب تاني");
    } finally { setSaving(false); }
  };
  return (
    <div className="form trends-editor">
      <h3 className="list-title">🔥 تعديل التريندات</h3>
      <p className="hint top-hint">
        كل تريند في سطر لوحده. اللي تحفظه هنا يظهر لكل العملاء في خانة
        التريندات على طول.
      </p>
      {TREND_CATEGORIES.map((c) => (
        <label key={c} className="field-label">
          {TREND_CATEGORY_ICON[c]} {TREND_CATEGORY_LABEL[c]}
          <textarea rows={4} value={value[c]}
            onChange={(e) => setDraft({ ...value, [c]: e.target.value })} />
        </label>
      ))}
      {error && <p className="error">{error}</p>}
      <button type="button" className="primary" onClick={save} disabled={saving}>
        {saving ? "بيتحفظ…" : "حفظ التريندات ✅"}
      </button>
    </div>
  );
}

const orderStatusLabel: Record<HubOrder["status"], string> = {
  draft: "مسودة",
  pending_approval: "بانتظار الربط الرسمي",
  scheduled: "مجدول — بانتظار الربط الرسمي",
};

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("ar-EG", {
    day: "numeric", month: "long", hour: "numeric", minute: "2-digit",
  });
}

function OrdersPanel({ accounts, orders, trends, onSave, onDelete }: {
  accounts: HubAccount[];
  orders: HubOrder[];
  trends: TrendItem[];
  onSave: (input: OrderInput, existing?: HubOrder) => Promise<void>;
  onDelete: (order: HubOrder) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [contentType, setContentType] = useState<ContentType>("reel");
  const [mediaUrl, setMediaUrl] = useState("");
  const [pickedTrends, setPickedTrends] = useState<string[]>([]);
  const [trendCat, setTrendCat] = useState<TrendCategory | "all">("all");
  const [accountId, setAccountId] = useState("");
  const [mode, setMode] = useState<OrderMode>("now");
  const [when, setWhen] = useState("");
  const [editing, setEditing] = useState<HubOrder | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = accounts.find((a) => a.id === accountId) ?? accounts[0];

  const reset = () => {
    setText(""); setContentType("reel"); setMediaUrl(""); setPickedTrends([]);
    setAccountId(""); setMode("now"); setWhen("");
    setEditing(null); setError("");
  };
  const toggleTrend = (label: string) =>
    setPickedTrends((cur) => cur.includes(label)
      ? cur.filter((x) => x !== label) : [...cur, label]);

  const startEdit = (order: HubOrder) => {
    setEditing(order);
    setText(order.text);
    setContentType(order.contentType);
    setMediaUrl(order.mediaUrl);
    setPickedTrends(order.trends);
    setAccountId(order.accountId);
    setMode(order.mode);
    setWhen(order.scheduledAt ? order.scheduledAt.slice(0, 16) : "");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    if (saving) return;
    if (!selected) { setError("ضيف حساب مفعّل الأول من تبويب «حساباتي»"); return; }
    setSaving(true); setError("");
    try {
      await onSave({
        text,
        contentType,
        mediaUrl,
        trends: pickedTrends,
        platform: selected.platform,
        accountId: selected.id,
        accountName: selected.name,
        mode,
        scheduledAt: mode === "scheduled" && when ? new Date(when).toISOString() : null,
      }, editing ?? undefined);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، جرّب تاني");
    } finally { setSaving(false); }
  };

  return (
    <section className="panel" aria-label="الأوامر والجدولة">
      <h2>📝 الأوامر والجدولة</h2>
      <p className="hint top-hint">
        اختار نوع المحتوى (ريلز / استوري / مقطع / صورة / منشور)،
        وضيف التريندات بضغطة، واختار الحساب وموعد النشر.
        الأوامر بتتحفظ سحابيًا على طول، وتنفيذ النشر على المنصة بيبدأ
        بعد اعتماد الربط الرسمي لكل منصة — مش هنقول إنه اتنشر قبل كده.
      </p>

      <div className="form">
        <span className="field-label">نوع المحتوى</span>
        <div className="type-row" role="group" aria-label="نوع المحتوى">
          {CONTENT_TYPE_ORDER.map((ct) => (
            <button key={ct} type="button"
              className={contentType === ct ? "mode active" : "mode"}
              onClick={() => setContentType(ct)}>
              {contentTypeMeta[ct].icon} {contentTypeMeta[ct].label}
            </button>
          ))}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)}
          placeholder={contentType === "text"
            ? "اكتب الأمر أو نص المنشور هنا…"
            : "اكتب الكابشن أو وصف المحتوى هنا…"}
          rows={3} maxLength={2000} />
        {contentType !== "text" && (
          <input value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)}
            placeholder={`رابط الميديا (اختياري) — الصق رابط ${contentTypeMeta[contentType].label} هنا`}
            dir="ltr" style={{ textAlign: "right" }} maxLength={1000} inputMode="url" />
        )}
        <span className="field-label">
          🔥 التريندات{pickedTrends.length ? ` — اخترت ${pickedTrends.length}` : " — دوس على اللي يعجبك"}
        </span>
        <div className="type-row trend-cats" role="group" aria-label="تصنيف التريندات">
          <button type="button" className={trendCat === "all" ? "mode active" : "mode"}
            onClick={() => setTrendCat("all")}>الكل</button>
          {TREND_CATEGORIES.map((c) => (
            <button key={c} type="button"
              className={trendCat === c ? "mode active" : "mode"}
              onClick={() => setTrendCat(c)}>
              {TREND_CATEGORY_ICON[c]} {TREND_CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="trend-chips">
          {trends
            .filter((t) => trendCat === "all" || t.category === trendCat)
            .map((t) => (
              <button key={`${t.category}:${t.label}`} type="button"
                className={pickedTrends.includes(t.label) ? "trend-chip active" : "trend-chip"}
                onClick={() => toggleTrend(t.label)}>
                {TREND_CATEGORY_ICON[t.category]} {t.label}
                {pickedTrends.includes(t.label) ? " ✅" : ""}
              </button>
            ))}
        </div>
        {accounts.length === 0 ? (
          <p className="error">لسه معندكش حسابات مفعّلة — ضيف حساب من تبويب «حساباتي» الأول.</p>
        ) : (
          <select value={selected?.id ?? ""} onChange={(e) => setAccountId(e.target.value)}
            aria-label="الحساب اللي هيتنشر عليه">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{meta[a.platform].label} — {a.name}</option>
            ))}
          </select>
        )}
        <div className="mode-row" role="group" aria-label="موعد النشر">
          <button type="button" className={mode === "draft" ? "mode active" : "mode"}
            onClick={() => setMode("draft")}>مسودة</button>
          <button type="button" className={mode === "now" ? "mode active" : "mode"}
            onClick={() => setMode("now")}>نشر فوري</button>
          <button type="button" className={mode === "scheduled" ? "mode active" : "mode"}
            onClick={() => setMode("scheduled")}>مجدول</button>
        </div>
        {mode === "scheduled" && (
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)}
            aria-label="موعد النشر" />
        )}
        {error && <p className="error">{error}</p>}
        <div className="row-btns">
          <button type="button" className="primary grow" onClick={save}
            disabled={saving || accounts.length === 0}>
            {saving ? "بيتحفظ…"
              : editing ? "حفظ التعديل ✅"
              : mode === "scheduled" ? "جدولة الأمر ✅"
              : mode === "draft" ? "حفظ المسودة ✅" : "حفظ الأمر ✅"}
          </button>
          {editing && (
            <button type="button" className="mini" onClick={reset}>إلغاء التعديل</button>
          )}
        </div>
      </div>

      <h3 className="list-title">أوامرك ومنشوراتك ({orders.length})</h3>
      {orders.length === 0 && (
        <p className="hint">لسه مفيش أوامر — اكتب أول أمر فوق ودوس حفظ.</p>
      )}
      <div className="slots">
        {orders.map((order) => (
          <div className="slot filled" key={order.id}>
            <span className="slot-info">
              <b className="slot-name order-text">{order.text}</b>
              <small>
                {contentTypeMeta[order.contentType].icon} {contentTypeMeta[order.contentType].label}
                {" — "}{meta[order.platform]?.label ?? order.platform} — {order.accountName}
              </small>
              {order.trends.length > 0 && (
                <span className="trend-chips small">
                  {order.trends.map((label) => (
                    <span key={label} className="trend-chip active static">{label}</span>
                  ))}
                </span>
              )}
              {order.mediaUrl && (
                <a className="mini open" href={order.mediaUrl}
                  target="_blank" rel="noreferrer">فتح الميديا ↗</a>
              )}
              {order.mode === "scheduled" && order.scheduledAt && (
                <small>الموعد: {formatWhen(order.scheduledAt)}</small>
              )}
            </span>
            <span className="badge">{orderStatusLabel[order.status]}</span>
            <span className="row-btns">
              <button type="button" className="mini" onClick={() => startEdit(order)}>تعديل</button>
              <button type="button" className="mini danger"
                onClick={() => { if (confirm("حذف الأمر ده؟")) onDelete(order).catch(() => {}); }}>
                حذف
              </button>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function AdsPanel({ adAccounts, onSave, onDelete }: {
  adAccounts: HubAdAccount[];
  onSave: (name: string, advertiserId: string, existing?: HubAdAccount) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [advertiserId, setAdvertiserId] = useState("");
  const [editing, setEditing] = useState<HubAdAccount | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => { setName(""); setAdvertiserId(""); setEditing(null); setError(""); };

  const save = async () => {
    if (saving) return;
    setSaving(true); setError("");
    try {
      await onSave(name, advertiserId, editing ?? undefined);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، جرّب تاني");
    } finally { setSaving(false); }
  };

  return (
    <section className="panel" aria-label="إعلانات TikTok">
      <h2>📣 TikTok Ads</h2>
      <p className="hint top-hint">
        ضيف حسابك الإعلاني على TikTok هنا عشان يبقى جاهز في منصتك.
        إطلاق الحملات من جوه المنصة بيتفعّل بعد اعتماد الحساب الإعلاني
        وربطه رسميًا — لحد وقتها مفيش أي صرف أو حملات بتتعمل من هنا.
      </p>

      <div className="form">
        <input value={name} onChange={(e) => setName(e.target.value)}
          placeholder="اسم الحساب الإعلاني (مثال: إعلانات المطعم)" maxLength={120} />
        <input value={advertiserId} onChange={(e) => setAdvertiserId(e.target.value)}
          placeholder="معرّف الحساب الإعلاني Advertiser ID" dir="ltr" maxLength={64} />
        {error && <p className="error">{error}</p>}
        <div className="row-btns">
          <button type="button" className="primary grow" onClick={save} disabled={saving}>
            {saving ? "بيتحفظ…" : editing ? "حفظ التعديل ✅" : "حفظ الحساب الإعلاني ✅"}
          </button>
          {editing && (
            <button type="button" className="mini" onClick={reset}>إلغاء التعديل</button>
          )}
        </div>
        <a className="mini open ads-open" href="https://ads.tiktok.com/"
          target="_blank" rel="noreferrer">فتح TikTok Ads Manager ↗</a>
      </div>

      <h3 className="list-title">حساباتك الإعلانية ({adAccounts.length})</h3>
      {adAccounts.length === 0 && (
        <p className="hint">لسه مفيش حسابات إعلانية — ضيف أول حساب فوق.</p>
      )}
      <div className="slots">
        {adAccounts.map((account) => (
          <div className="slot filled" key={account.id}>
            <span className="slot-info">
              <b className="slot-name">{account.name}</b>
              <small dir="ltr">{account.advertiserId}</small>
            </span>
            <span className="badge warn">بانتظار اعتماد الحساب الإعلاني</span>
            <span className="row-btns">
              <a className="mini open" href="https://ads.tiktok.com/"
                target="_blank" rel="noreferrer">Ads Manager</a>
              <button type="button" className="mini" onClick={() => {
                setEditing(account); setName(account.name);
                setAdvertiserId(account.advertiserId); setError("");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}>تعديل</button>
              <button type="button" className="mini danger"
                onClick={() => { if (confirm(`حذف الحساب الإعلاني «${account.name}»؟`)) onDelete(account.id).catch(() => {}); }}>
                حذف
              </button>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
