import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Bell, User, LayoutGrid } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { ALL_NAV_PAGES, getVisiblePages, setVisiblePages, subscribeVisiblePages, type NavPageId } from '@/lib/nav-preferences';
import { toast } from '@/hooks/use-toast';
import {
  loadLocalSettings,
  saveLocalSettings,
  ensurePermission,
  type NotificationSettings,
} from '@/lib/notifications/scheduler';

type NotificationToggleKey = Exclude<keyof NotificationSettings, 'language'>;

const notificationRows: Array<{ key: NotificationToggleKey; label: string; desc: string }> = [
  { key: 'enable_all', label: 'Enable all notifications', desc: 'Master switch' },
  { key: 'morning', label: 'Morning reminder', desc: 'Plan your day' },
  { key: 'todo', label: 'Todo reminders', desc: 'Empty list & inactivity' },
  { key: 'pomodoro', label: 'Pomodoro messages', desc: 'When a focus session ends' },
  { key: 'motivational', label: 'Motivational messages', desc: 'Progress & encouragement' },
];

export default function Settings() {
  const { user } = useAuth();
  const [visiblePages, setVisiblePagesState] = useState<NavPageId[]>(() => getVisiblePages(user?.id));
  const [settings, setSettings] = useState<NotificationSettings>(() => loadLocalSettings(user?.id));
  const notificationSupported = typeof Notification !== 'undefined';
  const [permission, setPermission] = useState<NotificationPermission>(
    notificationSupported ? Notification.permission : 'denied'
  );
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setVisiblePagesState(getVisiblePages(user?.id));
    return subscribeVisiblePages(() => setVisiblePagesState(getVisiblePages(user?.id)));
  }, [user?.id]);

  const togglePage = (id: NavPageId, checked: boolean) => {
    const next = checked
      ? Array.from(new Set([...visiblePages, id]))
      : visiblePages.filter((page) => page !== id);
    setVisiblePagesState(next);
    setVisiblePages(user?.id, next);
  };

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('name,email')
        .eq('user_id', user.id)
        .maybeSingle();
      setProfileName(data?.name ?? '');
      setProfileEmail(data?.email ?? user.email ?? '');
    })();
  }, [user]);

  const saveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles')
      .upsert(
        { user_id: user.id, name: profileName.trim(), email: profileEmail.trim() },
        { onConflict: 'user_id' }
      );
    setSavingProfile(false);
    if (error) {
      toast({ title: 'Error', description: 'Could not save profile', variant: 'destructive' });
    } else {
      toast({ title: 'Profile updated', description: 'Your changes have been saved.' });
    }
  };

  // Load remote settings
  useEffect(() => {
    if (!user) return;
    setSettings(loadLocalSettings(user.id));
    (async () => {
      const { data, error } = await supabase
        .from('notification_settings')
        .select('enable_all,morning,todo,pomodoro,motivational,language')
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) {
        console.error('Could not load notification preferences.', error);
        return;
      }
      if (data) {
        const remote: NotificationSettings = {
          enable_all: data.enable_all,
          morning: data.morning,
          todo: data.todo,
          pomodoro: data.pomodoro,
          motivational: data.motivational,
          language: data.language === 'hindi' ? 'hindi' : 'english',
        };
        setSettings(remote);
        saveLocalSettings(user.id, remote);
      }
    })();
  }, [user]);

  const persist = async (next: NotificationSettings) => {
    setSettings(next);
    saveLocalSettings(user?.id, next);
    if (!user) return;
    const { error } = await supabase
      .from('notification_settings')
      .upsert({ user_id: user.id, ...next }, { onConflict: 'user_id' });
    if (error) {
      console.error('Could not save notification preferences.', error);
      toast({ title: 'Error', description: 'Could not save settings', variant: 'destructive' });
    }
  };

  const update = (key: NotificationToggleKey, value: boolean) => {
    persist({ ...settings, [key]: value });
  };

  const updateLanguage = (language: NotificationSettings['language']) => {
    void persist({ ...settings, language });
  };

  const requestPerm = async () => {
    if (!notificationSupported) {
      toast({ title: 'Notifications unavailable', description: 'This browser does not support notifications.', variant: 'destructive' });
      return;
    }
    const ok = await ensurePermission();
    setPermission(Notification.permission);
    toast({
      title: ok ? 'Notifications enabled' : 'Permission denied',
      description: ok ? "You'll receive smart reminders." : 'Enable notifications in your browser settings.',
      variant: ok ? 'default' : 'destructive',
    });
  };

  return (
    <div className="min-h-screen bg-background p-2 sm:p-4 max-w-6xl mx-auto pb-20">
      <div className="mb-4 sm:mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground text-sm">Manage your profile and notification preferences</p>
      </div>

      <Tabs defaultValue="profile" className="w-full">
        <TabsList className="mb-4 grid w-full grid-cols-3">
          <TabsTrigger value="profile" className="gap-2"><User className="h-4 w-4" /> Profile</TabsTrigger>
          <TabsTrigger value="notifications" className="gap-2"><Bell className="h-4 w-4" /> Notifications</TabsTrigger>
          <TabsTrigger value="pages" className="gap-2"><LayoutGrid className="h-4 w-4" /> Pages</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
      <Card className="mb-4 sm:mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><User className="h-5 w-5" /> Profile</CardTitle>
          <CardDescription>Update your display name and email</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">Name</Label>
            <Input
              id="profile-name"
              placeholder="Your name"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-email">Email</Label>
            <Input
              id="profile-email"
              type="email"
              placeholder="you@example.com"
              value={profileEmail}
              onChange={(e) => setProfileEmail(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Changing this updates your profile only — your login email is managed by your auth provider.
            </p>
          </div>
          <Button onClick={saveProfile} disabled={savingProfile}>
            {savingProfile ? 'Saving…' : 'Save profile'}
          </Button>
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="notifications">
      <Card className="mb-4 sm:mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" /> Browser permission</CardTitle>
          <CardDescription>
            Notifications are sent locally by your browser. Status: <strong>{permission}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={requestPerm} disabled={permission === 'granted' || permission === 'denied'}>
            {permission === 'granted' ? 'Allowed' : permission === 'denied' ? 'Blocked in browser' : 'Enable notifications'}
          </Button>
          {permission === 'denied' && (
            <p className="mt-2 text-sm text-muted-foreground">Allow notifications for this site in your browser settings, then reload the app.</p>
          )}
          {!notificationSupported && (
            <p className="mt-2 text-sm text-muted-foreground">This browser does not support notifications.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notification preferences</CardTitle>
          <CardDescription>Each can be toggled independently</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium">Notification language</div>
              <div className="text-xs text-muted-foreground">Choose the language for reminders and activity messages</div>
            </div>
            <Tabs value={settings.language} onValueChange={(value) => updateLanguage(value as NotificationSettings['language'])}>
              <TabsList className="grid w-full grid-cols-2 sm:w-56">
                <TabsTrigger value="english">English</TabsTrigger>
                <TabsTrigger value="hindi">Hindi</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          {notificationRows.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-4 py-2 border-b last:border-0">
              <div className="min-w-0">
                <div className="text-sm font-medium">{row.label}</div>
                <div className="text-xs text-muted-foreground">{row.desc}</div>
              </div>
              <Switch
                checked={settings[row.key]}
                onCheckedChange={(v) => update(row.key, v)}
                disabled={row.key !== 'enable_all' && !settings.enable_all}
              />
            </div>
          ))}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="pages">
          <Card>
            <CardHeader>
              <CardTitle>Visible menu pages</CardTitle>
              <CardDescription>Choose which pages appear in your laptop sidebar and mobile bottom bar.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {ALL_NAV_PAGES.map((page) => (
                <div key={page.id} className="flex items-center justify-between gap-4 border-b py-2.5 last:border-0">
                  <div>
                    <div className="text-sm font-medium">{page.label}</div>
                    <div className="text-xs text-muted-foreground">{page.locked ? 'Always visible' : page.url}</div>
                  </div>
                  <Switch
                    checked={page.locked ? true : visiblePages.includes(page.id)}
                    disabled={page.locked}
                    aria-label={`Show ${page.label} in menus`}
                    onCheckedChange={(checked) => togglePage(page.id, checked)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}