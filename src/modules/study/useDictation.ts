import { useEffect, useRef, useState } from 'react';

/** O pedaço da Web Speech API que uso; ela não está nos tipos do TypeScript. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const RecognitionClass = (() => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
})();

const ERRORS: Record<string, string> = {
  'not-allowed': 'O navegador não liberou o microfone.',
  'service-not-allowed': 'O navegador não liberou o reconhecimento de voz.',
  'audio-capture': 'Nenhum microfone encontrado.',
  network: 'O reconhecimento de voz do navegador está sem conexão.',
};

/** Ditado do navegador (Chrome e Edge), com o tempo de fala. `onText` recebe cada trecho reconhecido. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const active = useRef(false);
  const handler = useRef(onText);
  handler.current = onText;

  useEffect(() => {
    if (!listening) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [listening]);

  useEffect(
    () => () => {
      active.current = false;
      recognition.current?.abort();
    },
    []
  );

  const stop = () => {
    active.current = false;
    recognition.current?.stop();
    setListening(false);
  };

  const start = () => {
    if (!RecognitionClass) return;
    const r = new RecognitionClass();
    r.lang = 'pt-BR';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) handler.current(event.results[i][0].transcript.trim());
      }
    };
    r.onerror = ({ error: code }) => {
      // Uma pausa na fala não é erro: o reconhecimento recomeça em onend.
      if (code === 'no-speech' || code === 'aborted') return;
      setError(ERRORS[code] ?? 'O reconhecimento de voz parou.');
      stop();
    };
    r.onend = () => {
      if (active.current) r.start();
    };
    recognition.current = r;
    active.current = true;
    setError(null);
    setSeconds(0);
    setListening(true);
    r.start();
  };

  return { supported: Boolean(RecognitionClass), listening, seconds, error, start, stop };
}
