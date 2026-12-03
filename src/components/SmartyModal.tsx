import React, { useEffect, useRef, useState } from 'react';

export interface SmartyMessage {
  id: string;
  sender: 'user' | 'smarty';
  text: string;
  categoryChoices?: string[];
}

interface SmartyModalProps {
  isOpen: boolean;
  messages: SmartyMessage[];
  wakeWordEnabled: boolean;
  voiceReplyEnabled: boolean;
  isListeningCommand: boolean;
  liveTranscript: string;
  micError: string | null;
  speechSupported: boolean;
  onClose: () => void;
  onSendCommand: (text: string) => void;
  onStartVoiceCommand: () => void;
  onToggleWakeWord: () => void;
  onToggleVoiceReply: () => void;
}

const SUGGESTIONS = [
  'Add client meeting Eve 6 Pm in Work',
  "What's my tasks today?",
  'Open Analytics',
  'Add category Finance',
];

export const SmartyModal: React.FC<SmartyModalProps> = ({
  isOpen,
  messages,
  wakeWordEnabled,
  voiceReplyEnabled,
  isListeningCommand,
  liveTranscript,
  micError,
  speechSupported,
  onClose,
  onSendCommand,
  onStartVoiceCommand,
  onToggleWakeWord,
  onToggleVoiceReply,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSendCommand(input.trim());
    setInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up flex h-[85vh] sm:h-[600px] w-full flex-col rounded-t-3xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 shadow-2xl sm:max-w-lg sm:rounded-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-light-outline-variant/50 px-5 py-3.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <span className="material-symbols-outlined text-[20px]">
                smart_toy
              </span>
            </div>
            <div>
              <h2 className="font-headline text-base font-bold leading-tight">
                Smarty AI
              </h2>
              <p className="text-[11px] opacity-85">
                {isListeningCommand
                  ? 'Listening for your instruction...'
                  : wakeWordEnabled
                    ? 'Say "Hey Smarty" or "Hi Smarty"'
                    : 'Voice & text assistant'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {speechSupported && (
              <button
                type="button"
                onClick={onToggleWakeWord}
                title='Toggle "Hey Smarty" wake-word'
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  wakeWordEnabled
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/15 hover:bg-white/25'
                }`}
              >
                {wakeWordEnabled ? 'Hey Smarty: ON' : 'Wake-Word: OFF'}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleVoiceReply}
              title="Toggle voice replies"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
            >
              <span className="material-symbols-outlined text-[18px]">
                {voiceReplyEnabled ? 'volume_up' : 'volume_off'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Smarty"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
            >
              <span className="material-symbols-outlined text-[18px]">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-light-surface dark:bg-dark-surface">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${
                m.sender === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-line ${
                  m.sender === 'user'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary rounded-br-sm'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 rounded-bl-sm'
                }`}
              >
                {m.text}
              </div>

              {m.categoryChoices && m.categoryChoices.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.categoryChoices.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => onSendCommand(cat)}
                      className="rounded-full bg-light-primary/10 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary px-3 py-1 font-label text-xs font-semibold hover:bg-light-primary/20 transition-colors"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* Quick Suggestions */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 py-2 border-t border-light-outline-variant/40 bg-light-surface-container-low dark:bg-dark-surface-container-low">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSendCommand(s)}
              className="shrink-0 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 px-3 py-1 font-label text-[11px] font-medium hover:border-light-primary"
            >
              {s}
            </button>
          ))}
        </div>

        {/* Input & Mic */}
        {(liveTranscript || micError) && (
          <div className="px-4 py-1.5 text-xs border-t border-light-outline-variant/40 bg-light-surface-container-low dark:bg-dark-surface-container">
            {micError ? (
              <span className="text-light-error dark:text-dark-error font-medium">
                {micError}
              </span>
            ) : (
              <span className="text-light-primary dark:text-dark-primary font-medium">
                Listening: &ldquo;{liveTranscript}&rdquo;
              </span>
            )}
          </div>
        )}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-light-outline-variant/50 p-3 bg-light-surface-container-lowest dark:bg-dark-surface-container-low"
        >
          {speechSupported && (
            <button
              type="button"
              onClick={onStartVoiceCommand}
              aria-label="Speak to Smarty"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
                isListeningCommand
                  ? 'bg-light-error text-white animate-pulse'
                  : 'bg-light-primary/10 text-light-primary dark:text-dark-primary hover:bg-light-primary/20'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">
                {isListeningCommand ? 'mic' : 'mic_none'}
              </span>
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Tell Smarty what to do... e.g. "Add meeting 6 PM in Work"'
            className="min-w-0 flex-1 rounded-xl border border-light-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 text-sm outline-none focus:border-light-primary"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="shrink-0 rounded-xl bg-light-primary dark:bg-dark-primary px-4 py-2.5 font-label text-sm font-semibold text-light-on-primary dark:text-dark-on-primary disabled:opacity-40"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
