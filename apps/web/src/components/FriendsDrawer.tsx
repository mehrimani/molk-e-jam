import React, { useState } from 'react';
import type { FriendDto, FriendsOverviewResponseDto, PresenceStatus } from '@molk/contracts';
import { toFa } from '@molk/theme';

interface FriendsDrawerProps {
  open: boolean;
  friendsOverview: FriendsOverviewResponseDto | null;
  activeRoomCode: string | null;
  onClose: () => void;
  onRequestFriend: (playerTag: string) => Promise<void>;
  onAcceptFriend: (friendshipId: string) => Promise<void>;
  onInviteFriend: (friend: FriendDto) => Promise<void>;
  onSpectateRoom: (roomCode: string) => Promise<void>;
}

function presenceBadge(status: PresenceStatus): { label: string; color: string; bg: string } {
  switch (status) {
    case 'in_match':
      return { label: 'در نبرد', color: '#fcd34d', bg: 'rgba(245,158,11,0.18)' };
    case 'online':
      return { label: 'آنلاین', color: '#86efac', bg: 'rgba(34,197,94,0.16)' };
    default:
      return { label: 'آفلاین', color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' };
  }
}

export const FriendsDrawer: React.FC<FriendsDrawerProps> = ({
  open,
  friendsOverview,
  activeRoomCode,
  onClose,
  onRequestFriend,
  onAcceptFriend,
  onInviteFriend,
  onSpectateRoom
}) => {
  const [tagInput, setTagInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagInput.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await onRequestFriend(tagInput.trim());
      setTagInput('');
      setFeedback('درخواست دوستی ارسال شد ✓');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال درخواست');
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (friendshipId: string) => {
    setBusy(true);
    setError(null);
    try {
      await onAcceptFriend(friendshipId);
      setFeedback('درخواست دوستی پذیرفته شد ✓');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در پذیرش درخواست');
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async (friend: FriendDto) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await onInviteFriend(friend);
      setFeedback(`دعوت اتاق برای ${friend.displayName} ارسال شد ✓`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال دعوت اتاق');
    } finally {
      setBusy(false);
    }
  };

  const myTag = friendsOverview?.myPlayerTag || '---';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(4, 10, 22, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'flex-start'
      }}
      onClick={onClose}
    >
      <aside
        className="tazhib-card"
        style={{
          width: 'min(380px, 92vw)',
          height: '100%',
          borderRadius: 0,
          padding: 20,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="gold-text" style={{ margin: 0, fontSize: 18 }}>
            هم‌پیمانان و دوستان
          </h3>
          <button
            type="button"
            className="btn-ghost-gold"
            onClick={onClose}
            style={{ padding: '4px 12px', borderRadius: 999, fontSize: 12 }}
          >
            بستن ✕
          </button>
        </div>

        {/* My Unique Player Tag */}
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            border: '1px solid rgba(250, 204, 21, 0.35)',
            background: 'rgba(250, 204, 21, 0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            <div className="muted-sm" style={{ fontSize: 11 }}>
              تگ یکتای شما
            </div>
            <div style={{ fontWeight: 800, letterSpacing: 1, fontSize: 15, direction: 'ltr' }}>{myTag}</div>
          </div>
          <button
            type="button"
            className="btn-ghost-gold"
            style={{ padding: '4px 10px', borderRadius: 8, fontSize: 11 }}
            onClick={() => {
              navigator.clipboard?.writeText(myTag).catch(() => {});
              setFeedback('تگ شما کپی شد ✓');
            }}
          >
            کپی تگ
          </button>
        </div>

        {/* Add Friend by Tag */}
        <form onSubmit={handleAddFriend} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            placeholder="تگ دوست (مثلاً JAM-AB12CD)"
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(10, 18, 36, 0.7)',
              color: '#f8fafc',
              fontSize: 12,
              direction: 'ltr'
            }}
          />
          <button
            type="submit"
            disabled={busy || !tagInput.trim()}
            className="cta-luminous"
            style={{ padding: '8px 14px', borderRadius: 10, fontSize: 12, whiteSpace: 'nowrap' }}
          >
            افزودن
          </button>
        </form>

        {feedback && <div style={{ color: '#86efac', fontSize: 12 }}>{feedback}</div>}
        {error && <div style={{ color: '#fca5a5', fontSize: 12 }}>{error}</div>}

        {/* Incoming Requests */}
        {friendsOverview && friendsOverview.incomingRequests.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="gold-text" style={{ fontSize: 13, fontWeight: 700 }}>
              درخواست‌های دوستی ({toFa(friendsOverview.incomingRequests.length)})
            </div>
            {friendsOverview.incomingRequests.map((req) => (
              <div
                key={req.friendshipId}
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{req.displayName}</div>
                  <div className="muted-sm" style={{ fontSize: 11, direction: 'ltr' }}>
                    {req.playerTag}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  className="cta-luminous"
                  style={{ padding: '6px 12px', borderRadius: 8, fontSize: 11 }}
                  onClick={() => handleAccept(req.friendshipId)}
                >
                  پذیرش
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Friends List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="gold-text" style={{ fontSize: 13, fontWeight: 700 }}>
            دوستان ({toFa(friendsOverview?.friends.length ?? 0)})
          </div>
          {!friendsOverview || friendsOverview.friends.length === 0 ? (
            <div className="muted-sm" style={{ fontSize: 12 }}>
              هنوز دوستی اضافه نکرده‌اید. تگ یکتای پهلوانان را وارد کنید.
            </div>
          ) : (
            friendsOverview.friends.map((friend) => {
              const badge = presenceBadge(friend.presenceStatus);
              return (
                <div
                  key={friend.friendshipId}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{friend.displayName}</div>
                      <div className="muted-sm" style={{ fontSize: 11 }}>
                        MMR: {toFa(friend.mmr)} • <span style={{ direction: 'ltr' }}>{friend.playerTag}</span>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '3px 9px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 700,
                        color: badge.color,
                        background: badge.bg
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    {activeRoomCode && (
                      <button
                        type="button"
                        disabled={busy}
                        className="btn-ghost-gold"
                        style={{ flex: 1, padding: '6px 10px', borderRadius: 8, fontSize: 11 }}
                        onClick={() => handleInvite(friend)}
                      >
                        دعوت به اتاق
                      </button>
                    )}
                    {friend.presenceStatus === 'in_match' && friend.activeRoomCode && (
                      <button
                        type="button"
                        disabled={busy}
                        className="cta-luminous"
                        style={{ flex: 1, padding: '6px 10px', borderRadius: 8, fontSize: 11 }}
                        onClick={() => onSpectateRoom(friend.activeRoomCode!)}
                      >
                        تماشای زنده (۵ث تأخیر)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
