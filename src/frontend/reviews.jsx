import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Gamepad2, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { request } from './api.js';
import { Avatar } from './avatar.jsx';
import { LoadingCards } from './loading.jsx';
import { Comments, ReviewActions } from './social.jsx';

export function ReviewCard({ post, user, detailed = false, commentCount }) {
  const author = post.author;
  return <article className="review-card">
    <header className="review-author">
      <Avatar player={author}/>
      <div><strong>{author ? <Link to={'/players/' + author.id}>{author.name}</Link> : 'Former player'}</strong><small>{author ? '@' + author.username : ''} · {new Date(post.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div>
      {author?.id === user.id && <Link className="icon-link" to={'/reviews/' + post.id + '/edit'} aria-label="Edit review"><Pencil size={17}/></Link>}
    </header>
    <div className="review-heading">
      <div><span className="review-label">GAME REVIEW</span><h2>{detailed ? post.gameTitle : <Link to={'/reviews/' + post.id}>{post.gameTitle}</Link>}</h2></div>
      <div className="score"><strong>{post.rating}</strong><span>/10</span></div>
    </div>
    <p className={'review-text' + (detailed ? ' expanded' : '')}>{post.text}</p>
    {post.imageUrl && <img className="review-image" src={post.imageUrl} alt={'Screenshot from ' + post.gameTitle}/>}
    <footer className="review-footer"><div className="tags">{post.tags.map(tag => <Link key={tag} to={"/explore?tag=" + encodeURIComponent(tag)}>#{tag}</Link>)}</div>{!detailed && <Link className="read-review" to={'/reviews/' + post.id}>Read review <ArrowUpRight size={15}/></Link>}</footer>
    <ReviewActions post={post} commentCount={commentCount} detailed={detailed}/>
  </article>;
}

export function Feed({ user, mine = false, author, following = false }) {
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    request('/posts?page=' + page + (mine ? '&mine=true' : author ? '&author=' + author : following ? '&following=true' : '')).then(result => {
      if (!active) return;
      setPosts(current => page === 1 ? result.posts : [...current.filter(post => !result.posts.some(next => next.id === post.id)), ...result.posts]);
      setHasMore(result.hasMore);
    }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, mine, author, following]);

  return <section className="feed">
    {!mine && !author && <div className="feed-toolbar"><div><h1>{following ? "Following" : "Community feed"}</h1><p>{following ? "Reviews from players you follow." : "See what players are talking about."}</p></div><Link className="primary new-review" to="/reviews/new"><Plus size={19}/> Write review</Link></div>}
    {!mine && !author && <nav className="feed-tabs"><Link className={!following ? "selected" : ""} to="/">All reviews</Link><Link className={following ? "selected" : ""} to="/following">Following</Link></nav>}
    {author && <div className="feed-toolbar"><h2>Reviews</h2></div>}
    {mine && <div className="feed-toolbar"><h2>My reviews</h2><Link className="primary new-review" to="/reviews/new"><Plus size={19}/> Write review</Link></div>}
    <div className="feed-divider"><span>Latest reviews</span><span>Newest first</span></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!loading && !error && posts.length === 0 && <section className="empty feed-empty"><Gamepad2 size={42}/><h2>{author ? 'No reviews yet.' : following ? 'No reviews from followed players yet.' : mine ? 'Your first review awaits.' : 'The feed is yours to start.'}</h2>{following ? <Link className="primary" to="/players">Find players</Link> : !author && <><p>Tell the community about a game you've played.</p><Link className="primary" to="/reviews/new">Write a review <Plus size={18}/></Link></>}</section>}
    <div className="review-list">{posts.map(post => <ReviewCard key={post.id} post={post} user={user}/>)}</div>
    {loading && <LoadingCards label="Loading reviews"/>}
    {hasMore && <button className="secondary load-more" disabled={loading} onClick={() => setPage(value => value + 1)}>Load more reviews</button>}
  </section>;
}

function useReview(id) {
  const [post, setPost] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(id));
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    request('/posts/' + id).then(result => { if (active) setPost(result.post); })
      .catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  return { post, error, loading };
}

export function ReviewDetails({ user }) {
  const { id } = useParams();
  const { post, error, loading } = useReview(id);
  const [commentCount, setCommentCount] = useState(null);
  return <section className="review-page"><Link className="back-link" to="/"><ArrowLeft size={18}/> Back to feed</Link>
    {loading && <LoadingCards count={1} label="Loading review"/>}
    {error && <p className="error" role="alert">{error}</p>}
    {post && !loading && <><ReviewCard key={post.id} post={post} user={user} detailed commentCount={commentCount}/><Comments key={post.id + "-comments"} postId={post.id} user={user} onCount={setCommentCount}/></>}
  </section>;
}

export function ReviewEditor({ user, edit = false }) {
  const { id } = useParams();
  const { post, error: loadError, loading } = useReview(edit ? id : null);
  if (loading) return <LoadingCards count={1} label="Loading review"/>;
  if (loadError) return <p className="error" role="alert">{loadError}</p>;
  if (edit && !post) return null;
  if (edit && post.author?.id !== user.id) return <p className="error" role="alert">Only the author can edit this review.</p>;
  return <ReviewForm key={post?.id || 'new'} post={post}/>;
}

function ReviewForm({ post }) {
  const navigate = useNavigate();
  const [rating, setRating] = useState(post?.rating || 8);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    data.set('rating', rating);
    data.set('removeImage', String(removeImage));
    if (file) data.set('screenshot', file);
    else data.delete('screenshot');
    try {
      const result = await request(post ? '/posts/' + post.id : '/posts', { method: post ? 'PATCH' : 'POST', body: data });
      navigate('/reviews/' + result.post.id);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }

  async function deleteReview() {
    if (!window.confirm('Delete this review permanently?')) return;
    setBusy(true);
    setError('');
    try { await request('/posts/' + post.id, { method: 'DELETE' }); navigate('/'); }
    catch (error) { setError(error.message); setBusy(false); }
  }

  const currentImage = preview || (!removeImage && post?.imageUrl);
  return <section className="review-page">
    <Link className="back-link" to={post ? '/reviews/' + post.id : '/'}><ArrowLeft size={18}/> Back</Link>
    <div className="editor-heading"><h1>{post ? 'Edit review' : 'Write a review'}</h1><p>Share your honest take on a game you've played.</p></div>
    <form className="review-form" onSubmit={submit}>
      <label>Game title<input name="gameTitle" defaultValue={post?.gameTitle || ''} placeholder="e.g. Hollow Knight" required maxLength={120}/></label>
      <fieldset className="rating-field"><legend>Your rating <strong>{rating}/10</strong></legend><div className="rating-options">{Array.from({ length: 10 }, (_, index) => index + 1).map(value => <button type="button" key={value} className={rating === value ? 'selected' : ''} aria-pressed={rating === value} onClick={() => setRating(value)}>{value}</button>)}</div></fieldset>
      <label>Your review<textarea name="text" required maxLength={3000} rows={7} defaultValue={post?.text || ''} placeholder="What stood out? Was it worth playing?"/></label>
      <label>Tags<input name="tags" defaultValue={post?.tags?.join(', ') || ''} placeholder="rpg, pc, co-op"/><small className="field-help">Separate up to 8 genre or platform tags with commas.</small></label>
      <div className="upload-field"><span className="field-label">Screenshot <small>(optional)</small></span>
        {currentImage && <div className="preview-image"><img src={currentImage} alt="Screenshot preview"/><button type="button" aria-label="Remove screenshot" onClick={() => { setFile(null); setRemoveImage(true); }}><X size={19}/></button></div>}
        <label className="upload-button"><ImagePlus size={24}/><span>{currentImage ? 'Replace screenshot' : 'Choose screenshot'}<small>PNG, JPEG or WebP · up to {__SCREENSHOT_LIMIT_MB__} MB</small></span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => { const selected = event.target.files?.[0]; if (selected) { if (selected.size > __SCREENSHOT_LIMIT_MB__ * 1024 * 1024) { setError(`Screenshot must be smaller than ${__SCREENSHOT_LIMIT_MB__} MB.`); return; } setError(''); setFile(selected); setRemoveImage(false); } event.target.value = ''; }}/></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">{post && <button type="button" className="delete-button" disabled={busy} onClick={deleteReview}><Trash2 size={17}/> Delete review</button>}<button className="primary" disabled={busy}>{busy ? 'Saving…' : post ? 'Save changes' : 'Publish review'} <ArrowUpRight size={18}/></button></div>
    </form>
  </section>;
}






