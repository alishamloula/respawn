import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Send, Trash2 } from 'lucide-react';
import { request } from './api.js';
import { Avatar } from './avatar.jsx';

export function ReviewActions({ post, commentCount, detailed }) {
  const [likes, setLikes] = useState({ liked: post.liked, likeCount: post.likeCount });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function toggleLike() {
    setBusy(true);
    setError('');
    try { setLikes(await request('/posts/' + post.id + '/like', { method: likes.liked ? 'DELETE' : 'PUT' })); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  return <>
    <div className="social-actions">
      <button type="button" className={likes.liked ? 'social-button liked' : 'social-button'} disabled={busy} aria-pressed={likes.liked} onClick={toggleLike}><Heart size={20} fill={likes.liked ? 'currentColor' : 'none'}/><span>{likes.likeCount}</span><span>{likes.liked ? 'Liked' : 'Like'}</span></button>
      <Link className="social-button" to={detailed ? '#comments' : '/reviews/' + post.id + '#comments'} onClick={detailed ? () => document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' }) : undefined}><MessageCircle size={20}/><span>{commentCount ?? post.commentCount}</span><span>Comments</span></Link>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}

export function Comments({ postId, user, onCount }) {
  const [comments, setComments] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    request('/posts/' + postId + '/comments').then(result => {
      if (!active) return;
      setComments(result.comments);
      onCount(result.comments.length);
      if (window.location.hash === '#comments') requestAnimationFrame(() => document.getElementById('comments')?.scrollIntoView());
    }).catch(error => { if (active) setError(error.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [postId, onCount]);

  async function submit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await request('/posts/' + postId + '/comments', { method: 'POST', body: JSON.stringify({ text }) });
      setComments(current => [...current, result.comment]);
      onCount(result.commentCount);
      setText('');
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function remove(commentId) {
    setRemoving(commentId);
    setError('');
    try {
      const result = await request('/posts/' + postId + '/comments/' + commentId, { method: 'DELETE' });
      setComments(current => current.filter(comment => comment.id !== commentId));
      onCount(result.commentCount);
    } catch (error) { setError(error.message); }
    finally { setRemoving(null); }
  }

  return <section className="comments-panel" id="comments">
    <h2>Discussion</h2>
    <form className="comment-form" onSubmit={submit}>
      <label htmlFor="comment-text">Add a comment</label>
      <textarea id="comment-text" value={text} onChange={event => setText(event.target.value)} maxLength={1000} rows={3} required placeholder="What do you think?"/>
      <button className="primary" disabled={busy || !text.trim()}><Send size={16}/>{busy ? 'Posting…' : 'Post comment'}</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {loading ? <p className="feed-status">Loading comments…</p> : !comments.length && <p className="feed-status">Be the first to comment.</p>}
    <div className="comments-list">{comments.map(comment => <article className="comment" key={comment.id}>
      <Avatar player={comment.author}/>
      <div className="comment-content">
        <div className="comment-header">{comment.author ? <Link to={'/players/' + comment.author.id}>{comment.author.name}</Link> : <strong>Former player</strong>}<time>{new Date(comment.createdAt).toLocaleDateString()}</time></div>
        <p>{comment.text}</p>
      </div>
      {comment.author?.id === user.id && <button className="comment-delete" disabled={removing !== null} onClick={() => remove(comment.id)} aria-label="Delete your comment"><Trash2 size={16}/></button>}
    </article>)}</div>
  </section>;
}

