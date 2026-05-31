import { motion, AnimatePresence } from "motion/react";
import { 
  Shield, 
  Layers, 
  Zap, 
  BarChart3, 
  Target, 
  ChevronRight, 
  Menu, 
  X, 
  ArrowRight,
  Dices,
  Eye,
  TrendingUp,
  CheckCircle2,
  RotateCcw,
  Plus,
  Minus,
  Info,
  Trophy,
  AlertCircle,
  Wallet,
  Clock,
  Timer,
  FastForward,
  Activity
} from "lucide-react";
import { useState, useEffect, useCallback, useMemo, useRef, forwardRef } from "react";

// --- Types & Constants ---

type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';

interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  value: number;
  hidden?: boolean;
}

interface Hand {
  id: string;
  cards: Card[];
  status: 'active' | 'standing' | 'busted' | 'doubled' | 'blackjack' | 'settled';
  result?: 'win' | 'lose' | 'push' | 'blackjack';
  feedback?: string;
  isSplit?: boolean;
  bet: number;
  timing: {
    startTime?: number;
    totalTime: number;
    decisions: number;
  };
}

type GameState = 'idle' | 'betting' | 'dealing' | 'playing' | 'dealerTurn' | 'settled';

const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

// --- Utilities ---

const createShoe = (deckCount: number): Card[] => {
  const shoe: Card[] = [];
  for (let d = 0; d < deckCount; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        let value = parseInt(rank);
        if (['J', 'Q', 'K'].includes(rank)) value = 10;
        if (rank === 'A') value = 11;
        // Unique ID per physical card instance
        shoe.push({ 
          id: `d${d}-${rank}-${suit}-${Math.random().toString(36).slice(2)}`,
          suit, 
          rank, 
          value 
        });
      }
    }
  }
  return shoe;
};

