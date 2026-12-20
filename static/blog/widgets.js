/* Hero status line — last scrobbled track, last watched anime, last read manga.
   Fills the three slots in <div class="meta status" id="status">. Each slot stays
   hidden until its source answers, so a dead API leaves no empty row behind.

   Must live here, never inline in layouts/index.html: Hugo's html/template escaper
   mangles script bodies (it broke both widgets once already). */
(function () {
  var LISTENBRAINZ_USER = 'gigg44';
  var ANILIST_USER = 'Gigg44';

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* `suffix` (Ep 12, Ch 8, the artist) stays outside the truncating anchor —
     it's the actual information, and a long title must not eat it. */
  function fill(key, label, title, suffix, href) {
    var el = document.querySelector('#status [data-w="' + key + '"]');
    if (!el || !title) return;
    el.innerHTML =
      '<i></i><b>' + esc(label) + '</b>' +
      '<a href="' + esc(href) + '" target="_blank" rel="noopener" title="' +
      esc(title + (suffix ? ' — ' + suffix : '')) + '">' + esc(title) + '</a>' +
      (suffix ? '<em>' + esc(suffix) + '</em>' : '');
    el.hidden = false;
  }

  // ---- ListenBrainz: now playing, else last listen (open API, no key) ----
  var LB = 'https://api.listenbrainz.org/1/user/' + LISTENBRAINZ_USER;
  function lbFirst(path) {
    return fetch(LB + path).then(function (r) { return r.json(); })
      .then(function (d) { return d.payload.listens[0]; });
  }
  lbFirst('/playing-now')
    .then(function (now) {
      return now ? { l: now, label: 'Now playing' }
        : lbFirst('/listens?count=1').then(function (l) { return { l: l, label: 'Last played' }; });
    })
    .then(function (x) {
      var t = x.l && x.l.track_metadata;
      if (!t) return;
      // no suffix here: "Artist — Track" reads as one truncating unit
      fill('music', x.label,
           t.artist_name ? t.artist_name + ' — ' + t.track_name : t.track_name, '',
           'https://listenbrainz.org/user/' + LISTENBRAINZ_USER + '/');
    })
    .catch(function () {});

  // ---- AniList: last watched episode + last read chapter, one request ----
  // UPDATED_TIME_DESC also surfaces entries that were only added to a list, so
  // take the newest one that has actual progress on it.
  var QUERY =
    'query ($u: String) {' +
    '  anime: Page(perPage: 8) { mediaList(userName: $u, type: ANIME, sort: UPDATED_TIME_DESC) {' +
    '    progress media { title { english romaji } siteUrl } } }' +
    '  manga: Page(perPage: 8) { mediaList(userName: $u, type: MANGA, sort: UPDATED_TIME_DESC) {' +
    '    progress media { title { english romaji } siteUrl } } }' +
    '}';

  function newestWithProgress(page) {
    var list = (page && page.mediaList) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].progress > 0) return list[i];
    }
    return null;
  }

  fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { u: ANILIST_USER } }),
  })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      var data = d && d.data;
      if (!data) return;
      var a = newestWithProgress(data.anime);
      if (a) {
        fill('anime', 'Last watched',
             a.media.title.english || a.media.title.romaji, 'Ep ' + a.progress,
             a.media.siteUrl);
      }
      var m = newestWithProgress(data.manga);
      if (m) {
        fill('manga', 'Last read',
             m.media.title.english || m.media.title.romaji, 'Ch ' + m.progress,
             m.media.siteUrl);
      }
    })
    .catch(function () {});
})();
