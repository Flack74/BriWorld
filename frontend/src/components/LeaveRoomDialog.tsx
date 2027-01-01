import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface LeaveRoomDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function LeaveRoomDialog({ open, onConfirm, onCancel }: LeaveRoomDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onCancel(); }}>
      <AlertDialogContent className="w-[calc(100%-24px)] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-xl p-4 sm:p-6">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave Room?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to leave this game room? 
            <br />
            <strong>Note:</strong> If you refresh or close the browser, you can reconnect within 90 seconds.
            <br />
            Clicking "Leave" will permanently remove you from the room.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); onConfirm(); }} className="bg-destructive hover:bg-destructive/90">Leave Permanently</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
