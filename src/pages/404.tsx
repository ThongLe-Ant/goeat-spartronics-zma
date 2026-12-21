import { useNavigate } from "react-router-dom";
import { Btn } from "@/components/ui";
import { GoEatMark } from "@/components/icons";
import { useI18n } from "@/i18n";

export default function NotFound() {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 32,
        textAlign: "center",
        background: "var(--bg-page)",
      }}
    >
      <GoEatMark size={64} />
      <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 20 }}>
        {t("notFound.title")}
      </div>
      <div style={{ fontSize: 14, color: "var(--fg-3)" }}>{t("notFound.desc")}</div>
      <Btn onClick={() => navigate("/")}>{t("notFound.backHome")}</Btn>
    </div>
  );
}
