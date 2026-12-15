import { useEffect } from 'react';
import { SITE_STATE, announcement } from '../../data/site';
import { endPreview } from '../../lib/liveSite';

/** The owner's announcement strip, and a clear marker while an unpublished draft is being previewed. */
export function SiteNotices() {
  const text = announcement();
  // The home page header floats over the photo (position: fixed); this class moves it below the strip.
  useEffect(() => {
    document.body.classList.toggle('has-announce', !!text);
    document.body.classList.toggle('has-preview', SITE_STATE.preview);
  }, [text]);
  return (
    <>
      {SITE_STATE.preview && (
        <div className="sd-preview-bar" role="status">
          <span>Preview of your unpublished draft. Customers still see the live site.</span>
          <button type="button" onClick={endPreview}>
            Leave preview
          </button>
        </div>
      )}
      {text && (
        <div className="sd-announce" role="note">
          {text}
        </div>
      )}
    </>
  );
}
