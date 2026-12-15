import "maplibre-gl/dist/maplibre-gl.css";
import { Switch, Route, Router as WouterRouter, Link, useLocation } from "wouter";
import { Toaster, toast } from "sonner";
import { motion } from "framer-motion";
import { Bus, Car, Plane, Home, Store, MapPin, Gamepad2, HelpCircle, Navigation } from "lucide-react";
import { Suspense, lazy, useState, useEffect } from "react";
import SeoAndConsent from "@/components/SeoAndConsent";
import { WalletProvider } from "@/lib/wallet";
import { ShoppingBasketProvider } from "@/lib/shoppingBasket";
import { AuthProvider, useAuthContext } from "@/context/AuthContext";
import Onboarding, { useOnboarding } from "@/components/Onboarding";
import { HelpProvider, useHelp } from "@/lib/help";
import GlobalHelpSheet from "@/components/GlobalHelpSheet";
import Logo3 from "@/components/Logo3";

const LoginPage = lazy(() => import("@/pages/Login"));
const HomePage = lazy(() => import("@/pages/Home"));
const Ma3Page = lazy(() => import("@/pages/Ma3"));
const NdaiPage = lazy(() => import("@/pages/Ndai"));
const FlyPage = lazy(() => import("@/pages/Fly"));
const MarketPage = lazy(() => import("@/pages/Market"));
const MirthPage = lazy(() => import("@/pages/Mirth"));
const ExplorePage = lazy(() => import("@/pages/Explore"));
const ProfilePage = lazy(() => import("@/pages/Profile"));
const LocationSharePage = lazy(() => import("@/pages/LocationShare"));
const DriverPage = lazy(() => import("@/pages/Driver"));
const WalletPage = lazy(() => import("@/pages/Wallet"));
const ReceiptsPage = lazy(() => import("@/pages/Receipts"));
const TripsPage = lazy(() => import("@/pages/Trips"));
const LegalPage = lazy(() => import("@/pages/Legal"));
const AdminPage = lazy(() => import("@/pages/Admin"));
const NotFound = lazy(() => import("@/pages/NotFound"));

const NAV_ITEMS = [
  { href: "/ma3", label: "Matatu", Icon: Bus },
  { href: "/ndai", label: "Ride", Icon: Car },
  { href: "/fly", label: "Fly", Icon: Plane },
  { href: "/", label: "Home", Icon: Home },
  { href: "/market", label: "Market", Icon: Store },
  { href: "/explore", label: "Explore", Icon: MapPin },
  { href: "/mirth", label: "Mirth", Icon: Gamepad2 },
];

function TopBar() {
  const [spin, setSpin] = useState(false);
  const [location] = useLocation();
  const { setOpen: setHelpOpen, setCurrentPath } = useHelp();

  useEffect(() => {
    setSpin(true);
    const t = setTimeout(() => setSpin(false), 1000);
    setCurrentPath(location);
    return () => clearTimeout(t);
  }, [location]);

  return (
    <div className="topbar">
      <div style={{ textAlign: "center" }}>
        <div className="app-logo">
          <span style={{ color: "var(--white)" }}>Ma</span>
          <span style={{ display: "inline-flex", marginLeft: 3, transform: "translateY(1px)" }}><Logo3 key={location} height={22} play={spin} slow={0.55} /></span>
        </div>
        <span className="logo-sub">Move · Market · Mirth</span>
      </div>
      <div style={{ position: "absolute", right: "1.1rem", display: "flex", alignItems: "center", gap: 8 }}>
        <div className="icon-btn" onClick={() => setHelpOpen(true)} title="Help">
          <HelpCircle size={16} />
        </div>
      </div>
    </div>
  );
}

