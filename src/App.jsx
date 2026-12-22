import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Building2,
  Briefcase,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Lock,
  Unlock,
  Mail,
  Phone,
  Award,
  Cpu,
  FlaskConical,
  HardHat,
  Globe,
  Home,
  X,
  LogIn,
  LogOut,
  UserCheck,
  UserPlus,
  Trash2,
  FileSignature,
  MessageSquare,
  Star,
  Sparkles
} from 'lucide-react';

// ============================================================================
// DOMAIN CONSTANTS & CURRENCY EXCHANGE RATES
// ============================================================================
const INTRO_SEEN_STORAGE_KEY = 'bridgetender_intro_seen_v1';

const API_BASE_URL = 'https://bridge-tender.onrender.com';

const LOCKED_PORTAL_STYLE = {
  headerBg: 'bg-[#0b162c]/95 border-amber-500/25',
  wordmarkFirst: 'text-white',
  wordmarkSecond: 'text-amber-400',
  navBg: 'bg-slate-900/90 border-slate-700/80',
  navActive: 'bg-amber-400 text-slate-950 shadow-xs',
  navInactive: 'text-slate-300 hover:text-white hover:bg-white/5',
  kpiSectionBg: 'bg-[#0b162c] border-slate-800',
  kpiCardBg: 'bg-slate-900/80 border-slate-700/70',
  blastColors: ['#fbbf24', '#38bdf8', '#34d399', '#a855f7', '#ffffff']
};

const INVALID_EMAIL_MSG =
  'Incorrect email. Please enter a valid official business mail ID (no free webmail or fake domains).';

const BLOCKED_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'rediffmail.com',
  'protonmail.com',
  'email.com',
  'test.com',
  'example.com',
  'mailinator.com',
  'tempmail.com',
  'yopmail.com'
];

const FAKE_ONLY_EMAIL_DOMAINS = [
  'email.com',
  'test.com',
  'example.com',
  'mailinator.com',
  'tempmail.com',
  'yopmail.com',
  'fake.com'
];

const formatUSD = (value) => {
  const num = Number(value) || 0;
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
};

const calcFeeUSD = (budget) => {
  const num = Number(budget) || 0;
  return Number((num * 0.025).toFixed(2));
};

const getDomainBadgeClass = (domainId) => {
  if (domainId === 'IT') return 'bg-sky-50 text-sky-700 border-sky-200';
  if (domainId === 'Pharma') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
};

const extractApiErrorMessage = (body, fallback) => {
  if (!body) return fallback;
  if (typeof body.detail === 'string') return body.detail;
  if (Array.isArray(body.detail) && body.detail[0]?.msg) return body.detail[0].msg;
  if (typeof body.message === 'string') return body.message;
  return fallback;
};

