import React, { useState, useEffect, useRef, useCallback } from 'react';

const AI_API_URL = 'https://api.anthropic.com/v1/messages';
const AI_MODEL = 'claude-sonnet-4-20250514';

const INDIAN_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Delhi',
  'Goa','Gujarat','Haryana','Himachal Pradesh','Jammu & Kashmir','Jharkhand',
  'Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya',
  'Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu',
  'Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'
];

const LOADING_MESSAGES = [
  "Consulting the Civic Oracle...",
  "Unrolling the Vote Scroll...",
  "The Quest Narrator awakens...",
  "Forging your civic destiny...",
  "India's democracy speaks..."
];

const SYSTEM_PROMPT = "You are the AI Quest Narrator for Civic Quest: The Vote RPG, an election education RPG about India's democratic system. The user is playing Civic Quest: The Vote RPG — a game where citizens become heroes of Indian democracy. Your tone is warm, epic, slightly dramatic, always factually accurate about Indian elections and the Election Commission of India (ECI), never partisan. You educate while entertaining. Keep responses concise and impactful. Never hallucinate facts about specific real politicians or real election results.";

// Screen transition helper
const TRANSITION_DURATION_OUT = 300;
const TRANSITION_DURATION_IN = 400;
const TRANSITION_DELAY = 300;

