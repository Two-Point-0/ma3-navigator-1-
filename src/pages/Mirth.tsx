import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import SearchPicker from "@/components/SearchPicker";
import { motion, AnimatePresence } from "framer-motion";
import { Gamepad2, Search, Heart, ThumbsUp, Users, X, Swords, MessageSquareQuote, Crown, Dices, Brain, Grid3x3, BusFront, LoaderCircle, Trophy, Star, MapPin, Sparkles, Shield, Volume2, Zap, Gem, Route, PlusCircle, ShoppingBag, Puzzle, Grid2x2, Target, Mic2, Hammer, Landmark } from "lucide-react";
import GameShell from "@/components/GameShell";
import { toast } from "sonner";
import PageTabs from "@/components/PageTabs";
import NganyaShop from "@/components/NganyaShop";
import RouteKing, { submitKingScore, beginKingGame } from "@/components/RouteKing";
import MirthSocialPanel from "@/components/MirthSocialPanel";
import { StatBars } from "@/components/MatatuRateCard";
import MirthWeeklyLeaderboard from "@/components/MirthWeeklyLeaderboard";
import { useSheet } from "@/lib/useSheet";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import MapLibreView, { MapLibreHandle } from "@/components/MapLibreView";
import maplibregl from "maplibre-gl";
import { removeLineLayer, setLineLayer } from "@/lib/mapLayers";

type Section = "games" | "nganya" | "shop";
type GameDef = { id: string; name: string; Icon: React.ElementType; desc: string; players: string };
type Nganya = { id: string; display_name: string; sacco: string | null; route_code: string; route_label: string | null; image_url: string | null };
type Season = { id: string; title: string; season_year: number; status: "open" | "finalists"; opens_on: string; closes_on: string; finalist_limit: number };
type SeasonCandidate = Nganya & { finalist: boolean; voteCount: number };
type PointEvent = { activity: "nganya_vote" | "poi_navigation"; reference_key: string; points: number };
type StyleAverage = { artwork: number; sound: number; lighting: number; comfort: number; driving: number; service: number; rating_count: number };
type AnnualRow = Nganya & { active: boolean; vote_count: number; matatu_id?: string };
type RouteShape = { route_code: string; route_label: string; geometry: any };
const NAIROBI: [number, number] = [-1.2864, 36.8172];
function geoLines(value: any): [number, number][][] {
  if (!value) return [];
  if (value.type === "Feature") return geoLines(value.geometry);
  if (value.type === "FeatureCollection") return (value.features ?? []).flatMap((feature: any) => geoLines(feature));
  if (value.type === "LineString") return [value.coordinates ?? []];
  if (value.type === "MultiLineString") return value.coordinates ?? [];
  if (value.type === "GeometryCollection") return (value.geometries ?? []).flatMap((geometry: any) => geoLines(geometry));
  return [];
}

const GAMES: GameDef[] = [
  { id: "mchongwano", name: "Mchongwano Live", Icon: Mic2, desc: "Live roast battles and tournaments. The audience votes for the winner.", players: "Live · 2 fighters + crowd" },
  { id: "tycoon", name: "Nairobi Tycoon", Icon: Landmark, desc: "A Nairobi property-trading board game: buy estates and stages, build landmarks and collect fares.", players: "You vs bot" },
  { id: "ludo", name: "Ludo", Icon: Dices, desc: "2 to 4 players. Play the computer, pass the phone around, or join friends online with a room code.", players: "2–4 players · online" },
  { id: "pool", name: "Pool", Icon: Target, desc: "8-ball pool. Touch to aim, drag the power pad to shoot. Play the computer or pass the phone.", players: "1–2 players" },
  { id: "chess", name: "Chess", Icon: Crown, desc: "Classic strategy: you play white against the computer.", players: "Route King" },
  { id: "trivia", name: "Trivia", Icon: Brain, desc: "Pick Kenya or world categories and a level. Five questions a round.", players: "Route King" },
  { id: "memory", name: "Matatu Match", Icon: Puzzle, desc: "Flip cards and find the pairs. 6 levels, and 1 to 3 players.", players: "Route King" },
  { id: "snake", name: "Matatu Passenger Run", Icon: Target, desc: "Drive around Nairobi stages and collect waiting passengers. Watch out: if a cop pops up and you pick him, you are impounded.", players: "Route King" },
  { id: "whack", name: "Matatu Stage Rush", Icon: Hammer, desc: "Drive your nganya up the road. Dodge traffic, avoid cops next to passengers and escape the police car chasing you.", players: "Arcade" },
  { id: "blocks", name: "Kanairo Blocks", Icon: Grid3x3, desc: "3D-style falling blocks. Pack full lines like a matatu at rush hour.", players: "Arcade" },
  { id: "pacrun", name: "Matatu Pac-Run", Icon: BusFront, desc: "Drive the roads, pick up every passenger and run from the cops. Grab the 💰 and they turn blue.", players: "Arcade" },
  { id: "crush", name: "Mayai Gonga", Icon: Sparkles, desc: "Match three eggs of the same animal: chicken, duck, crocodile and more. Swipe to swap and chain big combos.", players: "Arcade" },
];
// Brand colours show how much you play each game: red = not touched yet, amber = tried it, green = you play it a lot.
const PLAYS_KEY = "ma3_game_plays";
const readPlays = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(PLAYS_KEY) || "{}"); } catch { return {}; } };
const playTone = (count: number) => count >= 3 ? { color: "var(--go)", label: "You play this a lot" } : count >= 1 ? { color: "var(--ready)", label: "Tried it" } : { color: "var(--stop)", label: "Not played yet" };
const LazyTrivia = lazy(() => import("@/components/TriviaGame"));
const LazyPool = lazy(() => import("@/components/PoolGame"));
const LazyChess = lazy(() => import("@/components/ChessGame"));
const LazyLudo = lazy(() => import("@/components/LudoGame"));
const LazyMemory = lazy(() => import("@/components/MiniGames").then(m => ({ default: m.MemoryGame })));
const LazyG2048 = lazy(() => import("@/components/MiniGames").then(m => ({ default: m.Game2048 })));
const LazySnake = lazy(() => import("@/components/MiniGames").then(m => ({ default: m.SnakeGame })));
const LazyWhack = lazy(() => import("@/components/ArcadeGames").then(m => ({ default: m.StageRushGame })));
const LazyBlocks = lazy(() => import("@/components/ArcadeGames").then(m => ({ default: m.BlocksGame })));
const LazyPacRun = lazy(() => import("@/components/ArcadeGames").then(m => ({ default: m.PacRunGame })));
const LazyCrush = lazy(() => import("@/components/ArcadeGames").then(m => ({ default: m.SnackCrushGame })));
const LazyMchongwano = lazy(() => import("@/components/Mchongwano"));
const LazyTycoon = lazy(() => import("@/components/TycoonGame"));
const FAVOURITES_KEY = "ma3_nganya_favourites_v1";
const TAB_OPTIONS = [
  { id: "games", label: "Games", Icon: Swords },
  { id: "nganya", label: "Nganya", Icon: BusFront },
  { id: "shop", label: "Shop", Icon: ShoppingBag },
] as const;
const STAT_COLOURS = ["linear-gradient(90deg,#a855f7,#d8b4fe)", "linear-gradient(90deg,#f97316,#fdba74)", "linear-gradient(90deg,#06b6d4,#67e8f9)", "linear-gradient(90deg,#22c55e,#86efac)"];
const STAT_ICONS = [Shield, Volume2, Zap, Gem];
const RATING_FIELDS = [
  { key: "artwork", label: "Armour & exterior art" }, { key: "sound", label: "Music system" },
  { key: "lighting", label: "Lighting & entertainment" }, { key: "driving", label: "Driving style" },
  { key: "service", label: "Service & cleanliness" }, { key: "comfort", label: "Passenger comfort" },
] as const;
function kenyaDate() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }

