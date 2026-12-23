// Ready-made trends list for SHAHINO SOCIAL HUB orders.
// The platform admin can edit this list from the admin panel; edits are
// saved in Firestore config/trends and override these defaults for every
// client. These defaults are a starter list (evergreen hashtags, content
// ideas, music/sound styles and challenges) — update them from the admin
// panel as trends change.

export type TrendCategory = "hashtag" | "idea" | "music" | "challenge";

export interface TrendItem {
  category: TrendCategory;
  label: string;
}

export const TREND_CATEGORY_LABEL: Record<TrendCategory, string> = {
  hashtag: "هاشتاجات",
  idea: "أفكار محتوى",
  music: "موسيقى وأصوات",
  challenge: "تحديات",
};

export const TREND_CATEGORY_ICON: Record<TrendCategory, string> = {
  hashtag: "#️⃣",
  idea: "💡",
  music: "🎵",
  challenge: "🏆",
};

const t = (category: TrendCategory, labels: string[]): TrendItem[] =>
  labels.map((label) => ({ category, label }));

export const DEFAULT_TRENDS: TrendItem[] = [
  ...t("hashtag", [
    "#اكسبلور", "#ترند", "#fyp", "#viral", "#ريلز", "#تيك_توك",
    "#السعودية", "#الرياض", "#جدة", "#مطاعم_السعودية", "#قهوة",
    "#تصويري", "#يومياتي", "#ضحك", "#تحدي", "#جديدنا",
  ]),
  ...t("idea", [
    "قبل / بعد", "كواليس الشغل", "يوم في حياتي", "رد على تعليق",
    "أغلى حاجة عندنا", "أرخص حاجة عندنا", "غلطة الكل بيقع فيها",
    "٣ حاجات محدش يعرفها", "تجربة أول مرة", "سؤال وجواب سريع",
    "من وجهة نظر الزبون", "تحضير الطلب من الصفر",
  ]),
  ...t("music", [
    "صوت ترند التيك توك الحالي", "أغنية عربية رائجة", "موسيقى حماسية سريعة",
    "بيانو هادئ للاستوري", "صوت كوميدي رائج", "إيقاع شرقي ترند",
    "موسيقى سينمائية للمقاطع", "نشيد / مديح هادئ",
  ]),
  ...t("challenge", [
    "تحدي ٧ ثواني", "تحدي قبل/بعد", "تحدي التذوق الأعمى",
    "تحدي أسرع تحضير", "تحدي تقليد الصوت الترند", "تحدي الأسئلة السريعة",
  ]),
];