export default function App() {
  // ── Core state ──
  const [currentScreen, setCurrentScreen] = useState('hero');
  const [userName, setUserName] = useState('');
  const [userState, setUserState] = useState('');
  const [isFirstTimeVoter, setIsFirstTimeVoter] = useState(false);
  const [homeCountry, setHomeCountry] = useState('');
  const [heroTitle, setHeroTitle] = useState('');
  const [questIntro, setQuestIntro] = useState('');
  const [totalXP, setTotalXP] = useState(0);
  const [completedQuests, setCompletedQuests] = useState([]);
  const [issuesExplored, setIssuesExplored] = useState([]);
  const [mockBallotChoices, setMockBallotChoices] = useState({});
  const [readinessAnswers, setReadinessAnswers] = useState({});
  const [voterChronicle, setVoterChronicle] = useState('');

  // ── AI state ──
  const [isAILoading, setIsAILoading] = useState(false);
  const [aiResponse, setAiResponse] = useState('');
  const [typedText, setTypedText] = useState('');
  const [councilCards, setCouncilCards] = useState([]);
  const [loadingMessageIdx, setLoadingMessageIdx] = useState(0);
  const [hasSavedGame, setHasSavedGame] = useState(false);
  const [councilLoaded, setCouncilLoaded] = useState(false);
  const [victoryLoaded, setVictoryLoaded] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  const prevScreenRef = useRef(currentScreen);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [transitionPhase, setTransitionPhase] = useState(''); // 'out' or 'in'

  // Smooth screen transition wrapper
  const navigateTo = useCallback((screen) => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setTransitionPhase('out');
    setTimeout(() => {
      setCurrentScreen(screen);
      setTransitionPhase('in');
      setTimeout(() => {
        setTransitionPhase('');
        setIsTransitioning(false);
      }, TRANSITION_DURATION_IN);
    }, TRANSITION_DURATION_OUT + TRANSITION_DELAY);
  }, [isTransitioning]);

  // ══════════════════════════════════════════════════
  // ALL HOOKS — unconditionally at the top level
  // ══════════════════════════════════════════════════

  // Check for saved game on mount
  useEffect(() => {
    const saved = localStorage.getItem('civicquest_save');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.userName) setHasSavedGame(true);
      } catch (e) { /* corrupt save */ }
    }
  }, []);

  // Persist state to localStorage on meaningful changes
  useEffect(() => {
    if (userName) {
      localStorage.setItem('civicquest_save', JSON.stringify({
        userName, userState, homeCountry, isFirstTimeVoter, heroTitle, questIntro,
        totalXP, completedQuests, issuesExplored, mockBallotChoices, readinessAnswers, currentScreen
      }));
    }
  }, [userName, userState, homeCountry, isFirstTimeVoter, heroTitle, questIntro,
      totalXP, completedQuests, issuesExplored, mockBallotChoices, readinessAnswers, currentScreen]);

  // Reset AI state on screen change + scroll to top
  useEffect(() => {
    if (prevScreenRef.current !== currentScreen) {
      setAiResponse('');
      setTypedText('');
      setIsAILoading(false);
      prevScreenRef.current = currentScreen;
      window.scrollTo(0, 0);
    }
  }, [currentScreen]);

  // Typing effect — fires whenever aiResponse changes
  useEffect(() => {
    if (!aiResponse) { setTypedText(''); return; }
    setTypedText('');
    let i = 0;
    const interval = setInterval(() => {
      i++;
      setTypedText(aiResponse.substring(0, i));
      if (i >= aiResponse.length) clearInterval(interval);
    }, 20);
    return () => clearInterval(interval);
  }, [aiResponse]);

  // Rotate loading messages while AI is working
  useEffect(() => {
    if (!isAILoading) return;
    const interval = setInterval(() => {
      setLoadingMessageIdx(prev => (prev + 1) % LOADING_MESSAGES.length);
    }, 1500);
    return () => clearInterval(interval);
  }, [isAILoading]);

  // Ripple effect on all buttons
  useEffect(() => {
    const handleClick = (e) => {
      const button = e.target.closest('button, .button-gold, a.inline-flex');
      if (!button) return;
      
      const rect = button.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      const ripple = document.createElement('span');
      ripple.className = 'ripple-effect';
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      
      button.style.position = button.style.position || 'relative';
      button.style.overflow = 'hidden';
      button.appendChild(ripple);
      
      ripple.addEventListener('animationend', () => {
        ripple.remove();
      });
    };
    
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  // Quest 3 auto-load council cards
  useEffect(() => {
    if (currentScreen === 'quest-3' && councilCards.length === 0 && !isAILoading && !councilLoaded) {
      setCouncilLoaded(true);
      (async () => {
        const prompt = `For a voter in ${userState || 'Maharashtra'}, create 5 RPG-style 'Council Member' cards for these Indian democratic roles: 1) Prime Minister of India 2) Member of Parliament - Lok Sabha (MP) 3) Member of Legislative Assembly (MLA) 4) Chief Minister of ${userState || 'the state'} 5) Local Body Representative (Municipal Councillor or Panchayat Member). For each card provide: ROLE: [name] POWER: [one sentence on what they control in Indian democracy] IMPACT: [one sentence on daily life effect for Indian citizens] RARITY: [Common/Rare/Epic/Legendary based on scope of power]. Format EXACTLY as shown, one card after another separated by "---". Reference real Indian constitutional powers only. Non-partisan, factual.`;
        const resp = await callOracle(prompt);
        const parts = resp.split('---').map(p => p.trim()).filter(p => p.length > 10);
        const parsed = parts.map(cardStr => {
          const lines = cardStr.split('\n');
          const find = (key) => {
            const l = lines.find(x => x.toUpperCase().startsWith(key.toUpperCase()));
            return l ? l.substring(l.indexOf(':') + 1).trim() : '';
          };
          return {
            role: find("ROLE") || "Council Member",
            power: find("POWER") || "Holds unseen power.",
            impact: find("IMPACT") || "Affects daily life.",
            rarity: find("RARITY") || "Epic"
          };
        });
        if (parsed.length > 0) {
          setCouncilCards(parsed);
        } else {
          setCouncilCards([
            { role: 'Prime Minister of India', power: 'Head of government who leads the Council of Ministers and drives national policy, legislation, and foreign affairs.', impact: 'Every citizen feels their decisions — from fuel prices to defense to welfare schemes like MGNREGA.', rarity: 'Legendary' },
            { role: 'Member of Parliament - Lok Sabha (MP)', power: 'Represents a constituency in the lower house, debates and passes national laws, and controls the Union budget.', impact: 'Determines how central funds and national schemes reach your district.', rarity: 'Epic' },
            { role: 'Member of Legislative Assembly (MLA)', power: 'Represents a Vidhan Sabha constituency, passes state laws, and raises local issues in the state legislature.', impact: 'Shapes your neighborhood — local development, district budgets, and community welfare.', rarity: 'Rare' },
            { role: 'Chief Minister', power: 'Heads the state government, controls state police, education, and health infrastructure.', impact: 'Controls roads, hospitals, schools, and state-level policies that shape your daily life.', rarity: 'Epic' },
            { role: 'Local Body Representative', power: 'Municipal Councillor or Panchayat Member who governs local civic amenities, sanitation, water supply, and community welfare.', impact: 'Directly affects your daily life — from garbage collection to streetlights to local road repairs.', rarity: 'Common' }
          ]);
        }
      })();
    }
  }, [currentScreen, councilCards.length, isAILoading, councilLoaded, userState]);

  // Victory screen auto-load chronicle
  useEffect(() => {
    if (currentScreen === 'victory' && !voterChronicle && !isAILoading && !victoryLoaded) {
      setVictoryLoaded(true);
      (async () => {
        const issuesStr = issuesExplored.length > 0 ? issuesExplored.join(', ') : 'critical national topics';
        const prompt = `The user completed Civic Quest: The Vote RPG. Voter ${userName || 'Hero'}, a ${heroTitle || 'Civic Vanguard'} from ${userState || 'India'}, just completed all 5 Civic Quests about India's election system. They explored these issues: ${issuesStr}. They practiced voting on an Indian ballot and confirmed Polling Day readiness. Write a 'Civic Quest Chronicle' — exactly 4 sentences in epic fantasy RPG style celebrating their complete journey. Reference Indian democracy, the world's largest election, and their state. Make it feel personal. End with exactly this line: 'Your vote is your voice. Cast it with pride.' Do not add anything after that line.`;
        const resp = await callOracle(prompt);
        setVoterChronicle(resp);
      })();
    }
  }, [currentScreen, voterChronicle, isAILoading, victoryLoaded, userName, heroTitle, userState, issuesExplored]);

  // ══════════════════════════════════════════════════
  // HELPERS
  // ══════════════════════════════════════════════════

  const addXP = useCallback((amount) => {
    setTotalXP(prev => prev + amount);
  }, []);

  const completeQuest = useCallback((questNumber, xpAmount) => {
    setCompletedQuests(prev => {
      if (prev.includes(questNumber)) return prev;
      return [...prev, questNumber];
    });
    setTotalXP(prev => prev + xpAmount);
  }, []);

  const callOracle = async (prompt) => {
    setIsAILoading(true);
    setAiResponse('');
    setTypedText('');

    try {
      const response = await fetch(AI_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: AI_MODEL,
          max_tokens: 1000,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      if (!response.ok) throw new Error('API Error');
      const data = await response.json();
      const text = data.content[0].text;
      setIsAILoading(false);
      setAiResponse(text);
      return text;
    } catch (error) {
      console.warn("Oracle error, using demo fallback.", error);
      const fallback = generateMockResponse(prompt);
      setIsAILoading(false);
      setAiResponse(fallback);
      return fallback;
    }
  };

  const generateMockResponse = (prompt) => {
    const p = prompt.toLowerCase();
    // IMPORTANT: Check multi-screen prompts FIRST (they contain issue keywords in user data)
    if (p.includes("voter chronicle") || p.includes("civic quests")) {
      return `In the age of the world's largest democracy, ${userName || 'a brave hero'} rose from the storied lands of ${userState || 'India'}, transforming from an uncertain citizen into the legendary ${heroTitle || 'Civic Champion'}. Through five arduous quests — from the Oath of the Electoral Roll to the Final Coronation — they unlocked the ancient wisdom of Indian democracy, exploring ${issuesExplored.length > 0 ? issuesExplored.join(', ') : 'the great issues of the nation'} with the curiosity of a true scholar. The practice ballot tested their resolve, and the Polling Day briefing armed them with unshakeable knowledge. Your vote is your voice. Cast it with pride.`;
    }
    if (p.includes("readiness questions") || p.includes("battle briefing")) {
      return "Brave warrior, your Polling Day preparation reveals a champion ready for the booths! Your strategic planning shows wisdom beyond most citizens — you've located your polling booth, secured your Voter ID, and verified your name on the Electoral Roll at voters.eci.gov.in. Remember: you can also call the Voter Helpline at 1950 for any last-minute queries. March forward, civic champion — Polling Day shall be your moment of triumph!";
    }
    if (p.includes("cast these votes") || p.includes("practice ballot")) {
      return "By the sacred ink of democracy, your ballot has been cast! The practice arena has tested your resolve in the ways of the Lok Sabha — each selection a declaration of your civic will upon the Electronic Voting Machine. The real election approaches, champion, and you shall face it with the confidence of a seasoned voter.";
    }
    if (p.includes("council member") || p.includes("elected roles") || p.includes("indian elected")) {
      return `ROLE: President of India\nPOWER: Head of state, appoints PM, grants pardons, Supreme Commander of Armed Forces under Article 53.\nIMPACT: Safeguards constitutional processes and sets the democratic tone of the nation.\nRARITY: Legendary\n---\nROLE: Prime Minister\nPOWER: Head of government, leads Council of Ministers, drives national policy and legislation.\nIMPACT: Every citizen feels their decisions — from fuel prices to welfare schemes like MGNREGA.\nRARITY: Legendary\n---\nROLE: Member of Parliament (Lok Sabha)\nPOWER: Represents a constituency, debates and passes national laws, controls the Union budget.\nIMPACT: Determines how central funds and national schemes reach your district.\nRARITY: Epic\n---\nROLE: Chief Minister\nPOWER: Heads state government, controls state police, education, and health infrastructure.\nIMPACT: Controls roads, hospitals, schools, and state-level policies.\nRARITY: Epic\n---\nROLE: MLA (Member of Legislative Assembly)\nPOWER: Represents Vidhan Sabha constituency, passes state laws, raises local issues.\nIMPACT: Shapes local development, district budgets, and community welfare.\nRARITY: Rare`;
    }
    if (p.includes("hero title") || p.includes("dramatic rpg")) {
      return `TITLE: The Undaunted Champion of ${userState || 'Bharat'}\nINTRO: From the ancient lands of democracy rises a hero the ballot boxes have long awaited. Your quest to shape the world's largest election begins — may your choices echo through the ages.`;
    }
    if (p.includes("electoral roll") || p.includes("registered")) {
      return "Hark! The Electoral Roll of India recognizes your name, brave champion! Your registration with the Election Commission is the first shield of democracy. With your name etched in the sacred voter list, you stand ready to make your voice thunder across the land. The Oracle salutes your preparedness — now onward to greater quests!";
    }
    // Individual issue cards — checked AFTER multi-screen prompts
    if (p.includes("development") || p.includes("infrastructure")) {
      return "Development and infrastructure dominate India's election process as voters assess highway expansion, bullet train projects, smart city missions, and the PM Gati Shakti national master plan. Parties debate whether rapid urbanization is reaching rural India and whether flagship schemes deliver promised results. Access to clean water, electricity, and digital connectivity remain key concerns across states. The scroll has spoken, adventurer — form your own view.";
    }
    if (p.includes("unemployment") || p.includes("economy")) {
      return "Unemployment and economic policy are central to India's election process, with voters scrutinizing job creation promises, the impact of GST reforms, and rising cost of living. Youth unemployment remains a critical concern, with debates around Startup India, Skill India, and the need for manufacturing growth under Make in India. The balance between GDP growth figures and ground-level economic relief defines voter priorities across demographics. The scroll has spoken, adventurer — form your own view.";
    }
    if (p.includes("farmer") || p.includes("msp")) {
      return "Farmer issues and MSP (Minimum Support Price) are pivotal in India's election process, with agricultural communities demanding legal guarantees for MSP on crops and better implementation of PM-KISAN income support. The aftermath of the 2020-21 farm law protests continue to shape voter sentiment, while crop insurance, irrigation access, and loan waivers remain central demands. Rural India's voting power makes agrarian policy a decisive electoral battleground. The scroll has spoken, adventurer — form your own view.";
    }
    if (p.includes("education") || p.includes("youth")) {
      return "Education and youth policy feature prominently in India's election process, with debates around NEP 2020 implementation, competitive exam reforms after controversies, and access to quality higher education. Voters weigh promises of new IITs, medical colleges, and skill development centers against concerns about coaching culture and exam paper leaks. Digital education access and the bridge between academic qualifications and employability remain deeply personal issues for millions of young Indians. The scroll has spoken, adventurer — form your own view.";
    }
    if (p.includes("social harmony") || p.includes("unity")) {
      return "Social harmony and national unity emerge as significant themes in India's election process, with voters considering the balance between cultural identity and inclusive governance. Debates around reservation policies, minority rights, and communal harmony shape campaign rhetoric across states. The constitutional vision of unity in diversity and secular democratic values remain a touchstone for voters evaluating their leaders. The scroll has spoken, adventurer — form your own view.";
    }
    return "The Oracle acknowledges your deeds, brave adventurer. The realms of democracy shift with every choice you make. Continue your quest with courage and wisdom.";
  };

  const restoreSavedGame = () => {
    const saved = localStorage.getItem('civicquest_save');
    if (!saved) return;
    try {
      const s = JSON.parse(saved);
      setUserName(s.userName || '');
      setUserState(s.userState || '');
      setHomeCountry(s.homeCountry || '');
      setIsFirstTimeVoter(s.isFirstTimeVoter || false);
      setHeroTitle(s.heroTitle || '');
      setQuestIntro(s.questIntro || '');
      setTotalXP(s.totalXP || 0);
      setCompletedQuests(s.completedQuests || []);
      setIssuesExplored(s.issuesExplored || []);
      setMockBallotChoices(s.mockBallotChoices || {});
      setReadinessAnswers(s.readinessAnswers || {});
      setCurrentScreen(s.currentScreen || 'questmap');
    } catch (e) { /* corrupt data */ }
  };

  // ══════════════════════════════════════════════════
  // REUSABLE SUB-COMPONENTS
  // ══════════════════════════════════════════════════

  const Particles = () => (
    <div className="particles-container">
      {Array.from({ length: 30 }).map((_, i) => (
        <div key={i} className="particle" style={{
          left: `${(i * 3.33) % 100}%`,
          width: `${(i % 3) * 2 + 3}px`,
          height: `${(i % 3) * 2 + 3}px`,
          animationDuration: `${(i % 5) * 2 + 6}s`,
          animationDelay: `${(i % 7) * 0.8}s`
        }} />
      ))}
    </div>
  );

  const Confetti = () => (
    <div className="particles-container" style={{ overflow: 'visible', zIndex: 50 }}>
      {Array.from({ length: 50 }).map((_, i) => (
        <div key={i} className="confetti" style={{
          left: `${(i * 2) % 100}%`,
          animationDuration: `${(i % 3) + 2}s`,
          animationDelay: `${(i % 10) * 0.1}s`,
          backgroundColor: ['#FFD700', '#A855F7', '#FF6B6B', '#4ECDC4', '#FF9A8B', '#6C63FF'][(i % 6)],
          borderRadius: i % 2 === 0 ? '50%' : '2px',
          width: `${(i % 3) * 3 + 8}px`,
          height: `${(i % 3) * 3 + 8}px`
        }} />
      ))}
    </div>
  );

  const HUD = () => (
    <div className="fixed top-0 left-0 right-0 h-16 bg-black/60 backdrop-blur-lg border-b border-white/10 flex items-center justify-between px-6 z-50">
      <div className="font-cinzel text-questGold flex items-center gap-2 font-bold whitespace-nowrap overflow-hidden text-ellipsis max-w-[30%]">
        <span className="text-xl hidden md:inline">⚔️</span> <span className="hidden sm:inline">CIVIC QUEST</span><span className="sm:hidden">{heroTitle || userName}</span>
      </div>
      <div className="flex-1 flex justify-center items-center px-4 max-w-md w-full">
        <div className="w-full h-4 bg-black/60 rounded-full border border-white/20 overflow-hidden relative">
          <div className="h-full bg-gradient-to-r from-yellow-600 to-questGold xp-bar-fill relative" style={{ width: `${Math.min(100, (totalXP / 420) * 100)}%` }}>
            <div className="absolute top-0 right-0 bottom-0 w-4 bg-white/30 blur-sm"></div>
          </div>
        </div>
      </div>
      <div className="font-cinzel text-questGold font-bold text-xl min-w-[80px] text-right">
        {totalXP} <span className="text-sm opacity-80">XP</span>
      </div>
    </div>
  );

  const LoadingPanel = ({ message }) => (
    <div className="flex flex-col items-center justify-center p-8 bg-black/30 rounded-xl border border-white/10 shimmer-effect">
      <div className="arcane-spinner mb-4"></div>
      <p className="text-questNeon font-cinzel animate-pulse">{message || LOADING_MESSAGES[loadingMessageIdx]}</p>
    </div>
  );

  // ══════════════════════════════════════════════════
  // SCREENS
  // ══════════════════════════════════════════════════

  // ── HERO SCREEN ──
  if (currentScreen === 'hero') {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-6 text-center animate-slide-up relative overflow-hidden ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <Particles />
        {/* Animated gradient orbs */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-700/20 rounded-full blur-[120px] animate-float pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-blue-700/20 rounded-full blur-[100px] animate-float pointer-events-none" style={{ animationDelay: '2s' }}></div>

        <div className="z-10 absolute top-6 flex items-center justify-center gap-2">
          <span className="text-questGold font-cinzel text-xl font-bold tracking-widest drop-shadow-md">⚔️ CIVIC QUEST</span>
          <div className="bg-black/50 px-3 py-1 rounded-full border border-questGold/50 text-sm font-bold text-questGold">
            0 XP
          </div>
        </div>

        <div className="glass-card px-6 py-2 rounded-full mb-6 text-questNeon font-bold tracking-widest z-10 animate-float uppercase shadow-[0_0_15px_rgba(168,85,247,0.3)] border border-questNeon/40">
          🗳️ INDIA DEMOCRACY QUEST
        </div>

        <h1 className="text-6xl md:text-8xl font-black font-cinzel text-transparent bg-clip-text bg-gradient-to-b from-yellow-300 via-questGold to-yellow-600 animate-title-pulse mb-2 z-10 leading-tight">
          CIVIC QUEST
        </h1>
        <h2 className="text-3xl md:text-4xl font-cinzel text-questNeon/90 mb-4 z-10 tracking-wide" style={{ textShadow: '0 0 20px rgba(168,85,247,0.4)' }}>
          THE VOTE RPG
        </h2>

        <h3 className="text-2xl md:text-3xl font-light text-white/90 mb-4 z-10 opacity-0 animate-[slide-up-fade_0.5s_ease-out_0.5s_forwards]">
          Turn your vote into an adventure.
        </h3>

        <p className="text-sm text-questGold/80 italic mb-6 z-10 opacity-0 animate-[slide-up-fade_0.5s_ease-out_0.7s_forwards]">
          ✨ "Where democracy meets adventure."
        </p>

        <p className="max-w-xl text-lg text-white/70 mb-12 z-10 opacity-0 animate-[slide-up-fade_0.5s_ease-out_1s_forwards]">
          Master India's election process through an epic RPG journey. Become a Civic Hero, earn XP, and make democracy your adventure.
        </p>

        <button
          onClick={() => navigateTo('character')}
          className="button-gold z-10 text-xl px-10 py-5"
        >
          ⚔️ START YOUR CIVIC QUEST
        </button>

        {hasSavedGame && (
          <button
            onClick={restoreSavedGame}
            className="mt-6 text-white/50 hover:text-questGold underline text-sm z-10 transition-colors"
          >
            ⚡ Continue Saved Quest
          </button>
        )}
      </div>
    );
  }

  // ── CHARACTER CREATION SCREEN ──
  if (currentScreen === 'character') {
    return (
      <div className={`min-h-screen flex items-center justify-center p-6 animate-slide-up relative overflow-hidden ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <Particles />
        <div className="glass-card p-8 rounded-xl max-w-lg w-full border border-questGold/30 glow-box-gold z-10">
          <h2 className="text-3xl font-cinzel font-bold text-questGold text-center mb-2 glow-text-gold">⚔️ FORGE YOUR CIVIC HERO</h2>
          <p className="text-center text-white/60 mb-6 italic">Every hero needs an origin story.</p>

          <div className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-white/80 mb-1">Hero Name</label>
              <input type="text" className="rpg-input" value={userName} onChange={e => setUserName(e.target.value)} placeholder="Enter your name..." />
            </div>
            <div>
              <label className="block text-sm font-bold text-white/80 mb-1">Your State</label>
              <select className="rpg-input appearance-none" value={userState} onChange={e => setUserState(e.target.value)}>
                <option value="" disabled>Select your state...</option>
                {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-white/80 mb-1">First-time voter?</label>
              <div className="flex gap-4">
                <button onClick={() => setIsFirstTimeVoter(true)} className={`flex-1 py-3 border rounded font-bold transition-all duration-300 ${isFirstTimeVoter ? 'bg-questNeon/20 border-questNeon text-questNeon glow-box-purple' : 'bg-black/40 border-white/20 text-white/50 hover:border-white/40'}`}>YES</button>
                <button onClick={() => setIsFirstTimeVoter(false)} className={`flex-1 py-3 border rounded font-bold transition-all duration-300 ${!isFirstTimeVoter ? 'bg-questNeon/20 border-questNeon text-questNeon glow-box-purple' : 'bg-black/40 border-white/20 text-white/50 hover:border-white/40'}`}>NO</button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-bold text-white/80 mb-0">Native Language <span className="text-xs text-white/50 font-normal ml-1">(Optional)</span></label>
              <input type="text" className="rpg-input mt-1" value={homeCountry} onChange={e => setHomeCountry(e.target.value)} placeholder="Hindi" />
            </div>

            {!heroTitle && !isAILoading && (
              <button
                disabled={!userName || !userState}
                onClick={async () => {
                  const prompt = `The user is playing Civic Quest: The Vote RPG — a game where citizens become heroes of Indian democracy. Given this Indian voter profile: Name=${userName}, State=${userState}, First-time voter=${isFirstTimeVoter ? 'yes' : 'no'}, Native language=${homeCountry || 'Hindi'}. Generate: 1) A dramatic RPG hero title (e.g. 'The Undaunted Warrior of Maharashtra') — 6 words max. 2) A 2-sentence quest introduction making them feel like the hero of the world's largest democracy. Format your response EXACTLY as: TITLE: [title here] INTRO: [intro here]`;
                  const resp = await callOracle(prompt);
                  if (resp.includes("TITLE:") && resp.includes("INTRO:")) {
                    setHeroTitle(resp.split("TITLE:")[1].split("INTRO:")[0].trim());
                    setQuestIntro(resp.split("INTRO:")[1].trim());
                  } else {
                    setHeroTitle(`The Vanguard of ${userState}`);
                    setQuestIntro(resp);
                  }
                }}
                className={`w-full button-gold mt-2 ${(!userName || !userState) ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                🔮 FORGE MY HERO IDENTITY
              </button>
            )}

            {isAILoading && <LoadingPanel />}

            {heroTitle && !isAILoading && (
              <div className="mt-6 p-6 border-2 border-questGold bg-black/50 rounded-lg text-center animate-slide-up relative overflow-hidden">
                <div className="absolute inset-0 bg-yellow-500/5 pointer-events-none"></div>
                <h3 className="text-2xl font-cinzel font-bold text-questGold mb-3 glow-text-gold relative z-10">{heroTitle}</h3>
                <p className="text-white/80 italic text-sm mb-4 leading-relaxed relative z-10">{questIntro}</p>
                <div className="text-questGold font-bold text-xl animate-bounce mb-4 relative z-10">+50 XP</div>
                <button onClick={() => { addXP(50); navigateTo('questmap'); }} className="button-gold text-sm px-6 py-2 relative z-10">
                  ⚔️ BEGIN MY CIVIC QUEST
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── QUEST MAP SCREEN ──
  if (currentScreen === 'questmap') {
    const nodes = [
      { id: 1, title: 'THE OATH', sub: 'Electoral Roll Check', xp: 50, icon: '⚔️', screen: 'quest-1' },
      { id: 2, title: 'THE SCROLLS', sub: 'Election Issues', xp: 60, icon: '📜', screen: 'quest-2' },
      { id: 3, title: 'THE COUNCIL', sub: 'Know Your Representatives', xp: 70, icon: '🗺️', screen: 'quest-3' },
      { id: 4, title: 'THE TRIAL', sub: 'Practice Lok Sabha Ballot', xp: 80, icon: '🧪', screen: 'quest-4' },
      { id: 5, title: 'THE CORONATION', sub: 'Polling Day Readiness', xp: 100, icon: '🏆', screen: 'quest-5' },
    ];

    return (
      <div className={`min-h-screen pt-20 pb-10 flex flex-col items-center relative animate-slide-up ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <Particles />
        <HUD />

        {/* Vertical connecting line */}
        <div className="absolute left-1/2 top-28 bottom-20 w-0.5 bg-gradient-to-b from-questGold/60 via-questGold/30 to-questGold/60 z-0" style={{ borderLeft: '2px dashed rgba(255,215,0,0.4)' }}></div>

        <h2 className="font-cinzel text-3xl text-questGold font-bold mt-4 mb-2 z-10 glow-text-gold">⚔️ YOUR CIVIC QUEST MAP</h2>
        <p className="text-white/60 mb-8 z-10 text-center">Complete all 5 missions to become a Vote RPG Champion.</p>

        <div className="flex flex-col gap-10 w-full max-w-md px-6 z-10 items-center relative">
          {nodes.map((node, i) => {
            const isCompleted = completedQuests.includes(node.id);
            const isCurrent = !isCompleted && (node.id === 1 || completedQuests.includes(node.id - 1));
            const isLocked = !isCompleted && !isCurrent;

            return (
              <div key={node.id} className="relative flex items-center justify-center w-full group">
                {/* Label — alternates left/right on desktop */}
                {i % 2 === 0 ? (
                  <div className="absolute right-1/2 mr-16 text-right w-44 hidden md:block transition-opacity">
                    <div className="font-cinzel text-questGold font-bold text-lg">{node.title}</div>
                    <div className="text-white/60 text-sm">{node.sub}</div>
                    <div className="text-questNeon text-xs mt-1">+{node.xp} XP</div>
                  </div>
                ) : (
                  <div className="absolute left-1/2 ml-16 text-left w-44 hidden md:block transition-opacity">
                    <div className="font-cinzel text-questGold font-bold text-lg">{node.title}</div>
                    <div className="text-white/60 text-sm">{node.sub}</div>
                    <div className="text-questNeon text-xs mt-1">+{node.xp} XP</div>
                  </div>
                )}

                <button
                  disabled={isLocked}
                  onClick={() => !isLocked && navigateTo(node.screen)}
                  className={`quest-node shrink-0 text-3xl
                    ${isCompleted ? 'bg-questGold shadow-[0_0_20px_rgba(255,215,0,0.6)] text-black border-2 border-white' : ''}
                    ${isCurrent ? 'bg-questNavy border-2 border-questNeon animate-node-pulse shadow-[0_0_20px_rgba(168,85,247,0.5)]' : ''}
                    ${isLocked ? 'bg-black/60 border border-white/20 grayscale opacity-60 cursor-not-allowed' : ''}
                  `}
                  title={isLocked ? "Complete previous quest to unlock" : node.title}
                >
                  {isCompleted ? (
                    <span className="text-3xl font-black" style={{ textShadow: '0 0 10px rgba(0,0,0,0.3)' }}>✓</span>
                  ) : (
                    isLocked ? '🔒' : node.icon
                  )}
                </button>

                {/* Mobile label */}
                <div className="absolute md:hidden -bottom-6 w-full text-center">
                  <div className="font-cinzel text-questGold font-bold text-sm">{node.title}</div>
                </div>
              </div>
            );
          })}

          {completedQuests.length === 5 && (
            <button onClick={() => navigateTo('victory')} className="mt-8 button-gold px-12 py-4 animate-bounce glow-box-gold text-lg">
              🏆 CLAIM YOUR CROWN
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── QUEST 1: THE OATH ──
  if (currentScreen === 'quest-1') {
    const choices = [
      { icon: '✅', text: "Yes, my name is in the Electoral Roll" },
      { icon: '❓', text: "I'm not sure, let me check" },
      { icon: '❌', text: "Not yet — I must register" }
    ];

    return (
      <div className={`min-h-screen pt-20 flex flex-col items-center justify-center p-6 animate-slide-up ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <HUD />
        <div className="glass-card max-w-2xl w-full p-8 rounded-xl border border-white/10">
          <div className="flex items-center justify-between mb-8 border-b border-white/10 pb-4">
            <h2 className="text-2xl font-cinzel font-bold text-questGold flex items-center gap-2">⚔️ THE OATH</h2>
            <span className="bg-questNeon/20 text-questNeon border border-questNeon/50 px-3 py-1 rounded-full text-sm font-bold">+50 XP</span>
          </div>

          <p className="text-xl mb-8 font-light text-center">Are you registered on India's Electoral Roll, brave hero?</p>

          <div className="space-y-4">
            {choices.map((choice, i) => (
              <button key={i}
                disabled={isAILoading || !!aiResponse}
                className={`w-full bg-black/40 border border-white/20 hover:border-questGold hover:bg-white/5 hover:shadow-[0_0_15px_rgba(255,215,0,0.2)] text-left px-6 py-4 rounded-lg transition-all flex items-center gap-4 disabled:opacity-50 disabled:cursor-not-allowed`}
                onClick={async () => {
                  const prompt = `The user ${userName} from ${userState} answered '${choice.text}' when asked if they're registered on India's Electoral Roll. Respond in 3-4 sentences in epic RPG narrator style. If Yes: celebrate dramatically. If Not Sure: tell them to check at voters.eci.gov.in and encourage them. If No: tell them to visit voters.eci.gov.in to register through the Election Commission of India (ECI) and make it feel urgent and empowering. Keep factual, non-partisan.`;
                  await callOracle(prompt);
                  completeQuest(1, 50);
                }}
              >
                <span className="text-2xl">{choice.icon}</span>
                <span className="font-semibold text-lg">{choice.text}</span>
              </button>
            ))}
          </div>

          {isAILoading && (
            <div className="mt-8">
              <LoadingPanel />
            </div>
          )}

          {aiResponse && !isAILoading && (
            <div className="mt-8 p-6 border border-questGold/50 bg-black/60 rounded-xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1 h-full bg-questGold"></div>
              <p className="text-lg font-inter leading-relaxed text-white/90 pl-4">
                {typedText}
                {typedText.length < aiResponse.length && <span className="inline-block w-2 h-5 bg-questGold ml-1 animate-pulse"></span>}
              </p>

              {typedText.length >= aiResponse.length && (
                <>
                  <div className="mt-6 flex justify-center">
                    <a
                      href="https://voters.eci.gov.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 border-2 border-questGold text-questGold bg-transparent rounded-lg font-bold hover:bg-questGold/10 transition-all duration-300 hover:shadow-[0_0_15px_rgba(255,215,0,0.3)] text-sm"
                    >
                      🔗 Check Your Name → voters.eci.gov.in
                    </a>
                  </div>
                  <div className="mt-4 flex justify-end animate-slide-up">
                    <button onClick={() => navigateTo('questmap')} className="button-gold">RETURN TO MAP</button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        <p className="text-center text-white/30 text-xs mt-8 italic">Civic Quest: The Vote RPG — Turn your vote into an adventure.</p>
      </div>
    );
  }

  // ── QUEST 2: THE SCROLLS ──
  if (currentScreen === 'quest-2') {
    const scrolls = [
      { id: 'dev', icon: '🏗️', title: 'Development & Infrastructure' },
      { id: 'econ', icon: '💼', title: 'Unemployment & Economy' },
      { id: 'farmer', icon: '🌾', title: 'Farmer Issues & MSP' },
      { id: 'edu', icon: '🎓', title: 'Education & Youth' },
      { id: 'unity', icon: '🕌', title: 'Social Harmony & Unity' },
    ];

    return (
      <div className={`min-h-screen pt-20 pb-10 flex flex-col items-center p-6 animate-slide-up ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <HUD />
        <div className="w-full max-w-4xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
            <div>
              <h2 className="text-3xl font-cinzel font-bold text-questGold glow-text-gold mb-1">📜 THE SCROLLS</h2>
              <p className="text-white/70">Seek wisdom from the ancient scrolls of policy.</p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xl font-bold">{issuesExplored.length}/3 <span className="text-sm font-normal text-white/50">Scrolls Read</span></div>
              <div className="w-32 h-2 bg-black/50 mt-2 rounded-full border border-white/20 overflow-hidden">
                <div className="h-full bg-questNeon rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (issuesExplored.length / 3) * 100)}%` }}></div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {scrolls.map(scroll => {
                const isRead = issuesExplored.includes(scroll.title);
                return (
                  <div key={scroll.id}
                    className={`glass-card p-5 rounded-xl cursor-pointer transition-all duration-300 transform hover:-translate-y-1 hover:shadow-lg ${isRead ? 'border-questGold shadow-[0_0_15px_rgba(255,215,0,0.3)]' : 'border-white/10 hover:border-white/30'}`}
                    onClick={async () => {
                      if (isAILoading) return;
                      const prompt = `Explain ${scroll.title} in exactly 3 neutral, factual sentences about how it appears as a key issue in India's election process — what voters are actually deciding. Then add one RPG-flavored closing line (e.g. 'The scroll has spoken, adventurer — form your own view.'). Non-partisan, factual only. Reference real Indian context like MGNREGA, MSP, NEP 2020 where relevant.`;
                      await callOracle(prompt);
                      if (!issuesExplored.includes(scroll.title)) {
                        setIssuesExplored(prev => [...prev, scroll.title]);
                      }
                    }}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-4xl">{scroll.icon}</span>
                      {isRead && <span className="text-questGold text-xl">✅</span>}
                    </div>
                    <h3 className="font-cinzel text-lg font-bold mt-1">{scroll.title}</h3>
                    <p className={`text-xs uppercase mt-1 ${isRead ? 'text-questGold' : 'text-white/50'}`}>{isRead ? '✅ Explored' : 'Tap to reveal knowledge'}</p>
                  </div>
                );
              })}
            </div>

            <div className="glass-card rounded-xl p-6 border-questNeon/30 min-h-[300px] flex flex-col items-center justify-center relative">
              {!isAILoading && !aiResponse && (
                <div className="text-white/40 italic flex flex-col items-center text-center">
                  <span className="opacity-50 text-5xl mb-4">📜</span>
                  <p>Select a scroll to reveal its wisdom.</p>
                </div>
              )}
              {isAILoading && (
                <div className="flex flex-col items-center">
                  <div className="arcane-spinner mb-4"></div>
                  <p className="text-questNeon font-cinzel text-sm">{LOADING_MESSAGES[loadingMessageIdx]}</p>
                </div>
              )}
              {aiResponse && !isAILoading && (
                <p className="text-lg leading-relaxed text-left w-full text-white/90 font-inter">
                  {typedText}
                  {typedText.length < aiResponse.length && <span className="inline-block w-2 h-5 bg-questNeon ml-1 animate-pulse"></span>}
                </p>
              )}
            </div>
          </div>

          {issuesExplored.length >= 3 && (
            <div className="mt-10 flex justify-center animate-slide-up">
              <button onClick={() => { completeQuest(2, 60); navigateTo('questmap'); }} className="button-gold px-12 py-4 text-lg">
                ✨ WISDOM ATTAINED — RETURN TO MAP
              </button>
            </div>
          )}
        </div>
        <p className="text-center text-white/30 text-xs mt-8 italic">Civic Quest: The Vote RPG — Turn your vote into an adventure.</p>
      </div>
    );
  }

  // ── QUEST 3: THE COUNCIL ──
  if (currentScreen === 'quest-3') {
    const getRarityColor = (r) => {
      const rl = (r || '').toLowerCase();
      if (rl.includes('legendary')) return { gradient: 'from-yellow-500 to-yellow-700', border: 'border-yellow-400', text: 'text-yellow-300', glow: 'shadow-[0_0_20px_rgba(234,179,8,0.4)]' };
      if (rl.includes('epic')) return { gradient: 'from-purple-600 to-purple-800', border: 'border-purple-400', text: 'text-purple-300', glow: 'shadow-[0_0_20px_rgba(168,85,247,0.4)]' };
      if (rl.includes('rare')) return { gradient: 'from-blue-500 to-blue-700', border: 'border-blue-400', text: 'text-blue-300', glow: 'shadow-[0_0_20px_rgba(59,130,246,0.4)]' };
      return { gradient: 'from-gray-500 to-gray-700', border: 'border-gray-400', text: 'text-gray-300', glow: 'shadow-[0_0_10px_rgba(156,163,175,0.3)]' };
    };

    return (
      <div className={`min-h-screen pt-20 pb-10 flex flex-col items-center p-6 animate-slide-up ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <HUD />
        <div className="max-w-6xl w-full text-center mb-8">
          <h2 className="text-3xl font-cinzel font-bold text-questGold mb-2 glow-text-gold">🗺️ THE COUNCIL</h2>
          <p className="text-lg text-white/70">Know the powerful figures who shape your world.</p>
        </div>

        {isAILoading || councilCards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="arcane-spinner mb-6"></div>
            <p className="font-cinzel text-questNeon text-xl animate-pulse">Summoning the Council of {userState}...</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap justify-center gap-6 w-full max-w-6xl">
              {councilCards.map((card, i) => {
                const rarity = getRarityColor(card.rarity);
                return (
                  <div key={i} className={`relative glass-card w-64 rounded-xl overflow-hidden hover:-translate-y-2 transition-all duration-300 border-2 ${rarity.border} ${rarity.glow} cursor-default group`}>
                    <div className={`h-20 bg-gradient-to-br ${rarity.gradient} opacity-90 flex items-center justify-center`}>
                      <span className="font-cinzel text-white/90 border border-white/20 px-3 py-1 bg-black/40 text-xs rounded-full uppercase tracking-wider font-bold">{card.rarity}</span>
                    </div>
                    <div className="p-5 pt-10 bg-gradient-to-b from-black/80 to-questNavy relative">
                      <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-14 h-14 bg-black border-2 border-white/30 rounded-full flex items-center justify-center text-2xl shadow-lg">
                        👥
                      </div>
                      <h3 className="text-lg font-cinzel font-bold text-center mb-3 min-h-[48px] flex items-center justify-center">{card.role}</h3>
                      <div className="space-y-3 font-inter text-sm">
                        <div>
                          <span className="font-bold text-questGold/80 text-xs uppercase block mb-0.5">Power</span>
                          <p className="text-white/80 leading-snug">{card.power}</p>
                        </div>
                        <div>
                          <span className="font-bold text-questNeon/80 text-xs uppercase block mb-0.5">Impact</span>
                          <p className="text-white/80 leading-snug">{card.impact}</p>
                        </div>
                      </div>
                    </div>
                    <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
                  </div>
                );
              })}
            </div>

            <div className="mt-12">
              <button
                onClick={() => { completeQuest(3, 70); navigateTo('questmap'); }}
                className="button-gold text-lg px-10 py-4"
              >
                ⚔️ COUNCIL ACKNOWLEDGED — PROCEED
              </button>
            </div>
          </>
        )}
        <p className="text-center text-white/30 text-xs mt-8 italic">Civic Quest: The Vote RPG — Turn your vote into an adventure.</p>
      </div>
    );
  }

  // ── QUEST 4: THE TRIAL ──
  if (currentScreen === 'quest-4') {
    const handleVoteClick = (category, choice) => {
      setMockBallotChoices(prev => ({ ...prev, [category]: choice }));
    };

    const allVoted = mockBallotChoices.LokSabha && mockBallotChoices.Proposal;

    return (
      <div className={`min-h-screen pt-20 pb-10 flex flex-col lg:flex-row items-stretch p-6 gap-6 animate-slide-up max-w-7xl mx-auto ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <HUD />

        {/* Ballot Card */}
        <div className="flex-1 bg-stone-100/95 backdrop-blur-md rounded-xl text-black p-6 md:p-8 shadow-2xl relative overflow-hidden">
          <div className="border-b-4 border-black mb-6 pb-3 text-center">
            <h2 className="text-2xl md:text-3xl font-serif font-black uppercase tracking-tighter">Official Practice Ballot</h2>
            <p className="font-sans font-bold text-sm mt-1">ELECTION COMMISSION OF INDIA — LOK SABHA GENERAL ELECTION</p>
            <p className="font-sans text-xs mt-1 opacity-70">{(userState || 'YOUR STATE').toUpperCase()} CONSTITUENCY</p>
            <div className="h-1 w-full bg-black mt-2"></div>
            <div className="h-0.5 w-full bg-black mt-1"></div>
          </div>

          <div className="space-y-6 max-h-[55vh] overflow-y-auto pr-2">
            {/* Lok Sabha Seat */}
            <div>
              <div className="bg-black text-white p-2 font-bold uppercase tracking-wider mb-2 text-sm">Lok Sabha — Member of Parliament</div>
              <p className="text-sm italic mb-2 opacity-70">Vote for One (1)</p>
              <div className="space-y-2">
                {[
                  'Priya Sharma - Vikas Dal (Focus on infrastructure, digital India & economic reform)',
                  'Arjun Patel - Jan Shakti Party (Focus on farmer welfare, MSP guarantee & rural development)',
                  'Meera Devi - Rashtriya Morcha (Focus on education reform, youth employment & social justice)'
                ].map((c, i) => {
                  const name = c.split(' - ')[0];
                  return (
                    <label key={i} className={`flex items-start gap-3 p-3 border-2 rounded cursor-pointer transition-all ${mockBallotChoices.LokSabha === name ? 'border-black bg-yellow-50' : 'border-transparent hover:border-black/20'}`}>
                      <input type="radio" name="loksabha" className="mt-1 w-5 h-5 accent-black" onChange={() => handleVoteClick('LokSabha', name)} checked={mockBallotChoices.LokSabha === name} />
                      <span className="font-serif font-bold">{c}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* State Proposal */}
            <div>
              <div className="bg-black text-white p-2 font-bold uppercase tracking-wider mb-2 text-sm">State Proposal</div>
              <p className="font-bold mb-1">Proposal 7: District Hospital Expansion Fund</p>
              <p className="text-sm mb-3 opacity-70">Allocates ₹500 crore from the state health budget over 5 years to expand and modernize district-level hospitals, adding 10,000 new beds and 50 ICU units across rural and semi-urban areas.</p>
              <div className="flex gap-3">
                {['FOR Proposal 7', 'AGAINST Proposal 7'].map((c, i) => (
                  <label key={i} className={`flex-1 flex items-center justify-center gap-2 border-2 p-3 cursor-pointer font-bold text-sm transition-all rounded ${mockBallotChoices.Proposal === c ? 'border-black bg-yellow-50' : 'border-black/40 hover:bg-black/5'}`}>
                    <input type="radio" name="prop" className="w-5 h-5 accent-black" onChange={() => handleVoteClick('Proposal', c)} checked={mockBallotChoices.Proposal === c} />
                    {c.split(' ')[0]}
                  </label>
                ))}
              </div>
            </div>
          </div>

          {allVoted && !aiResponse && !isAILoading && (
            <div className="mt-6 pt-4 border-t-2 border-black/20 text-center animate-slide-up">
              <button
                className="bg-black text-white font-bold text-lg py-4 px-12 rounded hover:bg-gray-800 transition-all shadow-lg hover:shadow-xl hover:scale-105"
                onClick={async () => {
                  const p = `The voter ${userName} from ${userState} cast these votes on their Indian practice ballot: Lok Sabha MP: ${mockBallotChoices.LokSabha}, State Proposal: ${mockBallotChoices.Proposal}. Write a dramatic 3-sentence RPG narrator response celebrating that they practiced voting on an Indian Lok Sabha ballot — do NOT comment on whether their choices were good or bad, just celebrate the act of participating in the world's largest democracy. End with a line about being ready for the real Polling Day.`;
                  await callOracle(p);
                  completeQuest(4, 80);
                }}
              >
                🗳️ CAST YOUR VOTE
              </button>
            </div>
          )}
        </div>

        {/* AI Narrator Panel */}
        <div className="flex-1 glass-card rounded-xl p-8 border-questNeon/30 flex flex-col items-center justify-center min-h-[400px] lg:sticky lg:top-24 lg:self-start">
          <h3 className="text-2xl font-cinzel text-questNeon mb-6 font-bold tracking-wider glow-text-purple">THE NARRATOR</h3>

          {!isAILoading && !aiResponse && (
            <div className="text-white/40 text-center">
              <span className="text-6xl block mb-4 opacity-40">⚖️</span>
              <p className="text-lg">The ballot stands before you.</p>
              <p className="mt-2 text-sm italic">Make your selections upon the parchment to proceed.</p>
            </div>
          )}

          {isAILoading && (
            <div className="flex flex-col items-center">
              <div className="arcane-spinner mb-4"></div>
              <p className="text-questNeon font-cinzel tracking-widest text-sm">{LOADING_MESSAGES[loadingMessageIdx]}</p>
            </div>
          )}

          {aiResponse && !isAILoading && (
            <div className="w-full">
              <p className="text-lg leading-relaxed text-white font-inter bg-black/40 p-6 rounded-lg border-l-4 border-questNeon shadow-[0_0_20px_rgba(168,85,247,0.15)]">
                {typedText}
                {typedText.length < aiResponse.length && <span className="inline-block w-2 h-5 bg-questNeon ml-1 animate-pulse"></span>}
              </p>
              {typedText.length >= aiResponse.length && (
                <div className="mt-8 text-center animate-slide-up">
                  <button onClick={() => navigateTo('questmap')} className="button-gold">RETURN TO MAP</button>
                </div>
              )}
            </div>
          )}
        </div>
      <p className="text-center text-white/30 text-xs mt-8 italic">Civic Quest: The Vote RPG — Turn your vote into an adventure.</p>
      </div>
    );
  }

  // ── QUEST 5: THE CORONATION ──
  if (currentScreen === 'quest-5') {
    const questions = [
      { id: 'q1', text: 'Do you know your nearest polling booth location?' },
      { id: 'q2', text: 'Do you have your Voter ID (EPIC card) or Aadhaar card ready?' },
      { id: 'q3', text: 'Have you checked your name on the Electoral Roll at voters.eci.gov.in?' },
      { id: 'q4', text: 'Do you know the voting steps inside the polling booth?' },
      { id: 'q5', text: 'Do you know the Voter Helpline number (1950) for any help?' }
    ];

    const toggleAnswer = (id, val) => {
      setReadinessAnswers(prev => ({ ...prev, [id]: val }));
    };

    const answeredAll = questions.every(q => readinessAnswers[q.id] !== undefined);

    return (
      <div className={`min-h-screen pt-20 pb-10 flex flex-col items-center justify-center p-6 animate-slide-up max-w-3xl mx-auto ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <HUD />
        <div className="glass-card w-full p-8 rounded-xl border border-questGold/30 glow-box-gold">
          <h2 className="text-3xl font-cinzel font-bold text-center text-questGold mb-2 glow-text-gold">🏆 THE CORONATION</h2>
          <p className="text-center text-white/70 mb-8 italic">The final test before Polling Day.</p>

          <div className="space-y-4 mb-8">
            {questions.map((q) => (
              <div key={q.id} className="bg-black/50 border border-white/10 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all">
                <span className="text-base sm:text-lg flex-1">{q.text}</span>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => toggleAnswer(q.id, 'Yes')} className={`px-5 py-2 rounded font-bold transition-all duration-300 ${readinessAnswers[q.id] === 'Yes' ? 'bg-questGold text-black shadow-[0_0_10px_rgba(255,215,0,0.5)]' : 'bg-black border border-white/20 text-white/50 hover:border-white/40'}`}>YES</button>
                  <button onClick={() => toggleAnswer(q.id, 'No')} className={`px-5 py-2 rounded font-bold transition-all duration-300 ${readinessAnswers[q.id] === 'No' ? 'bg-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'bg-black border border-white/20 text-white/50 hover:border-white/40'}`}>NO</button>
                </div>
              </div>
            ))}
          </div>

          {answeredAll && !aiResponse && !isAILoading && (
            <button
              className="button-gold w-full py-4 text-xl"
              onClick={async () => {
                const answersList = questions.map(q => `${q.text}: ${readinessAnswers[q.id]}`).join(', ');
                const prompt = `Voter ${userName} from ${userState} answered these Indian Election Day readiness questions: ${answersList}. Write a personalized 'Election Day Battle Briefing' in epic RPG style — 4 sentences. For each 'No' answer give one specific fix using real Indian resources: voters.eci.gov.in, Voter Helpline 1950, or the Voter Helpline App. Non-partisan, factual. End with an epic send-off line.`;
                await callOracle(prompt);
                completeQuest(5, 100);
              }}
            >
              ⚔️ REQUEST BATTLE BRIEFING
            </button>
          )}

          {isAILoading && (
            <div className="mt-6">
              <LoadingPanel message="Preparing your Battle Briefing..." />
            </div>
          )}

          {aiResponse && !isAILoading && (
            <div className="mt-8 bg-questNavy/80 border-2 border-questGold/50 rounded-xl p-6 relative overflow-hidden">
              <div className="absolute top-2 right-4 opacity-15 text-6xl pointer-events-none">⚔️</div>
              <h4 className="font-cinzel text-questGold border-b border-questGold/30 inline-block pb-1 mb-4 font-bold text-lg">BATTLE BRIEFING</h4>
              <p className="text-lg leading-relaxed text-white relative z-10 font-inter font-medium">
                {typedText}
                {typedText.length < aiResponse.length && <span className="inline-block w-2 h-5 bg-questGold ml-1 animate-pulse"></span>}
              </p>
              {typedText.length >= aiResponse.length && (
                <div className="mt-8 text-center animate-slide-up relative z-10">
                  <button onClick={() => navigateTo('questmap')} className="button-gold animate-pulse shadow-[0_0_30px_rgba(255,215,0,0.6)]">🏆 PROCEED TO DESTINY</button>
                </div>
              )}
            </div>
          )}
        <p className="text-center text-white/30 text-xs mt-8 italic">Civic Quest: The Vote RPG — Turn your vote into an adventure.</p>
        </div>
      </div>
    );
  }

  // ── VICTORY SCREEN ──
  if (currentScreen === 'victory') {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-4 py-12 relative overflow-hidden ${transitionPhase === 'out' ? 'screen-fade-out' : ''} ${transitionPhase === 'in' ? 'screen-fade-in' : ''}`}>
        <Confetti />
        <Particles />
        {/* Radiating glow */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-yellow-500/10 rounded-full blur-[120px] pointer-events-none z-0 animate-pulse"></div>

        <style dangerouslySetInnerHTML={{ __html: `
          @keyframes bounce-in {
            0% { transform: scale(0); opacity: 0; }
            50% { transform: scale(1.25); opacity: 1; }
            70% { transform: scale(0.9); }
            100% { transform: scale(1); opacity: 1; }
          }
        ` }} />

        <div className="glass-card max-w-4xl w-full p-8 md:p-12 rounded-2xl border-2 border-questGold glow-box-gold z-10 text-center bg-black/60 backdrop-blur-xl animate-slide-up">

          <div className="inline-block" style={{ transform: 'scale(0)', animation: 'bounce-in 1s cubic-bezier(0.175,0.885,0.32,1.275) 0.3s forwards' }}>
            <span className="text-7xl md:text-8xl drop-shadow-[0_0_20px_rgba(255,215,0,0.8)]">🏆</span>
          </div>

          <h1 className="mt-6 text-4xl md:text-6xl font-black font-cinzel text-transparent bg-clip-text bg-gradient-to-br from-yellow-200 via-questGold to-yellow-600 tracking-wider">
            CIVIC CHAMPION
          </h1>
          <h2 className="mt-2 text-2xl md:text-3xl font-cinzel text-questNeon/90 tracking-wide" style={{ textShadow: '0 0 20px rgba(168,85,247,0.4)' }}>
            THE VOTE RPG HERO
          </h2>

          <h3 className="mt-4 text-xl font-cinzel text-white/90 glow-text-gold">
            {heroTitle || userName}
          </h3>
          <p className="mt-2 text-white/60 italic text-sm">You turned your vote into an adventure. 🗳️⚔️</p>

          {/* XP Bar */}
          <div className="mt-8 flex justify-center">
            <div className="w-72 h-8 bg-black/50 border border-white/20 rounded-full overflow-hidden relative">
              <div className="absolute inset-0 bg-gradient-to-r from-questGold to-yellow-400 xp-bar-fill" style={{ width: `${Math.min(100, (totalXP / 420) * 100)}%` }}></div>
              <div className="absolute inset-0 flex items-center justify-center font-bold text-black font-cinzel z-10">
                {totalXP} / 420 XP
              </div>
            </div>
          </div>

          {/* Achievement badges */}
          <div className="mt-8 flex justify-center gap-4 flex-wrap">
            {[
              { icon: '⚔️', label: 'The Oath' },
              { icon: '📜', label: 'The Scrolls' },
              { icon: '🗺️', label: 'The Council' },
              { icon: '🧪', label: 'The Trial' },
              { icon: '🏆', label: 'Champion' }
            ].map((badge, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <div className="w-14 h-14 bg-black/50 border border-questGold/50 rounded-full flex items-center justify-center text-2xl shadow-[0_0_15px_rgba(255,215,0,0.3)] animate-bounce" style={{ animationDelay: `${i * 0.15}s` }}>
                  {badge.icon}
                </div>
                <span className="text-xs text-white/50 font-cinzel">{badge.label}</span>
              </div>
            ))}
          </div>

          {/* Voter Chronicle Scroll */}
          <div className="mt-10 bg-[#FDFBF7] p-8 md:p-10 rounded-lg shadow-inner border border-stone-300 relative mx-auto max-w-2xl text-left" style={{ transform: 'rotate(0.5deg)' }}>
            <h3 className="font-cinzel text-xl md:text-2xl text-stone-800 text-center mb-6 font-bold uppercase tracking-widest border-b-2 border-stone-300 pb-4">The Civic Quest Chronicle</h3>

            {isAILoading || !voterChronicle ? (
              <div className="flex flex-col items-center justify-center py-8 text-stone-500">
                <div className="w-12 h-12 border-3 border-stone-300 border-t-stone-700 rounded-full animate-spin mb-4"></div>
                <p className="font-serif italic animate-pulse">The scribes are recording your legend...</p>
              </div>
            ) : (
              <p className="font-serif text-lg text-stone-800 leading-loose italic tracking-wide">
                {voterChronicle}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center items-center relative z-20">
            <button
              onClick={() => {
                if (voterChronicle) {
                  navigator.clipboard.writeText(voterChronicle).then(() => {
                    setCopySuccess(true);
                    setTimeout(() => setCopySuccess(false), 2000);
                  });
                }
              }}
              className="bg-white/10 hover:bg-white/20 border border-white/30 text-white font-bold py-3 px-8 rounded transition-all hover:scale-105 w-full sm:w-auto"
            >
              {copySuccess ? '✓ Copied!' : '📋 COPY MY CIVIC STORY'}
            </button>

            <button
              onClick={() => {
                localStorage.removeItem('civicquest_save');
                window.location.reload();
              }}
              className="text-white/50 hover:text-white underline text-sm transition-colors"
            >
              🔄 RESTART THE QUEST
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Fallback — should never reach here
  return (
    <div className="min-h-screen flex items-center justify-center text-white">
      <div className="text-center">
        <p className="text-2xl mb-4">Lost in the void...</p>
        <button onClick={() => navigateTo('hero')} className="button-gold">Return to Start</button>
      </div>
    </div>
  );
}
