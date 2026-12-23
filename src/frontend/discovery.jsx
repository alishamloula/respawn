import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Flame, Gamepad2, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { request } from './api.js';
import { LoadingCards } from './loading.jsx';
import { ReviewCard } from './reviews.jsx';
import { PlayerDirectory } from './players.jsx';

export function Discovery({ user }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'players' ? 'players' : 'reviews';
  const query = params.get('q') || '';
  const tag = params.get('tag') || '';
  const game = params.get('game') || '';
  const minRating = params.get('minRating') || '';
  const sort = params.get('sort') || 'latest';
  const [draft, setDraft] = useState(query);
  const [tagDraft, setTagDraft] = useState(tag);
  useEffect(() => { setDraft(query); }, [query]);
  useEffect(() => { setTagDraft(tag); }, [tag]);

  function update(values) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }

  function search(event) {
    event.preventDefault();
    update({ q: draft.trim(), game: '' });
  }

  const reviewQuery = new URLSearchParams();
  if (query) reviewQuery.set('q', query);
  if (tag) reviewQuery.set('tag', tag);
  if (game) reviewQuery.set('game', game);
  if (minRating) reviewQuery.set('minRating', minRating);
  if (sort !== 'latest') reviewQuery.set('sort', sort);

  return <section className="discovery">
    <div className="editor-heading"><h1>Explore</h1><p>Discover new games and connect with other players.</p></div>
    <form className="discovery-search" onSubmit={search}>
      <label className="search-input"><Search size={20}/><input aria-label="Search games, reviews or players" value={draft} onChange={event => setDraft(event.target.value)} maxLength={120} placeholder="Search games, reviews or players…"/></label>
      <button className="primary" type="submit">Search</button>
      {(query || draft) && <button className="secondary clear-search" type="button" aria-label="Clear search" onClick={() => { setDraft(''); update({ q: '', game: '' }); }}><X size={18}/></button>}
    </form>
    <nav className="feed-tabs discovery-tabs" aria-label="Search type">
      <button className={tab === 'reviews' ? 'selected' : ''} onClick={() => update({ tab: '' })}>Games & reviews</button>
      <button className={tab === 'players' ? 'selected' : ''} onClick={() => update({ tab: 'players' })}>Players</button>
    </nav>
    {tab === 'players' ? <PlayerDirectory key={query} query={query} embedded/> : <>
      {game && <div className="game-filter"><span>Game: <strong>{game}</strong></span><button aria-label="Remove game filter" onClick={() => update({ game: '' })}><X size={17}/></button></div>}
      <form className="discovery-filters" onSubmit={event => { event.preventDefault(); update({ tag: tagDraft.trim().toLowerCase() }); }}>
        <div className="filter-heading"><SlidersHorizontal size={19}/> Filters</div>
        <label>Tag<input value={tagDraft} onChange={event => setTagDraft(event.target.value)} maxLength={25} placeholder="e.g. rpg"/></label>
        <label>Minimum rating<select value={minRating} onChange={event => update({ minRating: event.target.value })}><option value="">Any rating</option>{Array.from({ length: 10 }, (_, index) => index + 1).map(value => <option key={value} value={value}>{value} / 10 or higher</option>)}</select></label>
        <label>Sort by<select value={sort} onChange={event => update({ sort: event.target.value })}><option value="latest">Newest</option><option value="rating">Highest rated</option></select></label>
        <button className="secondary" type="submit">Apply tag</button>
        {(tag || minRating || sort !== 'latest') && <button className="text-button" type="button" onClick={() => { setTagDraft(''); update({ tag: '', minRating: '', sort: '' }); }}>Reset</button>}
      </form>
      {!query && !tag && !game && !minRating && sort === 'latest' && <TrendingGames/>}
      <ReviewResults key={reviewQuery.toString()} query={reviewQuery.toString()} user={user}/>
    </>}
  </section>;
}

function TrendingGames() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    request('/posts/trending').then(result => { if (active) setGames(result.games); }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <section className="trending-section">
    <div className="trending-heading"><h2><Flame size={20}/> Trending games</h2><span>Last 30 days</span></div>
    {loading && <LoadingCards type="activity" count={1} label="Loading trending games"/>}
    {error && <p className="error" role="alert">{error}</p>}
    {!loading && !error && games.length === 0 && <p className="trending-empty">Game rankings will appear as reviews are published.</p>}
    <div className="trending-list">{games.map((game, index) => <Link className="trending-card" to={'/explore?game=' + encodeURIComponent(game.gameTitle)} key={game.gameTitle}>
        <span className="trend-rank">{String(index + 1).padStart(2, '0')}</span>
        <div className="trend-info"><strong>{game.gameTitle}</strong><small>{game.reviews} {game.reviews === 1 ? 'review' : 'reviews'} · {game.interactions} interactions</small></div>
        <span className="trend-rating"><Star size={15}/>{game.averageRating.toFixed(1)}</span><ArrowUpRight className="trend-arrow" size={16}/>
      </Link>)}</div>
  </section>;
}

function ReviewResults({ user, query }) {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    request('/posts?page=' + page + '&' + query).then(result => {
      if (!active) return;
      setPosts(current => page === 1 ? result.posts : [...current.filter(post => !result.posts.some(next => next.id === post.id)), ...result.posts]);
      setHasMore(result.hasMore);
    }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, query]);
  return <section className="search-results">
    <div className="feed-divider"><span>{query ? 'Matching reviews' : 'Recent reviews'}</span></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!loading && !error && !posts.length && <section className="empty feed-empty"><Gamepad2 size={38}/><h2>{query ? 'No matching reviews' : 'No reviews yet'}</h2><p>{query ? 'Try a different game title, tag or rating.' : 'New community reviews will appear here.'}</p></section>}
    <div className="review-list">{posts.map(post => <ReviewCard key={post.id} post={post} user={user}/>)}</div>
    {loading && <LoadingCards label="Loading reviews"/>}
    {hasMore && <button className="secondary load-more" disabled={loading} onClick={() => setPage(value => value + 1)}>Load more reviews</button>}
  </section>;
}

