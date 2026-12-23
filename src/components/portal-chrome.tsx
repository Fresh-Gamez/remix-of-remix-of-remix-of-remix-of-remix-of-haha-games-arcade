import { useEffect, useState, type ReactNode } from "react";
import { Link, useHydrated, useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Baby, Bot, Box, Car, Compass, Crosshair, Gamepad2, Gem, Globe, Goal, Heart, Joystick, MousePointerClick, PersonStanding, Rocket, Users, Utensils, Gift, History, Home, Menu, Moon, Puzzle, Search, Shuffle, Snowflake, Sparkles, Sun, Trophy, X, Zap } from "lucide-react";
import { catalogManifestQueryOptions, catalogPageQueryOptions } from "../lib/catalog";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "./ui/sheet";
import "../styles/pages/catalog.css";
import "../styles/pages/restoration.css";

const categoryIcons: Record<string, typeof Gamepad2> = {
  puzzle: Puzzle, arcade: Joystick, hypercasual: Sparkles, girls: Heart,
  racing: Car, adventure: Compass, shooting: Crosshair, action: Zap,
  sports: Trophy, clicker: MousePointerClick, boys: Rocket, multiplayer: Users,
  stickman: PersonStanding, "3d": Box, cooking: Utensils, soccer: Goal,
  "baby-hazel": Baby, bejeweled: Gem, "2-player": Gamepad2, io: Globe, ai: Bot,
};

// CrazyGames-style toggle: three lines plus a chevron showing which way the menu will move.
function MenuToggleGlyph({ open }: { open: boolean }) {
  return <svg aria-hidden="true" fill="none" height="24" viewBox="0 0 24 24" width="24">
    {open
      ? <><path d="M3 6.5h13M3 12h9M3 17.5h13" stroke="currentColor" strokeLinecap="round" strokeWidth="2" /><path d="M20.5 8.5v7L16 12z" fill="currentColor" /></>
      : <><path d="M8 6.5h13M8 12h9M8 17.5h13" stroke="currentColor" strokeLinecap="round" strokeWidth="2" /><path d="M3.5 8.5v7L8 12z" fill="currentColor" /></>}
  </svg>;
}

