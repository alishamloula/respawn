import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { UserPlus, UserCheck, Users, Pencil, Gamepad2, Trophy } from 'lucide-react';
import { request } from './api.js';
import { Avatar } from './avatar.jsx';
import { LoadingCards } from './loading.jsx';
import { Feed } from './reviews.jsx';

export function FollowButton({ player, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function toggle() {
    setBusy(true);
    setError('');
    try {
      const result = await request('/users/' + player.id + '/follow', { method: player.following ? 'DELETE' : 'PUT' });
      onChange(result.user);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return <div className="follow-control">
    <button className={player.following ? 'secondary follow-button' : 'primary follow-button'} disabled={busy} aria-pressed={player.following} onClick={toggle}>{player.following ? <UserCheck size={17}/> : <UserPlus size={17}/>} {player.following ? 'Following' : 'Follow'}</button>
    {error && <small className="error" role="alert">{error}</small>}
  </div>;
}

export function PlayerDirectory({ query = "", embedded = false }) {
  const [players, setPlayers] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    request('/users?page=' + page + '&q=' + encodeURIComponent(query)).then(result => {
      if (!active) return;
      setPlayers(current => page === 1 ? result.users : [...current.filter(user => !result.users.some(next => next.id === user.id)), ...result.users]);
      setHasMore(result.hasMore);
    }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, query]);
  return <section className="player-directory">
    {!embedded && <div className="feed-toolbar"><div><h1>Players</h1><p>Find people to game with and follow.</p></div></div>}
    {error && <p className="error" role="alert">{error}</p>}
    {loading && <LoadingCards type="activity" label="Loading players"/>}
    {!loading && !players.length && !error && <section className="empty"><Users size={40}/><h2>{query ? "No matching players" : "No other players yet"}</h2></section>}
    <div className="player-list">{players.map(player => <article className="player-row" key={player.id}>
      <Link className="player-link" to={'/players/' + player.id}><Avatar player={player}/><div><strong>{player.name}</strong><small>@{player.username} · {player.followerCount} followers</small></div></Link>
      <FollowButton player={player} onChange={updated => setPlayers(current => current.map(item => item.id === updated.id ? updated : item))}/>
    </article>)}</div>
    {hasMore && <button className="secondary load-more" disabled={loading} onClick={() => setPage(value => value + 1)}>Load more players</button>}
  </section>;
}

export function PlayerProfile({ user }) {
  const { id } = useParams();
  const playerId = id || user.id;
  const [player, setPlayer] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setPlayer(null);
    setError('');
    request('/users/' + playerId).then(result => { if (active) setPlayer(result.user); }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [playerId]);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!player) return <LoadingCards type="activity" count={1} label="Loading profile"/>;
  const own = player.id === user.id;
  return <section className="profile-panel">
    <div className="profile-social">
      <div className="profile-identity"><Avatar player={player} large/><div><h1>{player.name}</h1><p>@{player.username}</p></div></div>
      <div className="profile-stats"><span><strong>{player.followerCount}</strong> Followers</span><span><strong>{player.followingCount}</strong> Following</span></div>
      {own && <Link className="secondary edit-profile-link" to="/profile/edit"><Pencil size={16}/> Edit profile</Link>}
      {!own && <FollowButton player={player} onChange={updated => setPlayer(current => ({ ...current, ...updated }))}/>}
    </div>
    {(player.bio || player.platforms?.length > 0 || player.favouriteGames?.length > 0) && <section className="profile-details">
      {player.bio && <div className="profile-bio"><h2>About</h2><p>{player.bio}</p></div>}
      {!!player.platforms?.length && <div className="profile-detail-group"><h2><Gamepad2 size={17}/> Platforms</h2><div className="profile-chips">{player.platforms.map(platform => <span key={platform}>{platform}</span>)}</div></div>}
      {!!player.favouriteGames?.length && <div className="profile-detail-group"><h2><Trophy size={17}/> Favourite games</h2><div className="profile-chips">{player.favouriteGames.map(game => <span key={game}>{game}</span>)}</div></div>}
    </section>}
    <Feed key={player.id} user={user} mine={own} author={own ? undefined : player.id}/>
  </section>;
}



