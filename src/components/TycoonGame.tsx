import { useEffect, useMemo, useState } from "react";
import DicePopup from "@/components/DicePopup";
import { motion } from "framer-motion";
import { Banknote, BusFront, Dices, Hammer, Landmark, RotateCcw, Trophy } from "lucide-react";

type Group = "brown" | "lightblue" | "pink" | "orange" | "red" | "yellow" | "green" | "blue" | "stage" | "utility";
type Space = { name: string; kind: "start" | "property" | "stage" | "utility" | "kitty" | "dispatch" | "tax" | "yard" | "parking" | "cop"; price?: number; group?: Group; fee?: number; landmark?: string };
type Player = { name: string; token: string; cash: number; position: number; owned: number[]; jailed: number; freePasses: number; };
type Pending = { index: number; tile: Space; diceTotal: number } | null;

const BOARD: Space[] = [
  { name: "Stage Start", kind: "start" },
  { name: "Wayanoff Village", kind: "property", price: 60, group: "brown", landmark: "Wayanoff trading centre tower" },
  { name: "Sacco Kitty", kind: "kitty" },
  { name: "Sultan Hamud", kind: "property", price: 60, group: "brown", landmark: "Wayanoff trading centre tower" },
  { name: "NTSA Inspection Fee", kind: "tax", fee: 200 },
  { name: "Railways Terminal", kind: "stage", price: 200, group: "stage" },
  { name: "Kitengela", kind: "property", price: 100, group: "lightblue", landmark: "Thika Road mall" },
  { name: "Dispatch", kind: "dispatch" },
  { name: "Ruiru", kind: "property", price: 100, group: "lightblue", landmark: "Thika Road mall" },
  { name: "Juja", kind: "property", price: 120, group: "lightblue", landmark: "Thika Road mall" },
  { name: "Impound Yard", kind: "yard" },
  { name: "Githurai", kind: "property", price: 140, group: "pink", landmark: "Kasarani stadium dome" },
  { name: "Water Company", kind: "utility", price: 150, group: "utility" },
  { name: "Kayole", kind: "property", price: 140, group: "pink", landmark: "Kasarani stadium dome" },
  { name: "Kasarani", kind: "property", price: 160, group: "pink", landmark: "Kasarani stadium dome" },
  { name: "Ngara Terminal", kind: "stage", price: 200, group: "stage" },
  { name: "Umoja", kind: "property", price: 180, group: "orange", landmark: "Times Tower" },
  { name: "Sacco Kitty", kind: "kitty" },
  { name: "Donholm", kind: "property", price: 180, group: "orange", landmark: "Times Tower" },
  { name: "Eastleigh", kind: "property", price: 200, group: "orange", landmark: "Times Tower" },
  { name: "TALANTA STADIUM", kind: "parking" },
  { name: "South B", kind: "property", price: 220, group: "red", landmark: "Old Mutual Tower" },
  { name: "Dispatch", kind: "dispatch" },
  { name: "South C", kind: "property", price: 220, group: "red", landmark: "Old Mutual Tower" },
  { name: "Lang'ata", kind: "property", price: 240, group: "red", landmark: "Old Mutual Tower" },
  { name: "Kencom Terminal", kind: "stage", price: 200, group: "stage" },
  { name: "Kilimani", kind: "property", price: 260, group: "yellow", landmark: "Britam Tower" },
  { name: "Kileleshwa", kind: "property", price: 260, group: "yellow", landmark: "Britam Tower" },
  { name: "Power Company", kind: "utility", price: 150, group: "utility" },
  { name: "Parklands", kind: "property", price: 280, group: "yellow", landmark: "Britam Tower" },
  { name: "Traffic Cop Flags You", kind: "cop" },
  { name: "Lavington", kind: "property", price: 300, group: "green", landmark: "GTC Tower (Westlands)" },
  { name: "Westlands", kind: "property", price: 300, group: "green", landmark: "GTC Tower (Westlands)" },
  { name: "Sacco Kitty", kind: "kitty" },
  { name: "Gigiri", kind: "property", price: 320, group: "green", landmark: "GTC Tower (Westlands)" },
  { name: "Country Bus Terminal", kind: "stage", price: 200, group: "stage" },
  { name: "Dispatch", kind: "dispatch" },
  { name: "Karen", kind: "property", price: 350, group: "blue", landmark: "NSSF CBD tower" },
  { name: "Muthaiga", kind: "property", price: 380, group: "blue", landmark: "NSSF CBD tower" },
  { name: "Runda", kind: "property", price: 400, group: "blue", landmark: "NSSF CBD tower" },
];
const COLORS: Record<Group, string> = { brown: "#9b6b43", lightblue: "#38bdf8", pink: "#ec4899", orange: "#fb923c", red: "#ef4444", yellow: "#facc15", green: "#22c55e", blue: "#3b82f6", stage: "#f59e0b", utility: "#a78bfa" };
const LEVEL_COST: Record<string, number> = { brown: 50, lightblue: 50, pink: 100, orange: 100, red: 150, yellow: 150, green: 200, blue: 200 };
const GROUPS: Record<string, string[]> = { brown: ["Wayanoff Village", "Sultan Hamud"], lightblue: ["Kitengela", "Ruiru", "Juja"], pink: ["Githurai", "Kayole", "Kasarani"], orange: ["Umoja", "Donholm", "Eastleigh"], red: ["South B", "South C", "Lang'ata"], yellow: ["Kilimani", "Kileleshwa", "Parklands"], green: ["Lavington", "Westlands", "Gigiri"], blue: ["Karen", "Muthaiga", "Runda"] };
const LANDMARK: Record<string, string> = { brown: "Wayanoff trading centre", lightblue: "Thika Road mall", pink: "Kasarani stadium dome", orange: "Times Tower", red: "Old Mutual Tower", yellow: "Britam Tower", green: "GTC Tower", blue: "NSSF CBD tower" };
const KITTY_CARDS = ["Chama payout ‚Äî collect KSh 100", "Best-graffiti trophy ‚Äî collect KSh 150", "Sacco dividend ‚Äî collect KSh 80", "Wash and wax ‚Äî pay KSh 50", "Insurance renewal ‚Äî pay KSh 100", "Birthday kitty ‚Äî collect KSh 30 from each player", "Get out of the yard free"];
const DISPATCH_CARDS = ["Advance to Stage Start ‚Äî collect KSh 200", "Advance to Karen", "Thika Road traffic ‚Äî move back 3", "Cop wants chai ‚Äî pay KSh 50", "Fuel jump ‚Äî pay KSh 100 per landmark tower", "Go to the yard", "Rainy-day double fares ‚Äî collect KSh 100", "Tyre burst ‚Äî pay KSh 60", "88 Nairobi opens ‚Äî collect KSh 200 if you own a yellow or green property"];
const STARTING_PLAYERS: Player[] = [
  { name: "You", token: "üöå", cash: 1500, position: 0, owned: [], jailed: 0, freePasses: 0 },
  { name: "Bot Makanga", token: "üêò", cash: 1500, position: 0, owned: [], jailed: 0, freePasses: 0 },
];
function tilePosition(index: number): [number, number] {
  if (index === 0) return [10, 10];
  if (index < 10) return [10, 10 - index];
  if (index === 10) return [10, 0];
  if (index < 20) return [20 - index, 0];
  if (index === 20) return [0, 0];
  if (index < 30) return [0, index - 20];
  if (index === 30) return [0, 10];
  return [index - 30, 10];
}
function fare(space: Space, owner: Player, diceTotal: number, levels: Record<string, number>) {
  if (space.kind === "stage") {
    const count = owner.owned.filter(index => BOARD[index].kind === "stage").length;
    return [0, 25, 50, 100, 200][count] ?? 200;
  }
  if (space.kind === "utility") {
    const count = owner.owned.filter(index => BOARD[index].kind === "utility").length;
    return diceTotal * (count > 1 ? 10 : 4);
  }
  if (space.kind !== "property" || !space.price || !space.group) return 0;
  const base = Math.round(space.price / 8);
  const complete = (GROUPS[space.group] ?? []).every(name => owner.owned.some(index => BOARD[index].name === name));
  const level = levels[String(BOARD.indexOf(space))] ?? 0;
  return base * ([complete ? 2 : 1, 5, 15, 30, 40, 50][Math.min(level, 5)] ?? 50);
}
/** Pieces that make Kenya Kenya: the Big Five, plus Nairobi landmarks. */
const PIECES: [string, string][] = [["ü¶Å", "Lion"], ["üêò", "Elephant"], ["üêÉ", "Buffalo"], ["üêÜ", "Leopard"], ["ü¶è", "Rhino"], ["üèôÔ∏è", "KICC"], ["ü¶í", "Giraffe"], ["üèÉ", "Marathoner"]];
function makePlayers(): Player[] {
  let token = "ü¶Å";
  try { token = JSON.parse(localStorage.getItem("mirth_active_cosmetic_v1") || "{}").token || token; } catch { /* keep the default token */ }
  return STARTING_PLAYERS.map((player, index) => ({ ...player, token: index === 0 ? token : player.token, owned: [] }));
}

