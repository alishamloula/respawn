import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, Heart, MessageCircle, RefreshCw, UserPlus } from 'lucide-react';
import { request } from './api.js';
import { Avatar } from './avatar.jsx';
import { LoadingCards } from './loading.jsx';

export function useUnreadNotifications(userId) {
  const [count, setCount] = useState(0);
  const generation = useRef(0);
  const location = useLocation();
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    if (!userId) { setCount(0); return; }
    try {
      const result = await request('/notifications/unread-count');
      if (current === generation.current) setCount(result.count);
    } catch {
      // Keep the last confirmed unread count if a background request fails.
    }
  }, [userId]);

  useEffect(() => {
    refresh();
    if (!userId) return;
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      ++generation.current;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh, userId]);

  useEffect(() => {
    if (userId) refresh();
  }, [location.pathname, refresh, userId]);

  return { count, refresh };
}

export function NotificationsLink({ count }) {
  return <NavLink className="notification-link" to="/notifications" aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}>
    <span className="notification-nav-icon"><Bell size={20}/>{count > 0 && <span className="notification-badge">{count > 99 ? '99+' : count}</span>}</span>
    <span>Notifications</span>
  </NavLink>;
}

const descriptions = {
  like: 'liked your review',
  comment: 'commented on your review',
  follow: 'started following you'
};
const icons = { like: Heart, comment: MessageCircle, follow: UserPlus };

function NotificationRow({ notification, onRead, busy, onOpen }) {
  const { sender, post, type, read } = notification;
  const Icon = icons[type];
  return <article className={'notification-row' + (read ? '' : ' unread')}>
    <button type="button" className="notification-body" onClick={() => onOpen(notification)} disabled={busy}>
      <div className="notification-avatar">
        <Avatar player={sender}/>
        <span className={'notification-type ' + type}><Icon size={13}/></span>
      </div>
      <div className="notification-copy">
        <p><strong>{sender?.name || 'A former player'}</strong> {descriptions[type]}{type !== 'follow' && (post ? <> of <strong>{post.gameTitle}</strong></> : <> (deleted review)</>)}.</p>
        <time dateTime={notification.createdAt}>{new Date(notification.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
      </div>
      {!read && <span className="unread-dot" aria-label="Unread"/>}
    </button>
    {!read && <button className="notification-read-button" type="button" aria-label="Mark as read" title="Mark as read" onClick={() => onRead(notification)} disabled={busy}><Check size={18}/></button>}
  </article>;
}

export function NotificationsPage({ unread, refreshCount }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const activeRequest = useRef(0);

  const load = useCallback(async (before = null) => {
    const generation = ++activeRequest.current;
    setLoading(true);
    setError('');
    try {
      const result = await request('/notifications' + (before ? '?before=' + encodeURIComponent(before) : ''));
      if (generation !== activeRequest.current) return;
      setItems(current => before ? [...current.filter(item => !result.notifications.some(next => next.id === item.id)), ...result.notifications] : result.notifications);
      setCursor(result.nextCursor);
      refreshCount();
    } catch (error) {
      if (generation === activeRequest.current) setError(error.message);
    } finally {
      if (generation === activeRequest.current) setLoading(false);
    }
  }, [refreshCount]);

  useEffect(() => {
    load();
    return () => { ++activeRequest.current; };
  }, [load]);

  async function markRead(notification, open = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (!notification.read) {
        await request('/notifications/' + notification.id + '/read', { method: 'PATCH' });
        setItems(current => current.map(item => item.id === notification.id ? { ...item, read: true } : item));
        refreshCount();
      }
      if (open) {
        if (notification.type === 'follow' && notification.sender) navigate('/players/' + notification.sender.id);
        else if (notification.post) navigate('/reviews/' + notification.post.id + (notification.type === 'comment' ? '#comments' : ''));
      }
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function markAll() {
    setBusy(true);
    setError('');
    try {
      await request('/notifications/read-all', { method: 'PATCH' });
      setItems(current => current.map(item => ({ ...item, read: true })));
      refreshCount();
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return <section className="notifications-page">
    <div className="feed-toolbar notification-toolbar">
      <div><h1>Notifications</h1><p>Stay up to date with activity on Respawn.</p></div>
      <div className="notification-tools">
        <button className="secondary refresh-notifications" type="button" aria-label="Refresh notifications" onClick={() => load()} disabled={loading || busy}><RefreshCw size={18}/></button>
        <button className="secondary mark-all" type="button" onClick={markAll} disabled={busy || loading || unread === 0}><CheckCheck size={18}/> Mark all as read</button>
      </div>
    </div>
    <div className="feed-divider"><span>Recent activity</span><span>{unread} unread</span></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!loading && !error && !items.length && <section className="empty feed-empty"><Bell size={40}/><h2>You're all caught up.</h2><p>Likes, comments and new followers will appear here.</p><Link className="primary" to="/">Back to feed</Link></section>}
    <div className="notification-list">{items.map(notification => <NotificationRow key={notification.id} notification={notification} busy={busy || loading} onRead={item => markRead(item)} onOpen={item => markRead(item, true)}/>)}</div>
    {loading && <LoadingCards type="activity" label="Loading notifications"/>}
    {cursor && <button className="secondary load-more" disabled={loading || busy} onClick={() => load(cursor)}>Load more notifications</button>}
  </section>;
}