const shuffle = (array: Card[]) => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const calculateHandValue = (cards: Card[]) => {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    total += card.value;
    if (card.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
};

const isSoft = (cards: Card[]) => {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    total += card.value;
    if (card.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return aces > 0;
};

const getHiLoValue = (card: Card) => {
  const r = card.rank;
  if (['2', '3', '4', '5', '6'].includes(r)) return 1;
  if (['7', '8', '9'].includes(r)) return 0;
  return -1;
};

interface StrategyResult {
  recommendation: string;
  explanation: string;
  type: 'Hard' | 'Soft' | 'Pair';
}

const getBasicStrategy = (playerHand: Card[], dealerUpcard: Card, canDouble: boolean, canSplit: boolean): StrategyResult => {
  const pVal = calculateHandValue(playerHand);
  const dVal = dealerUpcard.value;
  const soft = isSoft(playerHand);
  const isPair = playerHand.length === 2 && playerHand[0].rank === playerHand[1].rank;

  // Pairs
  if (isPair && canSplit) {
    const rank = playerHand[0].rank;
    const type = 'Pair';
    if (rank === 'A' || rank === '8') return { recommendation: 'P', explanation: `Always split ${rank}s.`, type };
    if (rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K') return { recommendation: 'S', explanation: `Never split 10-value cards.`, type };
    if (rank === '9') {
      const rec = [2, 3, 4, 5, 6, 8, 9].includes(dVal) ? 'P' : 'S';
      return { recommendation: rec, explanation: rec === 'P' ? `Split 9s vs dealer ${dVal}.` : `Stand on 9s vs dealer ${dVal}.`, type };
    }
    if (rank === '7') {
      const rec = dVal <= 7 ? 'P' : 'H';
      return { recommendation: rec, explanation: rec === 'P' ? `Split 7s vs dealer ${dVal}.` : `Hit 7s vs dealer ${dVal}.`, type };
    }
    if (rank === '6') {
      const rec = dVal <= 6 ? 'P' : 'H';
      return { recommendation: rec, explanation: rec === 'P' ? `Split 6s vs dealer ${dVal}.` : `Hit 6s vs dealer ${dVal}.`, type };
    }
    if (rank === '5') {
      const rec = dVal <= 9 ? (canDouble ? 'D' : 'H') : 'H';
      return { recommendation: rec, explanation: rec === 'D' ? `Double 5s vs dealer ${dVal}.` : `Hit 5s vs dealer ${dVal}.`, type };
    }
    if (rank === '4') {
      const rec = [5, 6].includes(dVal) ? 'P' : 'H';
      return { recommendation: rec, explanation: rec === 'P' ? `Split 4s vs dealer ${dVal}.` : `Hit 4s vs dealer ${dVal}.`, type };
    }
    if (rank === '3' || rank === '2') {
      const rec = dVal <= 7 ? 'P' : 'H';
      return { recommendation: rec, explanation: rec === 'P' ? `Split ${rank}s vs dealer ${dVal}.` : `Hit ${rank}s vs dealer ${dVal}.`, type };
    }
  }

  // Soft Totals
  if (soft) {
    const type = 'Soft';
    if (pVal >= 20) return { recommendation: 'S', explanation: `Always stand on soft ${pVal}.`, type };
    if (pVal === 19) {
      const rec = dVal === 6 ? (canDouble ? 'DS' : 'S') : 'S';
      return { recommendation: rec, explanation: rec === 'DS' ? `Double soft 19 vs dealer 6.` : `Stand on soft 19 vs dealer ${dVal}.`, type };
    }
    if (pVal === 18) {
      if (dVal <= 6) return { recommendation: canDouble ? 'DS' : 'S', explanation: `Double soft 18 vs dealer ${dVal}.`, type };
      if (dVal === 7 || dVal === 8) return { recommendation: 'S', explanation: `Stand on soft 18 vs dealer ${dVal}.`, type };
      return { recommendation: 'H', explanation: `Hit soft 18 vs dealer ${dVal}.`, type };
    }
    if (pVal === 17) return { recommendation: [3, 4, 5, 6].includes(dVal) ? (canDouble ? 'D' : 'H') : 'H', explanation: `Hit soft 17 vs dealer ${dVal} (Double if 3-6).`, type };
    if (pVal === 16 || pVal === 15) return { recommendation: [4, 5, 6].includes(dVal) ? (canDouble ? 'D' : 'H') : 'H', explanation: `Hit soft ${pVal} vs dealer ${dVal} (Double if 4-6).`, type };
    if (pVal === 14 || pVal === 13) return { recommendation: [5, 6].includes(dVal) ? (canDouble ? 'D' : 'H') : 'H', explanation: `Hit soft ${pVal} vs dealer ${dVal} (Double if 5-6).`, type };
  }

  // Hard Totals
  const type = 'Hard';
  if (pVal >= 17) return { recommendation: 'S', explanation: `Stand on hard ${pVal}.`, type };
  if (pVal >= 13 && pVal <= 16) {
    const rec = dVal <= 6 ? 'S' : 'H';
    return { recommendation: rec, explanation: rec === 'S' ? `Stand on hard ${pVal} vs dealer ${dVal}.` : `Hit hard ${pVal} vs dealer ${dVal}.`, type };
  }
  if (pVal === 12) {
    const rec = [4, 5, 6].includes(dVal) ? 'S' : 'H';
    return { recommendation: rec, explanation: rec === 'S' ? `Stand on hard 12 vs dealer ${dVal}.` : `Hit hard 12 vs dealer ${dVal}.`, type };
  }
  if (pVal === 11) return { recommendation: canDouble ? 'D' : 'H', explanation: `Double hard 11 vs dealer ${dVal}.`, type };
  if (pVal === 10) return { recommendation: dVal <= 9 ? (canDouble ? 'D' : 'H') : 'H', explanation: `Double hard 10 vs dealer ${dVal}.`, type };
  if (pVal === 9) return { recommendation: [3, 4, 5, 6].includes(dVal) ? (canDouble ? 'D' : 'H') : 'H', explanation: `Double hard 9 vs dealer ${dVal}.`, type };
  return { recommendation: 'H', explanation: `Hit hard ${pVal} vs dealer ${dVal}.`, type };
};

// --- Components ---

const CardUI = ({ card, index }: { card: Card; index: number; key?: string }) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const suitIcon = {
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
    spades: '♠'
  }[card.suit];

  if (card.hidden) {
    return (
      <motion.div
        initial={{ rotateY: 180, opacity: 0 }}
        animate={{ rotateY: 0, opacity: 1 }}
        className="w-14 h-20 sm:w-16 sm:h-24 md:w-20 md:h-28 bg-neutral-800 border-2 border-neutral-700 rounded-lg flex items-center justify-center shadow-xl"
      >
        <div className="w-full h-full border-4 border-neutral-900/50 rounded-md flex items-center justify-center">
          <Shield className="w-8 h-8 text-neutral-700" />
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ y: 50, opacity: 0, scale: 0.8 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.1 }}
      className="w-14 h-20 sm:w-16 sm:h-24 md:w-20 md:h-28 bg-white border-2 border-neutral-200 rounded-lg flex flex-col justify-between p-1.5 sm:p-2 shadow-xl relative overflow-hidden"
    >
      <div className={`text-sm font-bold leading-none ${isRed ? 'text-red-600' : 'text-black'}`}>
        {card.rank}<br />{suitIcon}
      </div>
      <div className={`text-2xl self-center ${isRed ? 'text-red-600' : 'text-black'}`}>
        {suitIcon}
      </div>
      <div className={`text-sm font-bold leading-none self-end rotate-180 ${isRed ? 'text-red-600' : 'text-black'}`}>
        {card.rank}<br />{suitIcon}
      </div>
    </motion.div>
  );
};

const RoundSummary = ({ 
  hands, 
  dealerHand, 
  onNextRound,
  onClose
}: { 
  hands: Hand[]; 
  dealerHand: Card[]; 
  onNextRound: () => void;
  onClose: () => void;
}) => {
  const dealerValue = calculateHandValue(dealerHand);
  
  return (
    <div 
      className="fixed inset-0 z-[100] flex justify-center p-4 bg-black/40 backdrop-blur-[2px] overflow-y-auto pt-20 sm:pt-32"
      onClick={onClose}
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: -20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: -20 }}
        className="w-full max-w-2xl glass p-6 rounded-xl border border-white/10 shadow-2xl flex flex-col items-center gap-6 h-fit relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 hover:bg-white/10 rounded-full transition-colors text-neutral-500 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 text-accent mb-2">
          <Trophy className="w-5 h-5" />
          <h3 className="text-lg font-display font-bold uppercase tracking-widest">Round Summary</h3>
        </div>

        {/* Dealer Hand Section */}
        <div className="w-full flex flex-col items-center gap-2 pb-4 border-b border-white/5">
          <div className="text-[10px] text-neutral-500 uppercase font-bold tracking-wider">
            Dealer Hand ({dealerValue})
          </div>
          <div className="flex -space-x-3">
            {dealerHand.map(c => (
              <div key={c.id} className="w-8 h-12 bg-white border border-neutral-200 rounded-sm flex flex-col items-center justify-center text-xs font-bold text-black shadow-sm relative overflow-hidden">
                <span className="leading-none">{c.rank}</span>
                <span className={`text-[10px] ${c.suit === 'hearts' || c.suit === 'diamonds' ? 'text-red-600' : 'text-black'}`}>
                  {c.suit === 'hearts' ? '♥' : c.suit === 'diamonds' ? '♦' : c.suit === 'clubs' ? '♣' : '♠'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Player Hands Section */}
        <div
          className={`w-full ${
            hands.length === 1
              ? 'max-w-[20vh] flex justify-center items-center'
              : 'grid grid-cols-2 md:grid-cols-3'
          } gap-3 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar`}
        >
          {hands.map((hand, i) => {
            const payout =
              hand.result === 'win'
                ? hand.bet * 2
                : hand.result === 'blackjack'
                ? Math.floor(hand.bet * 2.5)
                : hand.result === 'push'
                ? hand.bet
                : 0;

            return (
              <div
                key={hand.id}
                className={`glass p-3 rounded-lg border border-white/5 flex flex-col gap-2 ${
                  hands.length === 1 ? 'w-full max-w-[260px]' : ''
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-neutral-500 uppercase font-bold tracking-wider">
                    Hand {i + 1}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm ${
                      hand.result === 'win' || hand.result === 'blackjack'
                        ? 'bg-accent/20 text-accent'
                        : hand.result === 'push'
                        ? 'bg-neutral-500/20 text-neutral-400'
                        : 'bg-red-500/20 text-red-400'
                    }`}
                  >
                    {hand.result === 'blackjack' ? 'BJ' : hand.result}
                  </span>
                </div>

                <div className="flex justify-between items-end">
                  <div className="flex -space-x-3">
                    {hand.cards.map(c => (
                      <div
                        key={c.id}
                        className="w-7 h-10 bg-white border border-neutral-200 rounded-sm flex flex-col items-center justify-center text-[10px] font-bold text-black shadow-sm relative overflow-hidden"
                      >
                        <span className="leading-none">{c.rank}</span>
                        <span
                          className={`text-[8px] ${
                            c.suit === 'hearts' || c.suit === 'diamonds'
                              ? 'text-red-600'
                              : 'text-black'
                          }`}
                        >
                          {c.suit === 'hearts'
                            ? '♥'
                            : c.suit === 'diamonds'
                            ? '♦'
                            : c.suit === 'clubs'
                            ? '♣'
                            : '♠'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="text-right">
                    <div className="text-[8px] text-neutral-500 uppercase font-bold">
                      Payout
                    </div>
                    <div
                      className={`text-sm font-display font-bold ${
                        payout > hand.bet
                          ? 'text-accent'
                          : payout === hand.bet
                          ? 'text-white'
                          : 'text-neutral-500'
                      }`}
                    >
                      ${payout}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button 
          onClick={onNextRound}
          className="w-full max-w-xs py-4 bg-accent text-black font-bold rounded-sm hover:bg-accent/90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-accent/20 mt-2"
        >
          Next Round <ArrowRight className="w-5 h-5" />
        </button>
      </motion.div>
    </div>
  );
};

const HandUI = forwardRef<HTMLDivElement, { 
  hand: Hand | Card[]; 
  isDealer?: boolean; 
  isActive?: boolean; 
  onAction?: (action: 'H' | 'S' | 'D' | 'P') => void; 
  canAction?: { H: boolean; S: boolean; D: boolean; P: boolean }; 
  onShowInfo?: () => void; 
}>(({ 
  hand, 
  isDealer, 
  isActive, 
  onAction, 
  canAction,
  onShowInfo
}, ref) => {
  const cards = Array.isArray(hand) ? hand : hand.cards;
  const value = calculateHandValue(cards.filter(c => !c.hidden));
  const result = Array.isArray(hand) ? null : hand.result;
  const feedback = Array.isArray(hand) ? null : hand.feedback;
  const bet = Array.isArray(hand) ? null : hand.bet;
  const timing = Array.isArray(hand) ? null : hand.timing;

  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (isActive && timing?.startTime) {
      const interval = setInterval(() => {
        setElapsed((Date.now() - timing.startTime!) / 1000);
      }, 100);
      return () => clearInterval(interval);
    } else {
      setElapsed(0);
    }
  }, [isActive, timing?.startTime]);

  return (
    <div ref={ref} className={`flex flex-col items-center gap-2 sm:gap-4 p-2 sm:p-4 rounded-xl transition-all duration-500 scroll-mt-24 ${isActive ? 'bg-accent/5 ring-1 ring-accent/30 scale-105 sm:scale-110 z-10' : ''}`}>
      <div className="flex -space-x-10 sm:-space-x-8 md:-space-x-10 mb-2">
        {cards.map((card, i) => (
          <CardUI key={card.id} card={card} index={i} />
        ))}
      </div>
      
      <div className="flex flex-col items-center gap-1">
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">
            {isDealer ? 'Dealer' : 'Player'}
          </span>
          <span className={`text-lg font-mono font-bold ${value > 21 ? 'text-red-500' : 'text-white'}`}>
            {value}
          </span>
        </div>

        {bet !== null && (
          <div className="flex items-center gap-1 text-accent font-mono text-[10px] font-bold">
            <Wallet className="w-3 h-3" /> {bet === 0 ? 'FREE' : `$${bet}`}
          </div>
        )}

        {isActive && timing?.startTime && (
          <div className="flex items-center gap-1 text-neutral-500 font-mono text-[10px]">
            <Clock className="w-3 h-3" /> {elapsed.toFixed(1)}s
          </div>
        )}
        
        {feedback && (
          <motion.span 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm ${
              feedback === 'Correct Play' ? 'bg-accent/20 text-accent' : 'bg-red-500/20 text-red-400'
            }`}
          >
            {feedback}
          </motion.span>
        )}

        {result && (
          <span className={`text-xs font-bold uppercase tracking-tighter ${
            result === 'win' || result === 'blackjack' ? 'text-accent' : result === 'push' ? 'text-neutral-400' : 'text-red-500'
          }`}>
            {result === 'blackjack' ? 'BJ' : result}
          </span>
        )}
      </div>

      {!isDealer && isActive && onAction && canAction && (
        <div className="flex flex-col gap-2 mt-2">
          {/* Row 1: Hit + Stand */}
          <div className="flex gap-2 justify-center">
            <button 
              onClick={() => onAction('H')} 
              disabled={!canAction.H}
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-xs font-bold hover:bg-white hover:text-accent transition-all disabled:opacity-30"
            >
              H
            </button>
            <button 
              onClick={() => onAction('S')} 
              disabled={!canAction.S}
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-xs font-bold hover:bg-white hover:text-accent transition-all disabled:opacity-30"
            >
              S
            </button>
          </div>

          {/* Row 2: Double, Split, Info */}
          <div className="flex gap-2 justify-center">
            <button 
              onClick={() => onAction('D')} 
              disabled={!canAction.D}
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-xs font-bold hover:bg-white hover:text-accent transition-all disabled:opacity-30"
            >
              D
            </button>
            <button 
              onClick={() => onAction('P')} 
              disabled={!canAction.P}
              className="w-10 h-10 rounded-full glass flex items-center justify-center text-xs font-bold hover:bg-white hover:text-accent transition-all disabled:opacity-30"
            >
              P
            </button>
            <button 
              onClick={onShowInfo} 
              className="w-10 h-10 rounded-full bg-accent/10 border border-accent/30 flex items-center justify-center text-accent hover:bg-accent hover:text-black transition-all"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

// --- Strategy Chart Constants & Helpers ---

const DEALER_COLS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];

const getCellStrategy = (rowType: 'Hard' | 'Soft' | 'Pair', rowLabel: string, dRank: string) => {
  const dCard: Card = { id: 'dummy-d', suit: 'spades', rank: dRank as Rank, value: 0 };
  if (dRank === 'A') dCard.value = 11;
  else if (['10', 'J', 'Q', 'K'].includes(dRank)) dCard.value = 10;
  else dCard.value = parseInt(dRank);

  let pCards: Card[] = [];
  if (rowType === 'Hard') {
    if (rowLabel === '17+') pCards = [{ id: 'p1', suit: 'hearts', rank: '10', value: 10 }, { id: 'p2', suit: 'clubs', rank: '7', value: 7 }];
    else if (rowLabel === '5-8') pCards = [{ id: 'p1', suit: 'hearts', rank: '3', value: 3 }, { id: 'p2', suit: 'clubs', rank: '4', value: 4 }];
    else {
      const v = parseInt(rowLabel);
      if (v === 11) pCards = [{ id: 'p1', suit: 'hearts', rank: '6', value: 6 }, { id: 'p2', suit: 'clubs', rank: '5', value: 5 }];
      else if (v === 10) pCards = [{ id: 'p1', suit: 'hearts', rank: '6', value: 6 }, { id: 'p2', suit: 'clubs', rank: '4', value: 4 }];
      else if (v === 9) pCards = [{ id: 'p1', suit: 'hearts', rank: '5', value: 5 }, { id: 'p2', suit: 'clubs', rank: '4', value: 4 }];
      else pCards = [{ id: 'p1', suit: 'hearts', rank: '10', value: 10 }, { id: 'p2', suit: 'clubs', rank: (v-10).toString() as Rank, value: v-10 }];
    }
  } else if (rowType === 'Soft') {
    const otherVal = parseInt(rowLabel.split(',')[1]);
    pCards = [{ id: 'p1', suit: 'hearts', rank: 'A', value: 11 }, { id: 'p2', suit: 'clubs', rank: otherVal.toString() as Rank, value: otherVal }];
  } else if (rowType === 'Pair') {
    const rank = rowLabel.split(',')[0] as Rank;
    pCards = [{ id: 'p1', suit: 'hearts', rank, value: 0 }, { id: 'p2', suit: 'clubs', rank, value: 0 }];
    let v = parseInt(rank);
    if (['10', 'J', 'Q', 'K'].includes(rank)) v = 10;
    if (rank === 'A') v = 11;
    pCards[0].value = v;
    pCards[1].value = v;
  }

  return getBasicStrategy(pCards, dCard, true, true).recommendation;
};

const StrategyChart = ({ 
  infoHand, 
  dealerUpcard, 
  bankroll,
  accuracy,
  onClose
}: { 
  infoHand: Hand; 
  dealerUpcard: Card;
  bankroll: number;
  accuracy: string;
  onClose: () => void;
}) => {
  const [activeTab, setActiveTab] = useState<'Hard' | 'Soft' | 'Pair'>('Hard');

  const pVal = calculateHandValue(infoHand.cards);
  const soft = isSoft(infoHand.cards);
  const isPair = infoHand.cards.length === 2 && infoHand.cards[0].rank === infoHand.cards[1].rank;

  useEffect(() => {
    if (isPair) setActiveTab('Pair');
    else if (soft) setActiveTab('Soft');
    else setActiveTab('Hard');
  }, [infoHand, isPair, soft]);

  const canDouble = infoHand.cards.length === 2 && bankroll >= infoHand.bet;
  const canSplit = infoHand.cards.length === 2 && isPair && bankroll >= infoHand.bet;

  const currentRec = getBasicStrategy(infoHand.cards, dealerUpcard, canDouble, canSplit);
  const idealRec = getBasicStrategy(infoHand.cards, dealerUpcard, true, true);

  const adjustedAction = currentRec.recommendation !== idealRec.recommendation 
    ? `${idealRec.recommendation} → ${currentRec.recommendation} (${currentRec.recommendation === 'H' ? 'Dbl/Spl unavailable' : 'Insufficient funds'})`
    : null;

  const dealerRank = ['J', 'Q', 'K'].includes(dealerUpcard.rank) ? '10' : dealerUpcard.rank;

  const renderTable = (type: 'Hard' | 'Soft' | 'Pair') => {
    let rows: any[] = [];
    if (type === 'Hard') {
      rows = [
        { label: '17+', check: (v: number, s: boolean) => v >= 17 && !s },
        { label: '16', check: (v: number, s: boolean) => v === 16 && !s },
        { label: '15', check: (v: number, s: boolean) => v === 15 && !s },
        { label: '14', check: (v: number, s: boolean) => v === 14 && !s },
        { label: '13', check: (v: number, s: boolean) => v === 13 && !s },
        { label: '12', check: (v: number, s: boolean) => v === 12 && !s },
        { label: '11', check: (v: number, s: boolean) => v === 11 && !s },
        { label: '10', check: (v: number, s: boolean) => v === 10 && !s },
        { label: '9', check: (v: number, s: boolean) => v === 9 && !s },
        { label: '5-8', check: (v: number, s: boolean) => v >= 5 && v <= 8 && !s },
      ];
    } else if (type === 'Soft') {
      rows = [
        { label: 'A,9', check: (v: number, s: boolean) => v === 20 && s },
        { label: 'A,8', check: (v: number, s: boolean) => v === 19 && s },
        { label: 'A,7', check: (v: number, s: boolean) => v === 18 && s },
        { label: 'A,6', check: (v: number, s: boolean) => v === 17 && s },
        { label: 'A,5', check: (v: number, s: boolean) => v === 16 && s },
        { label: 'A,4', check: (v: number, s: boolean) => v === 15 && s },
        { label: 'A,3', check: (v: number, s: boolean) => v === 14 && s },
        { label: 'A,2', check: (v: number, s: boolean) => v === 13 && s },
      ];
    } else {
      rows = [
        { label: 'A,A', check: (v: number, s: boolean, p: boolean, r: string) => p && r === 'A' },
        { label: '10,10', check: (v: number, s: boolean, p: boolean, r: string) => p && ['10', 'J', 'Q', 'K'].includes(r) },
        { label: '9,9', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '9' },
        { label: '8,8', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '8' },
        { label: '7,7', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '7' },
        { label: '6,6', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '6' },
        { label: '5,5', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '5' },
        { label: '4,4', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '4' },
        { label: '3,3', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '3' },
        { label: '2,2', check: (v: number, s: boolean, p: boolean, r: string) => p && r === '2' },
      ];
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-[9px] border-collapse">
          <thead>
            <tr>
              <th className="p-1 border border-white/10 bg-white/5 text-neutral-500"></th>
              {DEALER_COLS.map(col => (
                <th 
                  key={col} 
                  className={`p-1 border border-white/10 bg-white/5 font-bold ${dealerRank === col ? 'text-accent bg-accent/10' : 'text-neutral-400'}`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const isRowActive = row.check(pVal, soft, isPair, infoHand.cards[0].rank);
              return (
                <tr key={row.label} className={isRowActive ? 'bg-accent/5' : ''}>
                  <td className={`p-1 border border-white/10 font-bold text-center ${isRowActive ? 'text-accent' : 'text-neutral-500'}`}>
                    {row.label}
                  </td>
                  {DEALER_COLS.map(col => {
                    const cellStrategy = getCellStrategy(type, row.label, col);
                    const isCellActive = isRowActive && dealerRank === col;
                    return (
                      <td 
                        key={col} 
                        className={`p-1 border border-white/10 text-center font-bold transition-all ${isCellActive ? 'ring-2 ring-accent z-10 relative bg-accent text-black scale-110 shadow-lg' : ''} ${
                          cellStrategy === 'H' ? 'text-red-400' : 
                          cellStrategy === 'S' ? 'text-blue-400' : 
                          cellStrategy === 'P' ? 'text-green-400' : 
                          'text-yellow-400'
                        }`}
                      >
                        {cellStrategy}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <motion.div 
      initial={{ scale: 0.95, opacity: 0, y: 10 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ scale: 0.95, opacity: 0, y: 10 }}
      className="relative w-full max-w-xl glass p-5 rounded-lg shadow-2xl overflow-hidden"
    >
      <div className="absolute top-0 right-0 w-32 h-32 bg-accent/5 blur-[40px] rounded-full -translate-y-1/2 translate-x-1/2" />
      
      {/* Header */}
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div>
          <div className="flex items-center gap-2 text-accent mb-1">
            <Target className="w-3.5 h-3.5" />
            <span className="text-[9px] font-bold uppercase tracking-widest">Tactical Analysis</span>
          </div>
          <h2 className="text-lg font-display font-bold flex items-center gap-2">
            {currentRec.recommendation}
            {adjustedAction && <span className="text-[10px] text-neutral-500 font-normal">({adjustedAction})</span>}
          </h2>
          <p className="text-[10px] text-neutral-400 mt-0.5 italic leading-tight">"{currentRec.explanation}"</p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-full transition-colors">
            <X className="w-4 h-4" />
          </button>
          <div className="flex gap-1">
            {(['Hard', 'Soft', 'Pair'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded-sm transition-all ${
                  activeTab === tab ? 'bg-accent text-black' : 'bg-white/5 text-neutral-500 hover:bg-white/10'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-4 gap-2 mb-4 p-2 bg-white/[0.02] border border-white/5 rounded-sm relative z-10">
        <div className="flex flex-col">
          <span className="text-[7px] text-neutral-500 uppercase font-bold tracking-widest mb-0.5">Type</span>
          <span className="text-[10px] font-bold text-white">{soft ? 'Soft' : isPair ? 'Pair' : 'Hard'}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[7px] text-neutral-500 uppercase font-bold tracking-widest mb-0.5">Hand</span>
          <span className="text-[10px] font-bold text-white">{infoHand.cards.map(c => c.rank).join(',')} ({pVal})</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[7px] text-neutral-500 uppercase font-bold tracking-widest mb-0.5">Dealer</span>
          <span className="text-[10px] font-bold text-white">{dealerUpcard.rank}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[7px] text-neutral-500 uppercase font-bold tracking-widest mb-0.5">Accuracy</span>
          <span className="text-[10px] font-bold text-accent">{accuracy}%</span>
        </div>
      </div>

      {/* Chart */}
      <div className="relative z-10">
        {renderTable(activeTab)}
      </div>

      {/* Legend */}
      <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap gap-x-4 gap-y-2 justify-center relative z-10">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 bg-red-400 rounded-px" />
          <span className="text-[8px] font-bold text-neutral-500 uppercase tracking-wider">H: Hit</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 bg-blue-400 rounded-px" />
          <span className="text-[8px] font-bold text-neutral-500 uppercase tracking-wider">S: Stand</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 bg-yellow-400 rounded-px" />
          <span className="text-[8px] font-bold text-neutral-500 uppercase tracking-wider">D: Dbl/H</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 bg-yellow-600 rounded-px" />
          <span className="text-[8px] font-bold text-neutral-500 uppercase tracking-wider">DS: Dbl/S</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 bg-green-400 rounded-px" />
          <span className="text-[8px] font-bold text-neutral-500 uppercase tracking-wider">P: Split</span>
        </div>
      </div>
    </motion.div>
  );
};

// --- Main Trainer Component ---

export default function BlackjackTrainer() {
  const [shoe, setShoe] = useState<Card[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [playerHands, setPlayerHands] = useState<Hand[]>([]);
  const [activeHandIndex, setActiveHandIndex] = useState(0);
  const [gameState, setGameState] = useState<GameState>('idle');
  const [handCount, setHandCount] = useState(1);
  const [deckCount, setDeckCount] = useState(6);
  const [runningCount, setRunningCount] = useState(0);
  const [infoHand, setInfoHand] = useState<Hand | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [hasDismissedSummary, setHasDismissedSummary] = useState(false);
  const [isActionLocked, setIsActionLocked] = useState(false);
  const actionLockRef = useRef(false);
  const handRefs = useRef<(HTMLDivElement | null)[]>([]);
  
  // --- Bankroll & Betting State ---
  const [bankroll, setBankroll] = useState(100 );
  const [initialBankroll, setInitialBankroll] = useState(100);
  const [currentBets, setCurrentBets] = useState<number[]>([]);
  const [lastBets, setLastBets] = useState<number[]>([]);
  const [betError, setBetError] = useState<string | null>(null);

  // --- Analytics State ---
  const [analytics, setAnalytics] = useState({
    totalDecisions: 0,
    totalTime: 0,
    fastest: Infinity,
    slowest: 0,
    avgDecisionTime: 0
  });

  const [showCount, setShowCount] = useState(true);
  const dealerRef = useRef<HTMLDivElement>(null);

  const [stats, setStats] = useState({
    wins: 0,
    losses: 0,
    pushes: 0,
    blackjacks: 0,
    totalHands: 0,
    correctPlays: 0,
    incorrectPlays: 0
  });

  // Auto-scroll to active hand
  useEffect(() => {
    if (gameState === 'playing' && handRefs.current[activeHandIndex]) {
      handRefs.current[activeHandIndex]?.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center' 
      });
    }
  }, [activeHandIndex, gameState]);

  // Initialize shoe
  const initShoe = useCallback(() => {
    const newShoe = createShoe(deckCount);
    setShoe(shuffle(newShoe));
    setRunningCount(0);
  }, [deckCount]);

  useEffect(() => {
    initShoe();
  }, [initShoe]);

  // Pure card drawing function to avoid state issues in loops
  const drawCardsFromShoe = (currentShoe: Card[], count: number, hidden = false): { cards: Card[], newShoe: Card[], reshuffled: boolean } => {
    let shoeCopy = [...currentShoe];
    let reshuffled = false;
    if (shoeCopy.length < count + 10) {
      shoeCopy = shuffle(createShoe(deckCount));
      reshuffled = true;
    }
    const drawn: Card[] = [];
    for (let i = 0; i < count; i++) {
      const card = shoeCopy.pop()!;
      drawn.push({ ...card, hidden });
    }
    return { cards: drawn, newShoe: shoeCopy, reshuffled };
  };

  const startRound = () => {
    actionLockRef.current = false;
    setIsActionLocked(false);
    handRefs.current = [];
    setGameState('betting');
    setDealerHand([]);
    setPlayerHands([]);
    setActiveHandIndex(0);
    setInfoHand(null);
    setBetError(null);
    setShowSummary(false);
    setHasDismissedSummary(false);
    
    // Initialize currentBets with default $0 if not already set or handCount changed
    if (currentBets.length !== handCount) {
      const newBets = Array(handCount).fill(0);
      setCurrentBets(newBets);
    }
  };

  const confirmBets = () => {
    const totalBet = currentBets.reduce((a, b) => a + b, 0);
    if (totalBet > bankroll) {
      setBetError("Total bet exceeds available bankroll.");
      return;
    }
    if (currentBets.some(b => b < 0)) {
      setBetError("Wagers cannot be negative.");
      return;
    }

    setLastBets([...currentBets]);
    setBankroll(prev => prev - totalBet);
    setGameState('dealing');

    // Initial Deal Order: Player 1, Dealer Up, Player 2, Dealer Hole
    // For multi-hand: P1, P2... Dealer Up, P1, P2... Dealer Hole
    
    setTimeout(() => {
      let currentShoe = [...shoe];
      let hasReshuffled = false;
      
      const draw = (count: number, hidden = false) => {
        const result = drawCardsFromShoe(currentShoe, count, hidden);
        currentShoe = result.newShoe;
        if (result.reshuffled) hasReshuffled = true;
        return result.cards;
      };

      const pFirstCards: Card[] = [];
      const pSecondCards: Card[] = [];
      
      // 1. Each player hand gets one card
      for (let i = 0; i < handCount; i++) {
        pFirstCards.push(draw(1)[0]);
      }
      
      // 2. Dealer gets one upcard
      const dUp = draw(1)[0];
      
      // 3. Each player hand gets a second card
      for (let i = 0; i < handCount; i++) {
        pSecondCards.push(draw(1)[0]);
      }
      
      // 4. Dealer gets a hole card
      const dHole = draw(1, true)[0];

      const initialHands: Hand[] = pFirstCards.map((c1, i) => {
        const cards = [c1, pSecondCards[i]];
        const value = calculateHandValue(cards);
        return {
          id: `hand-${i}-${Math.random().toString(36).slice(2)}`,
          cards,
          status: value === 21 ? 'blackjack' : 'active',
          bet: currentBets[i],
          timing: { totalTime: 0, decisions: 0 }
        };
      });

      setShoe(currentShoe);
      setDealerHand([dUp, dHole]);
      setPlayerHands(initialHands);
      
      // Update running count for all visible cards
      const visibleCards = [...pFirstCards, dUp, ...pSecondCards];
      setRunningCount(prev => {
        const base = hasReshuffled ? 0 : prev;
        return base + visibleCards.reduce((acc, c) => acc + getHiLoValue(c), 0);
      });
      
      // Check Dealer Blackjack (Peek)
      if (dUp.value >= 10 || dUp.rank === 'A') {
        const dValue = calculateHandValue([dUp, { ...dHole, hidden: false }]);
        if (dValue === 21) {
          dealerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => {
            revealDealer(dHole);
            setGameState('settled');
            settleRound([dUp, { ...dHole, hidden: false }], initialHands);
          }, 1000);
          return;
        }
      }

      // If all player hands are blackjacks, go to dealer turn
      if (initialHands.every(h => h.status === 'blackjack')) {
        setGameState('dealerTurn');
        dealerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => playDealer([dUp, { ...dHole, hidden: false }], initialHands), 1000);
      } else {
        const firstActive = initialHands.findIndex(h => h.status === 'active');
        const activeIdx = firstActive === -1 ? 0 : firstActive;
        setActiveHandIndex(activeIdx);
        
        // Start timer for the first active hand
        const updatedHands = [...initialHands];
        if (updatedHands[activeIdx]) {
          updatedHands[activeIdx].timing.startTime = Date.now();
        }
        setPlayerHands(updatedHands);
        setGameState('playing');
      }
    }, 500);
  };

  const revealDealer = (hiddenCard: Card) => {
    setDealerHand(prev => prev.map(c => ({ ...c, hidden: false })));
    setRunningCount(c => c + getHiLoValue(hiddenCard));
  };

  const updateAnalytics = useCallback((decisionTime: number) => {
    setAnalytics(prev => {
      const totalDecisions = prev.totalDecisions + 1;
      const totalTime = prev.totalTime + decisionTime;
      return {
        totalDecisions,
        totalTime,
        fastest: Math.min(prev.fastest, decisionTime),
        slowest: Math.max(prev.slowest, decisionTime),
        avgDecisionTime: totalTime / totalDecisions
      };
    });
  }, []);

  const settleRound = useCallback((finalDealerCards: Card[], finalPlayerHands: Hand[]) => {
    const dVal = calculateHandValue(finalDealerCards);
    const dHasBJ = finalDealerCards.length === 2 && dVal === 21;

    let totalPayout = 0;

    const settled = finalPlayerHands.map(hand => {
      const pVal = calculateHandValue(hand.cards);
      const pHasBJ = hand.cards.length === 2 && pVal === 21 && !hand.isSplit;
      
      let result: 'win' | 'lose' | 'push' | 'blackjack';
      let payout = 0;
      
      if (hand.status === 'busted') {
        result = 'lose';
        payout = 0;
      } else if (pHasBJ && !dHasBJ) {
        result = 'blackjack';
        payout = Math.floor(hand.bet * 2.5); // 3:2 payout + original bet
      } else if (dHasBJ && !pHasBJ) {
        result = 'lose';
        payout = 0;
      } else if (dVal > 21) {
        result = 'win';
        payout = hand.bet * 2;
      } else if (pVal > dVal) {
        result = 'win';
        payout = hand.bet * 2;
      } else if (pVal < dVal) {
        result = 'lose';
        payout = 0;
      } else {
        result = 'push';
        payout = hand.bet;
      }

      totalPayout += payout;
      return { ...hand, status: 'settled' as const, result };
    });

    setBankroll(prev => prev + totalPayout);
    setPlayerHands(settled);
    setStats(prevStats => {
      const newStats = { ...prevStats };
      settled.forEach(h => {
        newStats.totalHands++;
        if (h.result === 'win') newStats.wins++;
        if (h.result === 'blackjack') {
          newStats.wins++;
          newStats.blackjacks++;
        }
        if (h.result === 'lose') newStats.losses++;
        if (h.result === 'push') newStats.pushes++;
      });
      return newStats;
    });

    setGameState('settled');
    
    // Add intentional pause before showing summary
    setTimeout(() => {
      setShowSummary(true);
    }, 1200);
  }, []);

  const playDealer = useCallback(async (initialDealerCards: Card[], currentHands: Hand[]) => {
    setGameState('dealerTurn');
    
    // Find the hidden card to update count correctly
    const hiddenCard = initialDealerCards.find(c => c.hidden) || dealerHand.find(c => c.hidden);
    if (hiddenCard) {
      revealDealer(hiddenCard);
    }

    let currentDealerCards: Card[] = initialDealerCards.map(c => ({ ...c, hidden: false }));
    let currentShoe = [...shoe];
    let val = calculateHandValue(currentDealerCards);
    
    // H17 Rule: Dealer hits soft 17
    while (val < 17 || (val === 17 && isSoft(currentDealerCards))) {
      await new Promise(r => setTimeout(r, 600));
      const { cards, newShoe, reshuffled } = drawCardsFromShoe(currentShoe, 1);
      const newCard = cards[0];
      currentShoe = newShoe;
      currentDealerCards = [...currentDealerCards, newCard];
      setDealerHand([...currentDealerCards]);
      setShoe(currentShoe);
      setRunningCount(c => (reshuffled ? 0 : c) + getHiLoValue(newCard));
      val = calculateHandValue(currentDealerCards);
    }
    
    settleRound(currentDealerCards, currentHands);
  }, [shoe, dealerHand, settleRound, revealDealer]);

  const handleAction = (action: 'H' | 'S' | 'D' | 'P') => {
    if (actionLockRef.current) return;

    const currentHand = playerHands[activeHandIndex];
    if (!currentHand) return;
    const dealerUpcard = dealerHand[0];
    if (!dealerUpcard || gameState !== 'playing' || currentHand.status !== 'active') return;

    const handValue = calculateHandValue(currentHand.cards);
    const isLegalAction =
      action === 'H'
        ? handValue < 21
        : action === 'S'
        ? true
        : action === 'D'
        ? currentHand.cards.length === 2 && bankroll >= currentHand.bet
        : currentHand.cards.length === 2 &&
          currentHand.cards[0].rank === currentHand.cards[1].rank &&
          bankroll >= currentHand.bet;

    if (!isLegalAction) return;

    actionLockRef.current = true;
    setIsActionLocked(true);
    
    // Timing logic
    const now = Date.now();
    const decisionTime = now - (currentHand.timing.startTime || now);
    updateAnalytics(decisionTime);

    const baseTiming = {
      ...currentHand.timing,
      totalTime: currentHand.timing.totalTime + decisionTime,
      decisions: currentHand.timing.decisions + 1
    };

    const canDouble = currentHand.cards.length === 2 && bankroll >= currentHand.bet;
    const canSplit = currentHand.cards.length === 2 && currentHand.cards[0].rank === currentHand.cards[1].rank && bankroll >= currentHand.bet;
    
    const strat = getBasicStrategy(currentHand.cards, dealerUpcard, canDouble, canSplit);
    const recAction = strat.recommendation[0]; // H, S, D, P

    // Accuracy Tracking
    const isCorrect = action === recAction;
    setStats(prev => ({
      ...prev,
      correctPlays: prev.correctPlays + (isCorrect ? 1 : 0),
      incorrectPlays: prev.incorrectPlays + (isCorrect ? 0 : 1)
    }));

    // Feedback Logic
    let feedback = isCorrect ? 'Correct Play' : 'Strategy Mistake';
    if (!isCorrect) {
      if (recAction === 'D' && action !== 'D') feedback = 'Missed Double';
      else if (recAction === 'P' && action !== 'P') feedback = 'Missed Split';
    }

    let nextHands = [...playerHands];
    let currentShoe = [...shoe];

    if (action === 'H') {
      const { cards, newShoe, reshuffled } = drawCardsFromShoe(currentShoe, 1);
      const newCard = cards[0];
      const updatedHand: Hand = {
        ...currentHand,
        cards: [...currentHand.cards, newCard],
        feedback,
        timing: { ...baseTiming, startTime: now }
      };
      setRunningCount(c => (reshuffled ? 0 : c) + getHiLoValue(newCard));
      setShoe(newShoe);
      
      if (calculateHandValue(updatedHand.cards) > 21) {
        updatedHand.status = 'busted';
        moveToNextHand(nextHands, updatedHand, newShoe);
      } else {
        nextHands[activeHandIndex] = updatedHand;
        setPlayerHands(nextHands);
      }
    } else if (action === 'S') {
      const updatedHand: Hand = { 
        ...currentHand, 
        status: 'standing', 
        feedback,
        timing: baseTiming
      };
      moveToNextHand(nextHands, updatedHand, currentShoe);
    } else if (action === 'D') {
      // Deduct bankroll
      setBankroll(prev => prev - currentHand.bet);
      const { cards, newShoe, reshuffled } = drawCardsFromShoe(currentShoe, 1);
      const newCard = cards[0];
      const updatedHand: Hand = {
        ...currentHand,
        cards: [...currentHand.cards, newCard],
        bet: currentHand.bet * 2,
        status: calculateHandValue([...currentHand.cards, newCard]) > 21 ? 'busted' : 'doubled',
        feedback,
        timing: baseTiming
      };
      setRunningCount(c => (reshuffled ? 0 : c) + getHiLoValue(newCard));
      setShoe(newShoe);
      moveToNextHand(nextHands, updatedHand, newShoe);
    } else if (action === 'P') {
      // Deduct bankroll
      setBankroll(prev => prev - currentHand.bet);
      // Split Logic: Create two separate hands
      const card1 = currentHand.cards[0];
      const card2 = currentHand.cards[1];
      
      const { cards: draw1, newShoe: s1, reshuffled: r1 } = drawCardsFromShoe(currentShoe, 1);
      const { cards: draw2, newShoe: s2, reshuffled: r2 } = drawCardsFromShoe(s1, 1);
      
      const hand1: Hand = {
        id: `split-${Math.random().toString(36).slice(2)}`,
        cards: [card1, draw1[0]],
        status: calculateHandValue([card1, draw1[0]]) === 21 ? 'standing' : 'active',
        isSplit: true,
        feedback: 'Correct Play',
        bet: currentHand.bet,
        timing: { totalTime: 0, decisions: 0, startTime: now }
      };
      const hand2: Hand = {
        id: `split-${Math.random().toString(36).slice(2)}`,
        cards: [card2, draw2[0]],
        status: calculateHandValue([card2, draw2[0]]) === 21 ? 'standing' : 'active',
        isSplit: true,
        bet: currentHand.bet,
        timing: { totalTime: 0, decisions: 0 }
      };

      setRunningCount(c => {
        if (r1) return getHiLoValue(draw1[0]) + getHiLoValue(draw2[0]);
        if (r2) return getHiLoValue(draw2[0]);
        return c + getHiLoValue(draw1[0]) + getHiLoValue(draw2[0]);
      });
      setShoe(s2);
      
      nextHands.splice(activeHandIndex, 1, hand1, hand2);
      setPlayerHands(nextHands);
      // Stay on activeHandIndex to play the first split hand
    }

    setTimeout(() => {
      actionLockRef.current = false;
      setIsActionLocked(false);
    }, 0);
  };

  const moveToNextHand = (hands: Hand[], updatedCurrent: Hand, currentShoe: Card[]) => {
    const updatedHands = [...hands];
    updatedHands[activeHandIndex] = updatedCurrent;
    
    const nextIdx = updatedHands.findIndex((h, i) => i > activeHandIndex && h.status === 'active');
    
    if (nextIdx === -1) {
      setPlayerHands(updatedHands);
      
      // Always scroll to dealer area when player is done
      dealerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      const allBusted = updatedHands.every(h => h.status === 'busted');
      if (allBusted) {
        const hiddenCard = dealerHand.find(c => c.hidden);
        if (hiddenCard) revealDealer(hiddenCard);
        setTimeout(() => {
          settleRound(dealerHand.map(c => ({ ...c, hidden: false })), updatedHands);
        }, 800);
      } else {
        // Wait for scroll to complete before dealer plays
        setTimeout(() => {
          playDealer(dealerHand, updatedHands);
        }, 800);
      }
    } else {
      // Start timer for next hand
      updatedHands[nextIdx] = {
        ...updatedHands[nextIdx],
        timing: { ...updatedHands[nextIdx].timing, startTime: Date.now() }
      };
      setPlayerHands(updatedHands);
      setActiveHandIndex(nextIdx);
    }
  };

  const resetSession = useCallback(() => {
    setStats({ wins: 0, losses: 0, pushes: 0, blackjacks: 0, totalHands: 0, correctPlays: 0, incorrectPlays: 0 });
    setAnalytics({
      totalDecisions: 0,
      totalTime: 0,
      fastest: Infinity,
      slowest: 0,
      avgDecisionTime: 0
    });
    setRunningCount(0);
    setBankroll(initialBankroll);
    setDealerHand([]);
    setPlayerHands([]);
    setActiveHandIndex(0);
    actionLockRef.current = false;
    setIsActionLocked(false);
    setInfoHand(null);
    setShowSummary(false);
    setHasDismissedSummary(false);
    setBetError(null);
    setCurrentBets([]);
    setLastBets([]);
    setGameState('idle');
    initShoe();
  }, [initialBankroll, initShoe]);

  const winRate = stats.totalHands > 0 ? ((stats.wins / stats.totalHands) * 100).toFixed(1) : '0.0';
  const accuracy = (stats.correctPlays + stats.incorrectPlays) > 0 
    ? ((stats.correctPlays / (stats.correctPlays + stats.incorrectPlays)) * 100).toFixed(1) 
    : '0.0';

  return (
    <div className="min-h-screen bg-bg text-neutral-200 selection:bg-accent selection:text-black font-sans">
      {/* <nav className="fixed top-0 left-0 right-0 z-50 py-3 glass">
        <div className="max-w-7xl mx-auto px-6 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-accent" />
            <span className="font-display font-bold text-xl tracking-tight">VANTAGE <span className="text-neutral-500 font-light">TRAINER</span></span>
          </div>
          <div className="flex items-center gap-6">
            <button 
              onClick={resetSession}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
              title="Reset Session"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav> */}
      <main className="min-h-screen w-full flex items-center justify-center">
        <div className="glass rounded-xl w-full h-full min-h-screen flex flex-col items-center relative">
          <div 
            className="absolute inset-0 opacity-[0.03] pointer-events-none" 
            style={{ 
              backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', 
              backgroundSize: '40px 40px' 
            }} 
          />
         {/* In-Board HUD */}
          <div className="sticky top-0 w-full border-b border-white/5 bg-white/[0.02] px-4 sm:px-6 py-3 flex justify-between items-center z-20 backdrop-blur-md">            <div className="flex items-center gap-4 sm:gap-8">
              <div className="flex flex-col">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">Bankroll</span>
                <span className="text-sm font-display font-bold text-accent">${bankroll}</span>
              </div>

              <div className="flex flex-col">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">Winnings</span>
                <span className={`text-sm font-display font-bold ${bankroll - initialBankroll >= 0 ? 'text-accent' : 'text-red-500'}`}>
                  {bankroll - initialBankroll >= 0 ? '+' : ''}${bankroll - initialBankroll}
                </span>
              </div>

              <div 
                onClick={() => setShowCount(prev => !prev)}
                className="flex flex-col cursor-pointer select-none"
              >
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">
                  Hi-Lo
                </span>

                {showCount ? (
                  <span className={`text-sm font-mono font-bold ${runningCount > 0 ? 'text-accent' : runningCount < 0 ? 'text-red-500' : 'text-white'}`}>
                    {runningCount > 0 ? `+${runningCount}` : runningCount}
                  </span>
                ) : (
                  <span className="text-sm font-mono font-bold text-neutral-600">
                    •••
                  </span>
                )}
              </div>
              
              {/* Hide on mobile */}
              <div className="hidden md:flex flex-col">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">Hi-Lo True</span>
                <span className={`text-sm font-mono font-bold ${runningCount > 0 ? 'text-accent' : runningCount < 0 ? 'text-red-500' : 'text-white'}`}>
                  {(runningCount / Math.max(shoe.length / 52, 0.5)).toFixed(1)}                
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 sm:gap-8">
              <div className="flex flex-col items-end">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">Acc.</span>
                <span className="text-sm font-display font-bold">{accuracy}%</span>
              </div>

              <div className="flex flex-col items-end">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">W/R</span>
                <span className="text-sm font-display font-bold">{winRate}%</span>
              </div>

              {/* Hide on mobile */}
              <div className="hidden md:flex flex-col items-end">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-0.5">Avg Time</span>
                <span className="text-sm font-display font-bold">
                  {analytics.avgDecisionTime > 0 ? (analytics.avgDecisionTime / 1000).toFixed(2) : '0.00'}s
                </span>
              </div>

              {/* Always visible */}
              <div className="flex flex-col items-end">
                <button 
                  onClick={resetSession}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  title="Reset Session"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 w-full flex flex-col items-center justify-center p-8">
            {gameState === 'idle' ? (
              <div className="w-full max-w-md flex flex-col items-center">
                <Dices className="w-12 h-12 text-accent/20 mb-6" />
                <div className="flex items-center gap-2">
                  <Shield className="w-6 h-6 text-accent" />
                  <span className="font-display font-bold text-xl tracking-tight">VANTAGE <span className="text-neutral-500 font-light">TRAINER</span></span>
                </div>
                <p className="text-sm text-neutral-500 mb-8 font-light">
                  Select deck(s), hand(s), and starting bankroll.
                </p>
                
                <div className="w-full grid grid-cols-3 gap-6 mb-10">

                  <div className="flex flex-col items-center p-4 glass rounded-sm">
                    <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold mb-3">Decks</span>
                    <select
                      value={deckCount}
                      onChange={(e) => setDeckCount(Math.min(8, Math.max(1, parseInt(e.target.value) || 6)))}
                      className="bg-transparent border-b border-neutral-800 text-lg font-display font-bold text-center focus:outline-none focus:border-accent transition-colors px-2 py-1"
                    >
                      {[1,2,3,4,5,6,7,8].map((n) => (
                        <option key={n} value={n} className="bg-black text-white">
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col items-center p-4 glass rounded-sm">
                    <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold mb-3">Hands</span>
                    <select
                      value={handCount}
                      onChange={(e) => setHandCount(parseInt(e.target.value) || 1)}
                      className="bg-transparent border-b border-neutral-800 text-lg font-display font-bold text-center focus:outline-none focus:border-accent transition-colors px-2 py-1"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <option key={n} value={n} className="bg-black text-white">
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col items-center p-4 glass rounded-sm">
                    <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold mb-3">Bankroll</span>
                    <div className="relative flex items-center justify-center w-full mt-1">
                      <span className="absolute left-1 text-lg font-display font-bold text-accent">$</span>
                      <input 
                        type="number"
                        value={initialBankroll}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 0;
                          setInitialBankroll(val);
                          setBankroll(val);
                        }}
                        className="w-fit min-w-[60px] bg-transparent border-b border-neutral-800 text-xl font-display font-bold text-center focus:outline-none focus:border-accent transition-colors pl-4"                      />
                    </div>
                  </div>
                </div>

                <button 
                  onClick={startRound}
                  className="w-full py-3.5 bg-accent text-black font-bold rounded-sm hover:bg-accent/90 transition-all flex items-center justify-center gap-2"
                >
                  Start Training <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            ) : gameState === 'betting' ? (
              <div className="w-full max-w-5xl flex flex-col items-center">
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-display font-bold mb-1">Place Your Bets</h2>
                  <p className="text-xs text-neutral-500 font-light uppercase tracking-widest">Free Play Mode Enabled</p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-center sm:gap-3 w-full mb-10">
                  {Array.from({ length: handCount }).map((_, i) => (
                    <div
                      key={i}
                      className={`glass p-3 sm:p-4 rounded-sm flex flex-col items-center
                        ${handCount === 1 ? 'col-span-2 max-w-[220px] mx-auto w-full' : 'w-full'}
                        sm:min-w-[100px] sm:w-auto`}
                    >
                      <span className="text-[9px] text-neutral-500 uppercase tracking-widest font-bold mb-3">
                        Hand {i + 1}
                      </span>
                      <div className="relative w-full">
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 text-neutral-500 text-xs font-bold">$</span>
                        <input 
                          type="number"
                          value={currentBets[i] || ''}
                          onChange={(e) => {
                            const newBets = [...currentBets];
                            newBets[i] = parseInt(e.target.value) || 0;
                            setCurrentBets(newBets);
                          }}
                          className="w-full bg-transparent border-b border-neutral-800 text-lg font-display font-bold text-center focus:outline-none focus:border-accent transition-colors py-1 pl-3"
                          placeholder="0"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {betError && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-6 p-3 bg-red-500/10 border border-red-500/20 rounded-sm text-red-500 text-[10px] font-bold uppercase tracking-widest flex items-center gap-2"
                  >
                    <AlertCircle className="w-3.5 h-3.5" /> {betError}
                  </motion.div>
                )}

                <div className="flex gap-3 w-full max-w-sm">
                  {/* <button 
                    onClick={() => {
                      const totalNeeded = lastBets.reduce((a, b) => a + b, 0);
                      if (totalNeeded <= bankroll) {
                        setCurrentBets([...lastBets]);
                      } else {
                        setBetError("Insufficient bankroll to repeat last bets.");
                      }
                    }}
                    className="flex-1 py-3 glass text-neutral-400 text-sm font-bold rounded-sm hover:bg-white/5 transition-all"
                  >
                    Repeat Last
                  </button> */}
                  <button 
                    onClick={confirmBets}
                    className="flex-[2] py-3 bg-accent text-black text-sm font-bold rounded-sm hover:bg-accent/90 transition-all flex items-center justify-center gap-2"
                  >
                    Deal Cards <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-between py-4">
                <div ref={dealerRef} className="w-full flex flex-col items-center scroll-mt-20">
                  <HandUI hand={dealerHand} isDealer />
                </div>
            
                <div className={`w-full ${playerHands.length === 1 ? 'flex justify-center' : 'grid grid-cols-2'} sm:flex sm:flex-wrap justify-center gap-2 sm:gap-6 md:gap-10 px-2`}>
                  {playerHands.map((hand, idx) => (
                    <HandUI 
                      key={hand.id} 
                      ref={(el) => (handRefs.current[idx] = el)}
                      hand={hand} 
                      isActive={gameState === 'playing' && activeHandIndex === idx}
                      onAction={handleAction}
                      canAction={{
                        H: !isActionLocked && calculateHandValue(hand.cards) < 21,
                        S: !isActionLocked,
                        D: !isActionLocked && hand.cards.length === 2 && bankroll >= hand.bet,
                        P: !isActionLocked && hand.cards.length === 2 && hand.cards[0].rank === hand.cards[1].rank && bankroll >= hand.bet
                      }}
                      onShowInfo={() => setInfoHand(hand)}
                    />
                  ))}
                </div>

                {gameState === 'settled' && !showSummary && hasDismissedSummary && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    onClick={startRound}
                    className="mt-4 mb-8 px-10 py-3 bg-accent text-black font-bold rounded-sm hover:bg-accent/90 transition-all flex items-center gap-2 shadow-lg shadow-accent/20 z-10"
                  >
                    Play Again <RotateCcw className="w-4 h-4" />
                  </motion.button>
                )}

                <div className="w-full flex justify-center min-h-[12rem] items-center">
                  <AnimatePresence>
                    {showSummary && (
                      <RoundSummary 
                        hands={playerHands} 
                        dealerHand={dealerHand}
                        onNextRound={startRound} 
                        onClose={() => {
                          setShowSummary(false);
                          setHasDismissedSummary(true);
                        }}
                      />
                    )}
                  </AnimatePresence>
                  {gameState === 'dealing' ? (
                    <div className="flex items-center gap-3 text-neutral-500">
                      <div className="w-1.5 h-1.5 bg-accent rounded-full animate-ping" />
                      <span className="text-[10px] font-bold uppercase tracking-widest">Dealing...</span>
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {/* Secondary Stats Footer */}
          <div className="sticky bottom-0 w-full border-t border-white/5 bg-white/[0.01] px-4 sm:px-6 py-2 z-20 backdrop-blur-md text-[9px] uppercase tracking-widest font-bold text-neutral-600">
            <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-2">
              
              {/* Left: Always visible */}
              <div className="flex flex-wrap justify-center md:justify-start items-center gap-x-4 gap-y-1 sm:gap-x-6 text-center md:text-left">
                <span className="flex gap-1.5">Wins: <span className="text-neutral-400">{stats.wins}</span></span>
                <span className="flex gap-1.5">Losses: <span className="text-neutral-400">{stats.losses}</span></span>
                <span className="flex gap-1.5">Pushes: <span className="text-neutral-400">{stats.pushes}</span></span>
                <span className="flex gap-1.5">BJ: <span className="text-neutral-400">{stats.blackjacks}</span></span>
                <span className="flex gap-1.5">Cards: <span className="text-neutral-400">{shoe.length}</span></span>
              </div>

              {/* Right: Hide on mobile */}
              <div className="hidden md:flex gap-6 items-center">
                <span>Shoe: 6 Decks</span>
                <span>H17</span>
                <span>DAS</span>
                <span>No SR</span>
              </div>
            </div>
          </div>
        </div>

        {/* <div className="mt-8 flex justify-between items-center text-[10px] text-neutral-600 uppercase tracking-[0.2em] font-bold">
          <div className="flex items-center gap-4">
            <span>Shoe: 6 Decks</span>
            <span>Cards Left: {shoe.length}</span>
          </div>
          <div className="flex items-center gap-4">
            <span>H17</span>
            <span>DAS</span>
            <span>No Surrender</span>
          </div>
        </div> */}
      </main>

      {/* Info Modal */}
      <AnimatePresence>
        {infoHand && dealerHand[0] && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInfoHand(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <StrategyChart 
              infoHand={infoHand} 
              dealerUpcard={dealerHand[0]} 
              bankroll={bankroll}
              accuracy={accuracy}
              onClose={() => setInfoHand(null)}
            />
          </div>
        )}
      </AnimatePresence>

      {/* <div className="fixed bottom-12 right-6">
        <button 
          onClick={() => alert("6 Decks | H17 | DAS | No SR\nH = Hit\nS = Stand\nD = Double/Hit\nDS = Double/Stand\nP = Split\nⓘ = Basic strategy charts.")}
          className="w-12 h-12 rounded-full glass flex items-center justify-center text-neutral-400 hover:text-white transition-colors"
        >
          <BarChart3 className="w-6 h-6" />
        </button>
      </div> */}
    </div>
  );
}
