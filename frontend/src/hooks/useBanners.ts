import { useState, useEffect } from 'react';

interface UseBannersProps {
  ws: WebSocket | null;
  username: string;
}

type Feedback = { kind: 'success' | 'wrong' | 'timeout'; country: string };

export const useBanners = ({ ws, username }: UseBannersProps) => {
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    setFeedback(null);
    if (!ws) return;
    // WebSocket frames can arrive in a single React batch. Track the answer
    // synchronously in the event handler, not in a render's state closure.
    let answered = false;
    let submitted = false;
    let roundEnded = false;
    let roundId: number | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const clearFeedback = () => {
      clearTimeout(hideTimer);
      setFeedback(null);
    };
    const showFeedback = (next: Feedback) => {
      clearTimeout(hideTimer);
      setFeedback(next);
      hideTimer = setTimeout(() => setFeedback(null), 2000);
    };
    const handleMessage = (event: MessageEvent) => {
      try {
        const { type, payload } = JSON.parse(event.data);
        if (type === 'game_restarted') {
          submitted = answered = roundEnded = false;
          roundId = undefined;
          clearFeedback();
          return;
        }
        // A resumed game may not send another round_started. Its authoritative
        // snapshot tells us whether the user already got this question right.
        if (type === 'round_started' || type === 'state_snapshot') {
          const nextId = payload?.round_id ?? payload?.current_round;
          if (type === 'round_started' || (nextId !== undefined && nextId !== roundId)) {
            submitted = answered = roundEnded = false;
            clearFeedback();
          }
          roundId = nextId;
          if (payload?.answered?.[username] === true) answered = true;
          if (payload?.submitted?.[username] === true) submitted = true;
          return;
        }
        // Stale responses from a previous round must not replace the
        // current banner. Older servers may omit round_id.
        if ((type === 'answer_submitted' || type === 'round_ended') &&
            roundId !== undefined && payload?.round_id !== undefined && payload.round_id !== roundId) return;
        if (type === 'answer_submitted' && payload?.player === username) submitted = true;
        if (type === 'answer_submitted' && payload?.is_correct && payload?.player === username && !answered && !roundEnded) {
          answered = true;
          showFeedback({ kind: 'success', country: payload.country_name || '' });
        }
        if (type === 'round_ended' && !roundEnded) {
          roundEnded = true;
          if (payload?.answered?.[username] === true) answered = true;
          if (payload?.submitted?.[username] === true) submitted = true;
          if (!answered) showFeedback({ kind: submitted ? 'wrong' : 'timeout', country: payload?.correct_answer || '' });
          // Preserve a just-displayed success until its own timer expires.
        }
      } catch {
        // Ignore unrelated or malformed frames.
      }
    };

    ws.addEventListener('message', handleMessage);
    return () => {
      ws.removeEventListener('message', handleMessage);
      clearTimeout(hideTimer);
    };
  }, [ws, username]);

  return {
    showSuccessBanner: feedback?.kind === 'success',
    showTimeoutBanner: feedback?.kind === 'timeout',
    showErrorBanner: feedback?.kind === 'wrong',
    errorCountry: feedback?.kind === 'wrong' ? feedback.country : '',
    lastAnswer: feedback?.kind === 'success' ? { correct: true, country: feedback.country } : null,
    timeoutCountry: feedback?.kind === 'timeout' ? feedback.country : '',
  };
};
