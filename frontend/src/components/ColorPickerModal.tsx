import { Check, LockKeyhole, Palette } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ColorOption {
  name: string;
  color: string;
}

const colors: ColorOption[] = [
  { name: "Ocean Blue", color: "#2B7A9B" },
  { name: "Coral Rose", color: "#C06C84" },
  { name: "Desert Sand", color: "#D4A373" },
  { name: "Royal Purple", color: "#7C3AED" },
  { name: "Sunset Orange", color: "#EA6A47" },
  { name: "Emerald Teal", color: "#14B8A6" },
  { name: "Forest Green", color: "#22C55E" },
  { name: "Berry Pink", color: "#EC4899" },
];

interface ColorPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelectColor: (color: string) => void;
  selectedColor?: string;
  takenColors?: string[];
}

export const ColorPickerModal = ({
  open,
  onClose,
  onSelectColor,
  selectedColor,
  takenColors = [],
}: ColorPickerModalProps) => {
  const taken=(color:string)=>takenColors.some(value=>value.toLowerCase()===color.toLowerCase());
  const chosen=(color:string)=>selectedColor?.toLowerCase()===color.toLowerCase();

  return (
    <Dialog open={open} modal={true}>
      <DialogContent className="w-[calc(100vw-24px)] max-w-md max-h-[calc(100dvh-24px)] overflow-y-auto p-0 border border-border bg-card shadow-lg rounded-2xl" hideClose>
        <div className="rounded-2xl p-4 sm:p-6">
          <DialogHeader className="mb-4">
            <div className="flex items-center justify-center gap-3 mb-2">
              <Palette size={24} aria-hidden className="text-primary"/>
              <DialogTitle className="font-display text-2xl font-bold text-foreground">
                Choose Your Color
              </DialogTitle>
            </div>
            <DialogDescription className="text-center">Your color identifies the countries you claim.</DialogDescription>
            {takenColors.length > 0 && (
              <div className="mt-3 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-xl">
                <p className="text-center text-yellow-600 dark:text-yellow-400 text-xs font-medium">
                  Locked colors are already taken by other players
                </p>
              </div>
            )}
          </DialogHeader>

          <div className="grid grid-cols-2 min-[400px]:grid-cols-4 gap-2">
            {colors.map((colorOption) => (
              <button
                key={colorOption.name}
                onClick={() => !taken(colorOption.color) && onSelectColor(colorOption.color)}
                aria-pressed={chosen(colorOption.color)}
                disabled={taken(colorOption.color)}
                className={`group relative flex flex-col items-center gap-2 p-2 rounded-xl border border-border min-w-0 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                  taken(colorOption.color)
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-muted'
                }`}
              >
                {/* Color circle */}
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center ring-2 ring-transparent group-hover:ring-primary/30"
                  style={{
                    backgroundColor: colorOption.color
                  }}
                >
                  {chosen(colorOption.color) && (
                    <Check className="w-6 h-6 text-white drop-shadow-md" />
                  )}
                  {taken(colorOption.color) && !chosen(colorOption.color) && (
                    <LockKeyhole size={18} className="text-white" aria-hidden/>
                  )}
                </div>

                {/* Color name */}
                <span className="text-xs font-medium text-muted-foreground group-hover:text-foreground transition-colors text-center">
                  {colorOption.name}
                </span>
              </button>
            ))}
          </div>

          {/* Selected color preview */}
          {selectedColor && (
            <div className="mt-6 flex items-center justify-center gap-3 p-4 bg-muted/30 rounded-2xl">
              <div
                className="w-8 h-8 rounded-full shadow-md"
                style={{ backgroundColor: selectedColor }}
              />
              <span className="font-medium text-foreground">
                {colors.find(c => chosen(c.color))?.name || "Selected"}
              </span>
            </div>
          )}
          <Button type="button" variant="outline" className="mt-4 w-full min-h-11" onClick={onClose}>Back to lobby</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