function BottomNav() {
  const [location] = useLocation();
  const visibleItems = NAV_ITEMS;
  // Map pages: the icons float over the map. Every other page gets a solid black bar so the icons can always be seen.
  const onMap = ["/ma3", "/ndai", "/fly", "/market", "/explore", "/mirth"].some(path => location.startsWith(path));
  const isActive = (href: string) =>
    href === "/" ? location === "/" || location === "" : location.startsWith(href);

  return (
    <nav className={`bottom-nav${onMap ? "" : " bottom-nav-solid"}`}>
      {visibleItems.map(({ href, label, Icon }) => {
        const active = isActive(href);
        return (
          <Link key={href} href={href} aria-label={label} title={label}>
            <div className={`bn ${active ? "on" : ""}${href === "/" ? " bn-home" : ""}`}>
              <div className="bn-ic"><Icon size={19} strokeWidth={active ? 2.4 : 1.8} /></div>
              <span className="bn-lbl">{label}</span>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}

function Loader() {
  const [done, setDone] = useState(false);
  const [fade, setFade] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setFade(true), 4700);
    const t2 = setTimeout(() => setDone(true), 5300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  if (done) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 20000, background: "var(--ink)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: fade ? 0 : 1, transition: "opacity .6s" }}>
      <div className="ld-logo"><span className="ld-ma">Ma</span><span style={{ marginLeft: 8, display: "inline-flex" }}><Logo3 height={78} play slow={2.2} start={0.45} /></span></div>
      <div style={{ width: 170, height: 3, background: "var(--glass2)", borderRadius: 99, marginTop: "1.4rem", overflow: "hidden" }}>
        <div className="ld-bar" />
      </div>
      <div className="ld-words">{["Move", "Market", "Mirth"].map((w, i) => <span key={w} style={{ animationDelay: `${0.4 + i * 1.2}s`, color: ["var(--stop)", "var(--ready)", "var(--go)"][i] }}>{w}</span>)}</div>
    </div>
  );
}

/** Pages where the map fills the screen: the page itself must never scroll, or the top buttons slide away. */
const MAP_PAGES = /^\/(ma3|ndai|fly|market|mirth|explore)(\/|$)/;

function AppShell() {
  const { show: showOnboarding, finish: finishOnboarding } = useOnboarding();
  const [shellLocation] = useLocation();
  const mapLocked = MAP_PAGES.test(shellLocation);
  useEffect(() => {
    document.documentElement.classList.toggle("map-locked", mapLocked);
    return () => document.documentElement.classList.remove("map-locked");
  }, [mapLocked]);
  // iPhones ignore "no zoom" in the page settings, so block pinch and double-tap zoom ourselves.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const multi = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    let lastTap = 0;
    const dbl = (e: TouchEvent) => {
      const now = Date.now();
      const el = e.target as HTMLElement | null;
      if (now - lastTap < 320 && !el?.closest?.(".maplibregl-map, input, textarea")) e.preventDefault();
      lastTap = now;
    };
    document.addEventListener("gesturestart", stop);
    document.addEventListener("gesturechange", stop);
    document.addEventListener("touchmove", multi, { passive: false });
    document.addEventListener("touchend", dbl, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
      document.removeEventListener("touchmove", multi);
      document.removeEventListener("touchend", dbl);
    };
  }, []);
  return (
    <HelpProvider>
    {showOnboarding && <Onboarding onDone={finishOnboarding} />}
    <div style={{ minHeight: "100vh", background: "var(--ink)" }}>
      <TopBar />
      <SeoAndConsent />
      <GlobalHelpSheet />
      <div className={mapLocked ? "page-wrap page-wrap-locked" : "page-wrap"}>
        <Suspense fallback={<div className="inner" style={{ paddingTop: 24, color: "var(--muted2)", fontSize: ".75rem" }}>Loading page…</div>}>
        <Switch>
          <Route path="/login" component={LoginPage} />
          <Route path="/" component={HomePage} />
          <Route path="/ma3" component={Ma3Page} />
          <Route path="/ndai" component={NdaiPage} />
          <Route path="/fly" component={FlyPage} />
          <Route path="/market" component={MarketPage} />
          <Route path="/mirth" component={MirthPage} />
          <Route path="/explore" component={ExplorePage} />
          <Route path="/profile" component={ProfilePage} />
          <Route path="/location-share" component={LocationSharePage} />
          <Route path="/driver" component={DriverPage} />
          <Route path="/wallet" component={WalletPage} />
          <Route path="/receipts" component={ReceiptsPage} />
          <Route path="/trips" component={TripsPage} />
          <Route path="/legal" component={LegalPage} />
          <Route path="/admin" component={AdminPage} />
          <Route component={NotFound} />
        </Switch>
        </Suspense>
      </div>
      <BottomNav />
    </div>
    </HelpProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
    <WalletProvider>
    <ShoppingBasketProvider>
      <WouterRouter>
        <Loader />
        <AppShell />
      </WouterRouter>
      <Toaster
        theme="dark"
        toastOptions={{
          style: {
            background: "rgba(0,200,150,.15)",
            backdropFilter: "blur(16px)",
            border: "1px solid rgba(0,200,150,.4)",
            borderRadius: 14,
            color: "var(--sage)",
            fontWeight: 600,
            fontSize: ".8rem",
            fontFamily: "var(--font)",
          },
        }}
      />
    </ShoppingBasketProvider>
    </WalletProvider>
    </AuthProvider>
  );
}
