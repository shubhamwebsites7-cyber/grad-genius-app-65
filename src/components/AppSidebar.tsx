import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { CheckSquare, Target, Timer, LogOut, LogIn, Download, PanelLeft, Trophy, ShieldCheck, Settings as SettingsIcon, CreditCard } from 'lucide-react';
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
  { title: 'Pricing', url: '/pricing', icon: CreditCard },
  { title: 'Settings', url: '/dashboard/settings', icon: SettingsIcon },
];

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
    ? [...items.slice(0, 5), { title: 'Admin tasks', url: '/dashboard/admin-tasks', icon: ShieldCheck }, items[5]]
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
