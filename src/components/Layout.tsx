import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Download, CheckSquare, Target, Timer, Trophy, ShieldCheck, Settings as SettingsIcon, LogOut, LogIn, Bell, X, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/hooks/useAuth';
import { usePWA } from '@/hooks/usePWA';
import { NavigationLink } from '@/components/NavigationLink';
import { toast } from '@/hooks/use-toast';
import { ThemeToggle } from '@/components/ThemeToggle';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { useSmartNotifications } from '@/hooks/useSmartNotifications';
import { supabase } from '@/integrations/supabase/client';
import { ensurePermission } from '@/lib/notifications/scheduler';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function Layout() {
  const { user, signOut } = useAuth();
  const { canInstall, installApp } = usePWA();
  const location = useLocation();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  useSmartNotifications();
  const [isAdmin, setIsAdmin] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied',
  );
  const [permissionPromptDismissed, setPermissionPromptDismissed] = useState(false);

  useEffect(() => {
    if (!user) {
      setPermissionPromptDismissed(false);
      return;
    }
    setPermissionPromptDismissed(localStorage.getItem(`goalgrip.notificationPromptDismissed.${user.id}`) === 'true');
  }, [user?.id]);

  useEffect(() => {
    const refreshPermission = () => {
      if (typeof Notification !== 'undefined') setPermissionState(Notification.permission);
    };
    window.addEventListener('focus', refreshPermission);
    return () => window.removeEventListener('focus', refreshPermission);
  }, []);

  const askForNotifications = async () => {
    const allowed = await ensurePermission();
    setPermissionState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
    toast({
      title: allowed ? 'Notifications enabled' : 'Permission not enabled',
      description: allowed ? 'Smart reminders are ready for this account.' : 'You can enable notifications in Settings or your browser site settings.',
      variant: allowed ? 'default' : 'destructive',
    });
  };

  const dismissNotificationPrompt = () => {
    if (user) localStorage.setItem(`goalgrip.notificationPromptDismissed.${user.id}`, 'true');
    setPermissionPromptDismissed(true);
  };

  const NotificationPrompt = user && permissionState === 'default' && !permissionPromptDismissed ? (
      <div role="status" className="mx-auto mb-4 flex w-full max-w-6xl items-center justify-between gap-3 border-b bg-card p-3">
      <div className="flex min-w-0 items-center gap-3">
        <Bell className="h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-medium">Turn on reminders?</p>
          <p className="text-xs text-muted-foreground">Allow browser notifications for your daily task and focus reminders.</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="sm" onClick={askForNotifications}>Enable</Button>
        <Button variant="ghost" size="icon" aria-label="Not now" onClick={dismissNotificationPrompt}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  ) : null;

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

  const handleSignOut = async () => {
    await signOut();
  };

  const handleInstallClick = async () => {
    try {
      await installApp();
      toast({
        title: "Success",
        description: "App installed successfully! You can now access it from your home screen.",
      });
    } catch (error) {
      toast({
        title: "Installation Failed",
        description: "Unable to install the app. Please try again later.",
        variant: "destructive"
      });
    }
  };

  const navigationItems = [
    { href: '/dashboard/todo', icon: CheckSquare, label: 'Todo' },
    { href: '/dashboard/pomodoro', icon: Timer, label: 'Pomodoro' },
    { href: '/dashboard/leaderboard', icon: Trophy, label: 'Leaderboard' },
    { href: '/dashboard/goals', icon: Target, label: 'Goals' },
    { href: '/dashboard/settings', icon: SettingsIcon, label: 'Settings' },
  ];

  const ProfileMenu = (
    user ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Open profile menu"
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <Avatar className="h-8 w-8">
              <AvatarImage src={user.user_metadata?.avatar_url} />
              <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                {user.user_metadata?.name?.charAt(0) || user.email?.charAt(0)}
              </AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 bg-popover z-50">
          <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => navigate('/dashboard/settings')}>
            <SettingsIcon className="h-4 w-4 mr-2" /> Settings
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem onClick={() => navigate('/dashboard/admin-tasks')}>
              <ShieldCheck className="h-4 w-4 mr-2" /> Admin tasks
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={handleSignOut}>
            <LogOut className="h-4 w-4 mr-2" /> Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : (
      <Button size="sm" onClick={() => navigate('/auth')}>
        <LogIn className="h-4 w-4 mr-1" /> Login
      </Button>
    )
  );

  const Header = (
    <header className="sticky top-0 z-40 w-full border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60">
      <div className="flex h-14 items-center justify-between px-3 sm:px-4 gap-2">
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-foreground" aria-hidden="true" />
          <h1 className="text-lg font-bold text-foreground">Directionless</h1>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          {canInstall && (
            <Button variant="ghost" size="icon" onClick={handleInstallClick} aria-label="Install app">
              <Download className="h-4 w-4" />
            </Button>
          )}
          <ThemeToggle />
          {ProfileMenu}
        </div>
      </div>
    </header>
  );

  if (isMobile) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        {Header}
        <main className="flex-1 pb-20">
          {NotificationPrompt}
          <Outlet />
        </main>
        <footer className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60">
          <nav className="flex items-center justify-around h-16 px-2 max-w-md mx-auto overflow-x-auto">
            {navigationItems.map((item) => (
              <NavigationLink
                key={item.href}
                href={item.href}
                icon={item.icon}
                label={item.label}
                isActive={location.pathname === item.href}
              />
            ))}
          </nav>
        </footer>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 pb-4">
            {NotificationPrompt}
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}