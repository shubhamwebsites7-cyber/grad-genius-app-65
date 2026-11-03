import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { CheckSquare, Target, Timer, LogOut, LogIn, Download, PanelLeft, Trophy, ShieldCheck, Settings as SettingsIcon } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { usePWA } from '@/hooks/usePWA';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

const items = [
  { title: 'Todo', url: '/dashboard/todo', icon: CheckSquare },
  { title: 'Pomodoro', url: '/dashboard/pomodoro', icon: Timer },
  { title: 'Leaderboard', url: '/dashboard/leaderboard', icon: Trophy },
  { title: 'Goals', url: '/dashboard/goals', icon: Target },
  { title: 'Settings', url: '/dashboard/settings', icon: SettingsIcon },
];

// Liquid "day remaining" widget: the tank level shows how many of the day's
// 24 hours are still left, refreshed every 10 minutes. Desktop only.
function DayLiquidWidget() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  const elapsedHours = now.getHours() + now.getMinutes() / 60;
  const remaining = Math.max(0, 24 - elapsedHours);
  const levelPct = (remaining / 24) * 100;

  const hourMarks = Array.from({ length: 25 }, (_, i) => i);

  return (
    <div className="hidden lg:block px-2 pb-3">
      <div className="p-2">
        <div className="mb-2 flex items-center justify-between text-[10px]">
          <span className="text-muted-foreground">Day remaining</span>
          <span className="font-medium tabular-nums text-foreground">
            {Math.floor(remaining)}h {Math.round((remaining % 1) * 60)}m
          </span>
        </div>
        <div className="mx-auto flex w-fit items-stretch gap-1">
          {/* Every hour 0-24, positioned by percentage so labels never overlap */}
          <div className="relative h-72 w-5 mt-4" aria-hidden="true">
            {hourMarks.map((h) => (
              <span
                key={h}
                className="absolute right-0 -translate-y-1/2 text-[8px] leading-none tabular-nums text-muted-foreground"
                style={{ top: `${100 - (h / 24) * 100}%` }}
              >
                {h}
              </span>
            ))}
          </div>
          <div className="flex flex-col items-center">
            {/* Beaker mouth: rim with a pouring lip */}
            <div className="relative h-4 w-[72px]">
              <div className="absolute bottom-0 left-0 right-0 h-1.5 rounded-full border-2 border-sidebar-foreground/40" />
              <div className="absolute bottom-0.5 -left-1.5 h-2 w-3 rounded-tl-full border-l-2 border-t-2 border-sidebar-foreground/40" />
            </div>
            {/* Glass body */}
            <div className="relative h-72 w-16 overflow-hidden rounded-b-2xl border-2 border-t-0 border-sidebar-foreground/40 bg-background/40">
              {hourMarks.map((h) => (
                <div
                  key={h}
                  className="absolute left-0 h-px bg-sidebar-foreground/30"
                  style={{ top: `${100 - (h / 24) * 100}%`, width: h % 6 === 0 ? '40%' : '20%' }}
                />
              ))}
              <div
                className="absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-linear"
                style={{ height: `${levelPct}%` }}
              >
                <div className="absolute inset-0 bg-primary/35" />
                <div className="absolute inset-x-0 -top-2.5 h-3 w-[200%] animate-liquid-wave">
                  <svg viewBox="0 0 240 12" preserveAspectRatio="none" className="h-full w-full">
                    <path d="M0 7 Q 15 1 30 7 T 60 7 T 90 7 T 120 7 T 150 7 T 180 7 T 210 7 T 240 7 V12 H0 Z" className="fill-primary/40" />
                  </svg>
                </div>
                <div className="absolute inset-x-0 -top-2 h-2 w-[200%] animate-liquid-wave-slow">
                  <svg viewBox="0 0 240 8" preserveAspectRatio="none" className="h-full w-full">
                    <path d="M0 4 Q 20 0 40 4 T 80 4 T 120 4 T 160 4 T 200 4 T 240 4 V8 H0 Z" className="fill-primary/50" />
                  </svg>
                </div>
              </div>
              {/* Glass shine */}
              <div className="pointer-events-none absolute inset-y-2 right-2 w-1 rounded-full bg-background/40" />
            </div>
          </div>
        </div>
        <p className="mt-2 text-center text-[10px] font-mono text-muted-foreground">{Math.round(levelPct)}% of today left</p>
      </div>
    </div>
  );
}

export function AppSidebar() {
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === 'collapsed';
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { canInstall, installApp } = usePWA();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      return;
    }
    (supabase as any)
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle()
      .then(({ data }: { data: { role: string } | null }) => setIsAdmin(Boolean(data)));
  }, [user]);

  const visibleItems = isAdmin
    ? [...items.slice(0, 4), { title: 'Admin tasks', url: '/dashboard/admin-tasks', icon: ShieldCheck }, items[4]]
    : items;

  const isActive = (url: string) =>
    url === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(url);

  const handleInstall = async () => {
    try {
      await installApp();
      toast({ title: 'Success', description: 'App installed successfully!' });
    } catch {
      toast({ title: 'Installation Failed', description: 'Unable to install.', variant: 'destructive' });
    }
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className={`flex ${collapsed ? 'flex-col items-center gap-1.5' : 'items-center justify-between gap-2 px-2'} py-2`}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center text-foreground" aria-hidden="true">
              <Target className="h-5 w-5" />
            </span>
            {!collapsed && <h1 className="truncate text-lg font-bold text-foreground">DirectionLess</h1>}
          </div>
          <Button variant="ghost" size="icon" onClick={toggleSidebar} className="h-8 w-8 shrink-0" aria-label="Toggle sidebar">
            <PanelLeft className="h-4 w-4" />
          </Button>
        </div>
        <div className="mx-auto w-4/5 border-b border-sidebar-border" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                    <NavLink to={item.url} end={item.url === '/dashboard'} className="flex items-center gap-2">
                      <item.icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {!collapsed && <DayLiquidWidget />}
      </SidebarContent>
      <SidebarFooter className="border-t">
        <div className={`flex ${collapsed ? 'flex-col items-center' : 'items-center justify-between'} gap-2 p-1`}>
          {!collapsed && user && (
            <div className="flex items-center gap-2 min-w-0">
              <Avatar className="h-8 w-8">
                <AvatarImage src={user.user_metadata?.avatar_url} />
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {user.user_metadata?.name?.charAt(0) || user.email?.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <span className="text-xs truncate max-w-[120px]">{user.email}</span>
            </div>
          )}
          <div className={`flex ${collapsed ? 'flex-col' : 'items-center'} gap-1`}>
            <ThemeToggle />
            {canInstall && (
              <Button variant="ghost" size="icon" onClick={handleInstall} className="h-8 w-8" aria-label="Install app">
                <Download className="h-4 w-4" />
              </Button>
            )}
            {user ? (
              <Button variant="ghost" size="icon" onClick={() => signOut()} className="h-8 w-8" aria-label="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            ) : (
              <Button variant="ghost" size="icon" onClick={() => navigate('/auth')} className="h-8 w-8" aria-label="Sign in">
                <LogIn className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