export default function TycoonGame({ onStart, onFinish }: { onStart?: () => void; onFinish?: (points: number) => void }) {
  const [players, setPlayers] = useState<Player[]>(makePlayers);
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [turn, setTurn] = useState(0);
  const [turnCount, setTurnCount] = useState(0);
  const [dice, setDice] = useState<[number, number] | null>(null);
  const [doubleCount, setDoubleCount] = useState(0);
  const [kitty, setKitty] = useState(0);
  const [pending, setPending] = useState<Pending>(null);
  const [inspected, setInspected] = useState<number | null>(null);
  const [message, setMessage] = useState("Poa! Roll the dice to start your route.");
  const [over, setOver] = useState(false);
  const [intro, setIntro] = useState(true);
  const [reported, setReported] = useState(false);
  const [rollId, setRollId] = useState(0);
  const active = players[turn];
  const ownedBy = useMemo(() => new Map(players.flatMap((player, p) => player.owned.map(index => [index, p] as const))), [players]);

  useEffect(() => { onStart?.(); const timer = window.setTimeout(() => setIntro(false), 650); return () => window.clearTimeout(timer); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (nextPlayers: Player[]) => {
    setPlayers(nextPlayers); setOver(true);
    if (!reported) {
      const worth = nextPlayers.map(player => player.cash + player.owned.reduce((sum, index) => sum + (BOARD[index].price ?? 0), 0));
      const points = Math.max(0, Math.min(100, Math.round((worth[0] / Math.max(1, worth[0] + worth[1])) * 100)));
      onFinish?.(points); setReported(true);
      try { navigator.vibrate?.([60, 35, 90]); } catch { /* unsupported */ }
    }
  };
  const moveTo = (playerIndex: number, steps: number, diceTotal: number, isDouble: boolean, bot = false, sourcePlayers = players) => {
    let next = sourcePlayers.map(player => ({ ...player, owned: [...player.owned] }));
    const player = next[playerIndex];
    if (isDouble && doubleCount >= 2) {
      player.position = 10; player.jailed = 3; setDoubleCount(0); setMessage(`${player.name} rolled three doubles and went to the Impound Yard for up to three turns.`); setPlayers(next);
      if (playerIndex === 0) setTurnCount(value => value + 1);
      setTurn(playerIndex === 0 ? 1 : 0); return;
    }
    const old = player.position; const raw = old + steps;
    if (raw >= 40) { player.cash += 200; setMessage(`${player.name} passed Stage Start and collected KSh 200.`); }
    player.position = raw % 40;
    const tile = BOARD[player.position];
    if (tile.kind === "cop") { player.position = 10; player.jailed = 3; setMessage(`${player.name} was flagged and sent to the Impound Yard for up to three turns.`); }
    else if (tile.kind === "tax") { player.cash -= tile.fee ?? 0; setKitty(value => value + (tile.fee ?? 0)); setMessage(`${player.name} paid KSh ${tile.fee} into the Talanta match-day kitty.`); }
    else if (tile.kind === "parking") { player.cash += kitty; setMessage(`${player.name} landed at TALANTA STADIUM and collected the KSh ${kitty} match-day kitty.`); setKitty(0); }
    else if (tile.kind === "kitty" || tile.kind === "dispatch") {
      const cards = tile.kind === "kitty" ? KITTY_CARDS : DISPATCH_CARDS;
      const card = cards[Math.floor(Math.random() * cards.length)];
      if (card.includes("collect KSh 100")) player.cash += 100;
      else if (card.includes("collect KSh 150")) player.cash += 150;
      else if (card.includes("collect KSh 80")) player.cash += 80;
      else if (card.includes("pay KSh 50")) { player.cash -= 50; setKitty(value => value + 50); }
      else if (card.includes("pay KSh 100")) { player.cash -= 100; setKitty(value => value + 100); }
      else if (card.includes("pay KSh 60")) { player.cash -= 60; setKitty(value => value + 60); }
      else if (card.includes("collect KSh 30")) { player.cash += 30; next[1 - playerIndex].cash -= 30; }
      else if (card.includes("Advance to Stage Start")) { player.position = 0; player.cash += 200; }
      else if (card.includes("Advance to Karen")) player.position = 37;
      else if (card.includes("move back 3")) player.position = (player.position + 37) % 40;
      else if (card.includes("get out of the yard free")) player.freePasses += 1;
      else if (card.includes("Go to the yard")) { player.position = 10; player.jailed = 3; }
      else if (card.includes("Rainy-day")) player.cash += 100;
      else if (card.includes("88 Nairobi")) { if (player.owned.some(index => [26,27,29,31,32,34].includes(index))) player.cash += 200; }
      else if (card.includes("Fuel jump")) { const towers = player.owned.filter(index => BOARD[index].kind === "property" && (levels[String(index)] ?? 0) === 5).length; const amount = towers * 100; player.cash -= amount; setKitty(value => value + amount); }
      setMessage(`${player.name}: ${card}.`);
    } else if (tile.kind === "property" || tile.kind === "stage" || tile.kind === "utility") {
      const ownerIndex = next.findIndex(other => other.owned.includes(player.position));
      if (ownerIndex < 0) {
        if (playerIndex === 0) { setPending({ index: player.position, tile, diceTotal }); setMessage(`${tile.name} is unclaimed. Buy it for KSh ${tile.price}?`); setPlayers(next); return; }
        if (player.cash >= (tile.price ?? 999) + 80 && Math.random() > .2) { player.cash -= tile.price ?? 0; player.owned.push(player.position); setMessage(`${player.name} bought ${tile.name} for KSh ${tile.price}.`); }
        else setMessage(`${player.name} passed on ${tile.name}.`);
      } else if (ownerIndex !== playerIndex) {
        const rent = fare(tile, next[ownerIndex], diceTotal, levels);
        player.cash -= rent; next[ownerIndex].cash += rent; setMessage(`${player.name} paid KSh ${rent} fare to ${next[ownerIndex].name} at ${tile.name}.`);
      } else setMessage(`${player.name} landed on their own ${tile.name}.`);
    } else if (tile.kind === "start") setMessage(`${player.name} stopped at Stage Start.`);
    if (player.cash < 0) { setMessage(`${player.name} was repossessed. The game is over.`); finish(next); return; }
    setPlayers(next);
    if (playerIndex === 0) setTurnCount(value => value + 1);
    if (isDouble && player.jailed === 0) { setDoubleCount(value => value + 1); setMessage(current => `${current} Double! Roll again.`); }
    else { setDoubleCount(0); setTurn(playerIndex === 0 ? 1 : 0); }
    if (turnCount >= 39) finish(next);
  };
  const roll = (playerIndex: number, bot = false, values?: number[]) => {
    setRollId(id => id + 1);
    const d1 = values?.[0] ?? Math.floor(Math.random() * 6) + 1, d2 = values?.[1] ?? Math.floor(Math.random() * 6) + 1;
    setDice([d1, d2]);
    const player = players[playerIndex];
    if (player.jailed > 0) {
      const next = players.map(item => ({ ...item }));
      if (d1 === d2) { next[playerIndex].jailed = 0; setMessage(`${player.name} rolled doubles and left the yard.`); setPlayers(next); moveTo(playerIndex, d1 + d2, d1 + d2, false, bot, next); return; }
      else { next[playerIndex].jailed -= 1; setMessage(next[playerIndex].jailed === 0 ? `${player.name} served three yard turns and is free next turn.` : `${player.name} remains in the yard. Roll doubles or pay KSh 50.`); setPlayers(next); setTurn(playerIndex === 0 ? 1 : 0); return; }
    }
    moveTo(playerIndex, d1 + d2, d1 + d2, d1 === d2, bot);
  };
    const decideBuy = (buy: boolean) => {
    if (!pending) return;
    const next = players.map(player => ({ ...player, owned: [...player.owned] }));
    const player = next[0];
    if (buy && player.cash >= (pending.tile.price ?? 999)) { player.cash -= pending.tile.price ?? 0; player.owned.push(pending.index); setMessage(`You bought ${pending.tile.name}. Nice hustle!`); }
    else setMessage(`You passed on ${pending.tile.name}.`);
    const rolledDouble = Boolean(dice && dice[0] === dice[1]);
    setPlayers(next); setPending(null);
    if (rolledDouble && player.jailed === 0) setMessage(current => `${current} Double! Roll again.`);
    else { setDoubleCount(0); setTurn(1); }
  };
  const build = (index: number) => {
    const tile = BOARD[index]; if (!tile.group || tile.kind !== "property") return;
    const owner = players[0];
    if (turn !== 0 || pending || over) { setMessage("You can build between turns when it is your turn."); return; }
    const complete = (GROUPS[tile.group] ?? []).every(name => owner.owned.some(ownedIndex => BOARD[ownedIndex].name === name));
    if (!complete) { setMessage("Own the full colour set before building."); return; }
    const level = levels[String(index)] ?? 0;
    const groupLevels = owner.owned.filter(ownedIndex => BOARD[ownedIndex].group === tile.group).map(ownedIndex => levels[String(ownedIndex)] ?? 0);
    if (level >= 5 || level > Math.min(...groupLevels) || owner.cash < LEVEL_COST[tile.group]) { setMessage("Build evenly across the colour set and make sure you can cover the cost."); return; }
    setPlayers(all => all.map((player, playerIndex) => playerIndex === 0 ? { ...player, cash: player.cash - LEVEL_COST[tile.group!] } : player));
    setLevels(old => ({ ...old, [String(index)]: level + 1 }));
    setMessage(`${tile.name}: added ${level === 4 ? "the group's landmark tower" : `level ${level + 1}`}.`);
  };
  const reset = () => { setPlayers(makePlayers()); setLevels({}); setTurn(0); setTurnCount(0); setDice(null); setDoubleCount(0); setKitty(0); setPending(null); setInspected(null); setMessage("Poa! Roll the dice to start your route."); setOver(false); setReported(false); setIntro(false); onStart?.(); };
  const tiles = BOARD.map((tile, index) => ({ tile, index, position: tilePosition(index) }));
  const pips = dice ? `${dice[0]} + ${dice[1]} = ${dice[0] + dice[1]}` : "Ready for the first roll";
  const inspectedTile = inspected === null ? null : BOARD[inspected];

  return <div className="tycoon-game">
    <DicePopup key={rollId} open={!over && !intro && !pending} count={2} auto={turn === 1} label={turn === 0 ? "Your turn" : "Bot Makanga"} color={turn === 0 ? "#22c55e" : "#f472b6"} onRolled={values => roll(turn, turn === 1, values)} />
    {intro && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: "fixed", io^wÛ{hëÈÏ∂ªßq´^u±Ö‰ËÅ•π±•πîÏÅµÖ…ù•∏µ±ïô–ËÄŸ¡‡ÏÅÙ(πµ‹µ›•πëÕç…ïï∏Äπµ‹µ±•Õ–ÅÏÅµÖ‡µ°ï•ù°–ËÄƒƒ…¡‡ÏÅùÖ¿ËÄÕ¡‡ÏÅÙ(πµ‹µ°ΩµîµÕ’µµÖ…‰ÅÏÅùÖ¿ËÄ—¡‡ÏÅÙ(πµ‹µµΩπ—†µÕ’µµÖ…‰ÅÏÅë•Õ¡±Ö‰ËÅù…•êÏÅù…•êµ—ïµ¡±Ö—îµçΩ±’µπÃËÄ≈ô»Ä≈ô»ÏÅùÖ¿ËÄ·¡‡ÏÅ›•ë—†ËÄƒ¿¿îÏÅµÖ…ù•∏µ—Ω¿ËÄÕ¡‡ÏÅÙ(πµ‹µµΩπ—†µÕ’µµÖ…‰ÅÕ¡Ö∏ÅÏÅë•Õ¡±Ö‰ËÅù…•êÏÅùÖ¿ËÄ…¡‡ÏÅ¡Öëë•πúËÄŸ¡‡Ä·¡‡ÏÅâΩ…ëï»ËÄ≈¡‡ÅÕΩ±•êÅ…ùâÑ†Ã–∞ƒ‰‹∞‰–∞∏Ã»§ÏÅâΩ…ëï»µ…Öë•’ÃËÄÂ¡‡ÏÅâÖç≠ù…Ω’πêËÅ…ùâÑ†Ã–∞ƒ‰‹∞‰–∞∏¿‡§ÏÅ—ï·–µÖ±•ù∏ËÅ±ïô–ÏÅÙ(πµ‹µµΩπ—†µÕ’µµÖ…‰ÅÕµÖ±∞∞Äπµ‹µ…Ω’—îµÕ’µµÖ…‰∞Äπµ‹µëïµºµπΩ—îÅÏÅçΩ±Ω»ËÄçà›å’çÑÏÅôΩπ–µÕ•ÈîËÅç±Öµ¿†·¡‡∞Äƒ∏·Ÿ‹∞Äƒ≈¡‡§ÏÅ±•πîµ°ï•ù°–ËÄƒ∏»‘ÏÅÙ(πµ‹µµΩπ—†µÕ’µµÖ…‰ÅàÅÏÅçΩ±Ω»ËÄçîÂò—ò»ÏÅôΩπ–µÕ•ÈîËÅç±Öµ¿†ƒ¡¡‡∞Ä…Ÿ‹∞ÄƒÕ¡‡§ÏÅÙ(πµ‹µ…Ω’—îµÕ’µµÖ…‰ÅÏÅë•Õ¡±Ö‰ËÅâ±Ωç¨ÏÅ›•ë—†ËÄƒ¿¿îÏÅµÖ…ù•∏µ—Ω¿ËÄ…¡‡ÏÅΩŸï…ô±Ω‹ËÅ°•ëëï∏ÏÅ—ï·–µΩŸï…ô±Ω‹ËÅï±±•¡Õ•ÃÏÅ›°•—îµÕ¡ÖçîËÅπΩ›…Ö¿ÏÅÙ(πµ‹µëïµºµπΩ—îÅÏÅë•Õ¡±Ö‰ËÅâ±Ωç¨ÏÅΩ¡Öç•—‰ËÄ∏‹»ÏÅôΩπ–µÕ•ÈîËÅç±Öµ¿†›¡‡∞Äƒ∏’Ÿ‹∞ÄÂ¡‡§ÏÅÙ(πùÖµîµÖ……Ω‹ÅÏÅµ•∏µ°ï•ù°–ËÄ–…¡‡ÏÅµ•∏µ›•ë—†ËÄ–·¡‡ÏÅâΩ…ëï»ËÄ≈¡‡ÅÕΩ±•êÅ…ùâÑ†»–‘∞ƒ‹‰∞ƒ∞∏–§ÏÅâÖç≠ù…Ω’πêËÅ±•πïÖ»µù…Öë•ïπ–†ƒ–’ëïú±…ùâÑ†»–‘∞ƒ‹‰∞ƒ∞∏ƒ‡§±…ùâÑ†ƒ‘∞»Ã∞–»∞∏‡§§ÏÅçΩ±Ω»ËÄçò·ê‹‹‘ÏÅâΩ‡µÕ°ÖëΩ‹ËÅ•πÕï–Ä¿Ä≈¡‡Å…ùâÑ†»‘‘∞»‘‘∞»‘‘∞∏¿‡§∞Ä¿Ä—¡‡Äƒ…¡‡Äå¿¿¿‘ÏÅ—Ω’ç†µÖç—•Ω∏ËÅµÖπ•¡’±Ö—•Ω∏ÏÅÙ(πùÖµîµÖ……Ω‹ÅÕŸúÅÏÅ›•ë—†ËÄ»≈¡‡ÏÅ°ï•ù°–ËÄ»≈¡‡ÏÅÕ—…Ω≠îµ›•ë—†ËÄÃÏÅÙ((º®Åÿ‘ËÅ±ÖÂΩ’–Å±Ωç≠ïêÅ—ºÅ—°îÄÃ‰¡‡‡¿¿Å±•πîµÖ…–Ä°¡ï…çïπ–ÄÙÅÕŸúÅ’π•—ÃÄºÄÃ‰¿∞ÄºÄ‡¿¿§Ä®º(πµ‹µÕŸúÅÏÅô•±—ï»ËÅë…Ω¿µÕ°ÖëΩ‹†¿Ä¿Ä…¡‡Å…ùâÑ†»ƒ‹∞ƒƒ‰∞ÿ∞∏Ã§§ÏÅÙ(πµ‹µÕŸúÄπ∞µú∞Äπµ‹µÕŸúÄπ∞µÑ∞Äπµ‹µÕŸúÄπ∞µ»∞Äπµ‹µÕŸúÄπ∞µ•π¨ÅÏÅô•±∞ËÅπΩπîÏÅÕ—…Ω≠îµ±•πïçÖ¿ËÅ…Ω’πêÏÅÕ—…Ω≠îµ±•πï©Ω•∏ËÅ…Ω’πêÏÅÙ(πµ‹µÕŸúÄπ∞µ•π¨ÅÏÅÕ—…Ω≠îËÄçîÂò—ò»ÏÅÙ(πµ‹µÕŸúÄπ–µ•π¨ÅÏÅô•±∞ËÄçîÂò—ò»ÏÅôΩπ–µôÖµ•±‰ËÅUπâΩ’πëïê∞ÅMÂπî∞ÅÕÖπÃµÕï…•òÏÅÙÄπµ‹µÕŸúÄπ–µù…ïï∏ÅÏÅô•±∞ËÅŸÖ»†¥µùº§ÏÅÙ(πµ‹µ›•πëÕç…ïï∏ÅÏÅ±ïô–ËÄƒ»∏¿‘îÏÅ—Ω¿ËÄƒ‘îÏÅ›•ë—†ËÄ‹‘∏‰îÏÅ°ï•ù°–ËÄ»‡∏»‘îÏÅ¡Öëë•πúËÄƒ∏»îÄÃ∏–îÏÅÙ(πµ‹µëÖÕ†ÅÏÅ±ïô–ËÄƒÿ∏‰îÏÅ—Ω¿ËÄ–‘∏»‘îÏÅ›•ë—†ËÄÿÿ∏»îÏÅ°ï•ù°–ËÄ‘∏»‘îÏÅ¡Öëë•πúËÄ¿ÏÅùÖ¿ËÄ’¡‡ÏÅÙ(πµ‹µµ•……Ω»ÅÏÅ—Ω¿ËÄƒ‹∏‰îÄÖ•µ¡Ω…—Öπ–ÏÅ°ï•ù°–ËÄ»‡îÄÖ•µ¡Ω…—Öπ–ÏÅ›•ë—†ËÄƒ¿îÄÖ•µ¡Ω…—Öπ–ÏÅÙ(πµ‹µµ•……Ω»µ∞ÅÏÅ±ïô–ËÄƒ∏»‡îÄÖ•µ¡Ω…—Öπ–ÏÅÙÄπµ‹µµ•……Ω»µ»ÅÏÅ…•ù°–ËÄƒ∏»‡îÄÖ•µ¡Ω…—Öπ–ÏÅ±ïô–ËÅÖ’—ºÄÖ•µ¡Ω…—Öπ–ÏÅÙ(πµ‹µ¡±Ö—îÅÏÅ±ïô–ËÄƒÃ∏‡‘îÏÅ—Ω¿ËÄ‡‘∏»‘îÏÅ›•ë—†ËÄ‹»∏ÃîÏÅ°ï•ù°–ËÄ‘∏ÿîÏÅâÖç≠ù…Ω’πêËÅ—…ÖπÕ¡Ö…ïπ–ÏÅâΩ‡µÕ°ÖëΩ‹ËÅπΩπîÏÅâΩ…ëï»ËÄ¿ÏÅÙ(πµ‹µ¡±Ö—îÈπΩ–†Èë•ÕÖâ±ïê§ÈÖç—•ŸîÅÏÅâÖç≠ù…Ω’πêËÅ…ùâÑ†»ƒ‹∞ƒƒ‰∞ÿ∞∏ƒ‘§ÏÅÙ(πµ‹µâÖç¨ÅÏÅ±ïô–ËÄƒ∏‡îÏÅ—Ω¿ËÄƒ¿∏‘îÏÅ›•ë—†ËÄƒ»∏‡îÏÅ°ï•ù°–ËÄ–∏‹‘îÏÅâΩ…ëï»ËÄ¿ÏÅâÖç≠ù…Ω’πêËÅ—…ÖπÕ¡Ö…ïπ–ÏÅâΩ…ëï»µ…Öë•’ÃËÄ‰Â¡‡ÏÅÙ(πµ‹µâÖëùîÅÏÅ±ïô–ËÄ‡Ã∏ÿîÏÅ…•ù°–ËÅÖ’—ºÏÅ—Ω¿ËÄƒ¿∏‘îÏÅ›•ë—†ËÄƒ–∏ÿîÏÅ°ï•ù°–ËÄ–∏‹‘îÏÅ¡Öëë•πúËÄ¿ÏÅâΩ…ëï»ËÄ¿ÏÅâÖç≠ù…Ω’πêËÅ—…ÖπÕ¡Ö…ïπ–ÏÅë•Õ¡±Ö‰ËÅù…•êÏÅ¡±Öçîµ•—ïµÃËÅçïπ—ï»ÏÅôΩπ–µÕ•ÈîËÄ∏Ÿ…ï¥ÏÅÙ(πµ‹µ≠ïÂÃ»ÅÏÅ¡ΩÕ•—•Ω∏ËÅÖâÕΩ±’—îÏÅ•πÕï–ËÄ¿ÏÅ¡Ω•π—ï»µïŸïπ—ÃËÅπΩπîÏÅËµ•πëï‡ËÄÃÏÅÙ(πµ‹µ¨ÅÏÅ¡ΩÕ•—•Ω∏ËÅÖâÕΩ±’—îÏÅ¡Ω•π—ï»µïŸïπ—ÃËÅÖ’—ºÏÅâÖç≠ù…Ω’πêËÅ—…ÖπÕ¡Ö…ïπ–ÏÅâΩ…ëï»ËÄ¿ÏÅçΩ±Ω»ËÄçôôòÏÅôΩπ–ËÄ‡¿¿Äƒ∏≈…ï¥ÅŸÖ»†¥µôΩπ–µµΩπº§ÏÅç’…ÕΩ»ËÅ¡Ω•π—ï»ÏÅ¡Öëë•πúËÄ¿ÏÅë•Õ¡±Ö‰ËÅù…•êÏÅ¡±Öçîµ•—ïµÃËÅçïπ—ï»ÏÅÙ(πµ‹µ¨Èë•ÕÖâ±ïêÅÏÅΩ¡Öç•—‰ËÄ∏‘ÏÅç’…ÕΩ»ËÅëïôÖ’±–ÏÅÙ(πµ‹µ¨ÈπΩ–†Èë•ÕÖâ±ïê§ÈÖç—•ŸîÅÏÅâÖç≠ù…Ω’πêËÅ…ùâÑ†»»∞ƒÿÃ∞‹–∞∏Ã§ÏÅÙ(πµ‹µ¨Åï¥ÅÏÅ¡ΩÕ•—•Ω∏ËÅ…ï±Ö—•ŸîÏÅôΩπ–µÕ—Â±îËÅπΩ…µÖ∞ÏÅë•Õ¡±Ö‰ËÅù…•êÏÅ¡±Öçîµ•—ïµÃËÅçïπ—ï»ÏÅ¡Öëë•πúËÄ’¡‡ÄÂ¡‡ÏÅÙ(πµ‹µ¨Åï¥ËÈâïôΩ…îÅÏÅçΩπ—ïπ–ËÄààÏÅ¡ΩÕ•—•Ω∏ËÅÖâÕΩ±’—îÏÅ•πÕï–ËÄ¿ÏÅ¡Ω•π—ï»µïŸïπ—ÃËÅπΩπîÏÅâÖç≠ù…Ω’πêË(ÄÅ±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Ä¿Ä¿ÄºÄŸ¡‡Äƒ∏’¡‡Åπºµ…ï¡ïÖ–∞Å±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Ä¿Ä¿ÄºÄƒ∏’¡‡ÄŸ¡‡Åπºµ…ï¡ïÖ–∞(ÄÅ±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Äƒ¿¿îÄ¿ÄºÄŸ¡‡Äƒ∏’¡‡Åπºµ…ï¡ïÖ–∞Å±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Äƒ¿¿îÄ¿ÄºÄƒ∏’¡‡ÄŸ¡‡Åπºµ…ï¡ïÖ–∞(ÄÅ±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Ä¿Äƒ¿¿îÄºÄŸ¡‡Äƒ∏’¡‡Åπºµ…ï¡ïÖ–∞Å±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Ä¿Äƒ¿¿îÄºÄƒ∏’¡‡ÄŸ¡‡Åπºµ…ï¡ïÖ–∞(ÄÅ±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Äƒ¿¿îÄƒ¿¿îÄºÄŸ¡‡Äƒ∏’¡‡Åπºµ…ï¡ïÖ–∞Å±•πïÖ»µù…Öë•ïπ–°ŸÖ»†¥µùº§∞ÅŸÖ»†¥µùº§§Äƒ¿¿îÄƒ¿¿îÄºÄƒ∏’¡‡ÄŸ¡‡Åπºµ…ï¡ïÖ–ÏÅÙ((º®ÅÿÿËÅ¡Ω¿µ’¿Å›Ö±±ï–Ä°ÖâΩ’–Ä‰»îÅΩòÅ—°îÅÕç…ïï∏∞Åâ±Öç¨Åâï°•πê§∞ÅÕ¡•ππ•πúÄÃ∞Å1ÅÖ±ï…—Ã∞Åç±ïÖ…ï»Åë•ù•—ÃÄ®º)≠ïÂô…ÖµïÃÅµ‹µ¡Ω¿ÅÏÅô…Ω¥ÅÏÅΩ¡Öç•—‰ËÄ¿ÏÅ—…ÖπÕôΩ…¥ËÅÕçÖ±î†∏‰§ÏÅÙÅ—ºÅÏÅΩ¡Öç•—‰ËÄƒÏÅ—…ÖπÕôΩ…¥ËÅÕçÖ±î†ƒ§ÏÅÙÅÙ(πµ‹µâÖç¨ÅÏÅ¡ΩÕ•—•Ω∏ËÅô•·ïêÄÖ•µ¡Ω…—Öπ–ÏÅ±ïô–ËÄƒ¡¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅ—Ω¿ËÄƒ¡¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅ›•ë—†ËÄÃŸ¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅ°ï•ù°–ËÄÃŸ¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅâΩ…ëï»ËÄƒ∏’¡‡ÅÕΩ±•êÅŸÖ»†¥µùº§ÄÖ•µ¡Ω…—Öπ–ÏÅâΩ…ëï»µ…Öë•’ÃËÄ‘¿îÄÖ•µ¡Ω…—Öπ–ÏÅâÖç≠ù…Ω’πêËÄå¿¿¿ÄÖ•µ¡Ω…—Öπ–ÏÅçΩ±Ω»ËÅŸÖ»†¥µùº§ÏÅë•Õ¡±Ö‰ËÅù…•êÏÅ¡±Öçîµ•—ïµÃËÅçïπ—ï»ÏÅËµ•πëï‡ËÄ‘ÏÅÙ(πµ‹µâÖëùîÅÏÅ¡ΩÕ•—•Ω∏ËÅô•·ïêÄÖ•µ¡Ω…—Öπ–ÏÅ…•ù°–ËÄƒ¡¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅ±ïô–ËÅÖ’—ºÄÖ•µ¡Ω…—Öπ–ÏÅ—Ω¿ËÄƒ¡¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅ›•ë—†ËÅÖ’—ºÄÖ•µ¡Ω…—Öπ–ÏÅ°ï•ù°–ËÄÃŸ¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅ¡Öëë•πúËÄ¿Äƒ—¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅâΩ…ëï»ËÄƒ∏’¡‡ÅÕΩ±•êÅŸÖ»†¥µ…ïÖë‰§ÄÖ•µ¡Ω…—Öπ–ÏÅâΩ…ëï»µ…Öë•’ÃËÄ‰Â¡‡ÄÖ•µ¡Ω…—Öπ–ÏÅë•Õ¡±Ö‰ËÅù…•êÏÅ¡±Öçîµ•—ïµÃËÅçïπ—ï»ÏÅâÖç≠ù…Ω’πêËÄå¿¿¿ÄÖ•µ¡Ω…—Öπ–ÏÅçΩ±Ω»ËÅŸÖ»†¥µ…ïÖë‰§ÏÅËµ•πëï‡ËÄ‘ÏÅÙ(πµ‹µ—°…ïîÅÏÅ¡ΩÕ•—•Ω∏ËÅÖâÕΩ±’—îÏÅ±ïô–ËÄ‘¿îÏÅ—Ω¿ËÄ‘ÿ∏‘îÏÅ›•ë—†ËÄ‰∏»îÏÅÖÕ¡ïç–µ…Ö—•ºËÄƒÏÅ—…ÖπÕôΩ…¥ËÅ—…ÖπÕ±Ö—î†¥‘¿î∞Ä¥‘¿î§ÏÅâΩ…ëï»µ…Öë•’ÃËÄ‘¿îÏÅë•Õ¡±Ö‰ËÅù…•êÏÅ¡±Öçîµ•—ïµÃËÅçïπ—ï»ÏÅâÖç≠ù…Ω’πêËÄå¿¿¿ÏÅâΩ…ëï»ËÄ…¡‡ÅÕΩ±•êÅŸÖ»†¥µÕ—Ω¿§ÏÅâΩ‡µÕ°ÖëΩ‹ËÅ•πÕï–Ä¿Ä¿Ä¿ÄÕ¡‡Äå¿¿¿∞Å•πÕï–Ä¿Ä¿Ä¿Ä–∏’¡‡ÅŸÖ»†¥µ…ïÖë‰§ÏÅçΩ±Ω»ËÅŸÖ»†¥µ…ïÖë‰§ÏÅôΩπ–ËÄ‰¿¿Äƒ∏¿’…ï¥ÅUπâΩ’πëïê∞ÅMÂπî∞ÅÕÖπÃµÕï…•òÏÅËµ•πëï‡ËÄ–ÏÅ¡Ω•π—ï»µïŸïπ—ÃËÅπΩπîÏÅÙ(πµ‹µ—°…ïîπÕ¡•∏ÅÏÅÖπ•µÖ—•Ω∏ËÅµ‹µÕ¡•∏ÕêÄ∏‘’ÃÅïÖÕîµ•∏µΩ’–ÏÅÙ)≠ïÂô…ÖµïÃÅµ‹µÕ¡•∏ÕêÅÏÅô…Ω¥ÅÏÅ—…ÖπÕôΩ…¥ËÅ—…ÖπÕ±Ö—î†¥‘¿î∞Ä¥‘¿î§Å¡ï…Õ¡ïç—•Ÿî†Ã¿¡¡‡§Å…Ω—Ö—ïd†¿§ÏÅÙÅ—ºÅÏÅ—…ÖπÕôΩ…¥ËÅ—…ÖπÕ±Ö—î†¥‘¿î∞Ä¥‘¿î§Å¡ï…Õ¡ïç—•Ÿî†Ã¿¡¡‡§Å…Ω—Ö—ïd†Ãÿ¡ëïú§ÏÅÙÅÙ(πµ‹µÕŸúÄπ∞µúπµ‹µ±ïêÅÏÅçΩ±Ω»ËÅŸÖ»†¥µùº§ÏÅÙÄπµ‹µÕŸúÄπ∞µÑπµ‹µ±ïêÅÏÅçΩ±Ω»ËÅŸÖ»†¥µ…ïÖë‰§ÏÅÙÄπµ‹µÕŸúÄπ∞µ»πµ‹µ±ïêÅÏÅçΩ±Ω»ËÅŸÖ»†¥µÕ—Ω¿§ÏÅÙ(πµ‹µÕŸúπΩ¨Äπµ‹µ±ïêÅÏÅô•±∞ËÅç’……ïπ—Ω±Ω»ÏÅÖπ•µÖ—•Ω∏ËÅµ‹µÖ±ï…–Ä∏ÕÃÅïÖÕîµ•∏µΩ’–Ä‹ÏÅô•±—ï»ËÅë…Ω¿µÕ°ÖëΩ‹†¿Ä¿ÄŸ¡‡Åç’……ïπ—Ω±Ω»§ÏÅÙ(πµ‹µÕŸúπôÖ•∞Äπµ‹µ±ïêÅÏÅô•±∞ËÅŸÖ»†¥µÕ—Ω¿§ÏÅÕ—…Ω≠îËÅŸÖ»†¥µÕ—Ω¿§ÏÅÖπ•µÖ—•Ω∏ËÅµ‹µÖ±ï…–Ä∏»…ÃÅïÖÕîµ•∏µΩ’–Ä‰ÏÅô•±—ï»ËÅë…Ω¿µÕ°ÖëΩ‹†¿Ä¿ÄŸ¡‡ÅŸÖ»†¥µÕ—Ω¿§§ÏÅÙ)≠ïÂô…ÖµïÃÅµ‹µÖ±ï…–ÅÏÄ¿î∞Äƒ¿¿îÅÏÅΩ¡Öç•—‰ËÄƒÏÅÙÄ‘¿îÅÏÅΩ¡Öç•—‰ËÄ∏»ÏÅÙÅÙ(πµ‹µâÖ±Öπçîµâ•úÅÏÅôΩπ–µÕ•ÈîËÅç±Öµ¿†»∏≈…ï¥∞Äƒƒ∏’Ÿ‹∞ÄÃ∏≈…ï¥§ÄÖ•µ¡Ω…—Öπ–ÏÅ—ï·–µÖ±•ù∏ËÅçïπ—ï»ÏÅµÖ…ù•∏ËÄ¿ÄÖ•µ¡Ω…—Öπ–ÏÅÙ(πµ‹µ›ÃµµÕúÄπµ‹µÖ’—ºÅÏÅµÖ…ù•∏µâΩ——Ω¥ËÄ…¡‡ÏÅÙ(((º®Åÿ‡ËÅù…ïï∏ÅâΩë‰ÅΩ’—±•πîÅ±•ù°—ÃÅ’¿Å±•≠îÅµÖ—Ö—‘Å1ÅÕ—…•¡ÃÅÖô—ï»ÅÑÅ—…ÖπÕÖç—•Ω∏Ä®º(πµ‹µÕŸúπΩ¨Äπµ‹µâΩë‰∞Äπµ‹µÕŸúπΩ¨Äπ∞µúÅÏÅÖπ•µÖ—•Ω∏ËÅµ‹µÕ—…•¿Ä∏ÕÃÅïÖÕîµ•∏µΩ’–Ä‹ÏÅô•±—ï»ËÅë…Ω¿µÕ°ÖëΩ‹†¿Ä¿Ä›¡‡ÅŸÖ»†¥µùº§§ÏÅÙ(πµ‹µÕŸúπôÖ•∞Äπµ‹µâΩë‰∞Äπµ‹µÕŸúπôÖ•∞Äπ∞µúÅÏÅÕ—…Ω≠îËÅŸÖ»†¥µÕ—Ω¿§ÏÅÖπ•µÖ—•Ω∏ËÅµ‹µÕ—…•¿Ä∏»…ÃÅïÖÕîµ•∏µΩ’–Ä‰ÏÅô•±—ï»ËÅë…Ω¿µÕ°ÖëΩ‹†¿Ä¿Ä›¡‡ÅŸÖ»†¥µÕ—Ω¿§§ÏÅÙ)≠ïÂô…ÖµïÃÅµ‹µÕ—…•¿ÅÏÄ¿î∞ƒ¿¿îÅÏÅÕ—…Ω≠îµ›•ë—†ËÄ»∏–ÏÅΩ¡Öç•—‰ËÄƒÏÅÙÄ‘¿îÅÏÅÕ—…Ω≠îµ›•ë—†ËÄ–∏»ÏÅΩ¡Öç•—‰ËÄ∏‘‘ÏÅÙÅÙ((º®Å5Ö¿Å¡Ω¿µ’¡ÃËÅëÖ…¨ÅçÖ…êÅ›•—†Å±•ù°–Å—ï·–ÅÕºÅ—°ï‰ÅÖ…îÅÖ±›ÖÂÃÅ…ïÖëÖâ±îÄ®º(πµÖ¡±•â…ïù∞µ¡Ω¡’¿µçΩπ—ïπ—ÌâÖç≠ù…Ω’πêËå¡àƒ‘Ã¿ÌçΩ±Ω»Ëçò·ôÖôåÌâΩ…ëï»Ë≈¡‡ÅÕΩ±•êÄçôôôôôòÃÃÌâΩ…ëï»µ…Öë•’ÃËƒ…¡‡ÌâΩ‡µÕ°ÖëΩ‹Ë¿ÄŸ¡‡Ä»…¡‡Äå¿¿¡ÑÌ¡Öëë•πúËƒ¡¡‡Äƒ…¡·Ù(πµÖ¡±•â…ïù∞µ¡Ω¡’¿µç±ΩÕîµâ’——ΩπÌçΩ±Ω»Ëççâê’îƒÌôΩπ–µÕ•ÈîËƒ·¡·Ù(πµÖ¡±•â…ïù∞µ¡Ω¡’¿µÖπç°Ω»µ—Ω¿ÄπµÖ¡±•â…ïù∞µ¡Ω¡’¿µ—•¡ÌâΩ…ëï»µâΩ——Ω¥µçΩ±Ω»Ëå¡àƒ‘Ã¡Ù(πµÖ¡±•â…ïù∞µ¡Ω¡’¿µÖπç°Ω»µâΩ——Ω¥ÄπµÖ¡±•â…ïù∞µ¡Ω¡’¿µ—•¡ÌâΩ…ëï»µ—Ω¿µçΩ±Ω»Ëå¡àƒ‘Ã¡Ù(πµÖ¡±•â…ïù∞µ¡Ω¡’¿µÖπç°Ω»µ±ïô–ÄπµÖ¡±•â…ïù∞µ¡Ω¡’¿µ—•¡ÌâΩ…ëï»µ…•ù°–µçΩ±Ω»Ëå¡àƒ‘Ã¡Ù(πµÖ¡±•â…ïù∞µ¡Ω¡’¿µÖπç°Ω»µ…•ù°–ÄπµÖ¡±•â…ïù∞µ¡Ω¡’¿µ—•¡ÌâΩ…ëï»µ±ïô–µçΩ±Ω»Ëå¡àƒ‘Ã¡Ù((º®Å5Ö…≠ï–ËÅ—°îÅïµ¡—‰Å¡ÖùîÅ±ÖÂï»Åµ’Õ–ÅπΩ–Åâ±Ωç¨Å—°îÅµÖ¿∏Å=π±‰Å—°îÅ…ïÖ∞Å¡Öπï±ÃÅçÖ—ç†Å—Ω’ç°ïÃ∏Ä®º(πµÖ…≠ï–µ¡ÖùîÄ¯Äπ•ππï»ÅÏÅ¡Ω•π—ï»µïŸïπ—ÃËÅπΩπîÏÅÙ(πµÖ…≠ï–µ¡ÖùîÄ¯Äπ•ππï»Ä¯Ä®ÅÏÅ¡Ω•π—ï»µïŸïπ—ÃËÅÖ’—ºÏÅÙ(