import { CheckCircle2, CircleX, Clock3, RotateCcw, type LucideIcon } from 'lucide-react';

interface BannerProps {
  show: boolean;
  country?: string;
}
type FeedbackTheme = 'correct' | 'wrong' | 'timeout' | 'repeat';
const styles: Record<FeedbackTheme, string> = {
  correct: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
  wrong: 'text-red-700 dark:text-red-300 border-red-500/40',
  timeout: 'text-amber-700 dark:text-amber-300 border-amber-500/40',
  repeat: 'text-sky-700 dark:text-sky-300 border-sky-500/40',
};

function FeedbackBanner({ show, country, title, theme, Icon }: BannerProps & {
  title: string; theme: FeedbackTheme; Icon: LucideIcon;
}) {
  if (!show) return null;
  return (
    <div role="status" aria-atomic="true" className="pointer-events-none fixed left-1/2 top-20 z-50 w-[calc(100%-24px)] max-w-sm -translate-x-1/2 motion-safe:animate-in motion-safe:fade-in">
      <div className={`flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-lg ${styles[theme]}`}>
        <Icon aria-hidden="true" className="size-6 shrink-0"/>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight">{title}</p>
          {country && <p className="mt-0.5 break-words text-sm text-card-foreground">{country}</p>}
        </div>
      </div>
    </div>
  );
}
export const SuccessBanner = (props: BannerProps) => <FeedbackBanner {...props} title="Correct!" theme="correct" Icon={CheckCircle2}/>;
export const ErrorBanner = (props: BannerProps) => <FeedbackBanner {...props} country={props.country ? `It was ${props.country}` : undefined} title="Wrong!" theme="wrong" Icon={CircleX}/>;
export const TimeoutBanner = (props: BannerProps) => <FeedbackBanner {...props} title="Time's Up!" theme="timeout" Icon={Clock3}/>;
export const AlreadyGuessedBanner = (props: BannerProps) => <FeedbackBanner {...props} title="Already Guessed!" theme="repeat" Icon={RotateCcw}/>;
