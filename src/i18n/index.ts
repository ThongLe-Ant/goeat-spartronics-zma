// GoEat ZMA — Engine đa ngôn ngữ siêu nhẹ (VI mặc định, lazy-load EN & DE).
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useEffect } from "react";
import { DEFAULT_LOCALE, isLocale, LOCALE_LIST, type Locale } from "./types";
import { vi, type MessageKey, type Messages } from "./locales/vi";

export { DEFAULT_LOCALE, isLocale, LOCALE_LIST, type Locale, type MessageKey, type Messages };
export { localizeShiftName } from "./shift-label";

const STORAGE_KEY = "goeat.locale.v1";

const loadedCatalogs: Partial<Record<Locale, Messages>> = { vi };

function readInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    /* WebView chặn storage */
  }
  return DEFAULT_LOCALE;
}

let activeLocale: Locale = readInitialLocale();

/** Đọc ngôn ngữ hiện tại ngoài React (dùng cho header Accept-Language của api client). */
export function getCurrentLocale(): Locale {
  return activeLocale;
}

const localeAtom = atom<Locale>(activeLocale);
const catalogAtom = atom<Messages>(vi);

async function loadCatalog(locale: Locale): Promise<Messages> {
  const cached = loadedCatalogs[locale];
  if (cached) return cached;
  if (locale === "en") {
    const mod = await import("./locales/en");
    loadedCatalogs.en = mod.en;
    return mod.en;
  }
  if (locale === "de") {
    const mod = await import("./locales/de");
    loadedCatalogs.de = mod.de;
    return mod.de;
  }
  return vi;
}

export function formatMessage(
  messages: Messages,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const tpl = messages[key] ?? vi[key] ?? key;
  if (!params) return tpl;
  return tpl.replace(/\{(\w+)\}/g, (_, name: string) =>
    params[name] !== undefined ? String(params[name]) : `{${name}}`,
  );
}

/** Dịch ngoài React component (VD: thông báo lỗi mạng ở api/client.ts). */
export function tStatic(key: MessageKey, params?: Record<string, string | number>): string {
  const cat = loadedCatalogs[activeLocale] ?? vi;
  return formatMessage(cat, key, params);
}

/** Hook chuẩn cho toàn bộ UI GoEat ZMA. */
export function useI18n() {
  const [locale, setLocaleAtom] = useAtom(localeAtom);
  const [messages, setCatalog] = useAtom(catalogAtom);

  // Nạp lazy bộ từ điển nếu khởi động đã lưu sẵn EN/DE trong localStorage.
  useEffect(() => {
    let alive = true;
    if (loadedCatalogs[locale]) {
      setCatalog(loadedCatalogs[locale]!);
      return;
    }
    void loadCatalog(locale).then((cat) => {
      if (alive) setCatalog(cat);
    });
    return () => {
      alive = false;
    };
  }, [locale, setCatalog]);

  const setLocale = useCallback(
    async (next: Locale) => {
      activeLocale = next;
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      const cat = await loadCatalog(next);
      setCatalog(cat);
      setLocaleAtom(next);
    },
    [setCatalog, setLocaleAtom],
  );

  const t = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) => formatMessage(messages, key, params),
    [messages],
  );

  return { locale, setLocale, t };
}

/** Chỉ đọc locale hiện tại (nhẹ hơn khi không cần setLocale). */
export function useLocale(): Locale {
  return useAtomValue(localeAtom);
}

/** Áp ngôn ngữ ưu tiên từ bootstrap (chỉ đổi khi tenant cho phép ngôn ngữ đó và máy chưa tự chọn). */
export function useSyncBootstrapLocale(
  preferred: Locale | null | undefined,
  supported: Locale[] | undefined,
) {
  const setLocaleAtom = useSetAtom(localeAtom);
  const setCatalog = useSetAtom(catalogAtom);

  useEffect(() => {
    // Chờ bootstrap nạp xong — tuyệt đối không ép về VI khi `supported` còn undefined lúc mới mount!
    if (!supported || supported.length === 0) return;
    const allowed = supported;
    // Nếu đơn vị chỉ dùng Tiếng Việt (Spartronics / HAFU), giữ chắc VI để không hiển thị lẫn lộn.
    let target: Locale = activeLocale;
    if (!allowed.includes(target)) {
      target = allowed[0] ?? DEFAULT_LOCALE;
    } else if (preferred && allowed.includes(preferred)) {
      let hasManual = false;
      try {
        hasManual = isLocale(localStorage.getItem(STORAGE_KEY));
      } catch {
        hasManual = false;
      }
      if (!hasManual) target = preferred;
    }
    if (target === activeLocale && loadedCatalogs[target]) return;
    activeLocale = target;
    void loadCatalog(target).then((cat) => {
      setCatalog(cat);
      setLocaleAtom(target);
    });
  }, [preferred, supported, setCatalog, setLocaleAtom]);
}
