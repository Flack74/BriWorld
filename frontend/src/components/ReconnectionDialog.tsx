import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface ReconnectionDialogProps {
  isReconnecting: boolean;
  onReconnected: () => void;
}

export const ReconnectionDialog = ({ isReconnecting, onReconnected }: ReconnectionDialogProps) => {
  const [open, setOpen] = useState(false);
  const onReconnectedRef = useRef(onReconnected);
  onReconnectedRef.current = onReconnected;
  const dismiss = () => {
    setOpen(false);
    onReconnectedRef.current();
  };
  useEffect(() => {
    if (isReconnecting) {
      setOpen(true);
      return;
    }
    if (!open) return;
    const timer = setTimeout(() => {
      setOpen(false);
      onReconnectedRef.current();
    }, 1000);
    // A second disconnect during the success delay must stay visible, even
    // when the parent renders again with a freshly created callback.
    return () => clearTimeout(timer);
  }, [isReconnecting, open]);

  return (
    <AlertDialog open={open || isReconnecting}>
      <AlertDialogContent className="w-[calc(100%-24px)] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-xl bg-card text-card-foreground p-4 sm:p-6">
        <AlertDialogHeader>
          <AlertDialogTitle>{isReconnecting ? 'Reconnecting…' : 'Reconnected!'}</AlertDialogTitle>
          <div className="flex items-center justify-center my-3" aria-hidden="true">
            {isReconnecting ? <LoaderCircle className="size-8 text-primary motion-safe:animate-spin"/> : <CheckCircle2 className="size-8 text-emerald-600 dark:text-emerald-300"/>}
          </div>
          <AlertDialogDescription>
            {isReconnecting ? 'Restoring your game session…' : 'Your game has been restored successfully!'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!isReconnecting && <AlertDialogFooter><AlertDialogAction onClick={dismiss}>Continue</AlertDialogAction></AlertDialogFooter>}
      </AlertDialogContent>
    </AlertDialog>
  );
};
