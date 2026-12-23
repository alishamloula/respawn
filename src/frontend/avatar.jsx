import React, { useState } from 'react';

export function Avatar({ player, large = false }) {
  const [failedUrl, setFailedUrl] = useState('');
  const image = player?.avatar;
  return <div className={'avatar' + (large ? ' large' : '')}>
    {image && failedUrl !== image
      ? <img src={image} alt="" onError={() => setFailedUrl(image)}/>
      : (player?.name?.[0]?.toUpperCase() || '?')}
  </div>;
}
