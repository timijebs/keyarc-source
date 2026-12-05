// Public links shown in the app.

/**
 * Public copy of the source (one clean commit, no history), so anyone can check that
 * KeyArc runs entirely in the browser. Refresh it with a new snapshot after changes
 * land on main (see CLAUDE.md, "Public source copy").
 */
export const SOURCE_URL = 'https://github.com/timijebs/keyarc-source';

/**
 * "Report a problem": a public GitHub issue on the source copy. Free, no backend, and it
 * doesn't reveal who runs KeyArc. The prefilled text asks people not to attach their library.
 */
export const FEEDBACK_URL =
  SOURCE_URL +
  '/issues/new?title=' +
  encodeURIComponent('Problem: ') +
  '&body=' +
  encodeURIComponent(
    [
      '**What happened?**',
      '',
      '',
      '**What did you expect?**',
      '',
      '',
      '**Browser and Rekordbox version:**',
      '',
      '',
      '_Please do not attach your collection.xml: it lists your whole library. A screenshot or the error text is enough._',
    ].join('\n')
  );
