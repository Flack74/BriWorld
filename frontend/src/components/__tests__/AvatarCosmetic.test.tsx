import { render, fireEvent, screen } from "@testing-library/react";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { AvatarCosmetic, getCosmeticPalette } from "@/components/AvatarCosmetic";
import { AVATAR_DECORATION_PRESETS } from "@/constants/profileDecorations";

describe("avatar cosmetics", () => {
  it("retains unique, existing preset IDs and vector art for each", () => {
    expect(AVATAR_DECORATION_PRESETS).toHaveLength(40);
    expect(new Set(AVATAR_DECORATION_PRESETS.map(p => p.id)).size).toBe(40);
    expect(new Set(AVATAR_DECORATION_PRESETS.map(p => getCosmeticPalette(p.id)?.join(","))).size).toBe(40);
    const {container} = render(<>{AVATAR_DECORATION_PRESETS.map(p => <AvatarCosmetic key={p.id} presetId={p.id}/>)}</>);
    expect(container.querySelectorAll("svg[aria-hidden=true]")).toHaveLength(40);
    expect(container.querySelectorAll(".is-animated")).toHaveLength(0);
    expect(container.textContent).toBe("");
    const gradients = Array.from(container.querySelectorAll("linearGradient"), e => e.id);
    expect(new Set(gradients).size).toBe(40);
  });
  it("recovers a missing avatar and accepts a new image URL", () => {
    const {rerender}=render(<ProfileAvatar avatarUrl="/missing.png" fallback={<span>Fallback</span>}/>);
    fireEvent.error(screen.getByRole("img",{name:"Avatar"}));
    expect(screen.getByText("Fallback")).toBeTruthy();
    rerender(<ProfileAvatar avatarUrl="/new.png" fallback={<span>Fallback</span>}/>);
    expect(screen.getByRole("img",{name:"Avatar"}).getAttribute("src")).toBe("/new.png");
  });
  it("does not paint a generic frame for an unknown preset", () => {
    const {container} = render(<AvatarCosmetic presetId="unknown"/>);
    expect(container.querySelector("svg")).toBeNull();
  });
  it("only animates when explicitly requested", () => {
    const {container} = render(<AvatarCosmetic presetId="moon" animate/>);
    expect(container.querySelector("svg")?.classList.contains("is-animated")).toBe(true);
  });
});
