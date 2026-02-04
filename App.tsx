
import React, { useState, useRef, useEffect } from 'react';
import { Language, Category, Message, AppState, AppView, ChatSession } from './types';
import { LANGUAGES, CATEGORIES, UI_STRINGS } from './constants';
import { chatWithGemini } from './geminiService';
import { GoogleGenAI, Modality } from "@google/genai";

// --- Audio Utilities ---
function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const cleanBotText = (text: string) => {
  return text.replace(/[*#]/g, '').trim();
};

const SEARCH_CHIPS: Record<Category, string[]> = {
  [Category.FARMER]: ['Kusum Solar Pump', 'Crop Insurance', 'Farmer Loans', 'Organic Farming'],
  [Category.STUDENT]: ['MahaDBT', 'Foreign Education', 'EBC Scholarship', 'Hostel Grants'],
  [Category.WOMEN]: ['Ladki Bahin Yojana', 'Mahila Bachat Gat', 'Free Cycle Scheme', 'Stree Shakti'],
  [Category.UNEMPLOYED]: ['Employment Card', 'Self Employment Loan', 'Skill Training', 'MSME Registration'],
  [Category.EMPLOYED]: ['PF Services', 'ESIC Benefits', 'Labour Laws', 'Home Loan Rebate'],
  [Category.DISABLED]: ['UDID Card', 'Divyang Pension', 'Assistive Devices', 'Job Quota'],
  [Category.SENIOR_CITIZEN]: ['Pension Scheme', 'Bus Fare Concession', 'Free Health Check', 'Old Age Homes'],
};

const FadeIn: React.FC<{ children: React.ReactNode; delay?: number }> = ({ children, delay = 0 }) => (
  <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 fill-both" style={{ animationDelay: `${delay}ms` }}>
    {children}
  </div>
);

const BackButton = ({ onClick }: { onClick: () => void }) => (
  <button
    onClick={onClick}
    className="absolute top-24 left-8 flex items-center gap-2 text-gray-500 dark:text-gray-400 hover:text-brand-600 font-bold transition-all z-50 group"
  >
    <div className="w-10 h-10 rounded-full border border-gray-300 dark:border-zinc-800 flex items-center justify-center group-hover:border-brand-600 group-hover:bg-brand-50 transition-all">
      <span className="text-xl">←</span>
    </div>
    <span className="text-[10px] uppercase tracking-[0.2em]">Go Back</span>
  </button>
);

const LanguageSwitcher = ({ current, onSelect }: { current: Language | null, onSelect: (l: Language) => void }) => (
  <div className="flex bg-gray-200 dark:bg-zinc-800 p-1 rounded-full shadow-inner">
    {LANGUAGES.map((l) => (
      <button
        key={l.code}
        onClick={() => onSelect(l.code)}
        className={`px-4 py-1.5 rounded-full text-[10px] font-black transition-all ${current === l.code
          ? 'bg-brand-600 text-white shadow-md'
          : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-zinc-200'
          }`}
      >
        {l.code.toUpperCase()}
      </button>
    ))}
  </div>
);

const HeroView = ({ onStart }: { onStart: () => void }) => (
  <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
    <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-brand-500/10 rounded-full blur-3xl animate-pulse-slow"></div>
    <div className="absolute bottom-[-10%] left-[-10%] w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse-slow"></div>

    <FadeIn>
      <div className="flex flex-col items-center mb-8">
        <div className="bg-brand-600 text-white w-14 h-14 rounded-2xl flex items-center justify-center font-black text-2xl shadow-xl shadow-brand-500/30 mb-6 animate-float">SC</div>
        <h1 className="text-6xl md:text-8xl font-black text-gray-900 dark:text-white tracking-tighter leading-[0.9] mb-8">
          Unified <span className="text-brand-600">Scheme</span><br />Catalyst
        </h1>
        <p className="text-gray-500 dark:text-zinc-400 text-lg md:text-xl font-medium max-w-2xl mb-12">
          Experience precision-guided government welfare discovery with our state-of-the-art AI assistant.
        </p>
        <button
          onClick={onStart}
          className="bg-brand-600 px-16 py-6 rounded-full text-white font-black text-2xl shadow-2xl shadow-brand-500/40 hover:scale-105 active:scale-95 transition-all flex items-center gap-4 group"
        >
          Start Analysis
          <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
        </button>
      </div>
    </FadeIn>
  </div>
);

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem('maha_mitra_v6_settings');
    const parsed = saved ? JSON.parse(saved) : null;
    return {
      view: 'hero',
      userEmail: 'guest',
      language: Language.ENGLISH,
      category: null,
      messages: [],
      isThinking: false,
      theme: parsed?.theme || 'light',
      isSettingsOpen: false,
      searchHistory: []
    };
  });

  const [inputValue, setInputValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentlySpeakingId, setCurrentlySpeakingId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentAudioSource = useRef<AudioBufferSourceNode | null>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    localStorage.setItem('maha_mitra_v6_settings', JSON.stringify({ theme: state.theme }));
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  useEffect(() => {
    const historyKey = `maha_history_local`;
    const savedHistory = localStorage.getItem(historyKey);
    if (savedHistory) {
      setState(prev => ({ ...prev, searchHistory: JSON.parse(savedHistory) }));
    }
  }, []);

  useEffect(() => {
    if (state.searchHistory.length > 0) {
      localStorage.setItem(`maha_history_local`, JSON.stringify(state.searchHistory));
    }
  }, [state.searchHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.messages, state.isThinking, isSpeaking]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) { }
      }
      stopSpeaking();
    };
  }, []);

  const stopSpeaking = () => {
    if (currentAudioSource.current) {
      try {
        currentAudioSource.current.stop();
        currentAudioSource.current.disconnect();
      } catch (e) {
        console.warn("Stopping audio failed or already stopped:", e);
      }
      currentAudioSource.current = null;
    }
    setIsSpeaking(false);
    setCurrentlySpeakingId(null);
  };

  // --- TTS Function ---
  const speakText = async (text: string, messageId: string) => {
    if (isSpeaking && currentlySpeakingId === messageId) {
      stopSpeaking();
      return;
    }

    stopSpeaking();

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    setIsSpeaking(true);
    setCurrentlySpeakingId(messageId);

    try {
      const apiKey = import.meta.env.VITE_API_KEY;
      if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
        throw new Error("API Key missing");
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const audioBuffer = await decodeAudioData(decodeBase64(base64Audio), ctx, 24000, 1);
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);

        source.onended = () => {
          if (currentAudioSource.current === source) {
            setIsSpeaking(false);
            setCurrentlySpeakingId(null);
            currentAudioSource.current = null;
          }
        };

        currentAudioSource.current = source;
        source.start(0);
      } else {
        stopSpeaking();
      }
    } catch (err) {
      console.error("TTS Error:", err);
      stopSpeaking();
      alert("Text-to-Speech failed. Check API Key.");
    }
  };

  const toggleListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice search is not supported on this browser. Please use Chrome or Edge.");
      return;
    }

    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) { }
      }
      setIsListening(false);
      return;
    }

    stopSpeaking();

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      const langMap: Record<string, string> = {
        [Language.MARATHI]: 'mr-IN',
        [Language.HINDI]: 'hi-IN',
        [Language.ENGLISH]: 'en-US'
      };

      recognition.lang = langMap[state.language || Language.ENGLISH];
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputValue(transcript);

        if (event.results[0].isFinal) {
          handleSendMessage(transcript);
          setIsListening(false);
        }
      };

      recognition.onerror = (event: any) => {
        console.error("Speech Recognition Error:", event.error);
        setIsListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed') {
          alert("Microphone access is blocked. Please enable it in your browser settings to use voice search.");
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.start();
    } catch (e) {
      console.error("Failed to start speech recognition:", e);
      setIsListening(false);
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    const messageText = (typeof textOverride === 'string' ? textOverride : inputValue).trim();
    if (!messageText || state.isThinking || !state.language || !state.category) return;

    setInputValue('');
    stopSpeaking();

    const userMsg: Message = { id: Date.now().toString(), role: 'user', text: messageText, timestamp: Date.now() };
    const newMessages = [...state.messages, userMsg];
    setState(prev => ({ ...prev, messages: newMessages, isThinking: true }));

    try {
      const response = await chatWithGemini(state.language, state.category, newMessages, messageText);
      const cleanedText = cleanBotText(response.text);
      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: cleanedText,
        timestamp: Date.now(),
        sources: response.sources
      };

      const finalMessages = [...newMessages, botMsg];
      setState(prev => {
        const newSession: ChatSession = {
          id: Date.now().toString(),
          category: prev.category!,
          language: prev.language!,
          messages: finalMessages,
          timestamp: Date.now()
        };
        return {
          ...prev,
          messages: finalMessages,
          isThinking: false,
          searchHistory: [newSession, ...prev.searchHistory].slice(0, 50)
        };
      });
    } catch (err: any) {
      console.error("Chat Error:", err);
      setState(prev => ({ ...prev, isThinking: false }));
      const errorMessage = err.message && err.message.includes("API Key")
        ? "Configuration Error: API Key is missing or invalid. Please check your .env.local file."
        : `API Error: ${err.message || "Unknown error"}`;

      alert(errorMessage); // Simple alert for now, could be improved with a custom modal or toast
    }
  };

  if (state.view === 'hero') return <HeroView onStart={() => setState(p => ({ ...p, view: 'category' }))} />;

  return (
    <div className={`flex flex-col h-screen overflow-hidden ${state.theme === 'dark' ? 'dark' : ''}`}>
      <header className="flex-shrink-0 z-50 px-6 py-6 glass border-b border-gray-200 dark:border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => setState(p => ({ ...p, view: 'hero' }))} className="w-12 h-12 bg-brand-600 rounded-2xl flex items-center justify-center text-2xl shadow-lg shadow-brand-500/20 hover:scale-105 transition-all font-black text-white">SC</button>
          <div className="hidden sm:block">
            <h1 className="text-lg font-black text-gray-900 dark:text-white leading-none">SchemeCatalyst</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
              <span className="text-[10px] font-bold text-gray-500 dark:text-zinc-500 uppercase tracking-widest">Digital Mitra Online</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <LanguageSwitcher current={state.language} onSelect={(l) => setState(p => ({ ...p, language: l }))} />

          <div className="flex items-center gap-2 border-l border-gray-200 dark:border-zinc-800 pl-3">
            <button onClick={() => setState(p => ({ ...p, theme: p.theme === 'light' ? 'dark' : 'light' }))} className="w-10 h-10 rounded-full border border-gray-300 dark:border-zinc-800 flex items-center justify-center text-lg hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all">
              {state.theme === 'light' ? '🌙' : '☀️'}
            </button>
            <button
              onClick={() => setState(p => ({ ...p, isSettingsOpen: !p.isSettingsOpen }))}
              className="w-10 h-10 rounded-full border border-gray-300 dark:border-zinc-800 flex items-center justify-center text-lg hover:bg-gray-100 dark:hover:bg-zinc-800 transition-all relative"
            >
              ⚙️
              {state.isSettingsOpen && (
                <div className="absolute top-14 right-0 w-64 glass rounded-[2.5rem] p-8 shadow-2xl animate-in zoom-in slide-in-from-top-4 duration-300 border border-gray-200 dark:border-zinc-800">
                  <div className="space-y-3">
                    <button onClick={() => { setState(p => ({ ...p, view: 'history', isSettingsOpen: false })) }} className="w-full py-3 bg-brand-50 text-brand-700 rounded-2xl text-[10px] font-black uppercase tracking-widest">
                      📜 History
                    </button>
                    <button onClick={() => { setState(p => ({ ...p, view: 'category', category: null, isSettingsOpen: false })) }} className="w-full py-3 bg-gray-100 rounded-2xl text-[10px] font-black uppercase tracking-widest">
                      🔄 Switch Profile
                    </button>
                  </div>
                </div>
              )}
            </button>
          </div>
        </div>
      </header>

      {state.view === 'category' || !state.category ? (
        <main className="flex-1 overflow-y-auto px-6 py-12 relative animate-fade-in">
          <BackButton onClick={() => setState(p => ({ ...p, view: 'hero' }))} />
          <div className="max-w-6xl mx-auto py-12">
            <div className="text-center mb-16">
              <h2 className="text-6xl font-black text-gray-900 dark:text-white mb-4 tracking-tighter">Profile Selection</h2>
              <p className="text-gray-500 dark:text-zinc-400 font-medium text-lg">Choose your category to find relevant schemes.</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    const msg = state.language === Language.MARATHI ? "मी तुमची कशी मदत करू शकतो?" : "System Initialized. How can I help you today?";
                    setState(p => ({ ...p, category: cat.id, view: 'chat', messages: [{ id: 'init', role: 'model', text: msg, timestamp: Date.now() }] }));
                  }}
                  className="group flex flex-col items-center p-12 glass rounded-[3.5rem] border border-gray-200 dark:border-zinc-800 hover:border-brand-600 hover:shadow-2xl transition-all duration-500 active:scale-95"
                >
                  <div className="w-24 h-24 bg-gray-100 dark:bg-zinc-800 rounded-3xl flex items-center justify-center text-5xl mb-8 group-hover:bg-brand-600 group-hover:text-white transition-all shadow-inner">
                    {cat.icon}
                  </div>
                  <span className="text-2xl font-black text-gray-900 dark:text-white">{cat.label[state.language || Language.ENGLISH]}</span>
                </button>
              ))}
            </div>
          </div>
        </main>
      ) : state.view === 'history' ? (
        <main className="flex-1 overflow-y-auto px-6 py-12 relative animate-fade-in">
          <BackButton onClick={() => setState(p => ({ ...p, view: 'chat' }))} />
          <div className="max-w-3xl mx-auto py-12">
            <h2 className="text-4xl font-black text-gray-900 dark:text-white mb-12 tracking-tighter text-center">Inference Archive</h2>
            <div className="space-y-4">
              {state.searchHistory.length === 0 ? (
                <p className="text-center text-gray-400 italic py-20">No history found.</p>
              ) : (
                state.searchHistory.map((s) => (
                  <button key={s.id} onClick={() => setState(p => ({ ...p, view: 'chat', category: s.category, language: s.language, messages: s.messages }))} className="w-full p-8 glass rounded-[2.5rem] flex items-center gap-6 hover:border-brand-600 transition-all text-left">
                    <span className="text-3xl">{CATEGORIES.find(c => c.id === s.category)?.icon}</span>
                    <div className="flex-1 truncate">
                      <p className="font-black text-gray-900 dark:text-white truncate">{s.messages[s.messages.length - 1]?.text}</p>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">{new Date(s.timestamp).toLocaleString()}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 overflow-y-auto px-4 py-8 relative">
          <div className="max-w-4xl mx-auto space-y-10 pb-40">
            {state.messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`}>
                <div
                  className={`relative max-w-[90%] md:max-w-[75%] px-8 py-6 rounded-[3rem] shadow-xl transition-all duration-300 ${msg.role === 'user'
                    ? 'bg-brand-600 text-white rounded-tr-none'
                    : `bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-100 rounded-tl-none border ${currentlySpeakingId === msg.id ? 'border-brand-500 shadow-brand-500/20 ring-2 ring-brand-500/10' : 'border-gray-100 dark:border-zinc-800'}`
                    }`}
                >
                  {msg.role === 'model' && (
                    <div className="absolute -top-5 -left-3 flex gap-2 items-center">
                      <div className="w-10 h-10 bg-brand-dark dark:bg-brand-orange rounded-xl flex items-center justify-center text-sm shadow-xl font-black text-white">SC</div>
                      <button
                        onClick={() => speakText(msg.text, msg.id)}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-lg transition-all active:scale-90 ${currentlySpeakingId === msg.id
                          ? 'bg-brand-600 text-white animate-pulse scale-110'
                          : 'bg-white dark:bg-zinc-800 text-gray-500 border border-gray-100 dark:border-zinc-700 hover:scale-110'
                          }`}
                        title={currentlySpeakingId === msg.id ? "Stop Audio" : "Play Audio"}
                      >
                        {currentlySpeakingId === msg.id ? (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                            <rect x="4" y="4" width="16" height="16" rx="2" />
                          </svg>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                          </svg>
                        )}
                      </button>
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed text-[16px] font-medium">{msg.text}</div>
                  {msg.role === 'model' && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-8 pt-5 border-t border-gray-100 dark:border-zinc-800">
                      <p className="text-[10px] font-black text-brand-orange uppercase mb-4 tracking-[0.2em] flex items-center gap-2">🔗 Official Sources</p>
                      <div className="flex flex-wrap gap-2">
                        {msg.sources.map((src, idx) => (
                          <a key={idx} href={src} target="_blank" rel="noopener noreferrer" className="text-[11px] bg-brand-orange/5 text-brand-orange px-5 py-2.5 rounded-2xl border border-brand-orange/20 font-bold hover:bg-brand-orange/10 transition-all">{src.split('/')[2]}</a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {(state.isThinking || isSpeaking) && (
              <div className="flex justify-start">
                <div className="bg-white dark:bg-zinc-900 px-10 py-6 rounded-[3rem] rounded-tl-none shadow-2xl flex flex-col gap-2 border border-gray-100 dark:border-zinc-800 animate-in slide-in-from-left-4 duration-300">
                  <div className="flex gap-2">
                    <div className="w-2.5 h-2.5 bg-brand-600 rounded-full animate-bounce"></div>
                    <div className="w-2.5 h-2.5 bg-brand-600 rounded-full animate-bounce delay-150"></div>
                    <div className="w-2.5 h-2.5 bg-brand-600 rounded-full animate-bounce delay-300"></div>
                  </div>
                  <span className="text-[11px] font-black text-brand-600 uppercase tracking-widest animate-pulse">
                    {state.isThinking ? "Thinking..." : "Vocalizing..."}
                  </span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        </main>
      )}

      {state.view === 'chat' && state.category && (
        <footer className="fixed bottom-0 left-0 right-0 p-8 z-40 bg-gradient-to-t from-white dark:from-zinc-950 via-white/80 dark:via-zinc-950/80 to-transparent">
          <div className="max-w-4xl mx-auto">
            <div className="flex gap-2 overflow-x-auto pb-4 no-scrollbar">
              {SEARCH_CHIPS[state.category].map((chip, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(chip)}
                  className="whitespace-nowrap px-6 py-2.5 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 rounded-full text-[11px] font-black border border-gray-300 dark:border-zinc-700 hover:border-brand-600 transition-all shadow-sm active:scale-95 disabled:opacity-50"
                  disabled={state.isThinking}
                >
                  {chip}
                </button>
              ))}
            </div>
            <div className="bg-white dark:bg-zinc-900 p-3 rounded-[3rem] shadow-2xl border border-gray-300 dark:border-zinc-800 flex items-center gap-3">
              <button
                onClick={toggleListening}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-all active:scale-90 ${isListening
                  ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-200'
                  : 'bg-gray-100 dark:bg-zinc-800 text-gray-400 hover:text-brand-600 hover:bg-brand-50'
                  }`}
                disabled={state.isThinking}
                title={isListening ? "Stop Recording" : "Start Voice Search"}
              >
                {isListening ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="4" y="4" width="16" height="16" rx="2" />
                  </svg>
                ) : (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                )}
              </button>
              <input
                autoFocus
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={isListening ? "Listening... Speak now" : "Type or speak to find schemes..."}
                className="flex-1 bg-transparent px-4 py-5 outline-none text-gray-900 dark:text-white font-bold text-lg"
                disabled={state.isThinking}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              />
              <button onClick={() => handleSendMessage()} disabled={!inputValue.trim() || state.isThinking} className="bg-brand-600 w-16 h-16 rounded-full shadow-xl flex items-center justify-center hover:scale-105 transition-all active:scale-95 text-white disabled:bg-gray-200 dark:disabled:bg-zinc-800">
                {state.isThinking ? (
                  <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};

export default App;
