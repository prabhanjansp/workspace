import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../../lib/cn';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from './useCollaboration';

export function NotificationCenter() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const notificationsQuery = useNotificationsQuery(true);
  const markRead = useMarkNotificationReadMutation();
  const markAllRead = useMarkAllNotificationsReadMutation();

  const items = notificationsQuery.data?.notifications ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-muted hover:text-ink"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notification center"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-line-subtle bg-canvas shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-line-subtle px-3.5 py-2.5">
            <span className="text-xs font-semibold text-ink">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
              >
                <CheckCheck className="h-3 w-3" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-line-subtle">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-ink-tertiary">
                No notifications yet. Comments, mentions, and shared pages will show up here.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) {
                      markRead.mutate(item.id);
                    }
                    setOpen(false);
                    if (item.linkPath) {
                      navigate(item.linkPath);
                    }
                  }}
                  className={cn(
                    'block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-surface-elevated',
                    !item.isRead && 'bg-accent-soft/30',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-ink">{item.title}</p>
                    {!item.isRead && (
                      <span
                        aria-label="Unread"
                        className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent"
                      />
                    )}
                  </div>
                  {item.body && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-secondary">{item.body}</p>
                  )}
                  <p className="mt-1 text-[10px] text-ink-tertiary">
                    {item.actor ? `${item.actor.displayName} · ` : ''}
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
