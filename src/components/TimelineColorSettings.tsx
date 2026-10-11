import { useEffect, useState } from 'react';
import { Palette, RotateCcw, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { applyHourRange, colorRanges, defaultHourColors, timelineColor, TIMELINE_CATEGORIES, type HourColors } from '@/lib/timeline-colors';

export function TimelineColorSettings({ colors, onChange }: { colors: HourColors; onChange: (colors: HourColors) => void }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(6);
  const [color, setColor] = useState('break');
  const [customColor, setCustomColor] = useState('#3b82f6');
  const [selectedRange, setSelectedRange] = useState('0');
  const ranges = colorRanges(colors);

  useEffect(() => {
    if (!open) return;
    setSelectedRange('0');
    setStart(0);
    setEnd(colorRanges(colors)[0]?.end ?? 6);
    setColor(colors[0] ?? 'break');
  }, [open]);

  const chooseRange = (value: string) => {
    setSelectedRange(value);
    if (value === 'new') return;
    const range = ranges[Number(value)];
    if (!range) return;
    setStart(range.start);
    setEnd(range.end);
    setColor(range.color);
    if (range.color.startsWith('#')) setCustomColor(range.color);
  };

  const hours = (label: string, value: number, update: (hour: number) => void) => (
    <div className="min-w-0 space-y-1.5">
      <Label>{label}</Label>
      <Select value={String(value)} onValueChange={next => update(Number(next))}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>{Array.from({ length: 24 }, (_, hour) => <SelectItem key={hour} value={String(hour)}>{hour}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Timeline colors" title="Timeline colors"><Palette className="h-4 w-4" /></Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-4">
        <h3 className="font-semibold">Timeline colors</h3>
        <div className="space-y-1.5">
          <Label>Time range</Label>
          <Select value={selectedRange} onValueChange={chooseRange}>
            <SelectTrigger aria-label="Time range"><SelectValue /></SelectTrigger>
            <SelectContent>
              {ranges.map((range, index) => <SelectItem key={index} value={String(index)}><span className="flex items-center gap-2"><span className="h-3 w-3 shrink-0 rounded-sm border" style={{ backgroundColor: timelineColor(range.color) }} />{range.start}–{range.end} · <span className="capitalize">{range.color.startsWith('#') ? 'Custom' : range.color}</span></span></SelectItem>)}
              <SelectItem value="new">New range</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">{hours('From hour', start, setStart)}{hours('Through hour', end, setEnd)}</div>
        <div className="space-y-2">
          <Label>Color</Label>
          <div className="grid grid-cols-4 gap-2">
            {TIMELINE_CATEGORIES.map(category => <Button key={category} variant="outline" size="icon" className="w-full" aria-label={`${category} color`} title={`${category} color`} aria-pressed={color === category} onClick={() => setColor(category)}>
              <span className="flex h-5 w-5 items-center justify-center rounded-sm border" style={{ backgroundColor: timelineColor(category) }}>{color === category && <Check className="h-4 w-4 text-foreground" />}</span>
            </Button>)}
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="timeline-custom-color">Custom color</Label>
            <Input id="timeline-custom-color" type="color" className="h-9 w-16 cursor-pointer p-1" value={color.startsWith('#') ? color : customColor} onChange={event => { setCustomColor(event.target.value); setColor(event.target.value); }} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <Button variant="ghost" size="sm" onClick={() => { onChange(defaultHourColors()); setOpen(false); }}><RotateCcw className="mr-1.5 h-4 w-4" /> Reset</Button>
          <Button size="sm" onClick={() => { onChange(applyHourRange(colors, start, end, color)); setOpen(false); }}><Check className="mr-1.5 h-4 w-4" /> Apply</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}