const validateGeneralEmail = (email) => {
  const clean = (email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return false;
  const domain = clean.split('@')[1];
  return !FAKE_ONLY_EMAIL_DOMAINS.includes(domain);
};

const validateBusinessEmail = (email) => {
  const clean = (email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return false;
  const domain = clean.split('@')[1];
  return !BLOCKED_EMAIL_DOMAINS.includes(domain);
};

const validateRealName = (value, label = 'name') => {
  const clean = (value || '').trim();
  if (clean.length < 2) return `Please enter a valid ${label} (at least 2 characters).`;
  if (!/[a-zA-Z]/.test(clean)) return `Invalid ${label}. Numbers or symbols only are not allowed.`;
  const lower = clean.toLowerCase();
  if (['test', 'abc', 'asdf', 'qwerty', 'demo', 'null', 'none'].includes(lower)) {
    return `Please enter a real ${label}, not a placeholder.`;
  }
  return '';
};

const validatePhoneInput = (countryCode, rawPhone) => {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return 'Please enter a valid contact number.';
  if (countryCode === '+91') {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return 'For India (+91), enter a valid 10-digit mobile number starting with 6–9.';
    }
    if (/^(\d)\1{9}$/.test(digits) || digits === '1234567890') {
      return 'Please enter a real phone number, not a repeated/dummy pattern.';
    }
    return '';
  }
  if (digits.length < 7 || digits.length > 15) {
    return 'Please enter a valid phone number (7–15 digits).';
  }
  return '';
};

const getPasswordChecklist = (password) => {
  const pwd = password || '';
  return [
    { label: '8+ characters', ok: pwd.length >= 8 },
    { label: 'Uppercase (A–Z)', ok: /[A-Z]/.test(pwd) },
    { label: 'Lowercase (a–z)', ok: /[a-z]/.test(pwd) },
    { label: 'Number (0–9)', ok: /\d/.test(pwd) },
    { label: 'Special char (!@#$)', ok: /[^A-Za-z0-9]/.test(pwd) }
  ];
};

const validateStrongPassword = (password) => {
  const checks = getPasswordChecklist(password);
  const failed = checks.find((c) => !c.ok);
  if (failed) {
    return 'Password must be 8+ characters with uppercase, lowercase, a number, and a special character.';
  }
  return '';
};

const validateFutureDeadline = (dateStr) => {
  if (!dateStr) return 'Please select a project deadline date.';
  const selected = new Date(`${dateStr}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (Number.isNaN(selected.getTime()) || selected < today) {
    return 'Deadline must be today or a future date.';
  }
  return '';
};

const INDUSTRY_DOMAINS = [
  {
    id: 'IT',
    label: 'IT',
    fullName: 'Information Technology',
    description: 'Enterprise software, cloud migration, cybersecurity, AI, and ERP integrations.',
    subDomains: [
      'Enterprise Software & Custom Web/Mobile Apps',
      'Cloud Infrastructure, Migration & DevOps',
      'Cybersecurity, VAPT & SOC Compliance',
      'ERP, CRM & Enterprise System Integration',
      'AI, Machine Learning & Data Engineering',
      'Managed IT Services & Network Architecture',
      'Other IT Specialization'
    ]
  },
  {
    id: 'Pharma',
    label: 'Pharma',
    fullName: 'Pharmaceuticals & Life Sciences',
    description: 'cGMP cleanrooms, API manufacturing, clinical CRO trials, and FDA/EMA validation.',
    subDomains: [
      'API & Bulk Drug Manufacturing',
      'Clinical Trials & CRO Research Studies',
      'GMP Cleanroom Design & Equipment Validation',
      'Pharmaceutical Cold-Chain & Supply Logistics',
      'Regulatory Affairs, Pharmacovigilance & FDA/EMA QA',
      'Formulation R&D & Analytical Testing Labs',
      'Other Pharma Specialization'
    ]
  },
  {
    id: 'Civil',
    label: 'Civil',
    fullName: 'Civil & Infrastructure EPC',
    description: 'Industrial EPC plants, high-rise construction, bridges, MEP, and municipal utilities.',
    subDomains: [
      'Commercial & High-Rise Building Construction',
      'Highways, Bridges & Structural Engineering',
      'Industrial Plants, Warehouses & Turnkey EPC',
      'MEP (Mechanical, Electrical & Plumbing) Works',
      'Water Treatment, Drainage & Municipal Utilities',
      'Corporate Interior Fit-Out & Civil Maintenance',
      'Other Civil Specialization'
    ]
  }
];

const USD_EXCHANGE_RATES = {
  USD: { rate: 1.0, symbol: '$', decimals: 2, label: 'USD ($) — US Dollar' },
  EUR: { rate: 0.92, symbol: '€', decimals: 2, label: 'EUR (€) — Euro' },
  GBP: { rate: 0.79, symbol: '£', decimals: 2, label: 'GBP (£) — British Pound' },
  INR: { rate: 84.5, symbol: '₹', decimals: 2, label: 'INR (₹) — Indian Rupee' },
  CAD: { rate: 1.39, symbol: 'C$', decimals: 2, label: 'CAD (C$) — Canadian Dollar' },
  AUD: { rate: 1.54, symbol: 'A$', decimals: 2, label: 'AUD (A$) — Australian Dollar' },
  SGD: { rate: 1.34, symbol: 'S$', decimals: 2, label: 'SGD (S$) — Singapore Dollar' },
  AED: { rate: 3.67, symbol: 'AED ', decimals: 2, label: 'AED (د.إ) — UAE Dirham' },
  JPY: { rate: 153.2, symbol: '¥', decimals: 0, label: 'JPY (¥) — Japanese Yen' }
};

const COUNTRY_CALLING_CODES = [
  { code: '+91', country: 'India', label: '🇮🇳 India (+91)' },
  { code: '+1', country: 'USA / Canada', label: '🇺🇸 USA / Canada (+1)' },
  { code: '+44', country: 'United Kingdom', label: '🇬🇧 UK (+44)' },
  { code: '+971', country: 'UAE', label: '🇦🇪 UAE (+971)' },
  { code: '+65', country: 'Singapore', label: '🇸🇬 Singapore (+65)' },
  { code: '+61', country: 'Australia', label: '🇦🇺 Australia (+61)' },
  { code: '+49', country: 'Germany', label: '🇩🇪 Germany (+49)' },
  { code: '+33', country: 'France', label: '🇫🇷 France (+33)' },
  { code: '+81', country: 'Japan', label: '🇯🇵 Japan (+81)' },
  { code: '+966', country: 'Saudi Arabia', label: '🇸🇦 Saudi Arabia (+966)' },
  { code: '+27', country: 'South Africa', label: '🇿🇦 South Africa (+27)' },
  { code: '+55', country: 'Brazil', label: '🇧🇷 Brazil (+55)' }
];

const USD_PAYMENT_METHODS = [
  {
    id: 'PayPal App (USD)',
    badge: 'Most Popular',
    title: 'PayPal App',
    subtitle: 'Instant USD Wallet / PayPal Business',
    label: 'PayPal Account Email or @Handle *',
    placeholder: 'billing@organization.com'
  },
  {
    id: 'Stripe Card / Apple Pay (USD)',
    badge: 'Instant',
    title: 'Credit / Debit & Apple Pay',
    subtitle: 'Visa, Mastercard, Amex, Google Pay',
    label: 'Cardholder Name / Last 4 Digits *',
    placeholder: 'Corporate Visa •••• 4242'
  },
  {
    id: 'ACH / Fedwire Transfer (USD)',
    badge: 'B2B Bank',
    title: 'ACH / Fedwire Bank',
    subtitle: 'Direct US Dollar Bank Settlement',
    label: 'US Bank Routing / Wire Reference *',
    placeholder: 'ACH-REF-90210'
  }
];

// ============================================================================
// ONE-TIME CINEMATIC "BT" BLAST & FEMALE VOICE WELCOME SPLASH COMPONENT
// ============================================================================
function TenderBridgeBlastIntro({ blastColors, onComplete }) {
  const canvasRef = useRef(null);
  const [phase, setPhase] = useState('charge');
  const hasSpokenRef = useRef(false);

  const playBlastSound = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.65);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.78);

      const bufferSize = ctx.sampleRate * 0.6;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.16));
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, now);
      filter.Q.setValueAtTime(1.4, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.28, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      whiteNoise.start(now);
    } catch (err) {
      // Ignore audio errors if blocked
    }
  }, []);

  const speakGirlWelcome = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (hasSpokenRef.current) return;

    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance('Welcome to Bridge Tender');
      const voices = synth.getVoices();

      const femaleKeywords = [
        'zira',
        'aria',
        'jenny',
        'neerja',
        'samantha',
        'female',
        'hazel',
        'susan',
        'heera',
        'victoria',
        'karen',
        'moira',
        'tessa',
        'google uk english female'
      ];

      const selectedFemaleVoice =
        voices.find((v) =>
          femaleKeywords.some((kw) => v.name.toLowerCase().includes(kw))
        ) ||
        voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en')) ||
        voices[0];

      if (selectedFemaleVoice) {
        utterance.voice = selectedFemaleVoice;
      }

      utterance.pitch = 1.15;
      utterance.rate = 0.96;
      utterance.volume = 1.0;

      utterance.onstart = () => {
        hasSpokenRef.current = true;
      };

      synth.speak(utterance);
    } catch (err) {
      // Ignore speech synthesis errors if blocked
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    window.speechSynthesis.getVoices();
    const handleVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles = [];
    const shockwaves = [];
    let hasBlasted = false;

    const triggerCanvasExplosion = () => {
      if (hasBlasted) return;
      hasBlasted = true;
      const cx = width / 2;
      const cy = height / 2 - 20;

      shockwaves.push(
        { x: cx, y: cy, radius: 12, maxRadius: Math.max(width, height) * 0.55, alpha: 0.95, color: blastColors[0], lineWidth: 5 },
        { x: cx, y: cy, radius: 4, maxRadius: Math.max(width, height) * 0.42, alpha: 0.85, color: blastColors[1], lineWidth: 3 },
        { x: cx, y: cy, radius: 2, maxRadius: Math.max(width, height) * 0.3, alpha: 0.75, color: '#ffffff', lineWidth: 2 }
      );

      for (let i = 0; i < 140; i += 1) {
        const angle = (Math.PI * 2 * i) / 140 + (Math.random() - 0.5) * 0.25;
        const speed = 3 + Math.random() * 14;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 4.5,
          color: blastColors[i % blastColors.length],
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          gravity: 0.06
        });
      }
    };

    const blastTimer = setTimeout(triggerCanvasExplosion, 720);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i];
        sw.radius += (sw.maxRadius - sw.radius) * 0.085;
        sw.alpha *= 0.94;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.lineWidth = sw.lineWidth;
        ctx.stroke();
        ctx.restore();
        if (sw.alpha < 0.02) shockwaves.splice(i, 1);
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.965;
        p.vy = p.vy * 0.965 + p.gravity;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      clearTimeout(blastTimer);
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [blastColors]);

  useEffect(() => {
    const tBlast = setTimeout(() => {
      setPhase('blast');
      playBlastSound();
      speakGirlWelcome();
    }, 720);

    const tWelcome = setTimeout(() => {
      setPhase('welcome');
    }, 1450);

    const tExit = setTimeout(() => {
      setPhase('exit');
    }, 4300);

    const tDone = setTimeout(() => {
      onComplete();
    }, 4850);

    return () => {
      clearTimeout(tBlast);
      clearTimeout(tWelcome);
      clearTimeout(tExit);
      clearTimeout(tDone);
    };
  }, [onComplete, playBlastSound, speakGirlWelcome]);

  return (
    <div
      onClick={() => {
        if (!hasSpokenRef.current) {
          playBlastSound();
          speakGirlWelcome();
        }
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#060d1f] text-white transition-opacity duration-500 ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes tbChargePulse {
          0% { transform: scale(2.8); opacity: 0; filter: blur(14px); }
          70% { transform: scale(0.88); opacity: 1; filter: blur(0px); }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes tbBlastImpact {
          0% { transform: scale(0.75); filter: brightness(2.6); }
          35% { transform: scale(1.24); filter: brightness(1.8); }
          70% { transform: scale(0.96); filter: brightness(1.15); }
          100% { transform: scale(1); filter: brightness(1); }
        }
        @keyframes welcomeRevealUp {
          0% { opacity: 0; transform: translateY(22px) scale(0.94); letter-spacing: 0.35em; }
          100% { opacity: 1; transform: translateY(0) scale(1); letter-spacing: 0.16em; }
        }
        @keyframes flashBurst {
          0% { opacity: 0.75; }
          100% { opacity: 0; }
        }
        @keyframes progressFill {
          0% { width: 0%; }
          100% { width: 100%; }
        }
      `}</style>

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at center, rgba(251,191,36,0.18) 0%, rgba(14,165,233,0.10) 35%, rgba(6,13,31,0.98) 75%)'
        }}
      />

      {phase === 'blast' && (
        <div
          className="absolute inset-0 pointer-events-none bg-amber-200/35"
          style={{ animation: 'flashBurst 0.55s ease-out forwards' }}
        />
      )}

      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center text-center px-6 select-none">
        <div
          style={{
            animation:
              phase === 'charge'
                ? 'tbChargePulse 0.72s cubic-bezier(0.22, 1, 0.36, 1) forwards'
                : 'tbBlastImpact 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards'
          }}
          className="relative flex items-center justify-center"
        >
          <div className="absolute -inset-6 rounded-full bg-gradient-to-r from-amber-400/30 via-cyan-400/25 to-fuchsia-500/30 blur-2xl" />
          <div className="relative px-8 py-4 rounded-3xl border-2 border-amber-400/50 bg-slate-900/80 backdrop-blur-md shadow-[0_0_65px_rgba(251,191,36,0.45)]">
            <span className="text-7xl sm:text-8xl font-black tracking-tighter bg-gradient-to-br from-white via-amber-300 to-cyan-300 bg-clip-text text-transparent drop-shadow">
              BT
            </span>
          </div>
        </div>

        <div
          className={`mt-8 space-y-2 transition-opacity duration-300 ${
            phase === 'blast' || phase === 'welcome' || phase === 'exit'
              ? 'opacity-100'
              : 'opacity-0'
          }`}
          style={
            phase === 'blast' || phase === 'welcome'
              ? { animation: 'welcomeRevealUp 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards' }
              : undefined
          }
        >
          <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs sm:text-sm font-extrabold uppercase tracking-[0.28em]">
            <Sparkles className="w-4 h-4" />
            <span>Welcome To</span>
            <Sparkles className="w-4 h-4" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-[0.14em]">
            <span className="text-white">BRIDGE </span>
            <span className="text-amber-400">TENDER</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 font-medium tracking-wide pt-1">
            B2B Tender &amp; Vendor Portal • IT • Pharma • Civil
          </p>
        </div>

        <div className="mt-8 w-56 sm:w-72 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400"
            style={{ animation: 'progressFill 4.6s linear forwards' }}
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
function App() {
  const [showIntroSplash, setShowIntroSplash] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(INTRO_SEEN_STORAGE_KEY) !== 'true';
    } catch (err) {
      return true;
    }
  });

  const handleIntroComplete = useCallback(() => {
    try {
      window.localStorage.setItem(INTRO_SEEN_STORAGE_KEY, 'true');
    } catch (err) {
      // Ignore storage errors
    }
    setShowIntroSplash(false);
  }, []);

  // Core Portal State
  const [companies, setCompanies] = useState([]);
  const [projects, setProjects] = useState([]);
  const [revenueLedger, setRevenueLedger] = useState([]);
  const [portalAccounts, setPortalAccounts] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [apiOnline, setApiOnline] = useState(false);

  // Navigation & Filter State
  const [activeTab, setActiveTab] = useState('home');
  const [selectedDomainFilter, setSelectedDomainFilter] = useState('Overall');
  const [arenaDomainFilter, setArenaDomainFilter] = useState('Overall');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedCompanyId, setSelectedCompanyId] = useState('');

  // Status Banner & Modals
  const [statusBanner, setStatusBanner] = useState(null);
  const [isFounderUnlocked, setIsFounderUnlocked] = useState(false);
  const [showFounderModal, setShowFounderModal] = useState(false);
  const [founderPasscode, setFounderPasscode] = useState('');
  const [founderAuthError, setFounderAuthError] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);

  // Account & Sign-In State
  const [loggedInAccount, setLoggedInAccount] = useState(null);
  const [loginPanelMode, setLoginPanelMode] = useState('create'); // 'create' | 'signin' | 'forgot'
  const [createAccountForm, setCreateAccountForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    countryCode: '+91',
    phone: '',
    password: '',
    accountType: 'Visitor'
  });
  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [createAccountErrors, setCreateAccountErrors] = useState({});
  const [loginFieldErrors, setLoginFieldErrors] = useState({});
  const [companyErrors, setCompanyErrors] = useState({});
  const [clientErrors, setClientErrors] = useState({});
  const [feedbackErrors, setFeedbackErrors] = useState({});

  // Email OTP Verification State (Create Account, Company Reg, Client Reg & Forgot Password)
  const [createOtp, setCreateOtp] = useState({
    sent: false,
    verified: false,
    email: '',
    input: '',
    localCode: '',
    devCode: '',
    error: ''
  });
  const [companyOtp, setCompanyOtp] = useState({
    sent: false,
    verified: false,
    email: '',
    input: '',
    localCode: '',
    devCode: '',
    error: ''
  });
  const [clientOtp, setClientOtp] = useState({
    sent: false,
    verified: false,
    email: '',
    input: '',
    localCode: '',
    devCode: '',
    error: ''
  });
  const [forgotForm, setForgotForm] = useState({
    email: '',
    otpInput: '',
    otpSent: false,
    otpVerified: false,
    localCode: '',
    devCode: '',
    newPassword: '',
    confirmPassword: '',
    error: ''
  });

  // Registration Forms State
  const [companyForm, setCompanyForm] = useState({
    companyName: '',
    domainCategory: 'IT',
    subDomain: INDUSTRY_DOMAINS[0].subDomains[0],
    companyEmail: '',
    hrEmail: '',
    countryCode: '+91',
    contactNumber: '',
    password: ''
  });

  const [clientForm, setClientForm] = useState({
    clientName: '',
    domainCategory: 'IT',
    subDomain: INDUSTRY_DOMAINS[0].subDomains[0],
    clientEmail: '',
    countryCode: '+91',
    clientContact: '',
    password: '',
    projectTitle: '',
    projectSummary: '',
    budget: '',
    duration: '',
    deadline: ''
  });

  // Payment Checkout, Bid Drafts & Feedback Form State
  const [paymentModal, setPaymentModal] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState(USD_PAYMENT_METHODS[0].id);
  const [paymentCurrency, setPaymentCurrency] = useState('USD');
  const [paymentReference, setPaymentReference] = useState('');
  const [bidDrafts, setBidDrafts] = useState({});
  const [declarationDrafts, setDeclarationDrafts] = useState({});
  const [feedbackForm, setFeedbackForm] = useState({
    senderName: '',
    senderEmail: '',
    userRole: 'Visitor',
    category: 'Platform Experience',
    rating: 5,
    message: ''
  });

  const showBanner = (text, tone = 'success') => {
    setStatusBanner({ text, tone });
  };

  const syncFromPythonBackend = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/portal-state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setCompanies(Array.isArray(data.companies) ? data.companies : []);
      setProjects(Array.isArray(data.projects) ? data.projects : []);
      setFeedbacks(Array.isArray(data.feedbacks) ? data.feedbacks : []);
      setApiOnline(true);
    } catch (err) {
      setApiOnline(false);
    }
  }, []);

  useEffect(() => {
    syncFromPythonBackend();
  }, [syncFromPythonBackend]);

  useEffect(() => {
    if (loggedInAccount) {
      setFeedbackForm((prev) => ({
        ...prev,
        senderName: prev.senderName || loggedInAccount.name || '',
        senderEmail: prev.senderEmail || loggedInAccount.email || '',
        userRole: loggedInAccount.accountType || prev.userRole
      }));
    }
  }, [loggedInAccount]);

  useEffect(() => {
    const checkFounderRoute = () => {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (hash === '#founder' || params.get('view') === 'founder') {
        if (isFounderUnlocked) {
          setActiveTab('revenue_ledger');
        } else {
          setFounderAuthError('');
          setShowFounderModal(true);
        }
      }
    };

    const handleKeyDown = (e) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (isFounderUnlocked) {
          setActiveTab('revenue_ledger');
        } else {
          setFounderAuthError('');
          setShowFounderModal(true);
        }
      }
    };

    checkFounderRoute();
    window.addEventListener('hashchange', checkFounderRoute);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('hashchange', checkFounderRoute);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFounderUnlocked]);

  const clearFounderHash = () => {
    if (window.location.hash.toLowerCase() === '#founder') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  // Derived Metrics
  const uniqueClientCount = useMemo(
    () => new Set(projects.map((p) => p.clientName)).size,
    [projects]
  );
  const activeLiveTendersCount = useMemo(
    () => projects.filter((p) => p.isPaid && !p.awardedCompanyId).length,
    [projects]
  );
  const finishedTendersCount = useMemo(
    () => projects.filter((p) => Boolean(p.awardedCompanyId)).length,
    [projects]
  );
  const totalRevenueUSD = useMemo(
    () => revenueLedger.reduce((sum, r) => sum + (Number(r.amountUSD) || 0), 0),
    [revenueLedger]
  );

  // ==========================================================================
  // EMAIL OTP & FORGOT PASSWORD HELPERS
  // ==========================================================================
  const requestEmailOtp = async ({ email, purpose, requireBusinessEmail, setOtpState }) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const isValid = requireBusinessEmail
      ? validateBusinessEmail(cleanEmail)
      : validateGeneralEmail(cleanEmail);

    if (!isValid) {
      setOtpState((prev) => ({
        ...prev,
        error: requireBusinessEmail ? INVALID_EMAIL_MSG : 'Incorrect email. Please enter a valid mail ID.'
      }));
      return false;
    }

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/send-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, purpose, requireBusinessEmail })
        });
        const body = await res.json();
        if (!res.ok) {
          setOtpState((prev) => ({
            ...prev,
            error: extractApiErrorMessage(body, 'Unable to send OTP.')
          }));
          return false;
        }
        setOtpState({
          sent: true,
          verified: false,
          email: cleanEmail,
          input: '',
          localCode: '',
          devCode: body.devOtp || '',
          error: ''
        });
        showBanner(
          body.devOtp
            ? `OTP sent to ${cleanEmail}. (Dev Mode OTP: ${body.devOtp})`
            : `A 6-digit OTP has been sent to ${cleanEmail}.`
        );
        return true;
      } catch (err) {
        setOtpState((prev) => ({ ...prev, error: 'Network error sending OTP.' }));
        return false;
      }
    }

    // Local Mode Fallback
    const generated = String(Math.floor(100000 + Math.random() * 900000));
    setOtpState({
      sent: true,
      verified: false,
      email: cleanEmail,
      input: '',
      localCode: generated,
      devCode: generated,
      error: ''
    });
    showBanner(`OTP sent to ${cleanEmail}. (Local Mode OTP: ${generated})`);
    return true;
  };

  const confirmEmailOtp = async ({ otpState, purpose, setOtpState }) => {
    const code = (otpState.input || '').trim();
    if (!/^\d{6}$/.test(code)) {
      setOtpState((prev) => ({ ...prev, error: 'Please enter the exact 6-digit OTP code.' }));
      return false;
    }

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: otpState.email, purpose, otpCode: code })
        });
        const body = await res.json();
        if (!res.ok) {
          setOtpState((prev) => ({
            ...prev,
            error: extractApiErrorMessage(body, 'Invalid OTP code.')
          }));
          return false;
        }
        setOtpState((prev) => ({ ...prev, verified: true, error: '' }));
        showBanner('Email OTP verified! You can now create your strong password.');
        return true;
      } catch (err) {
        setOtpState((prev) => ({ ...prev, error: 'Network error verifying OTP.' }));
        return false;
      }
    }

    if (code !== otpState.localCode) {
      setOtpState((prev) => ({ ...prev, error: 'Invalid OTP code. Please check and try again.' }));
      return false;
    }
    setOtpState((prev) => ({ ...prev, verified: true, error: '' }));
    showBanner('Email OTP verified! You can now create your strong password.');
    return true;
  };

  const handleSendForgotOtp = async () => {
    const cleanEmail = (forgotForm.email || '').trim().toLowerCase();
    if (!validateGeneralEmail(cleanEmail)) {
      setForgotForm((prev) => ({
        ...prev,
        error: 'Incorrect email. Please enter your registered mail ID.'
      }));
      return;
    }

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/send-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            purpose: 'FORGOT_PASSWORD',
            requireBusinessEmail: false
          })
        });
        const body = await res.json();
        if (!res.ok) {
          setForgotForm((prev) => ({
            ...prev,
            error: extractApiErrorMessage(body, 'This email ID is not registered in our database.')
          }));
          return;
        }
        setForgotForm((prev) => ({
          ...prev,
          email: cleanEmail,
          otpSent: true,
          otpVerified: false,
          otpInput: '',
          devCode: body.devOtp || '',
          error: ''
        }));
        showBanner(
          body.devOtp
            ? `Password reset OTP sent to ${cleanEmail}. (Dev Mode OTP: ${body.devOtp})`
            : `A 6-digit password reset OTP has been sent to ${cleanEmail}.`
        );
        return;
      } catch (err) {
        setForgotForm((prev) => ({ ...prev, error: 'Network error contacting Python API.' }));
        return;
      }
    }

    const existsLocally =
      portalAccounts.some((a) => a.email.toLowerCase() === cleanEmail) ||
      companies.some((c) => c.companyEmail.toLowerCase() === cleanEmail) ||
      projects.some((p) => p.clientEmail.toLowerCase() === cleanEmail);

    if (!existsLocally) {
      setForgotForm((prev) => ({
        ...prev,
        error: 'No registered account found with this email ID in our database.'
      }));
      return;
    }

    const generated = String(Math.floor(100000 + Math.random() * 900000));
    setForgotForm((prev) => ({
      ...prev,
      email: cleanEmail,
      otpSent: true,
      otpVerified: false,
      otpInput: '',
      localCode: generated,
      devCode: generated,
      error: ''
    }));
    showBanner(`Password reset OTP sent to ${cleanEmail}. (Local Mode OTP: ${generated})`);
  };

  const handleVerifyForgotOtp = async () => {
    const code = (forgotForm.otpInput || '').trim();
    if (!/^\d{6}$/.test(code)) {
      setForgotForm((prev) => ({ ...prev, error: 'Please enter the exact 6-digit OTP code.' }));
      return;
    }

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: forgotForm.email,
            purpose: 'FORGOT_PASSWORD',
            otpCode: code
          })
        });
        const body = await res.json();
        if (!res.ok) {
          setForgotForm((prev) => ({
            ...prev,
            error: extractApiErrorMessage(body, 'Invalid OTP code.')
          }));
          return;
        }
        setForgotForm((prev) => ({ ...prev, otpVerified: true, error: '' }));
        showBanner('OTP verified! Please enter your new strong password.');
        return;
      } catch (err) {
        setForgotForm((prev) => ({ ...prev, error: 'Network error verifying OTP.' }));
        return;
      }
    }

    if (code !== forgotForm.localCode) {
      setForgotForm((prev) => ({ ...prev, error: 'Invalid OTP code. Please try again.' }));
      return;
    }
    setForgotForm((prev) => ({ ...prev, otpVerified: true, error: '' }));
    showBanner('OTP verified! Please enter your new strong password.');
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    const passErr = validateStrongPassword(forgotForm.newPassword);
    if (passErr) {
      setForgotForm((prev) => ({ ...prev, error: passErr }));
      return;
    }
    if (forgotForm.newPassword !== forgotForm.confirmPassword) {
      setForgotForm((prev) => ({ ...prev, error: 'Passwords do not match. Please re-enter carefully.' }));
      return;
    }

    const cleanEmail = forgotForm.email.trim().toLowerCase();

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            newPassword: forgotForm.newPassword
          })
        });
        const body = await res.json();
        if (!res.ok) {
          setForgotForm((prev) => ({
            ...prev,
            error: extractApiErrorMessage(body, 'Unable to update password.')
          }));
          return;
        }
        setForgotForm({
          email: '',
          otpInput: '',
          otpSent: false,
          otpVerified: false,
          localCode: '',
          devCode: '',
          newPassword: '',
          confirmPassword: '',
          error: ''
        });
        setLoginForm({ identifier: cleanEmail, password: '' });
        setLoginPanelMode('signin');
        showBanner('Password updated successfully! Please sign in with your new password.');
        return;
      } catch (err) {
        setForgotForm((prev) => ({ ...prev, error: 'Network error updating password.' }));
        return;
      }
    }

    // Local Mode Fallback: ensure new password is not the previous password
    const existingPortal = portalAccounts.find((a) => a.email.toLowerCase() === cleanEmail);
    const existingComp = companies.find((c) => c.companyEmail.toLowerCase() === cleanEmail);
    const existingProj = projects.find((p) => p.clientEmail.toLowerCase() === cleanEmail);
    const previousPass =
      existingPortal?.password || existingComp?.accountPassword || existingProj?.accountPassword;

    if (previousPass && previousPass === forgotForm.newPassword) {
      setForgotForm((prev) => ({
        ...prev,
        error: 'New password cannot be the same as your previous password. Please choose a different strong password.'
      }));
      return;
    }

    if (existingPortal) {
      setPortalAccounts((prev) =>
        prev.map((a) =>
          a.email.toLowerCase() === cleanEmail ? { ...a, password: forgotForm.newPassword } : a
        )
      );
    }
    if (existingComp) {
      setCompanies((prev) =>
        prev.map((c) =>
          c.companyEmail.toLowerCase() === cleanEmail
            ? { ...c, accountPassword: forgotForm.newPassword }
            : c
        )
      );
    }
    if (existingProj) {
      setProjects((prev) =>
        prev.map((p) =>
          p.clientEmail.toLowerCase() === cleanEmail
            ? { ...p, accountPassword: forgotForm.newPassword }
            : p
        )
      );
    }

    setForgotForm({
      email: '',
      otpInput: '',
      otpSent: false,
      otpVerified: false,
      localCode: '',
      devCode: '',
      newPassword: '',
      confirmPassword: '',
      error: ''
    });
    setLoginForm({ identifier: cleanEmail, password: '' });
    setLoginPanelMode('signin');
    showBanner('Password updated successfully! Please sign in with your new password.');
  };

  // ==========================================================================
  // REGISTRATION & ACCOUNT HANDLERS
  // ==========================================================================
  const handleCompanyRegister = async (e) => {
    e.preventDefault();
    const errors = {};

    const nameErr = validateRealName(companyForm.companyName, 'company name');
    if (nameErr) errors.companyName = nameErr;

    if (!validateBusinessEmail(companyForm.companyEmail)) {
      errors.companyEmail = INVALID_EMAIL_MSG;
    } else if (
      !companyOtp.verified ||
      companyOtp.email !== companyForm.companyEmail.trim().toLowerCase()
    ) {
      errors.companyEmail = 'Please verify your Company Mail ID using the 6-digit OTP first.';
    }

    if (!validateBusinessEmail(companyForm.hrEmail)) {
      errors.hrEmail = INVALID_EMAIL_MSG;
    }

    const phoneErr = validatePhoneInput(companyForm.countryCode, companyForm.contactNumber);
    if (phoneErr) errors.contactNumber = phoneErr;

    const passErr = validateStrongPassword(companyForm.password);
    if (passErr) errors.password = passErr;

    setCompanyErrors(errors);
    if (Object.keys(errors).length > 0) {
      showBanner('Please correct the highlighted company credentials before submitting.', 'error');
      return;
    }

    try {
      const formattedContact = `${companyForm.countryCode} ${companyForm.contactNumber.trim()}`.trim();
      const payload = {
        companyName: companyForm.companyName.trim(),
        domainCategory: companyForm.domainCategory,
        subDomain: companyForm.subDomain,
        companyEmail: companyForm.companyEmail.trim().toLowerCase(),
        hrEmail: companyForm.hrEmail.trim().toLowerCase(),
        contactNumber: formattedContact,
        password: companyForm.password
      };

      let createdCompany = null;
      if (apiOnline) {
        const res = await fetch(`${API_BASE_URL}/api/companies`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const body = await res.json();
        if (!res.ok) {
          showBanner(extractApiErrorMessage(body, 'Company registration failed.'), 'error');
          return;
        }
        createdCompany = body;
        await syncFromPythonBackend();
      } else {
        const nowMs = Date.now();
        createdCompany = {
          id: `COMP-${nowMs}`,
          ...payload,
          accountPassword: companyForm.password,
          paidProjectIds: [],
          createdAtMs: nowMs
        };
        setCompanies((prev) => [createdCompany, ...prev]);
      }

      setCompanyErrors({});
      setCompanyOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
      setSelectedCompanyId(createdCompany.id);
      setLoggedInAccount({
        role: 'company',
        accountType: 'Registered Company',
        id: createdCompany.id,
        name: createdCompany.companyName,
        email: createdCompany.companyEmail
      });
      setCompanyForm({
        companyName: '',
        domainCategory: 'IT',
        subDomain: INDUSTRY_DOMAINS[0].subDomains[0],
        companyEmail: '',
        hrEmail: '',
        countryCode: '+91',
        contactNumber: '',
        password: ''
      });
      showBanner(`Company "${createdCompany.companyName}" registered for free ($0).`);
    } catch (err) {
      showBanner('Unable to register company. Please verify all fields.', 'error');
    }
  };

  const handleClientRegister = async (e) => {
    e.preventDefault();
    const errors = {};

    const clientNameErr = validateRealName(clientForm.clientName, 'client / organization name');
    if (clientNameErr) errors.clientName = clientNameErr;

    if (!validateBusinessEmail(clientForm.clientEmail)) {
      errors.clientEmail = INVALID_EMAIL_MSG;
    } else if (
      !clientOtp.verified ||
      clientOtp.email !== clientForm.clientEmail.trim().toLowerCase()
    ) {
      errors.clientEmail = 'Please verify your Client Email using the 6-digit OTP first.';
    }

    const phoneErr = validatePhoneInput(clientForm.countryCode, clientForm.clientContact);
    if (phoneErr) errors.clientContact = phoneErr;

    const passErr = validateStrongPassword(clientForm.password);
    if (passErr) errors.password = passErr;

    const titleClean = (clientForm.projectTitle || '').trim();
    if (titleClean.length < 5 || (titleClean.match(/[a-zA-Z]/g) || []).length < 3) {
      errors.projectTitle = 'Invalid project title. Please enter a descriptive title (at least 5 characters).';
    }

    const summaryClean = (clientForm.projectSummary || '').trim();
    if (summaryClean.length < 15) {
      errors.projectSummary = 'Project summary is too short. Please enter at least 15 characters describing the scope.';
    }

    const budgetVal = Number(clientForm.budget);
    if (!clientForm.budget || Number.isNaN(budgetVal) || budgetVal <= 0) {
      errors.budget = 'Invalid budget. Please enter a valid amount in USD greater than $0.';
    }

    if ((clientForm.duration || '').trim().length < 2) {
      errors.duration = 'Invalid duration. Please enter a valid duration (e.g., 3 Months or 45 Days).';
    }

    const deadlineErr = validateFutureDeadline(clientForm.deadline);
    if (deadlineErr) errors.deadline = deadlineErr;

    setClientErrors(errors);
    if (Object.keys(errors).length > 0) {
      showBanner('Please correct the highlighted client & project fields before submitting.', 'error');
      return;
    }

    try {
      const formattedClientContact = `${clientForm.countryCode} ${clientForm.clientContact.trim()}`.trim();
      const payload = {
        clientName: clientForm.clientName.trim(),
        domainCategory: clientForm.domainCategory,
        subDomain: clientForm.subDomain,
        clientEmail: clientForm.clientEmail.trim().toLowerCase(),
        clientContact: formattedClientContact,
        projectTitle: clientForm.projectTitle.trim(),
        projectSummary: clientForm.projectSummary.trim(),
        budget: Number(clientForm.budget),
        duration: clientForm.duration.trim(),
        deadline: clientForm.deadline,
        password: clientForm.password
      };

      let createdProject = null;
      if (apiOnline) {
        const res = await fetch(`${API_BASE_URL}/api/projects`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const body = await res.json();
        if (!res.ok) {
          showBanner(extractApiErrorMessage(body, 'Client project creation failed.'), 'error');
          return;
        }
        createdProject = body;
        await syncFromPythonBackend();
      } else {
        const nowMs = Date.now();
        createdProject = {
          id: `PROJ-${nowMs}`,
          ...payload,
          accountPassword: clientForm.password,
          isPaid: false,
          paymentDetails: null,
          allowedCompanyIds: [],
          bids: [],
          awardedCompanyId: null,
          declarationLetter: null,
          createdAtMs: nowMs
        };
        setProjects((prev) => [createdProject, ...prev]);
      }

      setClientErrors({});
      setClientOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
      setSelectedProjectId(createdProject.id);
      setLoggedInAccount({
        role: 'client',
        accountType: 'Project Client',
        id: createdProject.id,
        name: createdProject.clientName,
        email: createdProject.clientEmail
      });
      setClientForm({
        clientName: '',
        domainCategory: 'IT',
        subDomain: INDUSTRY_DOMAINS[0].subDomains[0],
        clientEmail: '',
        countryCode: '+91',
        clientContact: '',
        password: '',
        projectTitle: '',
        projectSummary: '',
        budget: '',
        duration: '',
        deadline: ''
      });
      showBanner(
        `Project "${createdProject.projectTitle}" created as a free draft ($0). Go to Client Tender Path to pay the 2.5% USD hosting fee and go live.`
      );
    } catch (err) {
      showBanner('Unable to register client project. Please verify all fields.', 'error');
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setLoginError('');
    const errors = {};

    const firstErr = validateRealName(createAccountForm.firstName, 'first name');
    if (firstErr) errors.firstName = firstErr;

    const lastErr = validateRealName(createAccountForm.lastName, 'last name');
    if (lastErr) errors.lastName = lastErr;

    const email = createAccountForm.email.trim();
    const isBusinessAccount = createAccountForm.accountType !== 'Visitor';
    if (isBusinessAccount) {
      if (!validateBusinessEmail(email)) {
        errors.email = INVALID_EMAIL_MSG;
      }
    } else if (!validateGeneralEmail(email)) {
      errors.email = 'Incorrect email. Please enter a valid mail ID.';
    }

    if (!errors.email && (!createOtp.verified || createOtp.email !== email.toLowerCase())) {
      errors.email = 'Please verify your email with the 6-digit OTP before creating your password.';
    }

    const phoneErr = validatePhoneInput(createAccountForm.countryCode, createAccountForm.phone);
    if (phoneErr) errors.phone = phoneErr;

    const passErr = validateStrongPassword(createAccountForm.password);
    if (passErr) errors.password = passErr;

    setCreateAccountErrors(errors);
    if (Object.keys(errors).length > 0) {
      setLoginError('Please correct the highlighted fields to create your account.');
      return;
    }

    const formattedPhone = createAccountForm.phone.trim()
      ? `${createAccountForm.countryCode} ${createAccountForm.phone.trim()}`
      : '';

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            firstName: createAccountForm.firstName.trim(),
            lastName: createAccountForm.lastName.trim(),
            email: email.toLowerCase(),
            phone: formattedPhone,
            password: createAccountForm.password,
            accountType: createAccountForm.accountType
          })
        });
        const body = await res.json();
        if (!res.ok) {
          setLoginError(extractApiErrorMessage(body, 'Unable to create account.'));
          return;
        }
        setCreateAccountErrors({});
        setCreateOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
        setLoggedInAccount({
          role: body.accountType === 'Registered Company' ? 'company' : 'visitor',
          accountType: body.accountType,
          id: body.id,
          name: body.fullName,
          email: body.email
        });
        setCreateAccountForm({
          firstName: '',
          lastName: '',
          email: '',
          countryCode: '+91',
          phone: '',
          password: '',
          accountType: 'Visitor'
        });
        showBanner(`Account created for ${body.fullName} (${body.accountType}).`);
        return;
      } catch (err) {
        setLoginError('Network error creating account.');
        return;
      }
    }

    const newAcc = {
      id: `USER-${Date.now()}`,
      firstName: createAccountForm.firstName.trim(),
      lastName: createAccountForm.lastName.trim(),
      fullName: `${createAccountForm.firstName.trim()} ${createAccountForm.lastName.trim()}`,
      email: email.toLowerCase(),
      phone: formattedPhone,
      password: createAccountForm.password,
      accountType: createAccountForm.accountType
    };
    setPortalAccounts((prev) => [newAcc, ...prev]);
    setCreateAccountErrors({});
    setCreateOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
    setLoggedInAccount({
      role: newAcc.accountType === 'Registered Company' ? 'company' : 'visitor',
      accountType: newAcc.accountType,
      id: newAcc.id,
      name: newAcc.fullName,
      email: newAcc.email
    });
    setCreateAccountForm({
      firstName: '',
      lastName: '',
      email: '',
      countryCode: '+91',
      phone: '',
      password: '',
      accountType: 'Visitor'
    });
    showBanner(`Account created for ${newAcc.fullName} (${newAcc.accountType}).`);
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    setLoginError('');
    const errors = {};
    const cleanId = loginForm.identifier.trim().toLowerCase();
    const enteredPass = loginForm.password || '';

    if (!validateGeneralEmail(cleanId)) {
      errors.identifier = 'Incorrect email. Please enter a valid registered mail ID.';
    }
    if (!enteredPass) {
      errors.password = 'Please enter your password.';
    }

    setLoginFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanId, password: enteredPass })
        });
        const body = await res.json();
        if (res.ok && body.user) {
          setLoginFieldErrors({});
          setLoggedInAccount({
            role:
              body.user.accountType === 'Registered Company'
                ? 'company'
                : body.user.accountType === 'Project Client'
                  ? 'client'
                  : 'visitor',
            accountType: body.user.accountType,
            id: body.user.id,
            name: body.user.fullName,
            email: body.user.email
          });
          setLoginForm({ identifier: '', password: '' });
          showBanner(`Signed in as ${body.user.fullName}.`);
          return;
        }
        if (res.status === 401) {
          setLoginFieldErrors({ password: extractApiErrorMessage(body, 'Incorrect password.') });
          return;
        }
        setLoginFieldErrors({
          identifier: extractApiErrorMessage(
            body,
            'No registered account found with this mail ID. Please check or create an account.'
          )
        });
        return;
      } catch (err) {
        setLoginError('Unable to reach Python API for sign in.');
        return;
      }
    }

    const matchedPortal = portalAccounts.find((a) => a.email.toLowerCase() === cleanId);
    const matchedComp = companies.find((c) => c.companyEmail.toLowerCase() === cleanId);
    const matchedProj = projects.find((p) => p.clientEmail.toLowerCase() === cleanId);

    if (matchedPortal) {
      if (matchedPortal.password && matchedPortal.password !== enteredPass) {
        setLoginFieldErrors({ password: 'Incorrect password. Please enter the correct password.' });
        return;
      }
      setLoginFieldErrors({});
      setLoggedInAccount({
        role: matchedPortal.accountType === 'Registered Company' ? 'company' : 'visitor',
        accountType: matchedPortal.accountType,
        id: matchedPortal.id,
        name: matchedPortal.fullName,
        email: matchedPortal.email
      });
      setLoginForm({ identifier: '', password: '' });
      showBanner(`Signed in as ${matchedPortal.fullName}.`);
      return;
    }
    if (matchedComp) {
      if (matchedComp.accountPassword && matchedComp.accountPassword !== enteredPass) {
        setLoginFieldErrors({ password: 'Incorrect password. Please enter the correct password.' });
        return;
      }
      setLoginFieldErrors({});
      setLoggedInAccount({
        role: 'company',
        accountType: 'Registered Company',
        id: matchedComp.id,
        name: matchedComp.companyName,
        email: matchedComp.companyEmail
      });
      setSelectedCompanyId(matchedComp.id);
      setLoginForm({ identifier: '', password: '' });
      showBanner(`Signed in as ${matchedComp.companyName}.`);
      return;
    }
    if (matchedProj) {
      if (matchedProj.accountPassword && matchedProj.accountPassword !== enteredPass) {
        setLoginFieldErrors({ password: 'Incorrect password. Please enter the correct password.' });
        return;
      }
      setLoginFieldErrors({});
      setLoggedInAccount({
        role: 'client',
        accountType: 'Project Client',
        id: matchedProj.id,
        name: matchedProj.clientName,
        email: matchedProj.clientEmail
      });
      setSelectedProjectId(matchedProj.id);
      setLoginForm({ identifier: '', password: '' });
      showBanner(`Signed in as ${matchedProj.clientName}.`);
      return;
    }

    setLoginFieldErrors({
      identifier: 'No registered account found with this mail ID. Please check or create an account.'
    });
    setLoginError('No matching account found. Switch to Create Account to register.');
  };

  // ==========================================================================
  // 2.5% USD PAYMENT, WHITELISTING, BIDDING, DECLARATION & FEEDBACK HANDLERS
  // ==========================================================================
  const openUsdCheckout = ({ type, project, company = null }) => {
    setPaymentMethod(USD_PAYMENT_METHODS[0].id);
    setPaymentCurrency('USD');
    setPaymentReference('');
    setPaymentModal({ type, project, company, feeUSD: calcFeeUSD(project.budget) });
  };

  const confirmUsdPayment = async (e) => {
    e.preventDefault();
    if (!paymentModal) return;
    const { type, project, company, feeUSD } = paymentModal;
    const methodLabel =
      paymentCurrency === 'USD'
        ? paymentMethod
        : `${paymentMethod} [Converted from ${paymentCurrency}]`;

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/payments/five-percent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type,
            projectId: project.id,
            companyId: company?.id || null,
            method: methodLabel
          })
        });
        const body = await res.json();
        if (!res.ok) {
          showBanner(body.detail || 'USD payment failed.', 'error');
          return;
        }
        await syncFromPythonBackend();
        showBanner(
          type === 'CLIENT_TENDER'
            ? `2.5% USD Tender Hosting Fee (${formatUSD(body.amountUSD)}) verified (${body.transactionId}).`
            : `2.5% USD Winner Project Fee (${formatUSD(body.amountUSD)}) verified (${body.transactionId}). Client project unlocked!`
        );
        setPaymentModal(null);
        return;
      } catch (err) {
        showBanner('Network error contacting Python payment endpoint.', 'error');
        return;
      }
    }

    const txnId = `TXN-${Math.floor(100000 + Math.random() * 900000)}`;
    const entry = {
      id: `REV-${Date.now()}`,
      transactionId: txnId,
      payerName: type === 'CLIENT_TENDER' ? project.clientName : company.companyName,
      payerRole: type === 'CLIENT_TENDER' ? 'Client' : 'Winning Company',
      projectId: project.id,
      description:
        type === 'CLIENT_TENDER'
          ? `2.5% Client Tender Hosting Fee (${project.projectTitle})`
          : `2.5% Winning Company Project Fee (${project.projectTitle})`,
      amountUSD: feeUSD,
      paymentMethod: methodLabel
    };

    setRevenueLedger((prev) => [entry, ...prev]);

    if (type === 'CLIENT_TENDER') {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === project.id
            ? {
                ...p,
                isPaid: true,
                paymentDetails: {
                  transactionId: txnId,
                  amountPaid: feeUSD,
                  method: methodLabel
                }
              }
            : p
        )
      );
      showBanner(`2.5% USD Tender Hosting Fee (${formatUSD(feeUSD)}) verified. Tender is LIVE.`);
    } else if ((type === 'COMPANY_WINNER_FEE' || type === 'COMPANY_BID_ENTRY') && company) {
      setCompanies((prev) =>
        prev.map((c) =>
          c.id === company.id
            ? { ...c, paidProjectIds: Array.from(new Set([...(c.paidProjectIds || []), project.id])) }
            : c
        )
      );
      showBanner(
        `2.5% USD Winner Project Fee (${formatUSD(feeUSD)}) verified. Client project and Joint Declaration Letter unlocked!`
      );
    }

    setPaymentModal(null);
  };

  const toggleWhitelistCompany = async (project, companyId) => {
    const current = project.allowedCompanyIds || [];
    const willAllow = !current.includes(companyId);

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${project.id}/whitelist`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ companyId, isAllowed: willAllow })
        });
        if (!res.ok) {
          const body = await res.json();
          showBanner(body.detail || 'Failed updating whitelist.', 'error');
          return;
        }
        await syncFromPythonBackend();
        return;
      } catch (err) {
        showBanner('Network error updating whitelist.', 'error');
        return;
      }
    }

    const next = willAllow
      ? [...current, companyId]
      : current.filter((id) => id !== companyId);
    setProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, allowedCompanyIds: next } : p))
    );
  };

  const handleSubmitBid = async (e, project, company) => {
    e.preventDefault();
    const draft = bidDrafts[project.id] || {};
    const amount = Number(draft.amount);
    const timeline = (draft.timeline || '').trim();
    if (!amount || amount <= 0 || !timeline) {
      showBanner('Please enter a valid USD quote and delivery timeline.', 'error');
      return;
    }

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${project.id}/bids`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            companyId: company.id,
            amount,
            timeline,
            proposalNote: (draft.note || '').trim() || 'Full SLA and milestone delivery compliance.'
          })
        });
        const body = await res.json();
        if (!res.ok) {
          showBanner(body.detail || 'Failed submitting bid.', 'error');
          return;
        }
        await syncFromPythonBackend();
        showBanner(
          `Sealed bid of ${formatUSD(amount)} submitted for free ($0). Only the winning company pays 2.5% after award.`
        );
        return;
      } catch (err) {
        showBanner('Network error submitting sealed bid.', 'error');
        return;
      }
    }

    const newBid = {
      id: `BID-${Date.now()}`,
      companyId: company.id,
      companyName: company.companyName,
      amount,
      timeline,
      proposalNote: (draft.note || '').trim() || 'Full SLA and milestone delivery compliance.'
    };
    setProjects((prev) =>
      prev.map((p) =>
        p.id === project.id
          ? { ...p, bids: [newBid, ...(p.bids || []).filter((b) => b.companyId !== company.id)] }
          : p
      )
    );
    showBanner(
      `Sealed bid of ${formatUSD(amount)} submitted for free ($0). Only the winning company pays 2.5% after award.`
    );
  };

  const handleAwardTender = async (project, companyId, companyName) => {
    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${project.id}/award`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ companyId })
        });
        const body = await res.json();
        if (!res.ok) {
          showBanner(body.detail || 'Failed awarding tender.', 'error');
          return;
        }
        await syncFromPythonBackend();
        showBanner(
          `Tender awarded to ${companyName}. Waiting for ${companyName} to pay the 2.5% USD fee to claim the project.`
        );
        return;
      } catch (err) {
        showBanner('Network error awarding tender.', 'error');
        return;
      }
    }

    setProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, awardedCompanyId: companyId } : p))
    );
    showBanner(
      `Tender awarded to ${companyName}. Waiting for ${companyName} to pay the 2.5% USD fee to claim the project.`
    );
  };

  const handleSubmitDeclaration = (e, project, signerRole) => {
    e.preventDefault();
    const key = `${project.id}_${signerRole}`;
    const draft = declarationDrafts[key] || {};
    const existing = project.declarationLetter || {};
    const takenComp = companies.find((c) => c.id === project.awardedCompanyId);
    const signatory = (draft.signatory || '').trim();
    if (!signatory) {
      showBanner('Please enter the authorized signatory name before signing.', 'error');
      return;
    }

    const nextLetter = {
      id: existing.id || `DECL-${Math.floor(1000 + Math.random() * 9000)}`,
      givenCompany: (draft.givenCompany ?? existing.givenCompany ?? project.clientName).trim(),
      takenCompany: (
        draft.takenCompany ??
        existing.takenCompany ??
        takenComp?.companyName ??
        ''
      ).trim(),
      agreedBudget: Number(draft.agreedBudget ?? existing.agreedBudget ?? project.budget),
      deadlineDays: Number(draft.deadlineDays ?? existing.deadlineDays ?? 30),
      clientSignedBy: signerRole === 'CLIENT' ? signatory : existing.clientSignedBy || null,
      vendorSignedBy: signerRole === 'VENDOR' ? signatory : existing.vendorSignedBy || null
    };
    nextLetter.status =
      nextLetter.clientSignedBy && nextLetter.vendorSignedBy
        ? 'FULLY_EXECUTED'
        : 'PARTIALLY_SIGNED';

    setProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, declarationLetter: nextLetter } : p))
    );
    showBanner(`Declaration Letter (${nextLetter.id}) signed by ${signatory}.`);
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    const senderName = (feedbackForm.senderName || loggedInAccount?.name || '').trim();
    const senderEmail = (feedbackForm.senderEmail || loggedInAccount?.email || '').trim();
    const userRole = feedbackForm.userRole || loggedInAccount?.accountType || 'Visitor';
    const category = feedbackForm.category || 'Platform Experience';
    const rating = Number(feedbackForm.rating) || 5;
    const message = (feedbackForm.message || '').trim();

    const errors = {};
    const nameErr = validateRealName(senderName, 'name / organization');
    if (nameErr) errors.senderName = nameErr;

    if (!validateGeneralEmail(senderEmail)) {
      errors.senderEmail = 'Incorrect email. Please enter a valid email address.';
    }

    if (message.length < 5) {
      errors.message = 'Feedback message is too short. Please enter at least 5 characters.';
    }

    setFeedbackErrors(errors);
    if (Object.keys(errors).length > 0) {
      showBanner('Please correct the highlighted feedback fields before submitting.', 'error');
      return;
    }

    const payload = {
      senderName,
      senderEmail,
      userRole,
      category,
      rating,
      message
    };

    if (apiOnline) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/feedback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const body = await res.json();
        if (!res.ok) {
          showBanner(extractApiErrorMessage(body, 'Failed submitting feedback.'), 'error');
          return;
        }
        await syncFromPythonBackend();
        setFeedbackErrors({});
        setFeedbackForm({
          senderName: loggedInAccount?.name || '',
          senderEmail: loggedInAccount?.email || '',
          userRole: loggedInAccount?.accountType || 'Visitor',
          category: 'Platform Experience',
          rating: 5,
          message: ''
        });
        showBanner('Thank you! Your feedback form has been submitted and published to the dashboard.');
        return;
      } catch (err) {
        showBanner('Network error submitting feedback to Python API.', 'error');
        return;
      }
    }

    const newEntry = {
      id: `FB-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString()
    };
    setFeedbackErrors({});
    setFeedbacks((prev) => [newEntry, ...prev]);
    setFeedbackForm({
      senderName: loggedInAccount?.name || '',
      senderEmail: loggedInAccount?.email || '',
      userRole: loggedInAccount?.accountType || 'Visitor',
      category: 'Platform Experience',
      rating: 5,
      message: ''
    });
    showBanner('Thank you! Your feedback form has been submitted and published to the dashboard.');
  };

  const renderDomainIcon = (domainId, className = 'w-4 h-4') => {
    if (domainId === 'IT') return <Cpu className={className} />;
    if (domainId === 'Pharma') return <FlaskConical className={className} />;
    return <HardHat className={className} />;
  };

  const renderDeclarationLetter = (project, signerRole) => {
    if (!project.awardedCompanyId) return null;
    const takenComp = companies.find((c) => c.id === project.awardedCompanyId);
    const winnerHasPaid = (takenComp?.paidProjectIds || []).includes(project.id);
    if (!winnerHasPaid) return null;

    const existing = project.declarationLetter || null;
    const key = `${project.id}_${signerRole}`;
    const draft = declarationDrafts[key] || {};

    const givenVal = draft.givenCompany ?? existing?.givenCompany ?? project.clientName;
    const takenVal =
      draft.takenCompany ?? existing?.takenCompany ?? takenComp?.companyName ?? '';
    const budgetVal = draft.agreedBudget ?? existing?.agreedBudget ?? project.budget;
    const daysVal = draft.deadlineDays ?? existing?.deadlineDays ?? 30;

    const updateField = (field, value) =>
      setDeclarationDrafts((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), [field]: value }
      }));

    return (
      <div className="mt-4 rounded-2xl border-2 border-purple-200 bg-purple-50/40 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSignature className="w-5 h-5 text-purple-700" />
            <h4 className="font-bold text-sm text-slate-900">
              Closed Tender Joint Declaration Letter
            </h4>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-100 text-purple-900">
            {existing?.status === 'FULLY_EXECUTED' ? 'Fully Executed' : 'Signature Required'}
          </span>
        </div>

        <p className="text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-200">
          Tender <strong>"{project.projectTitle}"</strong> is <strong>CLOSED</strong>: given by{' '}
          <strong>{givenVal}</strong> and taken by <strong>{takenVal}</strong> for{' '}
          <strong>{formatUSD(budgetVal)} USD</strong> within <strong>{daysVal} Days</strong>.
        </p>

        <form
          onSubmit={(e) => handleSubmitDeclaration(e, project, signerRole)}
          className="bg-white p-4 rounded-xl border border-slate-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Project Given Company *
              </label>
              <input
                type="text"
                value={givenVal}
                onChange={(e) => updateField('givenCompany', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Project Taken Company *
              </label>
              <input
                type="text"
                value={takenVal}
                onChange={(e) => updateField('takenCompany', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Agreed Budget ($ USD) *
              </label>
              <input
                type="number"
                value={budgetVal}
                onChange={(e) => updateField('agreedBudget', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Deadline (Days) *
              </label>
              <input
                type="number"
                min="1"
                value={daysVal}
                onChange={(e) => updateField('deadlineDays', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Signatory Name *
              </label>
              <input
                type="text"
                placeholder="Authorized Name"
                value={draft.signatory || ''}
                onChange={(e) => updateField('signatory', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
          >
            Sign Declaration Letter ({signerRole === 'CLIENT' ? 'Given Company' : 'Taken Company'})
          </button>
        </form>
      </div>
    );
  };

  const filteredClientProjects = useMemo(
    () =>
      selectedDomainFilter === 'Overall'
        ? projects
        : projects.filter((p) => p.domainCategory === selectedDomainFilter),
    [projects, selectedDomainFilter]
  );

  const activeClientProject =
    filteredClientProjects.find((p) => p.id === selectedProjectId) ||
    filteredClientProjects[0] ||
    null;

  const activeVendorCompany =
    companies.find((c) => c.id === selectedCompanyId) || companies[0] || null;

  const livePaidProjects = useMemo(() => {
    const paid = projects.filter((p) => p.isPaid);
    return arenaDomainFilter === 'Overall'
      ? paid
      : paid.filter((p) => p.domainCategory === arenaDomainFilter);
  }, [projects, arenaDomainFilter]);

  const activePaymentOption =
    USD_PAYMENT_METHODS.find((m) => m.id === paymentMethod) || USD_PAYMENT_METHODS[0];
  const activeCurrencyInfo = USD_EXCHANGE_RATES[paymentCurrency] || USD_EXCHANGE_RATES.USD;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* One-Time Animated "TB" Blast + Girl Voice Welcome Intro Overlay */}
      {showIntroSplash && (
        <TenderBridgeBlastIntro
          blastColors={LOCKED_PORTAL_STYLE.blastColors}
          onComplete={handleIntroComplete}
        />
      )}

      {/* Header */}
      <header className={`sticky top-0 z-30 backdrop-blur-md border-b ${LOCKED_PORTAL_STYLE.headerBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 shrink-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-wider uppercase">
                <span className={LOCKED_PORTAL_STYLE.wordmarkFirst}>BRIDGE </span>
                <span className={LOCKED_PORTAL_STYLE.wordmarkSecond}>TENDER</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  apiOnline
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                    : 'bg-white/10 text-slate-300 border-white/15'
                }`}
              >
                {apiOnline ? 'Python API Live' : 'Local Mode'}
              </span>
            </div>
          </button>

          <nav className={`flex items-center p-1 rounded-xl border overflow-x-auto max-w-full ${LOCKED_PORTAL_STYLE.navBg}`}>
            {[
              { id: 'home', label: 'Home', icon: Home },
              { id: 'login', label: loggedInAccount ? 'Account' : 'Login', icon: LogIn },
              { id: 'register_company', label: 'Company Reg.', icon: Building2 },
              { id: 'register_client', label: 'Client Reg.', icon: Briefcase },
              { id: 'client_tender', label: 'Client Tender Path', icon: null },
              { id: 'company_portal', label: 'Bidding Arena', icon: null },
              { id: 'feedback', label: 'Feedback', icon: MessageSquare }
            ].map((item) => {
              const IconComp = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    activeTab === item.id
                      ? LOCKED_PORTAL_STYLE.navActive
                      : LOCKED_PORTAL_STYLE.navInactive
                  }`}
                >
                  {IconComp && <IconComp className="w-3.5 h-3.5" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {loggedInAccount ? (
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => {
                  setLoggedInAccount(null);
                  setActiveTab('home');
                  showBanner('Signed out successfully.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/30 text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Public KPI Bar */}
      <section className={`text-white border-b ${LOCKED_PORTAL_STYLE.kpiSectionBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className={`border rounded-2xl p-3.5 flex items-center justify-between ${LOCKED_PORTAL_STYLE.kpiCardBg}`}>
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                Registered Companies
              </span>
              <span className="text-2xl font-extrabold text-white mt-0.5 block">
                {companies.length}
              </span>
            </div>
            <Building2 className="w-5 h-5 text-emerald-400" />
          </div>

          <div className={`border rounded-2xl p-3.5 flex items-center justify-between ${LOCKED_PORTAL_STYLE.kpiCardBg}`}>
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                Client Companies
              </span>
              <span className="text-2xl font-extrabold text-white mt-0.5 block">
                {uniqueClientCount}
              </span>
            </div>
            <Briefcase className="w-5 h-5 text-indigo-400" />
          </div>

          <div className={`border rounded-2xl p-3.5 flex items-center justify-between ${LOCKED_PORTAL_STYLE.kpiCardBg}`}>
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                Active Live Tenders
              </span>
              <span className="text-2xl font-extrabold text-amber-300 mt-0.5 block">
                {activeLiveTendersCount}
              </span>
            </div>
            <Clock className="w-5 h-5 text-amber-400" />
          </div>

          <div className={`border rounded-2xl p-3.5 flex items-center justify-between ${LOCKED_PORTAL_STYLE.kpiCardBg}`}>
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-400 block">
                Finished Tenders
              </span>
              <span className="text-2xl font-extrabold text-purple-300 mt-0.5 block">
                {finishedTendersCount}
              </span>
            </div>
            <Award className="w-5 h-5 text-purple-400" />
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {statusBanner && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
              statusBanner.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-950'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              onClick={() => setStatusBanner(null)}
              className="text-xs font-extrabold px-2 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* HOME */}
        {activeTab === 'home' && (
          <div className="space-y-8">
            <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-xs space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Free Registration ($0) • Free Bidding • 2.5% USD Winner Fee Only</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                B2B Tender &amp; Vendor Management Across{' '}
                <span className="text-indigo-600">IT, Pharma &amp; Civil</span>
              </h1>
              <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
                Onboard vendor companies and project clients for free ($0). Clients activate live
                tenders with a 2.5% USD hosting fee, whitelisted companies bid for free, and only
                the winning company pays 2.5% USD after winning to claim the project.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  onClick={() => setActiveTab('register_company')}
                  className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer"
                >
                  Register Company (Free)
                </button>
                <button
                  onClick={() => setActiveTab('register_client')}
                  className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer"
                >
                  Register Client (Free)
                </button>
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {INDUSTRY_DOMAINS.map((dom) => (
                <div
                  key={dom.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3"
                >
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getDomainBadgeClass(
                      dom.id
                    )}`}
                  >
                    {renderDomainIcon(dom.id)}
                    <span>{dom.label} Domain</span>
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">{dom.fullName}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{dom.description}</p>
                </div>
              ))}
            </section>

            {/* Dashboard Submitted User Feedback Forms Preview */}
            <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-indigo-700 text-xs font-bold uppercase mb-1">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>User Feedback Dashboard ({feedbacks.length})</span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Submitted User Feedback Forms
                  </h2>
                </div>
                <button
                  onClick={() => setActiveTab('feedback')}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Submit / View All Feedback</span>
                </button>
              </div>

              {feedbacks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2">
                  <p className="text-xs text-slate-600">
                    No user feedback forms submitted yet. Be the first to share your experience!
                  </p>
                  <button
                    onClick={() => setActiveTab('feedback')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Feedback Form
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {feedbacks.slice(0, 6).map((fb) => (
                    <div
                      key={fb.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {fb.category}
                          </span>
                          <div className="flex items-center gap-0.5 text-amber-500">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3.5 h-3.5 ${
                                  n <= (fb.rating || 5)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-300'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">"{fb.message}"</p>
                      </div>
                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-bold text-slate-800">{fb.senderName}</span>
                        <span>{fb.userRole}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* LOGIN & ACCOUNT CREATION */}
        {activeTab === 'login' && (
          <div className="max-w-xl mx-auto">
            {loggedInAccount ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-5">
                <div className="flex items-center gap-3">
                  <UserCheck className="w-6 h-6 text-emerald-600" />
                  <div>
                    <span className="text-xs font-bold text-emerald-700 uppercase">
                      Signed In • {loggedInAccount.accountType}
                    </span>
                    <h2 className="text-xl font-extrabold text-slate-900">
                      {loggedInAccount.name}
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-slate-600">Mail ID: {loggedInAccount.email}</p>
                <button
                  onClick={() => setActiveTab('home')}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Continue to Portal
                </button>
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-6 py-5 bg-slate-900 text-white">
                  <h2 className="text-xl font-extrabold">
                    {loginPanelMode === 'create'
                      ? 'Create Account'
                      : loginPanelMode === 'forgot'
                        ? 'Forgot Password — OTP Reset'
                        : 'Sign In'}
                  </h2>
                </div>
                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginPanelMode('create');
                        setLoginError('');
                      }}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                        loginPanelMode === 'create'
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Create Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginPanelMode('signin');
                        setLoginError('');
                      }}
                      className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                        loginPanelMode === 'signin' || loginPanelMode === 'forgot'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Sign In
                    </button>
                  </div>

                  {loginPanelMode === 'create' ? (
                    <form noValidate onSubmit={handleCreateAccount} className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            First Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={createAccountForm.firstName}
                            onChange={(e) => {
                              setCreateAccountForm({ ...createAccountForm, firstName: e.target.value });
                              setCreateAccountErrors((prev) => ({ ...prev, firstName: '' }));
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                              createAccountErrors.firstName
                                ? 'border-rose-500 bg-rose-50/40'
                                : 'border-slate-300'
                            }`}
                          />
                          {createAccountErrors.firstName && (
                            <p className="text-[11px] font-semibold text-rose-600 mt-1">
                              {createAccountErrors.firstName}
                            </p>
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Last Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={createAccountForm.lastName}
                            onChange={(e) => {
                              setCreateAccountForm({ ...createAccountForm, lastName: e.target.value });
                              setCreateAccountErrors((prev) => ({ ...prev, lastName: '' }));
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                              createAccountErrors.lastName
                                ? 'border-rose-500 bg-rose-50/40'
                                : 'border-slate-300'
                            }`}
                          />
                          {createAccountErrors.lastName && (
                            <p className="text-[11px] font-semibold text-rose-600 mt-1">
                              {createAccountErrors.lastName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Account Type *
                        </label>
                        <select
                          value={createAccountForm.accountType}
                          onChange={(e) => {
                            setCreateAccountForm({
                              ...createAccountForm,
                              accountType: e.target.value
                            });
                            setCreateOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                        >
                          <option value="Visitor">Visitor</option>
                          <option value="Registered Company">Registered Company</option>
                          <option value="Project Client">Project Client</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Mail ID (OTP Verification Required) *
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="email"
                            required
                            value={createAccountForm.email}
                            onChange={(e) => {
                              setCreateAccountForm({ ...createAccountForm, email: e.target.value });
                              setCreateAccountErrors((prev) => ({ ...prev, email: '' }));
                              if (createOtp.email !== e.target.value.trim().toLowerCase()) {
                                setCreateOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
                              }
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                              createAccountErrors.email
                                ? 'border-rose-500 bg-rose-50/40'
                                : 'border-slate-300'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              requestEmailOtp({
                                email: createAccountForm.email,
                                purpose: 'REGISTER',
                                requireBusinessEmail: createAccountForm.accountType !== 'Visitor',
                                setOtpState: setCreateOtp
                              })
                            }
                            className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            {createOtp.verified ? '✓ Verified' : createOtp.sent ? 'Resend OTP' : 'Send OTP'}
                          </button>
                        </div>

                        {createOtp.sent && !createOtp.verified && (
                          <div className="mt-2.5 p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                            <p className="text-[11px] font-bold text-indigo-900">
                              Enter the 6-digit OTP sent to {createOtp.email}
                              {createOtp.devCode ? ` (Test OTP: ${createOtp.devCode})` : ''}
                            </p>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                maxLength={6}
                                placeholder="6-digit OTP"
                                value={createOtp.input}
                                onChange={(e) =>
                                  setCreateOtp((prev) => ({ ...prev, input: e.target.value, error: '' }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-xs font-bold tracking-widest"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  confirmEmailOtp({
                                    otpState: createOtp,
                                    purpose: 'REGISTER',
                                    setOtpState: setCreateOtp
                                  })
                                }
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                              >
                                Verify OTP
                              </button>
                            </div>
                          </div>
                        )}

                        {createOtp.verified && (
                          <p className="text-[11px] font-bold text-emerald-700 mt-1">
                            ✓ Email OTP verified. Please create your strong password below.
                          </p>
                        )}
                        {createOtp.error && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-1">{createOtp.error}</p>
                        )}
                        {createAccountErrors.email && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-1">
                            {createAccountErrors.email}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Contact Number *
                        </label>
                        <div className="flex gap-2">
                          <select
                            aria-label="Country Code"
                            value={createAccountForm.countryCode}
                            onChange={(e) => {
                              setCreateAccountForm({
                                ...createAccountForm,
                                countryCode: e.target.value
                              });
                              setCreateAccountErrors((prev) => ({ ...prev, phone: '' }));
                            }}
                            className="w-40 shrink-0 px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                          >
                            {COUNTRY_CALLING_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="tel"
                            required
                            placeholder="98765 43210"
                            value={createAccountForm.phone}
                            onChange={(e) => {
                              setCreateAccountForm({ ...createAccountForm, phone: e.target.value });
                              setCreateAccountErrors((prev) => ({ ...prev, phone: '' }));
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                              createAccountErrors.phone
                                ? 'border-rose-500 bg-rose-50/40'
                                : 'border-slate-300'
                            }`}
                          />
                        </div>
                        {createAccountErrors.phone && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-1">
                            {createAccountErrors.phone}
                          </p>
                        )}
                      </div>

                      {createOtp.verified && (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Create Strong Password *
                          </label>
                          <input
                            type="password"
                            required
                            placeholder="e.g. Bridge@2026"
                            value={createAccountForm.password}
                            onChange={(e) => {
                              setCreateAccountForm({ ...createAccountForm, password: e.target.value });
                              setCreateAccountErrors((prev) => ({ ...prev, password: '' }));
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                              createAccountErrors.password
                                ? 'border-rose-500 bg-rose-50/40'
                                : 'border-slate-300'
                            }`}
                          />
                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            {getPasswordChecklist(createAccountForm.password).map((rule) => (
                              <span
                                key={rule.label}
                                className={`text-[11px] font-semibold ${
                                  rule.ok ? 'text-emerald-700' : 'text-slate-500'
                                }`}
                              >
                                {rule.ok ? '✓' : '○'} {rule.label}
                              </span>
                            ))}
                          </div>
                          {createAccountErrors.password && (
                            <p className="text-[11px] font-semibold text-rose-600 mt-1">
                              {createAccountErrors.password}
                            </p>
                          )}
                        </div>
                      )}

                      {loginError && <p className="text-xs text-rose-600 font-semibold">{loginError}</p>}
                      <button
                        type="submit"
                        disabled={!createOtp.verified}
                        className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 ${
                          createOtp.verified
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>
                          {createOtp.verified ? 'Create Account' : 'Verify Email OTP to Unlock Password'}
                        </span>
                      </button>
                    </form>
                  ) : loginPanelMode === 'forgot' ? (
                    <form noValidate onSubmit={handleResetPasswordSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Registered Mail ID *
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="email"
                            required
                            placeholder="Enter your registered mail ID"
                            value={forgotForm.email}
                            onChange={(e) =>
                              setForgotForm((prev) => ({
                                ...prev,
                                email: e.target.value,
                                otpSent: false,
                                otpVerified: false,
                                error: ''
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                          />
                          <button
                            type="button"
                            onClick={handleSendForgotOtp}
                            className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            {forgotForm.otpSent ? 'Resend OTP' : 'Send OTP'}
                          </button>
                        </div>
                      </div>

                      {forgotForm.otpSent && !forgotForm.otpVerified && (
                        <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                          <p className="text-[11px] font-bold text-indigo-900">
                            Enter the 6-digit reset OTP sent to {forgotForm.email}
                            {forgotForm.devCode ? ` (Test OTP: ${forgotForm.devCode})` : ''}
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={6}
                              placeholder="6-digit OTP"
                              value={forgotForm.otpInput}
                              onChange={(e) =>
                                setForgotForm((prev) => ({ ...prev, otpInput: e.target.value, error: '' }))
                              }
                              className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-xs font-bold tracking-widest"
                            />
                            <button
                              type="button"
                              onClick={handleVerifyForgotOtp}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              Verify OTP
                            </button>
                          </div>
                        </div>
                      )}

                      {forgotForm.otpVerified && (
                        <div className="space-y-3 pt-2 border-t border-slate-100">
                          <p className="text-xs font-bold text-emerald-700">
                            ✓ OTP verified! Create a new strong password (must differ from your previous password).
                          </p>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              New Strong Password *
                            </label>
                            <input
                              type="password"
                              required
                              placeholder="e.g. NewBridge@2026"
                              value={forgotForm.newPassword}
                              onChange={(e) =>
                                setForgotForm((prev) => ({
                                  ...prev,
                                  newPassword: e.target.value,
                                  error: ''
                                }))
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                            />
                            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                              {getPasswordChecklist(forgotForm.newPassword).map((rule) => (
                                <span
                                  key={rule.label}
                                  className={`text-[11px] font-semibold ${
                                    rule.ok ? 'text-emerald-700' : 'text-slate-500'
                                  }`}
                                >
                                  {rule.ok ? '✓' : '○'} {rule.label}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Confirm New Password *
                            </label>
                            <input
                              type="password"
                              required
                              placeholder="Re-enter new password"
                              value={forgotForm.confirmPassword}
                              onChange={(e) =>
                                setForgotForm((prev) => ({
                                  ...prev,
                                  confirmPassword: e.target.value,
                                  error: ''
                                }))
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                          >
                            Update Password
                          </button>
                        </div>
                      )}

                      {forgotForm.error && (
                        <p className="text-xs text-rose-600 font-semibold">{forgotForm.error}</p>
                      )}

                      <button
                        type="button"
                        onClick={() => setLoginPanelMode('signin')}
                        className="w-full py-2 text-xs font-bold text-slate-600 hover:text-indigo-700 cursor-pointer"
                      >
                        ← Back to Sign In
                      </button>
                    </form>
                  ) : (
                    <form noValidate onSubmit={handleSignIn} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Registered Mail ID *
                        </label>
                        <input
                          type="email"
                          required
                          value={loginForm.identifier}
                          onChange={(e) => {
                            setLoginForm({ ...loginForm, identifier: e.target.value });
                            setLoginFieldErrors((prev) => ({ ...prev, identifier: '' }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                            loginFieldErrors.identifier
                              ? 'border-rose-500 bg-rose-50/40'
                              : 'border-slate-300'
                          }`}
                        />
                        {loginFieldErrors.identifier && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-1">
                            {loginFieldErrors.identifier}
                          </p>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-bold text-slate-700">
                            Password *
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotForm((prev) => ({
                                ...prev,
                                email: loginForm.identifier.trim(),
                                otpSent: false,
                                otpVerified: false,
                                error: ''
                              }));
                              setLoginPanelMode('forgot');
                            }}
                            className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <input
                          type="password"
                          required
                          value={loginForm.password}
                          onChange={(e) => {
                            setLoginForm({ ...loginForm, password: e.target.value });
                            setLoginFieldErrors((prev) => ({ ...prev, password: '' }));
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                            loginFieldErrors.password
                              ? 'border-rose-500 bg-rose-50/40'
                              : 'border-slate-300'
                          }`}
                        />
                        {loginFieldErrors.password && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-1">
                            {loginFieldErrors.password}
                          </p>
                        )}
                      </div>
                      {loginError && <p className="text-xs text-rose-600 font-semibold">{loginError}</p>}
                      <button
                        type="submit"
                        className="w-full py-3 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white font-bold text-xs cursor-pointer"
                      >
                        Sign In
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* COMPANY REGISTRATION */}
        {activeTab === 'register_company' && (
          <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-5 bg-emerald-50/70 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">Company Registration</h2>
              <span className="px-3 py-1 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-bold">
                Free ($0)
              </span>
            </div>
            <form noValidate onSubmit={handleCompanyRegister} className="p-6 sm:p-8 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registered Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyForm.companyName}
                  onChange={(e) => {
                    setCompanyForm({ ...companyForm, companyName: e.target.value });
                    setCompanyErrors((prev) => ({ ...prev, companyName: '' }));
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                    companyErrors.companyName
                      ? 'border-rose-500 bg-rose-50/40'
                      : 'border-slate-300'
                  }`}
                />
                {companyErrors.companyName && (
                  <p className="text-[11px] font-semibold text-rose-600 mt-1">
                    {companyErrors.companyName}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Industry Domain *
                  </label>
                  <select
                    value={companyForm.domainCategory}
                    onChange={(e) => {
                      const dom = INDUSTRY_DOMAINS.find((d) => d.id === e.target.value);
                      setCompanyForm({
                        ...companyForm,
                        domainCategory: e.target.value,
                        subDomain: dom ? dom.subDomains[0] : ''
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {INDUSTRY_DOMAINS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label} — {d.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Specialization *
                  </label>
                  <select
                    value={companyForm.subDomain}
                    onChange={(e) => setCompanyForm({ ...companyForm, subDomain: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {(
                      INDUSTRY_DOMAINS.find((d) => d.id === companyForm.domainCategory)
                        ?.subDomains || []
                    ).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Company Mail ID (OTP Required) *
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="email"
                        required
                        placeholder="contact@yourcompany.com"
                        value={companyForm.companyEmail}
                        onChange={(e) => {
                          setCompanyForm({ ...companyForm, companyEmail: e.target.value });
                          setCompanyErrors((prev) => ({ ...prev, companyEmail: '' }));
                          if (companyOtp.email !== e.target.value.trim().toLowerCase()) {
                            setCompanyOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
                          }
                        }}
                        className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm ${
                          companyErrors.companyEmail
                            ? 'border-rose-500 bg-rose-50/40'
                            : 'border-slate-300'
                        }`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        requestEmailOtp({
                          email: companyForm.companyEmail,
                          purpose: 'REGISTER',
                          requireBusinessEmail: true,
                          setOtpState: setCompanyOtp
                        })
                      }
                      className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {companyOtp.verified ? '✓ Verified' : companyOtp.sent ? 'Resend' : 'Send OTP'}
                    </button>
                  </div>
                  {companyOtp.sent && !companyOtp.verified && (
                    <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                      <p className="text-[11px] font-bold text-emerald-900">
                        Enter 6-digit OTP{companyOtp.devCode ? ` (Test OTP: ${companyOtp.devCode})` : ''}
                      </p>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="6-digit OTP"
                          value={companyOtp.input}
                          onChange={(e) =>
                            setCompanyOtp((prev) => ({ ...prev, input: e.target.value, error: '' }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-bold tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            confirmEmailOtp({
                              otpState: companyOtp,
                              purpose: 'REGISTER',
                              setOtpState: setCompanyOtp
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )}
                  {companyOtp.error && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{companyOtp.error}</p>
                  )}
                  {companyErrors.companyEmail && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {companyErrors.companyEmail}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    HR Mail ID *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      placeholder="hr@yourcompany.com"
                      value={companyForm.hrEmail}
                      onChange={(e) => {
                        setCompanyForm({ ...companyForm, hrEmail: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, hrEmail: '' }));
                      }}
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm ${
                        companyErrors.hrEmail
                          ? 'border-rose-500 bg-rose-50/40'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>
                  {companyErrors.hrEmail && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {companyErrors.hrEmail}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Contact Number *
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country Code"
                      value={companyForm.countryCode}
                      onChange={(e) => {
                        setCompanyForm({ ...companyForm, countryCode: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, contactNumber: '' }));
                      }}
                      className="w-36 shrink-0 px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      {COUNTRY_CALLING_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="tel"
                        required
                        placeholder="98765 43210"
                        value={companyForm.contactNumber}
                        onChange={(e) => {
                          setCompanyForm({ ...companyForm, contactNumber: e.target.value });
                          setCompanyErrors((prev) => ({ ...prev, contactNumber: '' }));
                        }}
                        className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm ${
                          companyErrors.contactNumber
                            ? 'border-rose-500 bg-rose-50/40'
                            : 'border-slate-300'
                        }`}
                      />
                    </div>
                  </div>
                  {companyErrors.contactNumber && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {companyErrors.contactNumber}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Password {companyOtp.verified ? '*' : '(Verify Email OTP First)'}
                  </label>
                  <input
                    type="password"
                    required
                    disabled={!companyOtp.verified}
                    placeholder={companyOtp.verified ? 'e.g. Bridge@2026' : 'Verify OTP to unlock'}
                    value={companyForm.password}
                    onChange={(e) => {
                      setCompanyForm({ ...companyForm, password: e.target.value });
                      setCompanyErrors((prev) => ({ ...prev, password: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      !companyOtp.verified
                        ? 'bg-slate-100 border-slate-200 cursor-not-allowed'
                        : companyErrors.password
                          ? 'border-rose-500 bg-rose-50/40'
                          : 'border-slate-300'
                    }`}
                  />
                  {companyOtp.verified && (
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-semibold">
                      {getPasswordChecklist(companyForm.password).map((rule) => (
                        <span key={rule.label} className={rule.ok ? 'text-emerald-700' : 'text-slate-400'}>
                          {rule.ok ? '✓' : '○'} {rule.label}
                        </span>
                      ))}
                    </div>
                  )}
                  {companyErrors.password && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {companyErrors.password}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="submit"
                disabled={!companyOtp.verified}
                className={`w-full py-3 rounded-xl font-bold text-sm ${
                  companyOtp.verified
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {companyOtp.verified ? 'Register Company (Free)' : 'Verify Company Email OTP First'}
              </button>
            </form>
          </section>
        )}

        {/* CLIENT REGISTRATION */}
        {activeTab === 'register_client' && (
          <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-5 bg-indigo-50/70 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-slate-900">Client &amp; Project Registration</h2>
              <span className="px-3 py-1 rounded-xl bg-white border border-indigo-200 text-indigo-800 text-xs font-bold">
                Free ($0)
              </span>
            </div>
            <form noValidate onSubmit={handleClientRegister} className="p-6 sm:p-8 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Client / Organization *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientForm.clientName}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, clientName: e.target.value });
                      setClientErrors((prev) => ({ ...prev, clientName: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      clientErrors.clientName
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {clientErrors.clientName && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.clientName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Client Email (OTP Required) *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      placeholder="procurement@organization.com"
                      value={clientForm.clientEmail}
                      onChange={(e) => {
                        setClientForm({ ...clientForm, clientEmail: e.target.value });
                        setClientErrors((prev) => ({ ...prev, clientEmail: '' }));
                        if (clientOtp.email !== e.target.value.trim().toLowerCase()) {
                          setClientOtp({ sent: false, verified: false, email: '', input: '', localCode: '', devCode: '', error: '' });
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                        clientErrors.clientEmail
                          ? 'border-rose-500 bg-rose-50/40'
                          : 'border-slate-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        requestEmailOtp({
                          email: clientForm.clientEmail,
                          purpose: 'REGISTER',
                          requireBusinessEmail: true,
                          setOtpState: setClientOtp
                        })
                      }
                      className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {clientOtp.verified ? '✓ Verified' : clientOtp.sent ? 'Resend' : 'Send OTP'}
                    </button>
                  </div>
                  {clientOtp.sent && !clientOtp.verified && (
                    <div className="mt-2 p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-1.5">
                      <p className="text-[11px] font-bold text-indigo-900">
                        Enter 6-digit OTP{clientOtp.devCode ? ` (Test OTP: ${clientOtp.devCode})` : ''}
                      </p>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="6-digit OTP"
                          value={clientOtp.input}
                          onChange={(e) =>
                            setClientOtp((prev) => ({ ...prev, input: e.target.value, error: '' }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-white text-xs font-bold tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            confirmEmailOtp({
                              otpState: clientOtp,
                              purpose: 'REGISTER',
                              setOtpState: setClientOtp
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )}
                  {clientOtp.error && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{clientOtp.error}</p>
                  )}
                  {clientErrors.clientEmail && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.clientEmail}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Industry Domain *
                  </label>
                  <select
                    value={clientForm.domainCategory}
                    onChange={(e) => {
                      const dom = INDUSTRY_DOMAINS.find((d) => d.id === e.target.value);
                      setClientForm({
                        ...clientForm,
                        domainCategory: e.target.value,
                        subDomain: dom ? dom.subDomains[0] : ''
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {INDUSTRY_DOMAINS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label} — {d.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Specialization *
                  </label>
                  <select
                    value={clientForm.subDomain}
                    onChange={(e) => setClientForm({ ...clientForm, subDomain: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {(
                      INDUSTRY_DOMAINS.find((d) => d.id === clientForm.domainCategory)
                        ?.subDomains || []
                    ).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Contact Number *
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country Code"
                      value={clientForm.countryCode}
                      onChange={(e) => {
                        setClientForm({ ...clientForm, countryCode: e.target.value });
                        setClientErrors((prev) => ({ ...prev, clientContact: '' }));
                      }}
                      className="w-36 shrink-0 px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      {COUNTRY_CALLING_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="tel"
                        required
                        placeholder="98765 43210"
                        value={clientForm.clientContact}
                        onChange={(e) => {
                          setClientForm({ ...clientForm, clientContact: e.target.value });
                          setClientErrors((prev) => ({ ...prev, clientContact: '' }));
                        }}
                        className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm ${
                          clientErrors.clientContact
                            ? 'border-rose-500 bg-rose-50/40'
                            : 'border-slate-300'
                        }`}
                      />
                    </div>
                  </div>
                  {clientErrors.clientContact && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.clientContact}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Password {clientOtp.verified ? '*' : '(Verify Email OTP First)'}
                  </label>
                  <input
                    type="password"
                    required
                    disabled={!clientOtp.verified}
                    placeholder={clientOtp.verified ? 'e.g. Bridge@2026' : 'Verify OTP to unlock'}
                    value={clientForm.password}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, password: e.target.value });
                      setClientErrors((prev) => ({ ...prev, password: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      !clientOtp.verified
                        ? 'bg-slate-100 border-slate-200 cursor-not-allowed'
                        : clientErrors.password
                          ? 'border-rose-500 bg-rose-50/40'
                          : 'border-slate-300'
                    }`}
                  />
                  {clientOtp.verified && (
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-semibold">
                      {getPasswordChecklist(clientForm.password).map((rule) => (
                        <span key={rule.label} className={rule.ok ? 'text-emerald-700' : 'text-slate-400'}>
                          {rule.ok ? '✓' : '○'} {rule.label}
                        </span>
                      ))}
                    </div>
                  )}
                  {clientErrors.password && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.password}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={clientForm.projectTitle}
                  onChange={(e) => {
                    setClientForm({ ...clientForm, projectTitle: e.target.value });
                    setClientErrors((prev) => ({ ...prev, projectTitle: '' }));
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                    clientErrors.projectTitle
                      ? 'border-rose-500 bg-rose-50/40'
                      : 'border-slate-300'
                  }`}
                />
                {clientErrors.projectTitle && (
                  <p className="text-[11px] font-semibold text-rose-600 mt-1">
                    {clientErrors.projectTitle}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Project Scope Summary *
                </label>
                <textarea
                  rows={3}
                  required
                  value={clientForm.projectSummary}
                  onChange={(e) => {
                    setClientForm({ ...clientForm, projectSummary: e.target.value });
                    setClientErrors((prev) => ({ ...prev, projectSummary: '' }));
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                    clientErrors.projectSummary
                      ? 'border-rose-500 bg-rose-50/40'
                      : 'border-slate-300'
                  }`}
                />
                {clientErrors.projectSummary && (
                  <p className="text-[11px] font-semibold text-rose-600 mt-1">
                    {clientErrors.projectSummary}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Budget ($ USD) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={clientForm.budget}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, budget: e.target.value });
                      setClientErrors((prev) => ({ ...prev, budget: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      clientErrors.budget
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {clientErrors.budget && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.budget}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Duration *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 3 Months"
                    value={clientForm.duration}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, duration: e.target.value });
                      setClientErrors((prev) => ({ ...prev, duration: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      clientErrors.duration
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {clientErrors.duration && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.duration}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deadline *
                  </label>
                  <input
                    type="date"
                    required
                    value={clientForm.deadline}
                    onChange={(e) => {
                      setClientForm({ ...clientForm, deadline: e.target.value });
                      setClientErrors((prev) => ({ ...prev, deadline: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      clientErrors.deadline
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {clientErrors.deadline && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {clientErrors.deadline}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={!clientOtp.verified}
                className={`w-full py-3 rounded-xl font-bold text-sm ${
                  clientOtp.verified
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {clientOtp.verified ? 'Create Project Draft (Free)' : 'Verify Client Email OTP First'}
              </button>
            </form>
          </section>
        )}

        {/* CLIENT TENDER PATH */}
        {activeTab === 'client_tender' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-indigo-700 block">
                  Client Tender Path
                </span>
                <span className="text-[11px] text-slate-500">
                  Pay 2.5% hosting fee to go live, authorize vendor companies, review sealed bids &amp; award winners
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {['Overall', 'IT', 'Pharma', 'Civil'].map((dom) => (
                  <button
                    key={dom}
                    onClick={() => setSelectedDomainFilter(dom)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      selectedDomainFilter === dom
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {dom}
                  </button>
                ))}
              </div>
            </div>

            {!activeClientProject ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                No client projects found. Go to <strong>Client Reg.</strong> to create a free draft first.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-4 space-y-2.5">
                  {filteredClientProjects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setSelectedProjectId(p.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                        activeClientProject.id === p.id
                          ? 'bg-indigo-50/70 border-indigo-400 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getDomainBadgeClass(
                            p.domainCategory
                          )}`}
                        >
                          {p.domainCategory}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.awardedCompanyId
                              ? 'bg-purple-100 text-purple-800'
                              : p.isPaid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.awardedCompanyId ? 'Closed' : p.isPaid ? 'Live' : '2.5% Due'}
                        </span>
                      </div>
                      <p className="font-bold text-sm text-slate-900">{p.projectTitle}</p>
                      <p className="text-xs text-slate-500">{formatUSD(p.budget)}</p>
                    </button>
                  ))}
                </div>

                <div className="lg:col-span-8 space-y-5">
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                    <h2 className="text-xl font-extrabold text-slate-900">
                      {activeClientProject.projectTitle}
                    </h2>
                    <p className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      {activeClientProject.projectSummary}
                    </p>
                    {!activeClientProject.isPaid ? (
                      <button
                        onClick={() =>
                          openUsdCheckout({ type: 'CLIENT_TENDER', project: activeClientProject })
                        }
                        className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Pay 2.5% Hosting Fee ({formatUSD(calcFeeUSD(activeClientProject.budget))} USD)
                      </button>
                    ) : (
                      <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          Live Tender ({activeClientProject.paymentDetails?.transactionId})
                        </span>
                      </div>
                    )}
                  </div>

                  {activeClientProject.isPaid && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                      <h3 className="font-bold text-sm text-slate-900">Authorize Companies</h3>
                      {companies.length === 0 ? (
                        <p className="text-xs text-slate-500">No vendor companies registered yet.</p>
                      ) : (
                        companies.map((c) => {
                          const allowed = (activeClientProject.allowedCompanyIds || []).includes(
                            c.id
                          );
                          return (
                            <div
                              key={c.id}
                              className="p-3 rounded-xl border border-slate-200 flex items-center justify-between"
                            >
                              <span className="text-xs font-bold">
                                {c.companyName} ({c.domainCategory})
                              </span>
                              <button
                                onClick={() => toggleWhitelistCompany(activeClientProject, c.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                                  allowed
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {allowed ? '✓ Allowed' : '+ Allow'}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Sealed Bids ({(activeClientProject.bids || []).length})
                    </h3>
                    {(activeClientProject.bids || []).length === 0 ? (
                      <p className="text-xs text-slate-500">No sealed bids submitted yet.</p>
                    ) : (
                      (activeClientProject.bids || []).map((b) => (
                        <div
                          key={b.id}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-xs">{b.companyName}</span>
                            <p className="text-xs text-slate-500">{b.timeline}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-extrabold text-sm">{formatUSD(b.amount)}</span>
                            {!activeClientProject.awardedCompanyId ? (
                              <button
                                onClick={() =>
                                  handleAwardTender(activeClientProject, b.companyId, b.companyName)
                                }
                                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                              >
                                Award &amp; Close
                              </button>
                            ) : activeClientProject.awardedCompanyId === b.companyId ? (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                ✓ Awarded Winner
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ))
                    )}

                    {activeClientProject.awardedCompanyId && (() => {
                      const winnerComp = companies.find(
                        (c) => c.id === activeClientProject.awardedCompanyId
                      );
                      const winnerPaid = (winnerComp?.paidProjectIds || []).includes(
                        activeClientProject.id
                      );
                      if (!winnerPaid) {
                        return (
                          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1">
                            <p className="font-bold">
                              ⏳ Awaiting 2.5% USD Winner Fee from{' '}
                              {winnerComp?.companyName || 'Winning Company'}
                            </p>
                            <p>
                              The winning company must pay{' '}
                              <strong>
                                {formatUSD(calcFeeUSD(activeClientProject.budget))} USD (2.5%)
                              </strong>{' '}
                              in the Bidding Arena before they can take this project and sign the
                              Joint Declaration Letter.
                            </p>
                          </div>
                        );
                      }
                      return renderDeclarationLetter(activeClientProject, 'CLIENT');
                    })()}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* COMPANY BIDDING ARENA */}
        {activeTab === 'company_portal' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-emerald-700 block">
                  Company Bidding Arena
                </span>
                <span className="text-[11px] text-slate-500">
                  Bidding is free ($0) for whitelisted companies • Only the winning company pays 2.5% USD after winning to claim the project
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {['Overall', 'IT', 'Pharma', 'Civil'].map((dom) => (
                  <button
                    key={dom}
                    onClick={() => setArenaDomainFilter(dom)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      arenaDomainFilter === dom
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {dom}
                  </button>
                ))}
              </div>
            </div>

            {!activeVendorCompany ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                No vendor companies registered yet. Go to <strong>Company Reg.</strong> first.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {livePaidProjects.map((p) => {
                  const fee = calcFeeUSD(p.budget);
                  const allowed = (p.allowedCompanyIds || []).includes(activeVendorCompany.id);
                  const winnerFeePaid = (activeVendorCompany.paidProjectIds || []).includes(p.id);
                  const existingBid = (p.bids || []).find(
                    (b) => b.companyId === activeVendorCompany.id
                  );
                  const isWinner = p.awardedCompanyId === activeVendorCompany.id;
                  const isAwardedToOther =
                    Boolean(p.awardedCompanyId) && p.awardedCompanyId !== activeVendorCompany.id;

                  const draft = bidDrafts[p.id] || {
                    amount: existingBid ? existingBid.amount : Math.round(p.budget * 0.92),
                    timeline: existingBid ? existingBid.timeline : p.duration,
                    note: existingBid ? existingBid.proposalNote : ''
                  };

                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-900">{p.projectTitle}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getDomainBadgeClass(
                            p.domainCategory
                          )}`}
                        >
                          {p.domainCategory}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Budget: <strong>{formatUSD(p.budget)}</strong> • Winner Fee (if awarded):{' '}
                        <strong>{formatUSD(fee)} USD (2.5%)</strong>
                      </p>

                      {isWinner ? (
                        winnerFeePaid ? (
                          <div className="space-y-2">
                            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>
                                2.5% Winner Fee Paid — Client Project Claimed! Sign below to complete.
                              </span>
                            </div>
                            {renderDeclarationLetter(p, 'VENDOR')}
                          </div>
                        ) : (
                          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-4 space-y-3">
                            <div className="flex items-center gap-2 text-amber-950 font-extrabold text-sm">
                              <Award className="w-5 h-5 text-amber-600 shrink-0" />
                              <span>Congratulations! You Won This Tender</span>
                            </div>
                            <p className="text-xs text-amber-900 leading-relaxed">
                              Pay the <strong>2.5% Winner Fee ({formatUSD(fee)} USD)</strong> now to
                              claim this client project. Without paying the 2.5% fee, you cannot
                              take the client project or sign the Joint Declaration Letter.
                            </p>
                            <button
                              onClick={() =>
                                openUsdCheckout({
                                  type: 'COMPANY_WINNER_FEE',
                                  project: p,
                                  company: activeVendorCompany
                                })
                              }
                              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Pay 2.5% Winner Fee ({formatUSD(fee)} USD) &amp; Claim Project
                            </button>
                          </div>
                        )
                      ) : isAwardedToOther ? (
                        <p className="text-xs text-slate-600 bg-slate-100 p-3 rounded-xl">
                          Tender closed — awarded to another company. No 2.5% fee is charged to
                          non-winning companies.
                        </p>
                      ) : !allowed ? (
                        <p className="text-xs text-slate-500 bg-slate-100 p-3 rounded-xl">
                          Awaiting client whitelist authorization.
                        </p>
                      ) : (
                        <form
                          onSubmit={(e) => handleSubmitBid(e, p, activeVendorCompany)}
                          className="space-y-3 pt-2 border-t border-slate-100"
                        >
                          {existingBid && (
                            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                              ✓ Sealed Bid Submitted ({formatUSD(existingBid.amount)}) — Free to bid ($0)
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Sealed Bid Quote ($ USD) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                required
                                value={draft.amount}
                                onChange={(e) =>
                                  setBidDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, amount: e.target.value }
                                  }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Delivery Timeline *
                              </label>
                              <input
                                type="text"
                                required
                                value={draft.timeline}
                                onChange={(e) =>
                                  setBidDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, timeline: e.target.value }
                                  }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Proposal Note
                            </label>
                            <input
                              type="text"
                              placeholder="Optional SLA or milestone notes"
                              value={draft.note}
                              onChange={(e) =>
                                setBidDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, note: e.target.value }
                                }))
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            {existingBid ? 'Update Sealed Bid (Free)' : 'Submit Sealed Bid (Free)'}
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* USER FEEDBACK FORM & SUBMITTED FEEDBACK DASHBOARD */}
        {activeTab === 'feedback' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-6 py-5 bg-indigo-50/70 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">User Feedback Form</h2>
                  <p className="text-xs text-slate-500">
                    Share your suggestions, ratings, or support notes
                  </p>
                </div>
                <MessageSquare className="w-5 h-5 text-indigo-600" />
              </div>

              <form noValidate onSubmit={handleFeedbackSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Your Name / Organization *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. AegisCyber Labs"
                    value={feedbackForm.senderName}
                    onChange={(e) => {
                      setFeedbackForm({ ...feedbackForm, senderName: e.target.value });
                      setFeedbackErrors((prev) => ({ ...prev, senderName: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      feedbackErrors.senderName
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {feedbackErrors.senderName && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {feedbackErrors.senderName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email ID *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="you@company.com"
                    value={feedbackForm.senderEmail}
                    onChange={(e) => {
                      setFeedbackForm({ ...feedbackForm, senderEmail: e.target.value });
                      setFeedbackErrors((prev) => ({ ...prev, senderEmail: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      feedbackErrors.senderEmail
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {feedbackErrors.senderEmail && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {feedbackErrors.senderEmail}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Your Role *
                    </label>
                    <select
                      value={feedbackForm.userRole}
                      onChange={(e) =>
                        setFeedbackForm({ ...feedbackForm, userRole: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
                    >
                      <option value="Visitor">Visitor</option>
                      <option value="Registered Company">Registered Company</option>
                      <option value="Project Client">Project Client</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Feedback Topic *
                    </label>
                    <select
                      value={feedbackForm.category}
                      onChange={(e) =>
                        setFeedbackForm({ ...feedbackForm, category: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
                    >
                      <option value="Platform Experience">Platform Experience</option>
                      <option value="Tender & Bidding Process">Tender &amp; Bidding Process</option>
                      <option value="Feature Request">Feature Request</option>
                      <option value="Support / Bug Report">Support / Bug Report</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Experience Rating *
                  </label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFeedbackForm({ ...feedbackForm, rating: star })}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                          feedbackForm.rating >= star
                            ? 'bg-amber-50 border-amber-300 text-amber-800'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            feedbackForm.rating >= star
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                        <span>{star}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Feedback Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Write your feedback about Bridge Tender here..."
                    value={feedbackForm.message}
                    onChange={(e) => {
                      setFeedbackForm({ ...feedbackForm, message: e.target.value });
                      setFeedbackErrors((prev) => ({ ...prev, message: '' }));
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${
                      feedbackErrors.message
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-300'
                    }`}
                  />
                  {feedbackErrors.message && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      {feedbackErrors.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer"
                >
                  Submit Feedback Form
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Submitted Feedback Forms ({feedbacks.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live feed of all user feedback forms submitted on the portal
                  </p>
                </div>
                {feedbacks.length > 0 && (
                  <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                    Avg Rating:{' '}
                    {(
                      feedbacks.reduce((sum, item) => sum + (Number(item.rating) || 5), 0) /
                      feedbacks.length
                    ).toFixed(1)}{' '}
                    / 5.0 ★
                  </span>
                )}
              </div>

              {feedbacks.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                  No feedback forms submitted yet. Fill out the form on the left to post the first one!
                </div>
              ) : (
                <div className="space-y-3.5">
                  {feedbacks.map((fb) => (
                    <div
                      key={fb.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">{fb.senderName}</span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/80 text-slate-700">
                            {fb.userRole}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {fb.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-4 h-4 ${
                                n <= (fb.rating || 5)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-xl border border-slate-200/80">
                        {fb.message}
                      </p>

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{fb.senderEmail}</span>
                        <span>
                          {fb.createdAt ? new Date(fb.createdAt).toLocaleString() : 'Just now'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* FOUNDER REVENUE LEDGER (PRIVATE SEPARATE VIEW) */}
        {activeTab === 'revenue_ledger' && isFounderUnlocked && (
          <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-bold uppercase mb-1">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Private Founder View</span>
                </div>
                <h2 className="text-2xl font-extrabold">
                  Total Platform Revenue:{' '}
                  <span className="text-emerald-400">{formatUSD(totalRevenueUSD)} USD</span>
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowResetModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset View</span>
                </button>
                <button
                  onClick={() => {
                    setIsFounderUnlocked(false);
                    clearFounderHash();
                    setActiveTab('home');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock &amp; Exit</span>
                </button>
              </div>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between text-xs font-bold text-slate-300">
                <span>2.5% USD Fee Transaction Ledger</span>
                <span>{revenueLedger.length} records</span>
              </div>
              {revenueLedger.length === 0 ? (
                <p className="p-6 text-xs text-slate-400 text-center">
                  No fee transactions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-700/80">
                  {revenueLedger.map((tx) => (
                    <div
                      key={tx.id || tx.transactionId}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-white">
                          {tx.payerName}{' '}
                          <span className="text-slate-400 font-normal">({tx.payerRole})</span>
                        </p>
                        <p className="text-slate-400">
                          {tx.description} • {tx.transactionId}
                        </p>
                      </div>
                      <span className="font-extrabold text-emerald-400">
                        +{formatUSD(tx.amountUSD)} USD
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between text-xs font-bold text-slate-300">
                <span>User Feedback Forms ({feedbacks.length})</span>
                <span>All Portal Submissions</span>
              </div>
              {feedbacks.length === 0 ? (
                <p className="p-6 text-xs text-slate-400 text-center">
                  No user feedback forms submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-700/80">
                  {feedbacks.map((fb) => (
                    <div key={fb.id} className="px-4 py-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          {fb.senderName}{' '}
                          <span className="text-slate-400 font-normal">
                            ({fb.userRole} • {fb.category})
                          </span>
                        </span>
                        <span className="text-amber-400 font-bold">{fb.rating} / 5 ★</span>
                      </div>
                      <p className="text-slate-300">{fb.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* USD CHECKOUT & CURRENCY CONVERTER MODAL */}
      {paymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <span className="font-bold text-sm">
                {paymentModal.type === 'CLIENT_TENDER'
                  ? '2.5% USD Tender Hosting Checkout'
                  : '2.5% USD Winner Project Claim Checkout'}
              </span>
              <button
                onClick={() => setPaymentModal(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={confirmUsdPayment} className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between text-xs font-bold">
                <span>
                  {paymentModal.type === 'CLIENT_TENDER'
                    ? '2.5% Hosting Fee ($ USD):'
                    : '2.5% Winner Fee ($ USD):'}
                </span>
                <span className="text-emerald-700">{formatUSD(paymentModal.feeUSD)} USD</span>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
                  <span className="flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Currency Converter</span>
                  </span>
                  <span>1 USD = {activeCurrencyInfo.rate} {paymentCurrency}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 items-center">
                  <select
                    value={paymentCurrency}
                    onChange={(e) => setPaymentCurrency(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-bold"
                  >
                    {Object.entries(USD_EXCHANGE_RATES).map(([code, info]) => (
                      <option key={code} value={code}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                  <div className="bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs font-extrabold text-indigo-700">
                    {activeCurrencyInfo.symbol}
                    {(paymentModal.feeUSD * activeCurrencyInfo.rate).toLocaleString('en-US', {
                      minimumFractionDigits: activeCurrencyInfo.decimals,
                      maximumFractionDigits: activeCurrencyInfo.decimals
                    })}{' '}
                    {paymentCurrency}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {USD_PAYMENT_METHODS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentMethod(opt.id)}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                      paymentMethod === opt.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    {opt.title}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {activePaymentOption.label}
                </label>
                <input
                  type="text"
                  required
                  placeholder={activePaymentOption.placeholder}
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm {formatUSD(paymentModal.feeUSD)} USD
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FOUNDER PASSCODE MODAL */}
      {showFounderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <span className="font-bold text-sm flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Founder Access</span>
              </span>
              <button
                onClick={() => {
                  setShowFounderModal(false);
                  clearFounderHash();
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const pass = founderPasscode.trim();
                if (apiOnline) {
                  try {
                    const res = await fetch(`${API_BASE_URL}/api/founder/revenue`, {
                      headers: { 'X-Founder-Passcode': pass }
                    });
                    if (!res.ok) {
                      setFounderAuthError('Invalid founder passcode.');
                      return;
                    }
                    const data = await res.json();
                    setRevenueLedger(Array.isArray(data.transactions) ? data.transactions : []);
                    setIsFounderUnlocked(true);
                    setShowFounderModal(false);
                    setFounderPasscode('');
                    setFounderAuthError('');
                    setActiveTab('revenue_ledger');
                    return;
                  } catch (err) {
                    setFounderAuthError('Unable to reach Python API.');
                    return;
                  }
                }
                if (pass === 'founder2026') {
                  setIsFounderUnlocked(true);
                  setShowFounderModal(false);
                  setFounderPasscode('');
                  setFounderAuthError('');
                  setActiveTab('revenue_ledger');
                } else {
                  setFounderAuthError('Invalid founder passcode.');
                }
              }}
              className="p-6 space-y-4"
            >
              <input
                type="password"
                placeholder="Enter founder passcode"
                autoComplete="off"
                value={founderPasscode}
                onChange={(e) => setFounderPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              {founderAuthError && <p className="text-xs text-rose-600">{founderAuthError}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Unlock Founder Dashboard
              </button>
            </form>
          </div>
        </div>
      )}

      {/* RESET MODAL */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">Reset All Data to 0?</h3>
            <p className="text-xs text-slate-600">
              This clears all companies, client tenders, bids, and revenue records.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setCompanies([]);
                  setProjects([]);
                  setRevenueLedger([]);
                  setPortalAccounts([]);
                  setFeedbacks([]);
                  setLoggedInAccount(null);
                  setShowResetModal(false);
                  setActiveTab('home');
                  showBanner('All portal records reset to 0.');
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Reset to 0
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
