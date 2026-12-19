import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pin, Plus, StickyNote, Trash2, Pencil, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';

type Note = Tables<'tips'>;
type NoteColor = 'teal' | 'amber' | 'rose' | 'sky' | 'mint';
const noteColors: Record<NoteColor, string> = {
  teal: 'bg-teal-100/80 dark:bg-teal-950/60',
  amber: 'bg-amber-100/80 dark:bg-amber-950/60',
  rose: 'bg-rose-100/80 dark:bg-rose-950/60',
  sky: 'bg-sky-100/80 dark:bg-sky-950/60',
  mint: 'bg-emerald-100/80 dark:bg-emerald-950/60',
};

export default function Notes() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['sticky-notes', user?.id];
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<NoteColor>('teal');

  const { data: notes = [], isLoading, isError } = useQuery({
    queryKey,
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from('tips').select('*').eq('user_id', user!.id)
        .order('is_pinned', { ascending: false }).order('created_at', { ascending: false });
      if (error) throw error;
      return data as Note[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user || !title.trim()) throw new Error('Add a note title first.');
      const values = { title: title.trim(), description: description.trim() || null, color };
      const result = editing
        ? await supabase.from('tips').update(values as TablesUpdate<'tips'>).eq('id', editing.id).eq('user_id', user.id)
        : await supabase.from('tips').insert({ ...values, user_id: user.id } as TablesInsert<'tips'>);
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      toast({ title: editing ? 'Note updated' : 'Note saved' });
      resetForm();
    },
    onError: (error) => toast({ title: 'Could not save note', description: error.message, variant: 'destructive' }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: TablesUpdate<'tips'> }) => {
      const { error } = await supabase.from('tips').update(updates).eq('id', id).eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (error) => toast({ title: 'Could not update note', description: error.message, variant: 'destructive' }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tips').delete().eq('id', id).eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast({ title: 'Note deleted' });
    },
    onError: (error) => toast({ title: 'Could not delete note', description: error.message, variant: 'destructive' }),
  });

  function resetForm() {
    setFormOpen(false);
    setEditing(null);
    setTitle('');
    setDescription('');
    setColor('teal');
  }

  function startEditing(note: Note) {
    setEditing(note);
    setTitle(note.title);
    setDescription(note.description ?? '');
    setColor((noteColors[note.color as NoteColor] ? note.color : 'teal') as NoteColor);
    setFormOpen(true);
  }

  useEffect(() => {
    if (!formOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') resetForm(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formOpen]);

  return (
    <div className="mx-auto min-h-screen max-w-6xl bg-background p-3 pb-24 sm:p-6">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl"><StickyNote className="h-6 w-6 text-primary" /> Sticky Notes</h1>
          <p className="mt-1 text-sm text-muted-foreground">Capture reminders, ideas, and things you want to remember.</p>
        </div>
        <Button onClick={() => { resetForm(); setFormOpen(true); }}><Plus className="mr-1 h-4 w-4" /> Add note</Button>
      </header>

      {formOpen && (
        <Card className="mb-6">
          <CardContent className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="note-title">Title</Label>
              <Input id="note-title" autoFocus maxLength={255} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="A thought worth keeping..." />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="note-description">Note</Label>
              <Textarea id="note-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={4} placeholder="Write your reminder or idea..." />
            </div>
            <div className="space-y-2">
              <Label>Paper color</Label>
              <Select value={color} onValueChange={(value) => setColor(value as NoteColor)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="teal">Teal</SelectItem><SelectItem value="amber">Amber</SelectItem>
                  <SelectItem value="rose">Rose</SelectItem><SelectItem value="sky">Sky</SelectItem><SelectItem value="mint">Mint</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end justify-end gap-2">
              <Button variant="ghost" onClick={resetForm}><X className="mr-1 h-4 w-4" /> Cancel</Button>
              <Button onClick={() => saveMutation.mutate()} disabled={!title.trim() || saveMutation.isPending}>{editing ? 'Save changes' : 'Save note'}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? <p className="py-10 text-center text-muted-foreground">Loading your notes…</p> : null}
      {isError ? <p role="alert" className="py-10 text-center text-destructive">Could not load notes. Please refresh and try again.</p> : null}
      {!isLoading && !isError && notes.length === 0 && !formOpen && (
        <Card className="border-dashed"><CardContent className="flex flex-col items-center py-14 text-center">
          <StickyNote className="mb-3 h-10 w-10 text-primary/70" />
          <h2 className="font-semibold">Your board is ready</h2>
          <p className="mt-1 text-sm text-muted-foreground">Add a sticky note to keep an idea close.</p>
          <Button className="mt-4" variant="outline" onClick={() => setFormOpen(true)}><Plus className="mr-1 h-4 w-4" /> Create your first note</Button>
        </CardContent></Card>
      )}

      <section aria-label="Saved sticky notes" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {notes.map((note) => {
          const noteColor = noteColors[note.color as NoteColor] ?? noteColors.teal;
          return (
            <Card key={note.id} className={`relative min-h-48 overflow-hidden border-0 shadow-md ${noteColor}`}>
              <div aria-hidden="true" className="absolute left-1/2 top-0 h-3 w-16 -translate-x-1/2 rounded-b-sm bg-background/35" />
              <CardContent className="flex h-full min-h-48 flex-col p-5 pt-7">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <h2 className="break-words text-lg font-semibold">{note.title}</h2>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button variant="ghost" size="icon" aria-label={note.is_pinned ? 'Unpin note' : 'Pin note'} onClick={() => updateMutation.mutate({ id: note.id, updates: { is_pinned: !note.is_pinned } })}>
                      <Pin className={`h-4 w-4 ${note.is_pinned ? 'fill-current text-primary' : ''}`} />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="Edit note" onClick={() => startEditing(note)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label="Delete note" onClick={() => { if (window.confirm('Delete this note?')) deleteMutation.mutate(note.id); }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>
                {note.description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/80">{note.description}</p>}
                <time className="mt-auto pt-4 text-xs text-muted-foreground" dateTime={note.created_at}>{new Date(note.created_at).toLocaleDateString()}</time>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </div>
  );
}