export default function MirthPage() {
  const [kingTick, setKingTick] = useState(0);
  const [redeemablePoints, setRedeemablePoints] = useState<number | null>(null);
  const [section, setSection] = useState<Section>("games");
  const [playContext, setPlayContext] = useState<"onboard" | "home" | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = useSheet("peek");
  const [gameQuery, setGameQuery] = useState("");
  const [gameChoice, setGameChoice] = useState(GAMES[0].id);
  const [plays, setPlays] = useState<Record<string, number>>(readPlays);
  const bumpPlay = (id: string) => setPlays(current => { const next = { ...current, [id]: (current[id] ?? 0) + 1 }; try { localStorage.setItem(PLAYS_KEY, JSON.stringify(next)); } catch { /* private mode */ } return next; });
  const [gameRadius, setGameRadius] = useState(5);
  const [gameMatchMode, setGameMatchMode] = useState<"onboard" | "same-route">("onboard");
  const [gameRoute, setGameRoute] = useState("");
  const [triviaStarted, setTriviaStarted] = useState(() => sessionStorage.getItem(`mirth-trivia-start-${kenyaDate()}`) === "1");
  const [arcadeDone, setArcadeDone] = useState(() => localStorage.getItem(`mirth-arcade-finish-${kenyaDate()}`) === "1");
  const [saccoQuery, setSaccoQuery] = useState("");
  const [nganyaQuery, setNganyaQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState("all");
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const [selectedGame, setSelectedGame] = useState<GameDef | null>(null);
  const [joinCode, setJoinCode] = useState<string | undefined>(undefined);
  // A challenge link from the matatu chat opens straight into the online room: /mirth?game=ludo&room=ABCD
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const context = params.get("play");
    if (context === "onboard" || context === "home") setPlayContext(context);
    const route = params.get("route");
    if (route) localStorage.setItem("ma3_king_route", route);
    const game = GAMES.find(item => item.id === params.get("game"));
    const room = (params.get("room") ?? "").toUpperCase().slice(0, 4);
    if (game && room.length === 4) { setJoinCode(room); setSelectedGame(game); window.history.replaceState(null, "", window.location.pathname); }
  }, []);
  const [selectedNganya, setSelectedNganya] = useState<Nganya | null>(null);
  const [styleAverage, setStyleAverage] = useState<StyleAverage | null>(null);
  const [ratingForm, setRatingForm] = useState<Record<string, string>>({ artwork: "", sound: "", lighting: "", comfort: "", driving: "", service: "" });
  const [matatus, setMatatus] = useState<Nganya[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [votedRoutes, setVotedRoutes] = useState<Set<string>>(new Set());
  const [dailyEvents, setDailyEvents] = useState<PointEvent[]>([]);
  const [season, setSeason] = useState<Season | null>(null);
  const [seasonCandidates, setSeasonCandidates] = useState<SeasonCandidate[]>([]);
  const [seasonPick, setSeasonPick] = useState<string | null>(null);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [leaderboardYear, setLeaderboardYear] = useState(Number(kenyaDate().slice(0, 4)));
  const [leaderboardQuery, setLeaderboardQuery] = useState("");
  const [annualLeaderboard, setAnnualLeaderboard] = useState<AnnualRow[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [routeShapes, setRouteShapes] = useState<RouteShape[]>([]);
  const [mirthMap, setMirthMap] = useState<maplibregl.Map | null>(null);
  const mirthMapRef = useRef<MapLibreHandle>(null);
  const [favourites, setFavourites] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(FAVOURITES_KEY) || "[]") as string[]); }
    catch { return new Set(); }
  });
  const [loading, setLoading] = useState(false);
  const [backendReady, setBackendReady] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    void supabase.rpc("my_spendable_points").then(({ data, error }) => { if (!error && data != null) setRedeemablePoints(Number(data)); });
  }, [kingTick]);
  const [personalBests, setPersonalBests] = useState<Record<string, number>>(() => {
    try { return JSON.parse(localStorage.getItem("mirth_personal_bests_v1") || "{}"); }
    catch { return {}; }
  });

  const submitFinishedScore = (game: string, points: number) => {
    const score = Math.max(0, Math.min(100, Math.round(points)));
    setPersonalBests(current => {
      const next = { ...current, [game]: Math.max(current[game] ?? 0, score) };
      localStorage.setItem("mirth_personal_bests_v1", JSON.stringify(next));
      return next;
    });
    if (["memory", "snake", "whack"].includes(game)) {
      localStorage.setItem(`mirth-arcade-finish-${kenyaDate()}`, "1"); setArcadeDone(true);
    }
    void submitKingScore(game, score).then(result => {
      toast(result.message);
      if (result.ok) setKingTick(tick => tick + 1);
    });
  };

  const markTriviaStarted = () => {
    sessionStorage.setItem(`mirth-trivia-start-${kenyaDate()}`, "1"); setTriviaStarted(true);
    void beginKingGame("trivia");
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      const [{ data, error }, { data: totals }] = await Promise.all([
        supabase!.from("nganya_matatus").select("id,display_name,sacco,route_code,route_label,image_url").eq("active", true).order("route_code").order("display_name"),
        supabase!.rpc("get_nganya_vote_totals"),
      ]);
      if (cancelled) return;
      if (error) { setBackendReady(false); setLoading(false); return; }
      const activeMatatus = (data ?? []) as Nganya[];
      setMatatus(activeMatatus);
      setCounts(Object.fromEntries((totals ?? []).map((row: { matatu_id: string; vote_count: number }) => [row.matatu_id, Number(row.vote_count)])));
      const { data: authData } = await supabase!.auth.getUser();
      if (authData.user) {
        const [{ data: ownVotes }, { data: events }] = await Promise.all([
          supabase!.from("nganya_votes").select("route_code").eq("user_id", authData.user.id).eq("vote_date", kenyaDate()),
          supabase!.from("nganya_point_events").select("activity,reference_key,points").eq("user_id", authData.user.id).eq("event_date", kenyaDate()),
        ]);
        if (!cancelled) {
          setVotedRoutes(new Set((ownVotes ?? []).map((row: { route_code: string }) => row.route_code)));
          setDailyEvents((events ?? []) as PointEvent[]);
        }
      }
      const { data: activeSeason } = await supabase!.from("nganya_seasons").select("id,title,season_year,status,opens_on,closes_on,finalist_limit").in("status", ["open", "finalists"]).order("season_year", { ascending: false }).limit(1).maybeSingle();
      if (cancelled) return;
      if (activeSeason) {
        const [{ data: entries }, { data: seasonTotals }] = await Promise.all([
          supabase!.from("nganya_season_entries").select("matatu_id,route_code,finalist").eq("season_id", activeSeason.id),
          supabase!.rpc("get_nganya_season_vote_totals", { p_opens_on: activeSeason.opens_on, p_closes_on: activeSeason.closes_on }),
        ]);
        const votesById = Object.fromEntries((seasonTotals ?? []).map((row: { matatu_id: string; vote_count: number }) => [row.matatu_id, Number(row.vote_count)]));
        const matatuById = new Map(activeMatatus.map(item => [item.id, item]));
        setSeasonCandidates((entries ?? []).flatMap((entry: { matatu_id: string; route_code: string; finalist: boolean }) => {
          const item = matatuById.get(entry.matatu_id);
          return item ? [{ ...item, route_code: entry.route_code, finalist: entry.finalist, voteCount: votesById[entry.matatu_id] ?? 0 }] : [];
        }).sort((a: SeasonCandidate, b: SeasonCandidate) => b.voteCount - a.voteCount));
        setSeason(activeSeason as Season);
        if (authData.user) {
          const { data: ownPick } = await supabase!.from("nganya_season_picks").select("matatu_id").eq("season_id", activeSeason.id).eq("user_id", authData.user.id).maybeSingle();
          if (!cancelled) setSeasonPick(ownPick?.matatu_id ?? null);
        }
      } else { setSeason(null); setSeasonCandidates([]); }
      if (!cancelled) { setBackendReady(true); setLoading(false); }
    })().catch(error => {
      console.error("Mirth data load failed", error);
      if (!cancelled) { setBackendReady(false); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !backendReady) return;
    let cancelled = false;
    setLeaderboardLoading(true);
    void (async () => {
      try {
        const { data, error } = await supabase!.rpc("get_nganya_annual_leaderboard", { p_year: leaderboardYear });
        if (cancelled) return;
        if (error) { console.error("Nganya annual leaderboard unavailable", error); setAnnualLeaderboard([]); }
        else setAnnualLeaderboard((data ?? []).map((row: AnnualRow) => ({ ...row, id: row.matatu_id || row.id, vote_count: Number(row.vote_count) })));
      } catch (error) {
        console.error("Nganya annual leaderboard failed", error);
        if (!cancelled) setAnnualLeaderboard([]);
      } finally { if (!cancelled) setLeaderboardLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [backendReady, leaderboardYear]);

  const saveFavourites = (next: Set<string>) => {
    setFavourites(next);
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify([...next]));
  };
  const toggleFavourite = (id: string) => {
    const next = new Set(favourites);
    if (next.has(id)) next.delete(id); else next.add(id);
    saveFavourites(next);
  };
  const refreshPoints = async (userId: string) => {
    if (!supabase) return;
    const { data } = await supabase.from("nganya_point_events").select("activity,reference_key,points").eq("user_id", userId).eq("event_date", kenyaDate());
    setDailyEvents((data ?? []) as PointEvent[]);
  };
  const getUser = async () => {
    if (!supabase) return null;
    let user = (await supabase.auth.getUser()).data.user;
    if (!user) {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data.user) { toast("Sign in to take part in community activities."); return null; }
      user = data.user;
    }
    return user;
  };
  const toggleVote = async (item: Nganya) => {
    if (!isSupabaseConfigured || !supabase || !backendReady) { toast("Nganya voting is temporarily unavailable."); return; }
    if (votedRoutes.has(item.route_code)) { toast(`You have already voted on ${item.route_label || item.route_code} today. Try a different route tomorrow.`); return; }
    const user = await getUser();
    if (!user) return;
    const { error } = await supabase.from("nganya_votes").insert({ matatu_id: item.id, user_id: user.id });
    if (error) {
      toast(error.code === "23505" ? "One vote per route per account each Nairobi day." : "Could not save the vote. Try again later.");
      return;
    }
    setVotedRoutes(current => new Set([...current, item.route_code]));
    setCounts(current => ({ ...current, [item.id]: (current[item.id] ?? 0) + 1 }));
    await refreshPoints(user.id);
    toast(`Vote saved for ${item.route_label || item.route_code}. +10 community points.`);
  };
  const openNganya = async (item: Nganya) => {
    setSheetOpen(false); setSelectedNganya(item); setStyleAverage(null);
    setRatingForm({ artwork: "", sound: "", lighting: "", comfort: "", driving: "", service: "" });
    if (supabase) {
      const { data } = await supabase.rpc("get_nganya_style_averages", { p_matatu_id: item.id });
      const row = (data ?? []).find((entry: StyleAverage & { matatu_id: string }) => entry.matatu_id === item.id);
      if (row) setStyleAverage(row);
    }
  };
  const submitRating = async () => {
    if (!selectedNganya) return;
    if (!supabase) { toast("Community ratings are temporarily unavailable."); return; }
    if (RATING_FIELDS.some(field => !ratingForm[field.key])) { toast("Choose a 1–5 score for every style attribute."); return; }
    const user = await getUser(); if (!user) return;
    const values = Object.fromEntries(RATING_FIELDS.map(field => [field.key, Number(ratingForm[field.key])])) as { artwork: number; sound: number; lighting: number; comfort: number; driving: number; service: number };
    const { error } = await supabase.from("nganya_ratings").upsert({ matatu_id: selectedNganya.id, user_id: user.id, ...values, updated_at: new Date().toISOString() }, { onConflict: "matatu_id,user_id" });
    if (error) { toast("Could not save your community style rating. Try again later."); return; }
    const { data } = await supabase.rpc("get_nganya_style_averages", { p_matatu_id: selectedNganya.id });
    setStyleAverage((data ?? []).find((entry: StyleAverage & { matatu_id: string }) => entry.matatu_id === selectedNganya.id) ?? null);
    toast("Community style rating saved.");
  };
  const placeSeasonPick = async (candidate: SeasonCandidate) => {
    if (!season || !supabase || !backendReady) { toast("Free predictions are temporarily unavailable."); return; }
    if (seasonPick) { toast("Your free prediction for this season is already saved."); return; }
    const user = await getUser(); if (!user) return;
    const { error } = await supabase.from("nganya_season_picks").insert({ season_id: season.id, matatu_id: candidate.id, user_id: user.id });
    if (error) { toast(error.code === "23505" ? "Only one prediction is allowed per season." : "Could not save your free prediction."); return; }
    setSeasonPick(candidate.id); toast("Free, non-cash season prediction saved.");
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase!.from("nganya_route_shapes").select("route_code,route_label,geometry").eq("active", true);
      if (error) { console.warn("Could not load Nganya route map", error.message); return; }
      if (!cancelled) setRouteShapes((data ?? []) as RouteShape[]);
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredGames = useMemo(() => {
    const query = gameQuery.trim().toLowerCase();
    return query ? GAMES.filter(game => `${game.name} ${game.desc}`.toLowerCase().includes(query)) : [];
  }, [gameQuery]);
  const routes = useMemo(() => [...new Set(matatus.map(item => item.route_code))], [matatus]);
  const routeStandings = useMemo(() => {
    const grouped = new Map<string, { route_code: string; route_label: string; vote_count: number; matatu_count: number }>();
    for (const item of annualLeaderboard) {
      const current = grouped.get(item.route_code);
      if (current) { current.matatu_count += 1; current.vote_count += item.vote_count; }
      else grouped.set(item.route_code, { route_code: item.route_code, route_label: item.route_label || item.route_code, vote_count: item.vote_count, matatu_count: 1 });
    }
    return [...grouped.values()].sort((a, b) => b.vote_count - a.vote_count || a.route_code.localeCompare(b.route_code));
  }, [annualLeaderboard]);
  const [battleRouteA, setBattleRouteA] = useState("");
  const [battleRouteB, setBattleRouteB] = useState("");
  const routeA = routeStandings.find(item => item.route_code === battleRouteA) ?? routeStandings[0] ?? null;
  const routeB = routeStandings.find(item => item.route_code === battleRouteB && item.route_code !== routeA?.route_code)
    ?? routeStandings.find(item => item.route_code !== routeA?.route_code) ?? null;
  useEffect(() => {
    if (!mirthMap) return;
    for (const code of routeShapes.map(shape => shape.route_code)) removeLineLayer(mirthMap, `mirth-route-${code.replace(/[^a-zA-Z0-9_-]/g, "-")}`);
    const chosenCodes = section === "nganya" && selectedNganya ? [selectedNganya.route_code] : [];
    routeShapes.filter(shape => chosenCodes.includes(shape.route_code)).forEach((shape, index) => {
      const coords = geoLines(shape.geometry).find(line => line.length > 1);
      if (coords) setLineLayer(mirthMap, `mirth-route-${shape.route_code.replace(/[^a-zA-Z0-9_-]/g, "-")}`, coords.map(([lon, lat]) => [lat, lon]), index ? "#16a34a" : "#d97706", 4, .88);
    });
    const coords = routeShapes.filter(shape => chosenCodes.includes(shape.route_code)).flatMap(shape => geoLines(shape.geometry).flat());
    if (coords.length) mirthMapRef.current?.fitBounds([[Math.min(...coords.map(p => p[0])), Math.min(...coords.map(p => p[1]))], [Math.max(...coords.map(p => p[0])), Math.max(...coords.map(p => p[1]))]], 80);
  }, [mirthMap, routeShapes, section, selectedNganya?.route_code]);
  const filteredNganyas = useMemo(() => {
    const query = nganyaQuery.trim().toLowerCase();
    const sacco = saccoQuery.trim().toLowerCase();
    return matatus.filter(item => (routeFilter === "all" || item.route_code === routeFilter) && (!onlyFavourites || favourites.has(item.id)) && (!query || item.display_name.toLowerCase().includes(query)) && (!sacco || (item.sacco ?? "").toLowerCase().includes(sacco)));
  }, [matatus, nganyaQuery, saccoQuery, routeFilter, onlyFavourites, favourites]);
  const favouriteNganyas = matatus.filter(item => favourites.has(item.id));
  const filteredAnnualLeaderboard = annualLeaderboard.filter(item => {
    const query = leaderboardQuery.trim().toLowerCase();
    return !query || `${item.display_name} ${item.sacco ?? ""} ${item.route_code} ${item.route_label ?? ""}`.toLowerCase().includes(query);
  });
  const voteRoutesDone = new Set(dailyEvents.filter(event => event.activity === "nganya_vote").map(event => event.reference_key)).size;
  const visitedPlacesDone = dailyEvents.filter(event => event.activity === "poi_navigation").length;
  const pointsToday = dailyEvents.reduce((sum, event) => sum + Number(event.points), 0);
  const statusMessage = loading ? "Loading registered Nganya…" : !backendReady ? "Nganya voting is temporarily unavailable." : matatus.length ? "One vote per route, per account, per day." : "No Nganya entries are listed yet.";

  const NganyaCard = ({ item }: { item: Nganya }) => {
    const saved = favourites.has(item.id);
    const alreadyVoted = votedRoutes.has(item.route_code);
    return <div className="card" style={{ padding: 11, display: "flex", alignItems: "center", gap: 9 }}>
      {item.image_url ? <img src={item.image_url} alt={`${item.display_name} Nganya`} loading="lazy" decoding="async" style={{ width: 42, height: 42, borderRadius: 11, objectFit: "cover" }} /> : <div style={{ width: 42, height: 42, borderRadius: 11, background: "rgba(217,119,6,.12)", display: "grid", placeItems: "center", color: "var(--ready)" }}><BusFront size={20} /></div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <button onClick={() => { setSection("nganya"); void openNganya(item); }} style={{ display: "block", border: 0, padding: 0, background: "transparent", color: "var(--white)", fontWeight: 800, fontSize: ".76rem", textAlign: "left", cursor: "pointer" }}>{item.display_name}</button>
        <small style={{ color: "var(--muted2)" }}>{item.route_label || item.route_code}{item.sacco ? ` · ${item.sacco}` : ""}</small>
        <small style={{ display: "block", color: "var(--muted)" }}>{counts[item.id] ?? 0} all-time route votes</small>
        <small style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--ready)", marginTop: 3 }}><Swords size={10} />Battle score {annualLeaderboard.find(row => row.id === item.id)?.vote_count ?? 0} · armour/style is community-rated, not a safety claim</small>
      </div>
      <button className="icon-btn" aria-label={saved ? "Remove favourite" : "Add favourite"} onClick={() => toggleFavourite(item.id)} style={{ color: saved ? "var(--ready)" : "var(--muted2)" }}><Heart size={15} fill={saved ? "currentColor" : "none"} /></button>
      <button className="btn btn-ready" disabled={alreadyVoted || loading || !backendReady} onClick={() => void toggleVote(item)} style={{ padding: "8px 9px", opacity: alreadyVoted ? .66 : 1 }}><ThumbsUp size={13} />{alreadyVoted ? "Route voted" : "Vote"}</button>
    </div>;
  };

  return <div className="page-wrap" style={{ position: "relative", minHeight: "calc(100dvh - var(--top-h))", paddingTop: "calc(var(--top-h) + 8px)" }}>
    <div style={{ position: "fixed", top: "var(--top-h)", left: 0, right: 0, bottom: 0, zIndex: 0 }}><MapLibreView ref={mirthMapRef} center={NAIROBI} zoom={10} height="100%" borderRadius={0} onLoad={setMirthMap} /></div>
    <div className="inner" style={{ position: "absolute", top: 10, left: 0, right: 0, zIndex: 20 }}>
    <PageTabs title="Mirth" TitleIcon={Gamepad2} label="Mirth sections" active={sheetOpen ? section : ""} tabs={TAB_OPTIONS} onChange={id => { setSection(id as Section); sheet.setSnap("full"); setSheetOpen(true); }} />
    </div>

    <AnimatePresence>{sheetOpen && <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 320 }} {...sheet.panelProps}>
      <div className="bpanel-head">
        <button {...sheet.gripProps} />
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><b style={{ flex: 1, fontSize: ".75rem" }}>{section === "games" ? "Games & daily challenges" : section === "nganya" ? "Nganya route battle" : "Nganya shop"}</b><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div>
      </div>
      <div className="bpanel-scroll" style={{ padding: "0 14px 20px" }}><div className="inner" style={{ padding: "0 0 18px" }}>

    {section === "games" && <RouteKing refreshKey={kingTick} />}
    {section === "games" && <div className="card" style={{ padding: 12, marginBottom: 12, borderColor: "rgba(245,179,1,.45)", background: "linear-gradient(135deg,rgba(245,179,1,.13),rgba(10,20,34,.92))" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><BusFront size={17} style={{ color: "var(--ready)" }} /><b style={{ fontSize: ".78rem", flex: 1 }}>{playContext === "onboard" ? "On this Ma3 ride" : playContext === "home" ? "Home practice" : "Play on the ride or at home"}</b><span className="chip">Route King</span></div>
      <p style={{ margin: "6px 0 9px", color: "var(--muted2)", fontSize: ".61rem", lineHeight: 1.5 }}>{playContext === "onboard" ? "Play a quick round while travelling. Pass the phone between passengers, or open a Ludo room for friends. Scores count toward the selected route’s weekly crown." : "Practise any time, then choose a matatu route in Route King. Bronze, silver and gold show your standing as players compete for that route’s crown."}</p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}><button className="btn btn-ghost" style={{ padding: "6px 9px", fontSize: ".57rem" }} onClick={() => setPlayContext("onboard")}>On the ride</button><button className="btn btn-ghost" style={{ padding: "6px 9px", fontSize: ".57rem" }} onClick={() => setPlayContext("home")}>At home</button><span style={{ marginLeft: "auto", color: "var(--ready)", fontSize: ".56rem", fontWeight: 800 }}>{redeemablePoints == null ? "Sign in to save scores" : `${redeemablePoints.toLocaleString()} redeemable points`}</span></div>
    </div>}
    {section === "games" && <MirthWeeklyLeaderboard />}
    {section === "games" && <MirthSocialPanel />}
    {section === "games" && <div className="ios-glass" style={{ padding: 11, marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}><Sparkles size={14} style={{ color: "var(--ready)" }} /><b style={{ fontSize: ".75rem", flex: 1 }}>Daily challenges · {pointsToday} community points</b><small style={{ color: "var(--muted2)" }}>Kenya day</small></div>
      <div style={{ display: "grid", gap: 6 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".62rem" }}><ThumbsUp size={12} style={{ color: voteRoutesDone ? "var(--go)" : "var(--ready)" }} /><span style={{ flex: 1 }}>Vote for Nganya on up to 3 different routes</span><b>{Math.min(voteRoutesDone, 3)}/3 · +10 each</b></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".62rem" }}><MapPin size={12} style={{ color: visitedPlacesDone ? "var(--go)" : "var(--ready)" }} /><span style={{ flex: 1 }}>Start Ma3 directions to 3 Explore places</span><b>{Math.min(visitedPlacesDone, 3)}/3 · +5 each</b></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".62rem" }}><Gamepad2 size={12} style={{ color: triviaStarted ? "var(--go)" : "var(--ready)" }} /><span style={{ flex: 1 }}>Start a Trivia round</span><b>{triviaStarted ? "1/1 · started" : "0/1"}</b></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".62rem" }}><Target size={12} style={{ color: arcadeDone ? "var(--go)" : "var(--ready)" }} /><span style={{ flex: 1 }}>Finish one arcade round · Matatu Match, Snake or Whack</span><b>{arcadeDone ? "1/1 · done" : "0/1"}</b></div>
      </div>
      <p style={{ color: "var(--muted)", fontSize: ".55rem", lineHeight: 1.4, margin: "8px 0 0" }}>Points are not money.</p>
    </div>}

    {section === "games" && <section>
      <p className="sec-label">Pick a game</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "2px 0 8px", fontSize: ".54rem", color: "var(--muted2)" }}>
        {[["var(--stop)", "Not played yet"], ["var(--ready)", "Tried it"], ["var(--go)", "You play it a lot"]].map(([color, label]) => <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i style={{ width: 8, height: 8, borderRadius: 99, background: color, boxShadow: `0 0 8px ${color}` }} />{label}</span>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8 }}>{GAMES.map(game => {
        const tone = playTone(plays[game.id] ?? 0);
        return <motion.button key={game.id} whileTap={{ scale: .97 }} onClick={() => { bumpPlay(game.id); setSelectedGame(game); }} className="card" aria-label={`${game.name}. ${tone.label}`}
          style={{ padding: 11, display: "flex", flexDirection: "column", gap: 6, textAlign: "left", color: "var(--white)", cursor: "pointer", gridColumn: game.id === "mchongwano" ? "1 / -1" : undefined, borderColor: tone.color, boxShadow: `0 0 14px color-mix(in srgb, ${tone.color} 30%, transparent), inset 0 0 0 1px color-mix(in srgb, ${tone.color} 25%, transparent)` }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 34, height: 34, borderRadius: 10, background: `color-mix(in srgb, ${tone.color} 16%, transparent)`, display: "grid", placeItems: "center", color: tone.color }}><game.Icon size={17} /></span><b style={{ fontSize: ".76rem", flex: 1 }}>{game.name}</b><i style={{ width: 9, height: 9, borderRadius: 99, background: tone.color, boxShadow: `0 0 9px ${tone.color}`, flexShrink: 0 }} /></span>
          <small style={{ color: "var(--muted2)", lineHeight: 1.4, fontSize: ".58rem" }}>{game.desc}</small>
          <small style={{ color: tone.color, fontSize: ".54rem", fontWeight: 700 }}>{game.players} · {tone.label}</small>
          {personalBests[game.id] !== undefined && <small style={{ color: "var(--muted2)", fontSize: ".52rem" }}>Personal best · {personalBests[game.id]}</small>}
        </motion.button>;
      })}</div>
    </section>}

    {section === "nganya" && <section>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 9 }}><label>Matatu name<input data-page-search className="finput" placeholder="e.g. name or nickname" value={nganyaQuery} onChange={event => setNganyaQuery(event.target.value)} /></label><label>SACCO<input className="finput" placeholder="Search SACCO" value={saccoQuery} onChange={event => setSaccoQuery(event.target.value)} /></label></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "end", gap: 8, marginBottom: 10 }}><SearchPicker label="Route" title="Filter by route" placeholder="Search a route…" items={[{ id: "all", label: "All routes" }, ...routes.map(route => ({ id: route, label: route }))]} value={routeFilter} onPick={setRouteFilter} /><button className={`pill ${onlyFavourites ? "on" : ""}`} onClick={() => setOnlyFavourites(value => !value)}><Heart size={10} /> Favourites {favouriteNganyas.length}</button></div>
      <div className="ios-glass" style={{ padding: 12, marginBottom: 10, borderLeft: "3px solid var(--ready)" }}>
        <b style={{ display: "flex", alignItems: "center", gap: 7, fontSize: ".76rem" }}><Swords size={15} style={{ color: "var(--ready)" }} />Route face-off · {leaderboardYear}</b>
        <p style={{ color: "var(--muted2)", fontSize: ".62rem", lineHeight: 1.5, marginTop: 6 }}>Pick two routes to compare votes. Vote for a specific Nganya on its route. Nobody is removed.</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 9 }}>
          <SearchPicker label="Route A" title="Route A" placeholder="Search route A…" items={routeStandings.map(route => ({ id: route.route_code, label: route.route_label }))} value={battleRouteA || routeA?.route_code || ""} onPick={setBattleRouteA} />
          <SearchPicker label="Route B" title="Route B" placeholder="Search route B…" items={routeStandings.filter(route => route.route_code !== (battleRouteA || routeA?.route_code)).map(route => ({ id: route.route_code, label: route.route_label }))} value={battleRouteB || routeB?.route_code || ""} onPick={setBattleRouteB} />
        </div>
        {leaderboardLoading ? <p style={{ color: "var(--muted2)", fontSize: ".63rem", marginTop: 9 }}>Loading annual route votes…</p> : routeA && routeB ? <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
          {[routeA, routeB].map((route, index) => <div key={route.route_code} className="card" style={{ padding: 10, borderColor: index === 0 ? "rgba(217,119,6,.38)" : "var(--border2)" }}>
            <small style={{ color: "var(--muted2)" }}>ROUTE {index === 0 ? "A" : "B"}</small><b style={{ display: "block", fontSize: ".78rem", margin: "4px 0" }}>{route.route_label}</b>
            <p style={{ color: "var(--ready)", fontFamily: "var(--font-mono)", fontWeight: 800, fontSize: ".82rem" }}>{route.vote_count.toLocaleString()} votes</p>
            <small style={{ color: "var(--muted2)" }}>{route.matatu_count} approved Nganya entries</small>
          </div>)}
        </div> : <p style={{ color: "var(--muted2)", fontSize: ".62rem", marginTop: 8 }}>No annual route votes are available yet.</p>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "12px 0 7px" }}><p className="sec-label" style={{ flex: 1 }}>Vote for a registered Nganya · one vote per route each day</p></div>
      {loading && <div style={{ padding: 18, textAlign: "center", color: "var(--muted2)" }}><LoaderCircle size={17} /> Loading the curated list…</div>}
      {!loading && !backendReady && <div className="ios-glass" style={{ padding: 14, color: "var(--muted2)", fontSize: ".68rem" }}>{statusMessage}</div>}
      {!loading && backendReady && filteredNganyas.length === 0 && <div className="ios-glass" style={{ padding: 14, textAlign: "center", color: "var(--muted2)", fontSize: ".7rem" }}>{matatus.length ? "No Nganya match this search, route or favourite filter." : "No Nganya entries are listed yet."}</div>}
      <div style={{ display: "grid", gap: 7 }}>{filteredNganyas.map(item => <NganyaCard key={item.id} item={item} />)}</div>
      <p style={{ color: "var(--muted)", fontSize: ".58rem", lineHeight: 1.45, marginTop: 10 }}>Votes show favourites, not safety ratings.</p>
    </section>}

    {section === "nganya" && <section>
      <div className="ios-glass" style={{ padding: 12, marginBottom: 10, borderLeft: "3px solid var(--ready)" }}><b style={{ display: "flex", alignItems: "center", gap: 7, fontSize: ".76rem" }}><Trophy size={15} style={{ color: "var(--ready)" }} />Nganya battle league · yearly votes</b><p style={{ color: "var(--muted2)", fontSize: ".63rem", lineHeight: 1.5, marginTop: 6 }}>Every approved Nganya stays on the board. A new year starts a new tally.</p></div>
      <div style={{ position: "relative", marginBottom: 9 }}><Search size={13} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ready)" }} /><input data-page-search className="finput" style={{ paddingLeft: 34 }} placeholder="Search yearly results by Nganya, SACCO or route…" value={leaderboardQuery} onChange={event => setLeaderboardQuery(event.target.value)} /></div>
      <div className="ios-glass" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}><Shield size={14} style={{ color: "var(--ready)" }} /><p className="sec-label" style={{ flex: 1 }}>Year-end leaderboard · all vehicles</p><select aria-label="Leaderboard year" className="finput" value={leaderboardYear} onChange={event => setLeaderboardYear(Number(event.target.value))} style={{ width: 95, padding: "6px 7px" }}>{Array.from({ length: 6 }, (_, index) => Number(kenyaDate().slice(0, 4)) - index).map(year => <option key={year} value={year}>{year}</option>)}</select></div>
        {leaderboardLoading ? <p style={{ color: "var(--muted2)", fontSize: ".65rem" }}>Loading the yearly vote archive…</p> : annualLeaderboard.length ? <div style={{ display: "grid", gap: 6 }}>{filteredAnnualLeaderboard.map((item, index) => <div key={item.id} className="card" style={{ padding: 9, display: "grid", gridTemplateColumns: "30px 1fr auto", alignItems: "center", gap: 8 }}><b style={{ color: index === 0 ? "var(--ready)" : "var(--muted2)", fontFamily: "var(--font-mono)" }}>#{index + 1}</b><span style={{ minWidth: 0 }}><b style={{ display: "block", fontSize: ".7rem" }}>{item.display_name}</b><small style={{ color: "var(--muted2)" }}>{item.route_label || item.route_code}{item.sacco ? ` · ${item.sacco}` : ""}{item.active ? "" : " · inactive, archived"}</small></span><span style={{ textAlign: "right" }}><b style={{ display: "block", color: "var(--ready)", fontFamily: "var(--font-mono)", fontSize: ".7rem" }}>{item.vote_count.toLocaleString()}</b><small style={{ color: "var(--muted2)" }}>votes</small></span></div>)}</div> : <p style={{ color: "var(--muted2)", fontSize: ".64rem", lineHeight: 1.5 }}>{backendReady ? "No votes are recorded for this year yet." : "Annual vote results are temporarily unavailable."}</p>}
        {annualLeaderboard.length > 0 && filteredAnnualLeaderboard.length === 0 && <p style={{ color: "var(--muted2)", fontSize: ".63rem", marginTop: 8 }}>No annual results match that search.</p>}
      </div>
      {!season && <div className="ios-glass" style={{ padding: 14 }}><b style={{ fontSize: ".76rem" }}>No season is open</b><p style={{ color: "var(--muted2)", fontSize: ".65rem", lineHeight: 1.5, marginTop: 6 }}>{backendReady ? "The next free prediction round has not been announced." : "Seasonal predictions are temporarily unavailable."}</p></div>}
      {season && <><p className="sec-label">{season.title} · {season.season_year} · free prediction</p><p style={{ color: "var(--muted2)", fontSize: ".61rem", marginBottom: 9 }}>One optional free prediction per account; cutoff {new Date(`${season.closes_on}T23:59:00`).toLocaleDateString()}. The yearly vote archive keeps every matatu, including those outside any prediction shortlist.</p>{seasonPick && <div className="ios-glass" style={{ padding: 9, marginBottom: 8, color: "var(--go)", fontSize: ".66rem" }}>Your free prediction is saved. It cannot be exchanged after voting closes.</div>}
        <div style={{ display: "grid", gap: 7 }}>{seasonCandidates.filter(item => season.status !== "finalists" || item.finalist).map(candidate => <div key={candidate.id} className="card" style={{ padding: 11, display: "flex", alignItems: "center", gap: 9 }}><BusFront size={18} style={{ color: "var(--ready)" }} /><div style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontSize: ".74rem" }}>{candidate.display_name}</b><small style={{ color: "var(--muted2)" }}>{candidate.route_label || candidate.route_code} · {candidate.voteCount} season votes</small></div>{seasonPick === candidate.id ? <span className="chip" style={{ color: "var(--go)" }}>Your pick</span> : <button className="btn btn-ready" disabled={!!seasonPick || !backendReady} onClick={() => void placeSeasonPick(candidate)} style={{ padding: "7px 9px" }}>Predict</button>}</div>)}{seasonCandidates.length === 0 && <p style={{ color: "var(--muted2)", fontSize: ".68rem", padding: 12 }}>The organiser has not published candidate entries yet.</p>}</div>
      </>}
      <div className="ios-glass" style={{ padding: 11, marginTop: 10 }}><p style={{ fontSize: ".62rem", color: "var(--muted2)", lineHeight: 1.5 }}>Votes are one per account, per route, per day.</p></div>
      <div className="ios-glass" style={{ padding: 11, marginTop: 10 }}><b style={{ fontSize: ".7rem" }}>Real-money betting links are not enabled</b><p style={{ fontSize: ".61rem", color: "var(--muted2)", lineHeight: 1.5, margin: "6px 0 9px" }}>No betting is handled here.</p><a href="https://gra.go.ke/" target="_blank" rel="noopener noreferrer" style={{ color: "var(--ready)", fontSize: ".63rem", fontWeight: 700 }}>GRA licensing, advertising rules and contacts ↗</a></div>
    </section>}

    {section === "shop" && <NganyaShop />}

    <p style={{ color: "var(--muted)", fontSize: ".56rem", lineHeight: 1.45, marginTop: 13 }}>Points are not money. Trivia is single-player.</p>
      </div></div></motion.div>}</AnimatePresence>

    <AnimatePresence>{selectedNganya && <><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedNganya(null)} style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,.56)", backdropFilter: "blur(7px)" }} /><motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} className="ios-glass" style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 1101, maxWidth: 640, margin: "0 auto", padding: "1.1rem 1rem 1.8rem", borderRadius: "22px 22px 0 0", maxHeight: "86vh", overflowY: "auto" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b style={{ display: "flex", alignItems: "center", gap: 7 }}><BusFront size={17} style={{ color: "var(--ready)" }} />{selectedNganya.display_name}</b><button className="icon-btn" onClick={() => setSelectedNganya(null)}><X size={15} /></button></div><p style={{ color: "var(--muted2)", fontSize: ".63rem", margin: "4px 0 12px" }}>{selectedNganya.route_label || selectedNganya.route_code}{selectedNganya.sacco ? ` · ${selectedNganya.sacco}` : ""}</p><p className="sec-label">Community style stats · 1–5</p><StatBars items={RATING_FIELDS.map((field, index) => ({ key: field.key, label: field.label, value: (styleAverage?.[field.key] ?? 0) * 20, color: STAT_COLOURS[index % STAT_COLOURS.length], Icon: STAT_ICONS[index % STAT_ICONS.length] }))} /><p style={{ color: "var(--muted)", fontSize: ".55rem", margin: "3px 0 12px" }}>{styleAverage?.rating_count ? `${styleAverage.rating_count} community rating${styleAverage.rating_count === 1 ? "" : "s"} · subjective style, not safety data` : "No ratings yet. Scores appear only after community members submit them."}</p><div className="ios-glass" style={{ padding: 10 }}><p className="sec-label">Rate the style</p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{RATING_FIELDS.map(field => <label key={field.key}>{field.label}<select className="finput" value={ratingForm[field.key]} onChange={event => setRatingForm(current => ({ ...current, [field.key]: event.target.value }))}><option value="">Choose 1–5</option>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}</option>)}</select></label>)}</div><button className="btn btn-ready" style={{ width: "100%", marginTop: 10 }} onClick={() => void submitRating()}><Star size={13} /> Save my style rating</button></div></motion.div></>}</AnimatePresence>

    <GameShell open={!!selectedGame} title={selectedGame?.name ?? ""} subtitle={selectedGame?.desc} icon={selectedGame ? <selectedGame.Icon size={17} style={{ color: "var(--ready)" }} /> : undefined} onClose={() => { setSelectedGame(null); setJoinCode(undefined); }}>
      {selectedGame && <Suspense fallback={<p style={{ padding: 14, textAlign: "center", color: "var(--muted2)", fontSize: ".66rem" }}><LoaderCircle size={14} /> Loading game…</p>}>
        {selectedGame.id === "mchongwano" ? <LazyMchongwano /> :
         selectedGame.id === "tycoon" ? <LazyTycoon onStart={() => void beginKingGame("tycoon")} onFinish={points => submitFinishedScore("tycoon", points)} /> :
         selectedGame.id === "pool" ? <LazyPool onStart={() => void beginKingGame("pool")} onFinish={points => submitFinishedScore("pool", points)} /> :
         selectedGame.id === "chess" ? <LazyChess onStart={() => void beginKingGame("chess")} onFinish={points => submitFinishedScore("chess", points)} /> :
         selectedGame.id === "ludo" ? <LazyLudo joinCode={joinCode} onStart={() => void beginKingGame("ludo")} onFinish={points => submitFinishedScore("ludo", points)} /> :
         selectedGame.id === "trivia" ? <LazyTrivia onStart={markTriviaStarted} onFinish={(score, total) => submitFinishedScore("trivia", Math.round((score / Math.max(1, total)) * 100))} /> :
         selectedGame.id === "memory" ? <LazyMemory onStart={() => void beginKingGame("memory")} onFinish={points => submitFinishedScore("memory", points)} /> :
         selectedGame.id === "snake" ? <LazySnake onStart={() => void beginKingGame("snake")} onFinish={points => submitFinishedScore("snake", points)} /> :
         selectedGame.id === "whack" ? <LazyWhack onStart={() => void beginKingGame("whack")} onFinish={points => submitFinishedScore("whack", points)} /> :
         selectedGame.id === "blocks" ? <LazyBlocks /> :
         selectedGame.id === "pacrun" ? <LazyPacRun /> :
         selectedGame.id === "crush" ? <LazyCrush /> : null}
      </Suspense>}
    </GameShell>
  </div>;
}
