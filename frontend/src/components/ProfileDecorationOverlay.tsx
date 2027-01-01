import { useMemo } from "react";
import { AvatarCosmetic } from "@/components/AvatarCosmetic";
import { LottieRenderer } from "@/components/LottieRenderer";
import type { ProfileDecoration } from "@/types/profile";

interface ProfileDecorationOverlayProps {
  presetId?: string;
  customImageUrl?: string;
  decorations?: ProfileDecoration[];
  avatarSize?: number;
  className?: string;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function getCosmeticFrameSize(avatarSize: number) {
  return Math.round(avatarSize * 1.25);
}
function getAvatarFrameScale(scale?: number) {
  return clamp(scale ?? 1.18, 1.1, 1.25);
}
function inferAssetType(assetUrl: string): "image" | "gif" | "lottie" {
  const normalized = assetUrl.split("?")[0]?.toLowerCase() || "";
  if (normalized.endsWith(".json")) return "lottie";
  if (normalized.endsWith(".gif")) return "gif";
  return "image";
}

function DecorationMedia({
  assetUrl,
  assetType,
  loop = true,
  speed = 1,
  size,
  scale = 1,
  rotation = 0,
  zIndex = 1,
}: {
  assetUrl: string;
  assetType: "image" | "gif" | "lottie";
  loop?: boolean;
  speed?: number;
  size: number;
  scale?: number;
  rotation?: number;
  zIndex?: number;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible" style={{ zIndex }}>
      <div
        className="relative aspect-square shrink-0"
        style={{
          width: size,
          height: size,
          transform: `scale(${scale}) rotate(${rotation}deg)`,
          transformOrigin: "center center",
        }}
      >
        {assetType === "lottie" ? (
          <LottieRenderer src={assetUrl} loop={loop} speed={speed} className="h-full w-full" />
        ) : (
          <img src={assetUrl} alt="" className="h-full w-full object-contain" draggable={false} />
        )}
      </div>
    </div>
  );
}

export function ProfileDecorationOverlay({
  presetId,
  customImageUrl,
  decorations = [],
  avatarSize = 128,
  className = "",
}: ProfileDecorationOverlayProps) {
  const frameSize = getCosmeticFrameSize(avatarSize);
  const avatarFrames = useMemo(
    () => decorations
      .filter((item) => item.target === "avatar" && item.enabled)
      .sort((a, b) => a.z_index - b.z_index),
    [decorations],
  );

  if (!presetId && !customImageUrl && avatarFrames.length === 0) {
    return null;
  }

  return (
    <div className={`pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible ${className}`}>
      {presetId ? <div className="absolute flex items-center justify-center" style={{width: frameSize,height: frameSize,zIndex:1}}><AvatarCosmetic presetId={presetId} animate /></div> : null}

      {customImageUrl ? (
        <DecorationMedia
          assetUrl={customImageUrl}
          assetType={inferAssetType(customImageUrl)}
          size={frameSize}
          scale={1}
          zIndex={2}
        />
      ) : null}

      {avatarFrames.map((item) => (
        <DecorationMedia
          key={item.id || `${item.name}-${item.z_index}`}
          assetUrl={item.asset_url}
          assetType={item.asset_type}
          loop={item.loop}
          speed={item.speed}
          size={frameSize}
          scale={getAvatarFrameScale(item.scale)}
          rotation={item.rotation}
          zIndex={3 + item.z_index}
        />
      ))}
    </div>
  );
}
