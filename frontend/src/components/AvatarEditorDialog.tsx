import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

interface AvatarEditorDialogProps {
  open: boolean;
  file: File | null;
  onClose: () => void;
  onSave: (file: File) => Promise<boolean | void> | boolean | void;
}

export function AvatarEditorDialog({
  open,
  file,
  onClose,
  onSave,
}: AvatarEditorDialogProps) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error,setError]=useState("");
  const [aspect,setAspect]=useState(1);
  const savingRef=useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const frameRef = useRef<HTMLDivElement | null>(null);

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (open) {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setAspect(1);setError("");
    }
  }, [open, file]);

  const handlePointerDown = (clientX: number, clientY: number) => {
    setDragging(true);
    dragStartRef.current = {
      x: clientX - offset.x,
      y: clientY - offset.y,
    };
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (!dragging) return;
    setOffset({
      x: clientX - dragStartRef.current.x,
      y: clientY - dragStartRef.current.y,
    });
  };

  const finishDrag = () => setDragging(false);

  const computePreviewGeometry = async () => {
    if (!previewUrl || !file || !frameRef.current) return null;

    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("This image could not be decoded."));
      img.src = previewUrl;
    });

    const frameRect = {width:frameRef.current.clientWidth,height:frameRef.current.clientHeight};
    if(!frameRect.width||!frameRect.height)return null;
    const baseScale = Math.max(frameRect.width / img.naturalWidth, frameRect.height / img.naturalHeight);

    return {
      img,
      frameWidth: frameRect.width,
      frameHeight: frameRect.height,
      displayScale: baseScale * zoom,
      displayWidth: img.naturalWidth * baseScale * zoom,
      displayHeight: img.naturalHeight * baseScale * zoom,
    };
  };

  const generateCroppedFile = async () => {
    const geometry = await computePreviewGeometry();
    if (!geometry) return null;

    const canvas = document.createElement("canvas");
    const size = 512;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();

    const scaleX = size / geometry.frameWidth;
    const scaleY = size / geometry.frameHeight;
    const drawWidth = geometry.displayWidth * scaleX;
    const drawHeight = geometry.displayHeight * scaleY;
    const drawX = (size - drawWidth) / 2 + offset.x * scaleX;
    const drawY = (size - drawHeight) / 2 + offset.y * scaleY;

    ctx.drawImage(geometry.img, drawX, drawY, drawWidth, drawHeight);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png", 0.92),
    );
    if (!blob) return null;

    return new File([blob], `avatar-${Date.now()}.png`, { type: "image/png" });
  };

  const handleSave = async () => {
    if(savingRef.current)return;
    savingRef.current=true;
    setSaving(true);setError("");
    try {
      const croppedFile = await generateCroppedFile();
      if (!croppedFile) throw new Error("Unable to prepare this image. Try another file.");
      const saved=await onSave(croppedFile);
      if(saved===false)throw new Error("Upload failed. Your crop is preserved; try again.");
      onClose();
    } catch(err) {
      setError(err instanceof Error?err.message:"Unable to save the avatar. Try again.");
    } finally {
      savingRef.current=false;setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={next=>{if(!next&&!savingRef.current)onClose();}}>
      <DialogContent hideClose={saving} className="max-h-[90vh] overflow-y-auto max-w-2xl border-border/60 bg-card/95 p-0 backdrop-blur-xl">
        <div className="overflow-hidden rounded-3xl">
          <div className="border-b border-border/50 bg-[radial-gradient(circle_at_top_left,#1d3658_0%,#121e2b_50%,#0a1018_100%)] p-6 text-white">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black">Frame Your Avatar</DialogTitle>
            </DialogHeader>
            <DialogDescription className="mt-2 text-sm text-white/70">
              Zoom in or out, drag the image, and choose the exact section before saving.
            </DialogDescription>
          </div>

          <div className="grid gap-6 p-6 lg:grid-cols-[1fr_280px]">
            <div
              className="relative flex h-[360px] items-center justify-center overflow-hidden rounded-[2rem] border border-border/50 bg-[radial-gradient(circle_at_center,#28405f_0%,#121d2a_52%,#09111b_100%)]"
              onMouseMove={(event) => handlePointerMove(event.clientX, event.clientY)}
              onMouseUp={finishDrag}
              onMouseLeave={finishDrag}
              onTouchMove={(event) => {
                const touch = event.touches[0];
                if (touch) handlePointerMove(touch.clientX, touch.clientY);
              }}
              onTouchEnd={finishDrag}
              onTouchCancel={finishDrag}
            >
              <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(transparent_49%,rgba(255,255,255,0.05)_50%,transparent_51%)] bg-[length:100%_36px]" />
              <div ref={frameRef} className="relative aspect-square w-full max-w-72 touch-none overflow-hidden rounded-full border-4 border-white/80 shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Avatar preview"
                    className="absolute left-1/2 top-1/2 max-w-none select-none touch-none"
                    onLoad={event=>{const img=event.currentTarget;if(img.naturalHeight>0)setAspect(img.naturalWidth/img.naturalHeight);}}
                    draggable={false}
                    onMouseDown={(event) => handlePointerDown(event.clientX, event.clientY)}
                    onTouchStart={(event) => {
                      const touch = event.touches[0];
                      if (touch) handlePointerDown(touch.clientX, touch.clientY);
                    }}
                    style={{
                      width: aspect>=1?`${aspect*100}%`:"100%",
                      height:aspect>=1?"100%":`${100/aspect}%`,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})`,
                      cursor: dragging ? "grabbing" : "grab",
                    }}
                  />
                )}
              </div>
            </div>

            <div className="space-y-6 rounded-[1.75rem] border border-border/50 bg-muted/20 p-5">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-muted-foreground">
                  Zoom
                </p>
                <div className="mt-4">
                  <Slider
                    value={[zoom]}
                    min={0.5}
                    max={5}
                    step={0.05}
                    onValueChange={(value) => setZoom(value[0] || 1)}
                  />
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  {zoom.toFixed(2)}x crop scale
                </p>
              </div>

              <div className="rounded-2xl border border-border/50 bg-background/70 p-4 text-sm text-muted-foreground">
                Drag the image inside the circle to choose which section becomes your avatar.
              </div>

              <div className="flex flex-col gap-3">
                {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button
                  onClick={handleSave}
                  className="h-auto rounded-2xl px-5 py-3 text-sm font-bold"
                  disabled={!file || saving}
                >
                  {saving ? "Saving..." : "Save Avatar"}
                </Button>
                <Button
                  variant="outline"
                  onClick={onClose}
                  disabled={saving}
                  className="h-auto rounded-2xl px-5 py-3 text-sm font-bold"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
