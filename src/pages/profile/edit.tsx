import { useNavigate } from "react-router-dom";
import { ScreenHeader } from "@/components/ui";
import { I } from "@/components/icons";
import { useBootstrap } from "@/state/ordering";
import { ProfileAvatar } from "@/components/profile-avatar";
import { useI18n } from "@/i18n";
import "./profile.css";

// Lưới lục giác của trang Tài khoản GoEat, rút gọn cho bìa trên điện thoại.
function ProfileCover() {
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="74"
      style={{ background: "var(--ge-header)" }}
    >
      <defs>
        <pattern
          id="profile-cube"
          width="40"
          height="72"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 0 L20 12 V36 L0 48 M40 0 L20 12 M40 48 L20 36 M0 24 L20 12 L40 24 M0 48 V72 M40 48 V72 M0 48 L20 60 L40 48 M20 60 V72"
            fill="none"
            stroke="white"
            strokeOpacity=".2"
          />
          <path
            d="M0 48 L20 36 L40 48 L20 60 Z"
            fill="white"
            fillOpacity=".08"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#profile-cube)" />
      <g fill="none" stroke="#cbffe8" strokeWidth="1.6" strokeLinecap="round">
        <path
          className="profile-beam"
          d="M0 48 L20 36 V12 L40 0 L60 12 L80 0 L100 12 V36 L120 48 L140 36 V12 L160 0"
        />
        <path
          className="profile-beam"
          style={{ animationDelay: "-2s" }}
          d="M180 60 L200 48 L220 60 L240 48 L260 36 V12 L280 0 L300 12 V36 L320 48 L340 36 L360 48 L380 36 V12 L400 0"
        />
      </g>
    </svg>
  );
}

export default function EditProfilePage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const emp = useBootstrap()?.employee;
  const fields = [
    { label: t("profile.editDeptLabel"), value: emp?.department, Icon: I.store },
    { label: t("profile.editPosLabel"), value: emp?.position, Icon: I.user },
    { label: t("profile.editCardLabel"), value: emp?.card_number, Icon: I.ticket },
    {
      label: t("profile.editZaloLabel"),
      value: emp?.zalo_phone || t("profile.notLinked"),
      Icon: I.phone,
    },
  ];

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <ScreenHeader
        title={t("profile.personalInfo")}
        onBack={() =>
          window.history.state?.idx > 0
            ? navigate(-1)
            : navigate("/profile", { replace: true })
        }
      />
      <div
        className="no-scrollbar"
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px 16px calc(var(--safe-bottom) + 20px)",
        }}
      >
        <section className="profile-card">
          <ProfileCover />
          <div className="profile-identity">
            <ProfileAvatar src={emp?.avatar_url} size={88} />
            <h1>{emp?.full_name || t("common.loading")}</h1>
            {emp?.employee_code && (
              <span className="tnum">
                <I.ticket size={15} /> {t("profile.employeeCode")}{" "}
                <strong>{emp.employee_code}</strong>
              </span>
            )}
          </div>
        </section>

        <dl
          className="profile-card"
          style={{ margin: "14px 0", padding: "0 16px" }}
        >
          {fields.map(({ label, value, Icon }) => (
            <div key={label} className="profile-field">
              <dt>
                <span>
                  <Icon size={18} />
                </span>
                {label}
              </dt>
              <dd className="tnum">{value || t("profile.notUpdated")}</dd>
            </div>
          ))}
        </dl>

        <p
          style={{
            display: "flex",
            gap: 8,
            margin: "0 4px",
            fontSize: 12.5,
            color: "var(--fg-3)",
            lineHeight: 1.5,
          }}
        >
          <I.info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          {t("profile.editHrNote")}
        </p>
      </div>
    </div>
  );
}
