import React from 'react';

export function LoadingCards({ type = 'review', count = 2, label = 'Loading…' }) {
  return <div className="loading-cards" role="status" aria-label={label}>
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }, (_, index) => <div className={'skeleton-card ' + type} key={index} aria-hidden="true">
      <div className="skeleton-avatar skeleton"/>
      <div className="skeleton-lines"><div className="skeleton line short"/><div className="skeleton line medium"/>{type === 'review' && <><div className="skeleton title"/><div className="skeleton line"/><div className="skeleton line medium"/></>}</div>
    </div>)}
  </div>;
}
