import type { PresenceUser } from './realtime.types';

interface PresenceAvatarsProps {
  users: PresenceUser[];
  currentUserId?: string;
  isConnected: boolean;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return displayName.slice(0, 2).toUpperCase() || '?';
}

export function PresenceAvatars({
  users,
  currentUserId,
  isConnected,
}: PresenceAvatarsProps) {
  const deduped = new Map<string, PresenceUser>();
  for (const user of users) {
    const existing = deduped.get(user.userId);
    if (!existing || (!existing.canEdit && user.canEdit)) {
      deduped.set(user.userId, user);
    }
  }

  const uniqueUsers = Array.from(deduped.values());
  const visible = uniqueUsers.slice(0, 4);
  const overflowCount = Math.max(0, uniqueUsers.length - visible.length);

  if (!isConnected && uniqueUsers.length === 0) {
    return (
      <span
        data-testid="realtime-status"
        className="inline-flex items-center gap-1.5 rounded-full border border-line-subtle bg-sidebar px-2.5 py-1 text-[11px] font-medium text-ink-tertiary"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-ink-tertiary" aria-hidden="true" />
        Offline
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2" aria-label="Active collaborators">
      <span
        data-testid="realtime-status"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
      >
        <span
          className="h-1.5 w-1.5 rounded-full bg-emerald-500"
          aria-hidden="true"
        />
        Live · {uniqueUsers.length} online
      </span>

      {visible.length > 0 && (
        <div className="flex -space-x-1.5">
          {visible.map((u) => {
            const isSelf = u.userId === currentUserId;
            const roleLabel = u.canEdit ? 'Editing' : 'Viewing';
            const tooltip = `${u.displayName}${isSelf ? ' (You)' : ''} — ${roleLabel}`;
            return (
              <div
                key={u.userId}
                title={tooltip}
                aria-label={tooltip}
                style={{
                  backgroundColor: u.color,
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-canvas text-[11px] font-semibold text-white shadow-xs"
              >
                {getInitials(u.displayName)}
              </div>
            );
          })}
          {overflowCount > 0 && (
            <div
              title={`${overflowCount} more collaborators online`}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-canvas bg-muted text-[11px] font-semibold text-ink-secondary"
            >
              +{overflowCount}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
