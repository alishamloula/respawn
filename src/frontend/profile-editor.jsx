import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Check, X } from 'lucide-react';
import { Avatar } from './avatar.jsx';
import { request } from './api.js';

const platformOptions = ['PC', 'PlayStation', 'Xbox', 'Nintendo Switch', 'Mobile', 'Steam Deck', 'VR', 'Other'];

export function EditProfile({ user, onUpdate }) {
  const navigate = useNavigate();
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio || '');
  const [platforms, setPlatforms] = useState(user.platforms || []);
  const [games, setGames] = useState((user.favouriteGames || []).join(', '));
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function togglePlatform(platform) {
    setPlatforms(current => current.includes(platform) ? current.filter(item => item !== platform) : [...current, platform]);
  }

  function chooseAvatar(event) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(chosen.type) || chosen.size > 2 * 1024 * 1024) {
      setError('Choose a PNG, JPEG or WebP avatar up to 2 MB.');
      return;
    }
    setFile(chosen);
    setRemoveAvatar(false);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData();
    form.set('name', name);
    form.set('username', username);
    form.set('bio', bio);
    form.set('platforms', platforms.join(','));
    form.set('favouriteGames', games);
    form.set('removeAvatar', String(removeAvatar));
    if (file) form.set('avatar', file);
    try {
      const result = await request('/users/me', { method: 'PATCH', body: form });
      onUpdate(result.user);
      navigate('/profile');
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  const avatar = preview || (!removeAvatar ? user.avatar : '');
  return <section className="review-page">
    <Link className="back-link" to="/profile"><ArrowLeft size={18}/> Back to profile</Link>
    <div className="editor-heading"><h1>Edit profile</h1><p>Make Respawn feel like your own gaming space.</p></div>
    <form className="review-form profile-form" onSubmit={submit}>
      <div className="profile-avatar-editor">
        <Avatar player={{ name, avatar }} large/>
        <div className="avatar-editor-actions">
          <label className="avatar-upload"><Camera size={17}/> {avatar ? 'Change avatar' : 'Upload avatar'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseAvatar}/></label>
          {avatar && <button className="remove-avatar" type="button" onClick={() => { setFile(null); setRemoveAvatar(true); }}><X size={15}/> Remove</button>}
          <small className="field-help">PNG, JPEG or WebP · up to 2 MB</small>
        </div>
      </div>
      <div className="profile-fields">
        <label>Display name<input value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoComplete="name"/></label>
        <label>Username<input value={username} onChange={event => setUsername(event.target.value)} required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]+" autoComplete="username"/></label>
      </div>
      <label>Bio<textarea value={bio} onChange={event => setBio(event.target.value)} maxLength={300} rows={4} placeholder="Tell other players a little about yourself…"/><small className="field-help">{bio.length}/300 characters</small></label>
      <fieldset className="platform-field"><legend>Gaming platforms</legend><div className="platform-options">
        {[...new Set([...platformOptions, ...platforms])].map(platform => <button type="button" key={platform} className={platforms.includes(platform) ? 'selected' : ''} aria-pressed={platforms.includes(platform)} onClick={() => togglePlatform(platform)}>{platforms.includes(platform) && <Check size={15}/>} {platform}</button>)}
      </div></fieldset>
      <label>Favourite games<input value={games} onChange={event => setGames(event.target.value)} placeholder="Hollow Knight, Portal 2, Stardew Valley"/><small className="field-help">Separate up to 10 game titles with commas.</small></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions"><Link className="secondary" to="/profile">Cancel</Link><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'} <Check size={18}/></button></div>
    </form>
  </section>;
}
