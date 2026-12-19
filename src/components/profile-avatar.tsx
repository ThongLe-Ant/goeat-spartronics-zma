import { useState } from "react";
import { BeComMascot, type MascotState } from "./be-com-mascot";

interface ProfileAvatarProps {
  src?: string | null;
  size: number;
  state?: MascotState;
  onPhotoLoad?: (src: string) => void;
}

export function ProfileAvatar({
  src,
  size,
  state = "idle",
  onPhotoLoad,
}: ProfileAvatarProps) {
  const url = src?.trim();
  const [loaded, setLoaded] = useState<string>();
  const hasPhoto = !!url && loaded === url;

  return (
    <div
      style={{
        position: "relative",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: "50%",
        border: "3px solid white",
        background: "var(--fd-wd-track)",
        boxShadow: "0 4px 14px rgba(8,86,61,.16)",
      }}
    >
      {!hasPhoto && <BeComMascot state={state} size={size - 6} />}
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          referrerPolicy="no-referrer"
          onLoad={() => {
            setLoaded(url);
            onPhotoLoad?.(url);
          }}
          style={{
            position: "absolute",
            inset: 0,
            visibility: hasPhoto ? "visible" : "hidden",
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: "50%",
          }}
        />
      )}
    </div>
  );
}
