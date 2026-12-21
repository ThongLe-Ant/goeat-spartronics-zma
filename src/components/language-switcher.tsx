// GoEat ZMA — Bộ chọn ngôn ngữ VI / EN / DE (dùng trên AuthGate, Header ZAVN & trang Cá nhân).
import { useState } from "react";
import toast from "react-hot-toast";
import { LOCALE_LIST, tStatic, useI18n, type Locale } from "@/i18n";
import { updatePreferredLanguage } from "@/api/ordering";

interface LanguageSwitcherProps {
  /** "pill": cụm VI|EN|DE gọn trên AuthGate / Header; "cards": 3 thẻ chọn rõ trong Cá nhân. */
  variant?: "pill" | "cards";
  /** Bật màu tối nhẹ khi đặt trên nền header xanh thương hiệu. */
  onDark?: boolean;
  /** Danh sách ngôn ngữ được phép chọn (mặc định đủ 3 ngôn ngữ). */
  supported?: Locale[];
  /** Có gọi API đồng bộ preferred_language lên backend hay không (true khi đã đăng nhập). */
  persistRemote?: boolean;
  /** Callback gọi lại dữ liệu động (menu / ticket) sau khi đổi ngôn ngữ. */
  onChanged?: (next: Locale) => void;
}

export function LanguageSwitcher({
  variant = "pill",
  onDark = false,
  supported,
  persistRemote = false,
  onChanged,
}: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useI18n();
  const [busy, setBusy] = useState(false);

  const items = LOCALE_LIST.filter((x) => !supported || supported.includes(x.code));
  if (items.length <= 1) return null;

  const choose = async (next: Locale) => {
    if (next === locale || busy) return;
    setBusy(true);
    try {
      await setLocale(next);
      if (persistRemote) {
        void updatePreferredLanguage(next);
      }
      onChanged?.(next);
      const label = LOCALE_LIST.find((x) => x.code === next)?.nativeLabel ?? next.toUpperCase();
      toast.success(tStatic("common.languageSaved", { lang: label }));
    } finally {
      setBusy(false);
    }
  };

  if (variant === "cards") {
    return (
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 8 }}>
        {items.map((item) => {
          const active = item.code === locale;
          return (
            <button
              key={item.code}
              type="button"
              disabled={busy}
              onClick={() => void choose(item.code)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                padding: "10px 6px",
                borderRadius: 13,
                border: `1.5px solid ${active ? "var(--fd-wd-solid)" : "var(--border-subtle)"}`,
                background: active ? "var(--fd-wd-track)" : "#fff",
                color: active ? "var(--fd-wd-deep)" : "var(--fg-2)",
                cursor: "pointer",
                font: "inherit",
                transition: "all 140ms ease",
              }}
            >
              <span style={{ fontSize: 18, lineHeight: 1 }}>{item.flag}</span>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 12.5, fontWeight: active ? 800 : 600 }}>
                {item.nativeLabel}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t("common.language")}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: 2,
        borderRadius: 999,
        background: onDark ? "rgba(0, 48, 31, 0.36)" : "rgba(4, 124, 81, 0.08)",
        border: `1px solid ${onDark ? "rgba(255,255,255,0.22)" : "rgba(4, 124, 81, 0.16)"}`,
        gap: 2,
      }}
    >
      {items.map((item) => {
        const active = item.code === locale;
        return (
          <button
            key={item.code}
            type="button"
            disabled={busy}
            onClick={() => void choose(item.code)}
            style={{
              height: 24,
              minWidth: 30,
              padding: "0 7px",
              borderRadius: 999,
              border: "none",
              background: active ? (onDark ? "#fff" : "var(--fd-wd-solid)") : "transparent",
              color: active ? (onDark ? "var(--fd-wd-deep)" : "#fff") : onDark ? "rgba(255,255,255,0.88)" : "var(--fg-2)",
              fontFamily: "var(--font-display)",
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: "0.02em",
              cursor: "pointer",
              transition: "all 130ms ease",
            }}
          >
            {item.short}
          </button>
        );
      })}
    </div>
  );
}