export function PortalChrome({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const location = useLocation();
  const search = useSearch({ strict: false });
  const query = "q" in search && typeof search.q === "string" ? search.q : "";
  const { data: manifest } = useSuspenseQuery(catalogManifestQueryOptions());
  const { data: firstPage } = useSuspenseQuery(catalogPageQueryOptions("all", 1));
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem("fresh-games-theme");
    setTheme(stored === "dark" || stored === "light" ? stored : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);
  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset["theme"] = theme;
    window.localStorage.setItem("fresh-games-theme", theme);
  }, [theme]);
  useEffect(() => {
    if (window.localStorage.getItem("fresh-games-sidebar") === "hidden") setSidebarOpen(false);
  }, []);
  useEffect(() => {
    window.localStorage.setItem("fresh-games-sidebar", sidebarOpen ? "visible" : "hidden");
  }, [sidebarOpen]);
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const randomGame = () => {
    const choices = firstPage?.items ?? [];
    const game = choices[Math.floor(Math.random() * choices.length)];
    if (game) void navigate({ to: "/game/$slug", params: { slug: game.slug } });
  };
  const navigation = (mobile: boolean) => <nav aria-label={mobile ? "Mobile categories" : "Main navigation"}>
    <Link aria-label="Home" to="/" className={`portal-nav-link${location.pathname === "/" ? " is-active" : ""}`}><Home size={24} /><span>Home</span></Link>
    <Link aria-label="History" to="/history" className={`portal-nav-link${location.pathname === "/history" ? " is-active" : ""}`}><History size={24} /><span>History</span></Link>
    <button type="button" className="portal-nav-link" aria-label="Random" onClick={randomGame}><Shuffle size={24} /><span>Random</span></button>
    <Link aria-label="Christmas" to="/tags/christmas" className="portal-nav-link"><Gift size={24} /><span>Christmas</span></Link>
    <Link aria-label="Winter" to="/tags/winter" className="portal-nav-link"><Snowflake size={24} /><span>Winter</span></Link>
    <div className="fresh-nav-divider" />
    {manifest.categories.map(category => {
      const Icon = categoryIcons[category.slug] ?? Gamepad2;
      return <Link aria-label={category.name} key={category.slug} to="/category/$slug" params={{ slug: category.slug }} search={{ q: "" }} className={`portal-nav-link${location.pathname === `/category/${category.slug}` ? " is-active" : ""}`}><Icon size={24} /><span>{category.name}</span><small className="fresh-category-count" aria-label={`${category.count.toLocaleString("en-US")} games`}>{category.count.toLocaleString("en-US")}</small></Link>;
    })}
  </nav>;

  return <div className={`portal-shell fresh-restored${sidebarOpen ? "" : " fresh-rail-hidden"}`}>
    <a className="portal-skip-link" href="#main-content">Skip to games</a>
    <header className="portal-header">
      <div className="fresh-header-brand">
        <button type="button" className="portal-icon-button fresh-desktop-toggle" aria-label={sidebarOpen ? "Hide menu" : "Show menu"} aria-expanded={sidebarOpen} aria-controls="site-navigation" disabled={!hydrated} onClick={() => setSidebarOpen(value => !value)}><MenuToggleGlyph open={sidebarOpen} /></button>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild><button type="button" className="portal-icon-button fresh-mobile-toggle" aria-label="Open menu" disabled={!hydrated}><Menu size={24} /></button></SheetTrigger>
          <SheetContent side="left" className="fresh-mobile-drawer">
            <SheetTitle className="fresh-drawer-title">Fresh Games</SheetTitle>
            <SheetDescription className="portal-visually-hidden">Browse games and categories</SheetDescription>
            {navigation(true)}
          </SheetContent>
        </Sheet>
        <Link to="/" className="portal-brand" aria-label="Fresh Games home"><img src="/favicon.svg" alt="" width={32} height={32} /><strong>Fresh<span>Games</span></strong></Link>
      </div>
      <form className="portal-search" role="search" onSubmit={event => event.preventDefault()}>
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label="Search all games" placeholder="Search" value={query} disabled={!hydrated} autoComplete="off" onChange={event => void navigate({ to: "/", search: event.target.value ? { q: event.target.value } : {}, replace: true, resetScroll: false })} />
        {query && <button type="button" aria-label="Clear search" onClick={() => void navigate({ to: "/", search: {}, replace: true })}><X size={17} /></button>}
      </form>
      <div className="fresh-header-actions">
        <button type="button" className="portal-icon-button fresh-random-button" aria-label="Play a random game" disabled={!hydrated} onClick={randomGame}><Shuffle size={20} /></button>
        <button type="button" className="fresh-theme-toggle" aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} disabled={!hydrated} onClick={() => setTheme(value => value === "dark" ? "light" : "dark")}><Moon size={17} className={theme === "dark" ? "is-selected" : ""} /><Sun size={17} className={theme !== "dark" ? "is-selected" : ""} /></button>
      </div>
    </header>
    <aside id="site-navigation" className="portal-sidebar">{navigation(false)}</aside>
    <div className="fresh-content">
      {children}
      <footer className="fresh-footer">
        <div className="fresh-footer-brand"><Link to="/" className="portal-brand"><img src="/favicon.svg" alt="" width={36} height={36} /><strong>Fresh<span>Games</span></strong></Link><p>Free games. Fresh discoveries.</p><p>© Fresh Games. Game rights belong to their respective owners.</p></div>
        <div><h2>Discover</h2><Link to="/">All games</Link><Link to="/history">History</Link><Link to="/tags/christmas">Christmas games</Link><Link to="/tags/winter">Winter games</Link></div>
        <div><h2>Categories</h2>{manifest.categories.slice(0, 6).map(category => <Link aria-label={category.name} key={category.slug} to="/category/$slug" params={{ slug: category.slug }} search={{ q: "" }}>{category.name} games</Link>)}</div>
        <div><h2>Play your way</h2><p>{manifest.total.toLocaleString("en-US")} catalog games</p><p>No visitor account required.</p><p>Play inside Fresh Games. Availability and device support vary by provider.</p></div>
      </footer>
    </div>
  </div>;
}
