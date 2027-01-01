import { useState, type ReactNode } from "react";
import { getCosmeticFrameSize, ProfileDecorationOverlay } from "@/components/ProfileDecorationOverlay";
import type { ProfileDecoration } from "@/types/profile";

interface ProfileAvatarProps {
  avatarUrl?: string;
  avatarAlt?: string;
  avatarSize?: number;
  presetId?: string;
  customDecorationUrl?: string;
  decorations?: ProfileDecoration[];
  fallback: ReactNode;
  className?: string;
}

export function ProfileAvatar({
  avatarUrl,
  avatarAlt = "Avatar",
  avatarSize = 128,
  presetId,
  customDecorationUrl,
  decorations = [],
  fallback,
  className = "",
}: ProfileAvatarProps) {
  const [failedUrl,setFailedUrl]=useState<string>();
  const frameSize = getCosmeticFrameSize(avatarSize);
  const containerSize = Math.max(frameSize, avatarSize) + 8;

  return (
    <div
      className={`group/profile-avatar relative shrink-0 ${className}`}
      style={{ width: containerSize, height: containerSize }}
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="relative overflow-hidden rounded-full border-2 border-white/30 bg-[#34535a] shadow-md"
          style={{
            width: avatarSize,
            height: avatarSize,
            WebkitMaskImage: "radial-gradient(circle, white 100%, transparent 100%)",
            maskImage: "radial-gradient(circle, white 100%, transparent 100%)",
          }}
        >
          {avatarUrl && failedUrl!==avatarUrl ? (
            <img
              src={avatarUrl}
              alt={avatarAlt}
              className="h-full w-full object-cover"
              draggable={false}
              onError={()=>setFailedUrl(avatarUrl)}
            />
          ) : (
            fallback
          )}
        </div>
      </div>

      <ProfileDecorationOverlay
        presetId={presetId}
        customImageUrl={customDecorationUrl}
        decorations={decorations}
        avatarSize={avatarSize}
      />
    </div>
  );
}
