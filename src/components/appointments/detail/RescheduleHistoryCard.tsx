import { ArrowRight, CalendarClock, Clock3, MessageSquareQuote } from 'lucide-react';
import type { AppointmentDetail } from '../../../types';
import { Card } from './DetailPrimitives';
import './RescheduleHistoryCard.css';

type RescheduleEntry = NonNullable<AppointmentDetail['reschedule_history']>[number];

function parseSlot(date: string, time: string) {
  const parsed = new Date(`${date}T${(time || '00:00').slice(0, 5)}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function SlotBlock({ label, date, time, tone }: { label: string; date: string; time: string; tone: 'old' | 'new' }) {
  const slot = parseSlot(date, time);
  return (
    <div className={`rh-slot rh-slot--${tone}`}>
      <span className="rh-slot-label">{label}</span>
      <span className="rh-slot-date">
        {slot
          ? slot.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
          : date}
      </span>
      <span className="rh-slot-time">
        <Clock3 aria-hidden="true" />
        {slot ? slot.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : (time || '').slice(0, 5)}
      </span>
    </div>
  );
}

function shiftLabel(entry: RescheduleEntry) {
  const from = parseSlot(entry.previous_date, entry.previous_time);
  const to = parseSlot(entry.new_date, entry.new_time);
  if (!from || !to) return null;
  const diffDays = Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86400000);
  if (diffDays === 0) return 'Same day, time changed';
  const abs = Math.abs(diffDays);
  return `${diffDays > 0 ? 'Moved later' : 'Moved earlier'} by ${abs} day${abs === 1 ? '' : 's'}`;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || 'U';
}

export function RescheduleHistoryCard({ history }: { history: RescheduleEntry[] }) {
  const entries = [...history].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return (
    <Card
      icon={CalendarClock}
      tone="violet"
      title="Rescheduling history"
      right={<span className="rh-count">{entries.length} {entries.length === 1 ? 'change' : 'changes'}</span>}
    >
      <ol className="rh-timeline">
        {entries.map((entry, index) => {
          const createdAt = new Date(entry.created_at);
          const userName = entry.user_name || 'User';
          const shift = shiftLabel(entry);
          return (
            <li key={entry.id} className={`rh-entry${index === 0 ? ' is-latest' : ''}`}>
              <span className="rh-dot" aria-hidden="true" />
              <div className="rh-entry-body">
                <div className="rh-entry-top">
                  {index === 0 && <span className="rh-latest">Latest</span>}
                  {shift && <span className="rh-shift">{shift}</span>}
                </div>

                <div className="rh-slots">
                  <SlotBlock label="From" date={entry.previous_date} time={entry.previous_time} tone="old" />
                  <span className="rh-arrow" aria-label="rescheduled to"><ArrowRight aria-hidden="true" /></span>
                  <SlotBlock label="To" date={entry.new_date} time={entry.new_time} tone="new" />
                </div>

                {entry.reason && (
                  <blockquote className="rh-reason">
                    <MessageSquareQuote aria-hidden="true" />
                    <p>{entry.reason}</p>
                  </blockquote>
                )}

                <footer className="rh-meta">
                  <span className="rh-avatar" aria-hidden="true">{initials(userName)}</span>
                  <span className="rh-user">{userName}</span>
                  <span className="rh-sep" aria-hidden="true">·</span>
                  <time dateTime={entry.created_at} title={Number.isNaN(createdAt.getTime()) ? undefined : createdAt.toLocaleString()}>
                    {Number.isNaN(createdAt.getTime())
                      ? entry.created_at
                      : createdAt.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}
                  </time>
                </footer>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
